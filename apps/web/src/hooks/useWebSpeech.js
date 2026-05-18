import { useCallback, useEffect, useMemo, useRef, useState } from "react";

function getRecognitionCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function speechSupported() {
  return typeof window !== "undefined" && !!window.speechSynthesis;
}

export function recognitionSupported() {
  return !!getRecognitionCtor();
}

function loadVoices() {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth) {
      resolve([]);
      return;
    }
    const existing = synth.getVoices();
    if (existing.length) {
      resolve(existing);
      return;
    }
    const onChange = () => {
      synth.removeEventListener("voiceschanged", onChange);
      resolve(synth.getVoices());
    };
    synth.addEventListener("voiceschanged", onChange);
    setTimeout(() => {
      synth.removeEventListener("voiceschanged", onChange);
      resolve(synth.getVoices());
    }, 800);
  });
}

function pickVoice(voices, lang) {
  if (!voices.length) return null;
  const want = String(lang || "en-US").toLowerCase();
  const exact = voices.find((v) => v.lang?.toLowerCase() === want);
  if (exact) return exact;
  const base = want.split("-")[0];
  const partial = voices.find((v) => v.lang?.toLowerCase().startsWith(base));
  if (partial) return partial;
  return voices.find((v) => v.lang?.toLowerCase().startsWith("en")) || voices[0];
}

export function useWebSpeech() {
  const recRef = useRef(null);
  const speakGenRef = useRef(0);
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [sttError, setSttError] = useState("");
  const [ttsError, setTtsError] = useState("");
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (speechSupported()) loadVoices();
    return () => {
      try {
        recRef.current?.stop?.();
      } catch (_) {}
      try {
        window.speechSynthesis?.cancel?.();
      } catch (_) {}
    };
  }, []);

  const speak = useCallback(async (text, opts = {}) => {
    setTtsError("");
    if (!speechSupported()) {
      setTtsError("Text-to-speech is not available in this browser.");
      return false;
    }
    const line = String(text || "").trim();
    if (!line) return false;

    const synth = window.speechSynthesis;
    const gen = ++speakGenRef.current;
    synth.cancel();

    const voices = await loadVoices();
    if (gen !== speakGenRef.current) return false;

    const lang = opts.lang || "en-US";
    const u = new SpeechSynthesisUtterance(line);
    u.lang = lang;
    u.rate = typeof opts.rate === "number" ? opts.rate : 0.95;
    u.pitch = typeof opts.pitch === "number" ? opts.pitch : 1;
    const voice = pickVoice(voices, lang);
    if (voice) u.voice = voice;

    u.onstart = () => {
      if (gen === speakGenRef.current) setSpeaking(true);
    };
    u.onend = () => {
      if (gen === speakGenRef.current) setSpeaking(false);
    };
    u.onerror = (e) => {
      if (gen !== speakGenRef.current) return;
      setSpeaking(false);
      const err = e?.error || "tts_error";
      setTtsError(`Could not read aloud (${err}). Try “Read question aloud” or install a voice for ${lang} in Windows settings.`);
    };

    const start = () => {
      if (gen !== speakGenRef.current) return;
      try {
        if (synth.paused) synth.resume();
        synth.speak(u);
      } catch (err) {
        setTtsError(String(err?.message || "TTS failed"));
        return;
      }
      setTimeout(() => {
        if (gen !== speakGenRef.current) return;
        if (!synth.speaking && !synth.pending) {
          try {
            synth.speak(u);
          } catch (_) {}
        }
      }, 120);
    };

    start();
    return true;
  }, []);

  const cancelSpeak = useCallback(() => {
    speakGenRef.current += 1;
    window.speechSynthesis?.cancel?.();
    setSpeaking(false);
  }, []);

  const startListening = useCallback(({ lang = "en-US", continuous = true, interimResults = true, onFinal, onError } = {}) => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setSttError("Speech recognition not supported in this browser. Try Chrome or Edge.");
      onError?.(new Error("no_stt"));
      return;
    }
    setSttError("");
    try {
      recRef.current?.stop?.();
    } catch (_) {}
    const r = new Ctor();
    r.lang = lang;
    r.continuous = continuous;
    r.interimResults = interimResults;
    r.maxAlternatives = 1;
    r.onerror = (e) => {
      setListening(false);
      const msg = e && e.error ? e.error : "stt_error";
      setSttError(String(msg));
      onError?.(new Error(String(msg)));
    };
    r.onend = () => {
      setListening(false);
      setPartial("");
    };
    r.onresult = (ev) => {
      let interim = "";
      let finalText = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const t = res[0] && res[0].transcript ? res[0].transcript : "";
        if (res.isFinal) finalText += t;
        else interim += t;
      }
      if (interim) setPartial(interim.trim());
      if (finalText.trim()) {
        setPartial("");
        onFinal?.(finalText.trim());
      }
    };
    recRef.current = r;
    try {
      r.start();
      setListening(true);
    } catch (err) {
      setSttError(String(err && err.message ? err.message : err));
      onError?.(err);
    }
  }, []);

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop?.();
    } catch (_) {}
    setListening(false);
    setPartial("");
  }, []);

  return useMemo(
    () => ({
      listening,
      partial,
      sttError,
      ttsError,
      speaking,
      startListening,
      stopListening,
      speak,
      cancelSpeak,
      recognitionSupported: recognitionSupported(),
      speechSupported: speechSupported(),
    }),
    [listening, partial, sttError, ttsError, speaking, startListening, stopListening, speak, cancelSpeak]
  );
}
