import "./env.js";
import { REPO_ROOT, resolveRepoPath } from "./env.js";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WHISPER_SCRIPT = path.join(REPO_ROOT, "scripts", "whisper_transcribe.py");

/** Whisper ISO 639-1 codes — strong Indic + English coverage with large-v3 / OpenAI whisper-1 */
export const SPEECH_LANGUAGES = [
  { id: "en", label: "English" },
  { id: "hi", label: "Hindi" },
  { id: "bn", label: "Bengali" },
  { id: "te", label: "Telugu" },
  { id: "mr", label: "Marathi" },
  { id: "ta", label: "Tamil" },
  { id: "gu", label: "Gujarati" },
  { id: "kn", label: "Kannada" },
  { id: "ml", label: "Malayalam" },
  { id: "pa", label: "Punjabi" },
  { id: "or", label: "Odia" },
  { id: "as", label: "Assamese" },
  { id: "ur", label: "Urdu" },
  { id: "sa", label: "Sanskrit" },
  { id: "ne", label: "Nepali" },
  { id: "sd", label: "Sindhi" },
  { id: "kok", label: "Konkani" },
  { id: "mai", label: "Maithili" },
  { id: "doi", label: "Dogri" },
  { id: "mni", label: "Manipuri" },
  { id: "brx", label: "Bodo" },
  { id: "sat", label: "Santali" },
  { id: "ks", label: "Kashmiri" },
];

const VALID_LANG = new Set(SPEECH_LANGUAGES.map((l) => l.id));

/** Languages passed explicitly to Whisper; others use auto-detect (still works for Indic speech). */
const WHISPER_LANG_HINT = new Set([
  "en",
  "hi",
  "bn",
  "te",
  "mr",
  "ta",
  "gu",
  "kn",
  "ml",
  "pa",
  "or",
  "as",
  "ur",
  "sa",
  "ne",
  "sd",
]);

function whisperLanguageHint(language) {
  if (!language || !VALID_LANG.has(language)) return undefined;
  return WHISPER_LANG_HINT.has(language) ? language : undefined;
}

function resolveProvider() {
  const raw = (process.env.WHISPER_PROVIDER || "auto").toLowerCase();
  if (raw === "openai") return process.env.OPENAI_API_KEY ? "openai" : null;
  if (raw === "local") return fs.existsSync(WHISPER_SCRIPT) ? "local" : null;
  if (process.env.OPENAI_API_KEY) return "openai";
  if (fs.existsSync(WHISPER_SCRIPT)) return "local";
  return null;
}

export function getSpeechConfig() {
  const provider = resolveProvider();
  return {
    stt_provider: provider || "none",
    stt_engine: provider ? "whisper" : "browser",
    languages: SPEECH_LANGUAGES,
    openai_model: process.env.WHISPER_OPENAI_MODEL || "whisper-1",
    local_model: process.env.WHISPER_LOCAL_MODEL || "base",
    chunk_hint_ms: Number(process.env.WHISPER_CHUNK_MS || 4000),
    setup:
      provider === null
        ? {
            message:
              "Set OPENAI_API_KEY for cloud Whisper, or install local faster-whisper (see scripts/requirements-whisper.txt).",
          }
        : null,
  };
}

/** Multer paths may be relative to apps/api cwd; files may live under repo data/ or apps/api/data/. */
export function resolveAudioPath(audioPath) {
  if (!audioPath) throw new Error("audio_path_required");
  if (path.isAbsolute(audioPath) && fs.existsSync(audioPath)) return audioPath;
  const candidates = [
    path.join(REPO_ROOT, audioPath),
    path.resolve(process.cwd(), audioPath),
    resolveRepoPath(audioPath, audioPath),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return path.isAbsolute(audioPath) ? audioPath : path.join(REPO_ROOT, audioPath);
}

function runLocalWhisper(audioPath, language) {
  const python = process.env.WHISPER_PYTHON || "python";
  const model = process.env.WHISPER_LOCAL_MODEL || "base";
  const device = process.env.WHISPER_DEVICE || "cpu";
  const compute = process.env.WHISPER_COMPUTE_TYPE || "int8";

  return new Promise((resolve, reject) => {
    const args = [
      WHISPER_SCRIPT,
      audioPath,
      "--model",
      model,
      "--device",
      device,
      "--compute-type",
      compute,
    ];
    if (language) args.push("--language", language); // undefined = auto-detect

    const proc = spawn(python, args, { cwd: REPO_ROOT, windowsHide: true });
    let out = "";
    let err = "";
    proc.stdout.on("data", (d) => {
      out += d.toString();
    });
    proc.stderr.on("data", (d) => {
      err += d.toString();
    });
    proc.on("error", (e) => reject(e));
    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(err.trim() || `whisper script exited ${code}`));
        return;
      }
      try {
        const line = out.trim().split("\n").pop();
        resolve(JSON.parse(line));
      } catch (e) {
        reject(new Error(err.trim() || e.message || "invalid whisper output"));
      }
    });
  });
}

async function transcribeOpenAI(audioPath, language) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY not set");

  const model = process.env.WHISPER_OPENAI_MODEL || "whisper-1";
  const form = new FormData();
  const blob = new Blob([await fs.promises.readFile(audioPath)]);
  const name = path.basename(audioPath);
  form.append("file", blob, name.endsWith(".webm") ? name : `${name}.webm`);
  form.append("model", model);
  const hint = whisperLanguageHint(language);
  if (hint) form.append("language", hint);
  form.append("response_format", "json");

  const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = data?.error?.message || data?.error || r.statusText;
    throw new Error(String(msg));
  }
  return { text: (data.text || "").trim(), language: data.language || language || null };
}

export async function transcribeAudioFile(audioPath, { language } = {}) {
  const resolvedPath = resolveAudioPath(audioPath);
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`audio file not found: ${resolvedPath}`);
  }
  const lang = whisperLanguageHint(language);
  const provider = resolveProvider();
  if (!provider) {
    const err = new Error("whisper_not_configured");
    err.code = "whisper_not_configured";
    throw err;
  }

  let result;
  if (provider === "openai") {
    result = await transcribeOpenAI(resolvedPath, lang);
  } else {
    result = await runLocalWhisper(resolvedPath, lang);
  }

  return {
    text: (result.text || "").trim(),
    language: result.language || lang || null,
    provider,
  };
}
