const fs = require("fs");
const p = "C:/Users/User/AppData/Local/Temp/interviewiq/.env";
const lines = fs.readFileSync(p, "utf8").split(/\r?\n/);
const vals = {};
for (const line of lines) {
  if (!line || line.startsWith("#")) continue;
  const eq = line.indexOf("=");
  if (eq < 0) continue;
  vals[line.slice(0, eq)] = line.slice(eq + 1);
}
let anthropic = (vals.ANTHROPIC_API_KEY || "").trim();
let openai = (vals.OPENAI_API_KEY || "").trim();
if (!anthropic && openai && /^sk-ant-/i.test(openai)) anthropic = openai;
if (/^sk-ant-/i.test(openai)) openai = "";
const out = lines.filter((l) => l.startsWith("#") || l.trim() === "" || !/^(OPENAI_API_KEY|ANTHROPIC_API_KEY|ANTHROPIC_MODEL|LLM_PROVIDER)=/.test(l));
const keys = ["PORT","JWT_SECRET","DATABASE_PATH","UPLOAD_DIR","CODE_RUNNER_BASE_URL","CODE_RUNNER_API_KEY","CORS_ORIGIN","RUNNER_PORT","RUNNER_HOST","RUNNER_API_KEY","VITE_API_URL","TAVILY_API_KEY"];
const rebuilt = [];
let inAi = false;
for (const line of lines) {
  if (line.includes("AI question generation")) inAi = true;
}
// simpler: rewrite whole ai section at end
const header = lines.slice(0, lines.findIndex(l => l.includes("AI question generation"))).join("\n");
const body = header + `
# AI question generation (apps/api) — optional; without keys, templates are used
TAVILY_API_KEY=${vals.TAVILY_API_KEY || ""}
OPENAI_API_KEY=${openai}
OPENAI_MODEL=${vals.OPENAI_MODEL || "gpt-4o-mini"}
ANTHROPIC_API_KEY=${anthropic}
ANTHROPIC_MODEL=claude-sonnet-4-20250514
LLM_PROVIDER=anthropic
`;
fs.writeFileSync(p, body.trim() + "\n", "utf8");
console.log("done anthropic", !!anthropic, "openai cleared", !openai);