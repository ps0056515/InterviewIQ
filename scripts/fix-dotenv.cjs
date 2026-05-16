const fs = require("fs");
const p = "C:/Users/User/AppData/Local/Temp/interviewiq/.env";
let lines = fs.readFileSync(p, "utf8").split(/\r?\n/);
const get = (k) => {
  const i = lines.findIndex((l) => l.startsWith(k + "="));
  return i >= 0 ? lines[i].slice(k.length + 1).trim() : "";
};
const set = (k, v) => {
  const i = lines.findIndex((l) => l.startsWith(k + "="));
  const line = k + "=" + v;
  if (i >= 0) lines[i] = line;
  else lines.push(line);
};
let anthropic = get("ANTHROPIC_API_KEY");
let openai = get("OPENAI_API_KEY");
if (!anthropic && openai && /^sk-ant-/i.test(openai)) {
  anthropic = openai;
  openai = "";
}
set("ANTHROPIC_API_KEY", anthropic);
set("OPENAI_API_KEY", openai);
set("ANTHROPIC_MODEL", "claude-sonnet-4-20250514");
set("LLM_PROVIDER", "anthropic");
fs.writeFileSync(p, lines.join("\n") + "\n", "utf8");
console.log("env updated: anthropic", anthropic ? "set" : "empty", "openai", openai ? "set" : "empty");