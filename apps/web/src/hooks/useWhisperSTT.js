import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, apiUpload } from "../api.js";

const MIN_SEGMENT_BYTES = 1200;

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
  const segmentTimerRef = useRef(null);
  const activeRef = useRef(false);
  const onFinalRef = useRef(null);
  const langRef = useRef("en");
  const mimeRef = useRef("audio/webm");
  const busyRef = useRef(false);

  useEffect(() => {
    api("/api/v1/speech/config")
      .then(setConfig)
      .catch(() => setConfig({ stt_provider: "none", stt_engine: "browser" }));
  }, []);

  const whisperAvailable = config?.stt_provider && config.stt_provider !== "none";

  const uploadChunk = useCallback(async (blob) => {
    if (!blob?.size || blob.size < MIN_SEGMENT_BYTES || busyRef.current) return;
    busyRef.current = true;
    setProcessing(true);
    try {
      const fd = new FormData();
      const ext = mimeRef.current.includes("ogg") ? "ogg" : mimeRef.current.includes("mp4") ? "m4a" : "webm";
      fd.append("audio", blob, `segment.${ext}`);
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

  const flushSegment = useCallback((rec) => {
    if (!rec || rec.state !== "recording") return;
    try {
      rec.requestData();
      rec.stop();
    } catch (_) {}
  }, []);

  const beginSegment = useCallback(
    (stream) => {
      if (!activeRef.current || !stream?.active) return;

      const mime = mimeRef.current;
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const chunks = [];

      rec.ondataavailable = (e) => {
        if (e.data?.size > 0) chunks.push(e.data);
      };

      rec.onstop = () => {
        if (chunks.length) {
          const blob = new Blob(chunks, { type: mime || "audio/webm" });
          uploadChunk(blob);
        }
        if (activeRef.current && streamRef.current?.active) {
          beginSegment(streamRef.current);
        }
      };

      rec.onerror = () => {
        setSttError("Microphone recording error.");
        activeRef.current = false;
        setListening(false);
      };

      recRef.current = rec;
      try {
        rec.start();
      } catch (err) {
        setSttError(String(err?.message || "Could not start microphone segment."));
      }
    },
    [uploadChunk]
  );

  const stopListening = useCallback(() => {
    activeRef.current = false;
    if (segmentTimerRef.current) {
      clearInterval(segmentTimerRef.current);
      segmentTimerRef.current = null;
    }
    flushSegment(recRef.current);
    recRef.current = null;
    streamRef.current?.getTracks?.().forEach((t) => t.stop());
    streamRef.current = null;
    setListening(false);
    setProcessing(false);
  }, [flushSegment]);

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
      activeRef.current = true;

      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          streamRef.current = stream;
          mimeRef.current = pickMimeType() || "audio/webm";
          const chunkMs = config?.chunk_hint_ms || 4000;

          beginSegment(stream);
          setListening(true);

          segmentTimerRef.current = setInterval(() => {
            flushSegment(recRef.current);
          }, chunkMs);
        })
        .catch((err) => {
          activeRef.current = false;
          setSttError("Allow microphone access to use Whisper STT.");
          onError?.(err);
        });
    },
    [whisperAvailable, config?.chunk_hint_ms, stopListening, beginSegment, flushSegment]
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
