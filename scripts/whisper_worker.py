#!/usr/bin/env python3
"""Long-lived faster-whisper worker. One JSON object per line on stdin; one JSON line on stdout."""
import json
import sys

model = None


def reply(obj):
    print(json.dumps(obj, ensure_ascii=False), flush=True)


def ensure_model(cfg):
    global model
    from faster_whisper import WhisperModel

    if model is None:
        model = WhisperModel(
            cfg.get("model", "base"),
            device=cfg.get("device", "cpu"),
            compute_type=cfg.get("compute_type", "int8"),
        )


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError as e:
            reply({"error": f"invalid_json: {e}"})
            continue

        req_id = req.get("id")
        try:
            if req.get("cmd") == "init":
                ensure_model(req)
                reply({"id": req_id, "ok": True})
                continue

            if req.get("cmd") == "ping":
                reply({"id": req_id, "ok": True})
                continue

            audio_path = req.get("path")
            if not audio_path:
                reply({"id": req_id, "error": "path_required"})
                continue

            ensure_model(req)
            lang = req.get("language")
            if lang in ("", "auto", None):
                lang = None

            segments, info = model.transcribe(audio_path, language=lang, vad_filter=True)
            text = " ".join(s.text.strip() for s in segments if s.text.strip())
            reply(
                {
                    "id": req_id,
                    "text": text,
                    "language": getattr(info, "language", None) or lang,
                }
            )
        except Exception as e:
            reply({"id": req_id, "error": str(e)})


if __name__ == "__main__":
    main()
