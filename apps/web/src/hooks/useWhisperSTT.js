import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, apiUpload } from "../api.js";

function pickMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

export function useWhisperSTT() {
  const [config, setConfig] = useState(null);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [sttError, setSttError] = useState("");
  const recRef = useRef(null);
  const streamRef = useRef(null);
  const onFinalRef = useRef(null);
  const langRef = useRef("en");
  const busyRef = useRef(false);

  useEffect(() => {
    api("/api/v1/speech/config")
      .then(setConfig)
      .catch(() => setConfig({ stt_provider: "none", stt_engine: "browser" }));
  }, []);

  const whisperAvailable = config?.stt_provider && config.stt_provider !== "none";

  const uploadChunk = useCallback(async (blob) => {
    if (!blob?.size || busyRef.current) return;
    busyRef.current = true;
    setProcessing(true);
    try {
      const fd = new FormData();
      fd.append("audio", blob, "chunk.webm");
      fd.append("language", langRef.current);
      const res = await apiUpload("/api/v1/speech/transcribe", fd);
      if (res.text?.trim()) onFinalRef.current?.(res.text.trim());
    } catch (e) {
      const detail = e.data?.detail || e.message;
      if (e.data?.error === "whisper_not_configured") {
        setSttError(detail || "Whisper STT is not configured on the server.");
      } else {
        setSttError(String(detail || "Transcription failed"));
      }
    } finally {
      busyRef.current = false;
      setProcessing(false);
    }
  }, []);

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop?.();
    } catch (_) {}
    recRef.current = null;
    streamRef.current?.getTracks?.().forEach((t) => t.stop());
    streamRef.current = null;
    setListening(false);
    setProcessing(false);
  }, []);

  const startListening = useCallback(
    ({ language = "en", onFinal, onError } = {}) => {
      if (!whisperAvailable) {
        const err = new Error("whisper_unavailable");
        setSttError("Whisper STT is not available. Configure OPENAI_API_KEY or local faster-whisper.");
        onError?.(err);
        return;
      }
      if (typeof MediaRecorder === "undefined") {
        setSttError("MediaRecorder is not supported in this browser.");
        onError?.(new Error("no_mediarecorder"));
        return;
      }

      setSttError("");
      onFinalRef.current = onFinal;
      langRef.current = language;

      stopListening();

      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          streamRef.current = stream;
          const mime = pickMimeType();
          const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
          const chunkMs = config?.chunk_hint_ms || 4000;

          rec.ondataavailable = (e) => {
            if (e.data?.size > 0) uploadChunk(e.data);
          };
          rec.onerror = () => {
            setSttError("Microphone recording error.");
            stopListening();
          };

          recRef.current = rec;
          rec.start(chunkMs);
          setListening(true);
        })
        .catch((err) => {
          setSttError("Allow microphone access to use Whisper STT.");
          onError?.(err);
        });
    },
    [whisperAvailable, config?.chunk_hint_ms, stopListening, uploadChunk]
  );

  useEffect(() => () => stopListening(), [stopListening]);

  return useMemo(
    () => ({
      config,
      whisperAvailable,
      listening,
      processing,
      sttError,
      startListening,
      stopListening,
    }),
    [config, whisperAvailable, listening, processing, sttError, startListening, stopListening]
  );
}
