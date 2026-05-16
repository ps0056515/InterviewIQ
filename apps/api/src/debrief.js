import "./env.js";

const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514";
const LLM_PROVIDER = (process.env.LLM_PROVIDER || "auto").toLowerCase();
const FILLER_RE = /\b(um|uh|like|you know|sort of|kind of|basically)\b/gi;

function looksAnthropicKey(key) { return /^sk-ant-/i.test(String(key || "").trim()); }
function resolveApiKeys() {
  let anthropic = String(process.env.ANTHROPIC_API_KEY || "").trim();
  let openai = String(process.env.OPENAI_API_KEY || "").trim();
  if (!anthropic && openai && looksAnthropicKey(openai)) { anthropic = openai; openai = ""; }
  if (openai && looksAnthropicKey(openai)) openai = "";
  return { anthropic, openai };
}
const { anthropic: ANTHROPIC_API_KEY, openai: OPENAI_API_KEY } = resolveApiKeys();
function pickProvider() {
  if (LLM_PROVIDER === "anthropic" && ANTHROPIC_API_KEY) return "anthropic";
  if (LLM_PROVIDER === "openai" && OPENAI_API_KEY) return "openai";
  if (ANTHROPIC_API_KEY) return "anthropic";
  if (OPENAI_API_KEY) return "openai";
  return null;
}
function clamp(n, lo = 0, hi = 100) { return Math.min(hi, Math.max(lo, Math.round(n))); }

export function mergeSessionPayload(row, body = {}) {
  const merged = { ...row };
  if (Array.isArray(body.transcript) && body.transcript.length) merged.transcript_json = JSON.stringify(body.transcript);
  if (body.scores && typeof body.scores === "object") merged.scores_json = JSON.stringify(body.scores);
  const cfg = JSON.parse(merged.config_json || "{}");
  if (body.sd_notes != null) cfg.sd_notes = body.sd_notes;
  if (body.code_submission) cfg.code_submission = body.code_submission;
  if (body.star) cfg.star = body.star;
  if (body.code_run_result) cfg.code_run_result = body.code_run_result;
  if (body.sd_checklist) cfg.sd_checklist = body.sd_checklist;
  if (body.code_complexity != null) cfg.code_complexity = body.code_complexity;
  if (body.lp_focus != null) cfg.lp_focus = body.lp_focus;
  merged.config_json = JSON.stringify(cfg);
  return merged;
}

function analyzeTranscript(transcript) {
  const lines = (transcript || []).map((l) => String(l.text || l || "").trim()).filter(Boolean);
  const text = lines.join(" ");
  const words = text.split(/\s+/).filter(Boolean);
  const fillers = (text.match(FILLER_RE) || []).length;
  const ts = (transcript || []).map((l) => Date.parse(l.t)).filter((n) => !Number.isNaN(n));
  let durationMin = 12;
  if (ts.length >= 2) durationMin = Math.max(1, (Math.max(...ts) - Math.min(...ts)) / 60000);
  return { wpm: words.length ? Math.round(words.length / durationMin) : 0, fillers, long_silences: Math.max(0, Math.floor(lines.length / 8) - 1), word_count: words.length, line_count: lines.length };
}

function starScore(star) {
  if (!star || typeof star !== "object") return 0;
  return ["S", "T", "A", "R"].filter((k) => star[k]).length;
}

export function buildHeuristicDebrief(sessionRow) {
  const scores = JSON.parse(sessionRow.scores_json || "{}");
  const transcript = JSON.parse(sessionRow.transcript_json || "[]");
  const cfg = JSON.parse(sessionRow.config_json || "{}");
  const questions = JSON.parse(sessionRow.question_bank_json || "[]");
  const dims = scores.dimensions || {};
  const speech = analyzeTranscript(transcript);
  const dimVals = Object.values(dims).filter((v) => typeof v === "number");
  const dimAvg = dimVals.length ? dimVals.reduce((a, b) => a + b, 0) / dimVals.length : null;
  const overall = clamp(Number(scores.overall) || dimAvg || (50 + Math.min(25, transcript.length * 2)));
  const rounds = cfg.rounds || ["behavioural", "coding"];
  const starPts = starScore(cfg.star);
  const hasCode = !!(cfg.code_submission?.code || "").trim();
  const codeOk = !!(cfg.code_run_result?.passed || cfg.code_run_result?.exit_code === 0);
  const strengths = [];
  const priorities = [];
  if (speech.line_count >= 5) strengths.push("Sustained participation with " + speech.line_count + " transcript segments");
  else priorities.push("Add more spoken or typed answers before ending");
  if (starPts >= 3) strengths.push("STAR structure mostly complete (" + starPts + "/4)");
  else priorities.push("Use STAR with measurable results (" + starPts + "/4 covered)");
  if (codeOk) strengths.push("Coding tests passed in the runner");
  else if (hasCode) strengths.push("Submitted code (" + (cfg.code_submission.language || "lang") + ")");
  else if (rounds.includes("coding")) priorities.push("Submit and run code before ending the session");
  if (hasCode && !codeOk && rounds.includes("coding")) priorities.push("Re-run coding practice with edge cases and test validation");
  if (speech.fillers > 6) priorities.push("Reduce filler words (about " + speech.fillers + " detected)");
  if ((cfg.sd_notes || "").trim().length > 40) strengths.push("Documented system design notes");
  else if (rounds.includes("system_design")) priorities.push("Expand system design notes");
  const sdChecked = cfg.sd_checklist ? Object.values(cfg.sd_checklist).filter(Boolean).length : 0;
  if (sdChecked >= 4) strengths.push("System design checklist " + sdChecked + "/7 covered");
  else if (rounds.includes("system_design") && sdChecked > 0) priorities.push("Complete more SD checklist items (" + sdChecked + "/7)");
  if ((cfg.code_complexity || "").trim()) strengths.push("Stated code complexity: " + cfg.code_complexity);
  if (cfg.lp_focus) strengths.push("Mapped behavioural answer to LP: " + cfg.lp_focus);
  if (!strengths.length) strengths.push("Completed the mock session");
  if (!priorities.length) priorities.push("Add metrics and tradeoffs to answers");
  const per_round = rounds.map((round) => {
    const n = questions.filter((q) => q.round === round).length;
    let score = overall;
    if (round === "behavioural") score += (starPts - 2) * 4;
    if (round === "coding") score += codeOk ? 6 : hasCode ? 2 : -10;
    score = clamp(score);
    return { round, score, strengths: n ? ["Covered " + n + " planned questions"] : ["Participated"], gaps: score < 65 ? ["Needs more depth"] : ["Sharpen specifics"] };
  });
  const planSrc = priorities.slice(0, 4);
  return {
    overall_score: overall,
    percentile: clamp(30 + overall * 0.55 + speech.line_count),
    per_round,
    rubric: {
      problem_solving: clamp(dims.problem_solving ?? dims.depth ?? overall - 2),
      code_quality: clamp(dims.code_quality ?? overall + (hasCode ? 2 : -6)),
      communication: clamp(dims.communication ?? dims.clarity ?? overall - 3),
      system_design: rounds.includes("system_design") ? clamp(dims.system_design ?? overall - ((cfg.sd_notes || "").length > 30 ? 0 : 10)) : null,
      culture_fit: clamp(dims.culture_fit ?? dims.confidence ?? overall - 1),
    },
    speech,
    strengths: [...new Set(strengths)].slice(0, 5),
    priorities: [...new Set(priorities)].slice(0, 5),
    model_answers: questions.slice(0, 2).map((q) => ({ question: q.text, outline: "Context, your role, actions, measurable outcome for " + q.round + "." })),
    action_plan: Array.from({ length: 7 }, (_, i) => ({ day: i + 1, title: planSrc[i % planSrc.length] || "Practice", detail: i % 2 ? "Rewrite one answer with metrics." : "20 min timed drill on weakest rubric." })),
    transcript_summary: transcript.slice(-25),
    generation: { mode: "heuristic" },
  };
}

