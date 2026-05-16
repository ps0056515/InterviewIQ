#!/usr/bin/env python3
"""Local Whisper STT for InterviewIQ (faster-whisper). Prints one JSON line to stdout."""
import argparse
import json
import sys


def main():
    p = argparse.ArgumentParser()
    p.add_argument("audio_path")
    p.add_argument("--model", default="base")
    p.add_argument("--language", default=None)
    p.add_argument("--device", default="cpu")
    p.add_argument("--compute-type", default="int8")
    args = p.parse_args()

    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print(
            json.dumps(
                {
                    "error": "install faster-whisper: pip install -r scripts/requirements-whisper.txt",
                }
            ),
            file=sys.stderr,
        )
        sys.exit(1)

    lang = args.language if args.language and args.language != "auto" else None
    model = WhisperModel(args.model, device=args.device, compute_type=args.compute_type)
    segments, info = model.transcribe(
        args.audio_path,
        language=lang,
        vad_filter=True,
    )
    text = " ".join(s.segment.strip() for s in segments if s.segment.strip())
    out = {
        "text": text,
        "language": info.language if getattr(info, "language", None) else lang,
    }
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
