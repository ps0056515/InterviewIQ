import "./env.js";
import { REPO_ROOT, resolveRepoPath } from "./env.js";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { nanoid } from "nanoid";

const WHISPER_SCRIPT = path.join(REPO_ROOT, "scripts", "whisper_transcribe.py");
const WHISPER_WORKER = path.join(REPO_ROOT, "scripts", "whisper_worker.py");
const USE_WHISPER_WORKER = process.env.WHISPER_USE_WORKER !== "0" && fs.existsSync(WHISPER_WORKER);

/** @type {{ proc: import('child_process').ChildProcess, pending: Map<string, {resolve: Function, reject: Function}>, buf: string, ready: boolean, starting: Promise<void> | null, lastErr: string } | null} */
let workerState = null;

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
  { id: "ur", label: "Urdu" },
  { id: "auto", label: "Auto-detect (Hinglish / mixed)" },
];

const VALID_LANG = new Set(SPEECH_LANGUAGES.map((l) => l.id));

/** Languages passed explicitly to Whisper; others use auto-detect (still works for Indic speech). */
const WHISPER_LANG_HINT = new Set(["en", "hi", "bn", "te", "mr", "ta", "gu", "kn", "ml", "pa", "ur"]);

function whisperLanguageHint(language) {
  if (!language || language === "auto" || !VALID_LANG.has(language)) return undefined;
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

function whisperLocalConfig() {
  return {
    model: process.env.WHISPER_LOCAL_MODEL || "base",
    device: process.env.WHISPER_DEVICE || "cpu",
    compute_type: process.env.WHISPER_COMPUTE_TYPE || "int8",
  };
}

function resetWhisperWorker() {
  if (workerState?.proc) {
    try {
      workerState.proc.kill();
    } catch (_) {}
  }
  workerState = null;
}

function drainWorkerStdout(chunk) {
  if (!workerState) return;
  workerState.buf += chunk;
  let nl;
  while ((nl = workerState.buf.indexOf("\n")) >= 0) {
    const line = workerState.buf.slice(0, nl).trim();
    workerState.buf = workerState.buf.slice(nl + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    const id = msg.id;
    if (!id || !workerState.pending.has(id)) continue;
    const { resolve, reject } = workerState.pending.get(id);
    workerState.pending.delete(id);
    if (msg.error) reject(new Error(String(msg.error)));
    else resolve(msg);
  }
}

function ensureWhisperWorker() {
  if (workerState?.ready) return Promise.resolve();
  if (workerState?.starting) return workerState.starting;

  const python = process.env.WHISPER_PYTHON || "python";
  const cfg = whisperLocalConfig();

  workerState = {
    proc: null,
    pending: new Map(),
    buf: "",
    ready: false,
    starting: null,
    lastErr: "",
  };

  workerState.starting = new Promise((resolve, reject) => {
    const proc = spawn(python, [WHISPER_WORKER], {
      cwd: REPO_ROOT,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    workerState.proc = proc;
    proc.stdout.on("data", (d) => drainWorkerStdout(d.toString()));
    proc.stderr.on("data", (d) => {
      workerState.lastErr += d.toString();
    });
    proc.on("error", (e) => {
      resetWhisperWorker();
      reject(e);
    });
    proc.on("close", () => {
      if (!workerState) return;
      for (const [, p] of workerState.pending) {
        p.reject(new Error(workerState.lastErr.trim() || "whisper worker exited"));
      }
      resetWhisperWorker();
    });

    const initId = nanoid();
    workerState.pending.set(initId, {
      resolve: () => {
        workerState.ready = true;
        workerState.starting = null;
        resolve();
      },
      reject: (err) => {
        resetWhisperWorker();
        reject(err);
      },
    });
    proc.stdin.write(JSON.stringify({ id: initId, cmd: "init", ...cfg }) + "\n");
  });

  return workerState.starting;
}

function runLocalWhisperOnce(audioPath, language) {
  const python = process.env.WHISPER_PYTHON || "python";
  const cfg = whisperLocalConfig();

  return new Promise((resolve, reject) => {
    const args = [WHISPER_SCRIPT, audioPath, "--model", cfg.model, "--device", cfg.device, "--compute-type", cfg.compute_type];
    if (language) args.push("--language", language);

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

function runLocalWhisperViaWorker(audioPath, language) {
  return ensureWhisperWorker().then(
    () =>
      new Promise((resolve, reject) => {
        const id = nanoid();
        const timer = setTimeout(() => {
          if (workerState?.pending.has(id)) {
            workerState.pending.delete(id);
            reject(new Error("whisper transcribe timeout"));
          }
        }, 120000);

        workerState.pending.set(id, {
          resolve: (msg) => {
            clearTimeout(timer);
            resolve(msg);
          },
          reject: (err) => {
            clearTimeout(timer);
            reject(err);
          },
        });

        workerState.proc.stdin.write(
          JSON.stringify({
            id,
            path: audioPath,
            language: language || null,
            ...whisperLocalConfig(),
          }) + "\n"
        );
      })
  );
}

function runLocalWhisper(audioPath, language) {
  if (USE_WHISPER_WORKER) {
    return runLocalWhisperViaWorker(audioPath, language).catch((err) => {
      resetWhisperWorker();
      return runLocalWhisperOnce(audioPath, language).catch(() => {
        throw err;
      });
    });
  }
  return runLocalWhisperOnce(audioPath, language);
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
