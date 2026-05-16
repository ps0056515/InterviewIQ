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

export function useWebSpeech() {
  const recRef = useRef(null);
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [sttError, setSttError] = useState("");

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop?.();
      } catch (_) {}
      try {
        window.speechSynthesis?.cancel?.();
      } catch (_) {}
    };
  }, []);

  const speak = useCallback((text, opts = {}) => {
    if (!speechSupported() || !String(text || "").trim()) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = opts.lang || "en-US";
    u.rate = typeof opts.rate === "number" ? opts.rate : 1;
    u.pitch = typeof opts.pitch === "number" ? opts.pitch : 1;
    window.speechSynthesis.speak(u);
  }, []);

  const cancelSpeak = useCallback(() => {
    window.speechSynthesis?.cancel?.();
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
      startListening,
      stopListening,
      speak,
      cancelSpeak,
      recognitionSupported: recognitionSupported(),
      speechSupported: speechSupported(),
    }),
    [listening, partial, sttError, startListening, stopListening, speak, cancelSpeak]
  );
}