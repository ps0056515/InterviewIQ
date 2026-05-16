const fs = require("fs");
const p = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/api/src/llm.js";
let t = fs.readFileSync(p, "utf8");
const old = `const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || "";
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514";
const LLM_PROVIDER = (process.env.LLM_PROVIDER || "auto").toLowerCase();

function pickProvider() {
  if (LLM_PROVIDER === "openai" && OPENAI_API_KEY) return "openai";
  if (LLM_PROVIDER === "anthropic" && ANTHROPIC_API_KEY) return "anthropic";
  if (OPENAI_API_KEY) return "openai";
  if (ANTHROPIC_API_KEY) return "anthropic";
  return null;
}`;
const neu = `const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514";
const LLM_PROVIDER = (process.env.LLM_PROVIDER || "auto").toLowerCase();

function looksAnthropicKey(key) {
  return /^sk-ant-/i.test(String(key || "").trim());
}

function resolveApiKeys() {
  let anthropic = String(process.env.ANTHROPIC_API_KEY || "").trim();
  let openai = String(process.env.OPENAI_API_KEY || "").trim();
  if (!anthropic && openai && looksAnthropicKey(openai)) {
    anthropic = openai;
    openai = "";
  }
  if (openai && looksAnthropicKey(openai)) openai = "";
  return { anthropic, openai };
}

const { anthropic: ANTHROPIC_API_KEY, openai: OPENAI_API_KEY } = resolveApiKeys();

function pickProvider() {
  if (LLM_PROVIDER === "openai" && OPENAI_API_KEY) return "openai";
  if (LLM_PROVIDER === "anthropic" && ANTHROPIC_API_KEY) return "anthropic";
  if (LLM_PROVIDER === "anthropic" && !ANTHROPIC_API_KEY) return null;
  if (LLM_PROVIDER === "openai" && !OPENAI_API_KEY) return null;
  if (ANTHROPIC_API_KEY && !OPENAI_API_KEY) return "anthropic";
  if (OPENAI_API_KEY && !ANTHROPIC_API_KEY) return "openai";
  if (ANTHROPIC_API_KEY && OPENAI_API_KEY) return "anthropic";
  return null;
}`;
if (!t.includes(old)) { console.error("block not found"); process.exit(1); }
t = t.replace(old, neu);
fs.writeFileSync(p, t, "utf8");
console.log("llm.js patched");