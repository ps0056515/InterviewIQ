import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, apiUpload } from "../api.js";
import { whisperLangFor, ttsLocaleFor, INTERVIEW_LANGUAGES, getLanguageOption } from "../lib/speechLanguages.js";
import { speechSupported, recognitionSupported } from "./useWebSpeech.js";

const MIN_AUDIO_BYTES = 2000;
const SEGMENT_MS = 6000;

function pickMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

function loadVoices() {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth) return resolve([]);
    const v = synth.getVoices();
    if (v.length) return resolve(v);
    const on = () => {
      synth.removeEventListener("voiceschanged", on);
      resolve(synth.getVoices());
    };
    synth.addEventListener("voiceschanged", on);
    setTimeout(() => resolve(synth.getVoices()), 600);
  });
}

function pickVoice(voices, locale) {
  if (!voices.length) return null;
  const want = locale.toLowerCase();
  return (
    voices.find((v) => v.lang?.toLowerCase() === want) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(want.split("-")[0])) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith("en")) ||
    voices[0]
  );
}

/**
 * Unified interview voice: Whisper STT + browser TTS, one language, no overlap.
 */
export function useInterviewVoice() {
  const [speechConfig, setSpeechConfig] = useState(null);
  const [langId, setLangId] = useState("en");
  const [autoRead, setAutoRead] = useState(true);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");

  const streamRef = useRef(null);
  const recRef = useRef(null);
  const segmentTimerRef = useRef(null);
  const activeRef = useRef(false);
  const onFinalRef = useRef(null);
  const langRef = useRef("en");
  const mimeRef = useRef("audio/webm");
  const busyRef = useRef(false);
  const speakGenRef = useRef(0);

  const whisperOk = speechConfig?.stt_provider && speechConfig.stt_provider !== "none";
  const browserSttOk = recognitionSupported();
  const ttsOk = speechSupported();

  useEffect(() => {
    api("/api/v1/speech/config")
      .then(setSpeechConfig)
      .catch(() => setSpeechConfig({ stt_provider: "none" }));
  }, []);

  const stopMic = useCallback(() => {
    activeRef.current = false;
    if (segmentTimerRef.current) {
      clearInterval(segmentTimerRef.current);
      segmentTimerRef.current = null;
    }
    try {
      if (recRef.current?.state === "recording") {
        recRef.current.requestData();
        recRef.current.stop();
      }
    } catch (_) {}
    recRef.current = null;
    streamRef.current?.getTracks?.().forEach((t) => t.stop());
    streamRef.current = null;
    setListening(false);
  }, []);

  const cancelSpeak = useCallback(() => {
    speakGenRef.current += 1;
    window.speechSynthesis?.cancel?.();
    setSpeaking(false);
  }, []);

  const uploadSegment = useCallback(async (blob) => {
    if (!blob?.size || blob.size < MIN_AUDIO_BYTES || busyRef.current) return;
    busyRef.current = true;
    setProcessing(true);
    setError("");
    try {
      const fd = new FormData();
      const ext = mimeRef.current.includes("ogg") ? "ogg" : "webm";
      fd.append("audio", blob, `answer.${ext}`);
      const wl = whisperLangFor(langRef.current);
      if (wl) fd.append("language", wl);
      else fd.append("language", "auto");
      const res = await apiUpload("/api/v1/speech/transcribe", fd);
      if (res.text?.trim()) onFinalRef.current?.(res.text.trim());
    } catch (e) {
      setError(e.data?.detail || e.message || "Transcription failed");
    } finally {
      busyRef.current = false;
      setProcessing(false);
    }
  }, []);

  const beginSegment = useCallback(
    (stream) => {
      if (!activeRef.current || !stream?.active) return;
      const mime = mimeRef.current;
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const chunks = [];
      rec.ondataavailable = (e) => {
        if (e.data?.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        if (chunks.length) uploadSegment(new Blob(chunks, { type: mime || "audio/webm" }));
        if (activeRef.current && streamRef.current?.active) beginSegment(streamRef.current);
      };
      rec.onerror = () => {
        setError("Microphone error.");
        stopMic();
      };
      recRef.current = rec;
      rec.start();
    },
    [uploadSegment, stopMic]
  );

  const startMic = useCallback(
    (onFinal) => {
      setError("");
      cancelSpeak();
      onFinalRef.current = onFinal;
      langRef.current = langId;

      if (whisperOk) {
        if (typeof MediaRecorder === "undefined") {
          setError("Recording not supported in this browser.");
          return;
        }
        stopMic();
        activeRef.current = true;
        navigator.mediaDevices
          .getUserMedia({ audio: true })
          .then((stream) => {
            streamRef.current = stream;
            mimeRef.current = pickMimeType() || "audio/webm";
            beginSegment(stream);
            setListening(true);
            segmentTimerRef.current = setInterval(() => {
              if (recRef.current?.state === "recording") {
                try {
                  recRef.current.requestData();
                  recRef.current.stop();
                } catch (_) {}
              }
            }, SEGMENT_MS);
          })
          .catch(() => setError("Allow microphone access."));
        return;
      }

      if (!browserSttOk) {
        setError("Speech input unavailable. Configure Whisper on the server or use Chrome/Edge.");
        return;
      }
      setError("Browser speech input is disabled — configure Whisper STT on the server.");
    },
    [whisperOk, browserSttOk, langId, cancelSpeak, stopMic, beginSegment]
  );

  const speak = useCallback(
    async (text) => {
      const line = String(text || "").trim();
      if (!line) return false;
      if (!ttsOk) {
        setError("Text-to-speech not available in this browser.");
        return false;
      }

      stopMic();
      cancelSpeak();
      setError("");

      const locale = ttsLocaleFor(langId);
      const synth = window.speechSynthesis;
      const gen = ++speakGenRef.current;
      const voices = await loadVoices();
      if (gen !== speakGenRef.current) return false;

      const u = new SpeechSynthesisUtterance(line);
      u.lang = locale;
      u.rate = 0.95;
      const voice = pickVoice(voices, locale);
      if (voice) u.voice = voice;

      u.onstart = () => {
        if (gen === speakGenRef.current) setSpeaking(true);
      };
      u.onend = () => {
        if (gen === speakGenRef.current) setSpeaking(false);
      };
      u.onerror = () => {
        if (gen !== speakGenRef.current) return;
        setSpeaking(false);
        setError(
          `Could not read aloud in ${getLanguageOption(langId).label}. Install a matching Windows speech voice or choose English.`
        );
      };

      synth.speak(u);
      setTimeout(() => {
        if (gen === speakGenRef.current && !synth.speaking && !synth.pending) synth.speak(u);
      }, 150);
      return true;
    },
    [langId, ttsOk, stopMic, cancelSpeak]
  );

  useEffect(() => () => {
    stopMic();
    cancelSpeak();
  }, [stopMic, cancelSpeak]);

  return useMemo(
    () => ({
      languages: INTERVIEW_LANGUAGES,
      speechConfig,
      langId,
      setLangId,
      autoRead,
      setAutoRead,
      listening,
      processing,
      speaking,
      error,
      setError,
      whisperOk,
      ttsOk,
      startMic,
      stopMic,
      speak,
      cancelSpeak,
    }),
    [
      speechConfig,
      langId,
      autoRead,
      listening,
      processing,
      speaking,
      error,
      whisperOk,
      ttsOk,
      startMic,
      stopMic,
      speak,
      cancelSpeak,
    ]
  );
}