function sessionContext(sessionRow) {
  const transcript = JSON.parse(sessionRow.transcript_json || "[]");
  const cfg = JSON.parse(sessionRow.config_json || "{}");
  const questions = JSON.parse(sessionRow.question_bank_json || "[]");
  const scores = JSON.parse(sessionRow.scores_json || "{}");
  return { company: cfg.company, level: cfg.level, rounds: cfg.rounds || [], scores, star: cfg.star, sd_notes: cfg.sd_notes, sd_checklist: cfg.sd_checklist, code_complexity: cfg.code_complexity, lp_focus: cfg.lp_focus, code_submission: cfg.code_submission, code_run_result: cfg.code_run_result, questions: questions.map((q) => ({ round: q.round, text: q.text })), transcript_excerpt: transcript.slice(-40), speech_analysis: analyzeTranscript(transcript) };
}

function buildLlmPrompt(ctx) {
  return "Analyze this mock interview. Return JSON only with: overall_score, percentile, per_round, rubric, speech, strengths, priorities, model_answers, action_plan (7 days). Base feedback on transcript and submissions, not generic praise.\n\nSESSION:\n" + JSON.stringify(ctx, null, 2);
}

async function callOpenAI(prompt) {
  const r = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + OPENAI_API_KEY }, body: JSON.stringify({ model: OPENAI_MODEL, temperature: 0.35, response_format: { type: "json_object" }, messages: [{ role: "system", content: "JSON only" }, { role: "user", content: prompt }] }) });
  if (!r.ok) throw new Error("openai_" + r.status);
  const data = await r.json();
  return data.choices?.[0]?.message?.content || "";
}
async function callAnthropic(prompt) {
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model: ANTHROPIC_MODEL, max_tokens: 4096, temperature: 0.35, messages: [{ role: "user", content: prompt }] }) });
  if (!r.ok) throw new Error("anthropic_" + r.status);
  const data = await r.json();
  return data.content?.find((c) => c.type === "text")?.text || "";
}
function parseDebriefJson(raw, fallback) {
  let text = String(raw || "").trim();
  const fence = text.match(new RegExp(String.fromCharCode(96,96,96) + "(?:json)?\\s*([\\s\\S]*?)" + String.fromCharCode(96,96,96)));
  if (fence) text = fence[1].trim();
  const p = JSON.parse(text);
  return { ...fallback, ...p, overall_score: clamp(Number(p.overall_score) || fallback.overall_score), percentile: clamp(Number(p.percentile) || fallback.percentile), strengths: p.strengths?.length ? p.strengths : fallback.strengths, priorities: p.priorities?.length ? p.priorities : fallback.priorities, action_plan: p.action_plan?.length >= 3 ? p.action_plan : fallback.action_plan, transcript_summary: fallback.transcript_summary, generation: { mode: "llm" } };
}

export async function finalizeDebrief(sessionRow) {
  const fallback = buildHeuristicDebrief(sessionRow);
  const provider = pickProvider();
  if (!provider) return fallback;
  try {
    const raw = provider === "anthropic" ? await callAnthropic(buildLlmPrompt(sessionContext(sessionRow))) : await callOpenAI(buildLlmPrompt(sessionContext(sessionRow)));
    return parseDebriefJson(raw, fallback);
  } catch (e) {
    console.error("[debrief]", e.message || e);
    return { ...fallback, generation: { mode: "heuristic_fallback", error: String(e.message || e) } };
  }
}
