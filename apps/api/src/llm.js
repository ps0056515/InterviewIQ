import "./env.js";
/**
 * LLM question generation (OpenAI or Anthropic). Falls back to templates when no API key.
 */
import { buildQuestionBank, buildNextQuestionFallback, phaseToRound } from "./parse.js";
import { nanoid } from "nanoid";

const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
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
}

function companyExpectationsBlock(clientConfig) {
  const company = clientConfig?.company || "Target company";
  const level = clientConfig?.level || "mid";
  const custom = clientConfig?.company_expectations || clientConfig?.expectations;
  if (custom) return String(custom);
  return `${company} ${level} interview bar: strong ownership, clear communication, depth in role-relevant skills, and culture/values fit. Questions should reflect what this company typically expects at this level.`;
}

function intelBlock(intel) {
  return intel?.snippets?.length > 0
    ? intel.snippets
        .map(
          (s, i) =>
            `[${i + 1}] (${s.source}) ${s.title}\n${s.snippet}${s.url ? `\nURL: ${s.url}` : ""}`
        )
        .join("\n\n")
    : "No web intel available.";
}

function buildPrompt(parsedJd, parsedResume, gapMap, clientConfig, intel) {
  const rounds = clientConfig.rounds || ["behavioural", "coding"];
  const intelBlockText =
    intelBlock(intel);

  return `You are an expert technical interview designer.

Generate an interview question bank as JSON only (no markdown). Use this exact schema:
{
  "questions": [
    {
      "round": "coding|behavioural|system_design|hr|intro",
      "text": "question text",
      "source": "jd|resume|web|gap",
      "difficulty": "easy|medium|hard",
      "estimated_min": number
    }
  ]
}

Rules:
- Company: ${clientConfig.company || "Unknown"}
- Level: ${clientConfig.level || "mid"}
- Company expectations: ${companyExpectationsBlock(clientConfig)}
- Active rounds only: ${rounds.join(", ")}
- Include 2-4 questions tagged source "web" that reference real themes from WEB INTEL below (paraphrase, do not copy URLs verbatim into questions).
- Include questions from JD skills, resume experience, and gap areas (source "gap" for missing skills).
- 8-14 questions total, spread across active rounds.
- difficulty appropriate for level.

JOB DESCRIPTION (parsed):
${JSON.stringify(parsedJd, null, 2)}

RESUME (parsed):
${JSON.stringify(parsedResume, null, 2)}

GAP MAP:
${JSON.stringify(gapMap, null, 2)}

WEB INTEL (company-specific search results):
${intelBlockText}`;
}

function buildNextQuestionPrompt({
  parsedJd,
  parsedResume,
  gapMap,
  clientConfig,
  intel,
  phase,
  askedQuestions,
  transcriptExcerpt,
}) {
  const rounds = clientConfig?.rounds || ["behavioural", "coding"];
  const round = phaseToRound(phase, rounds);
  const askedList = (askedQuestions || [])
    .map((q, i) => `${i + 1}. [${q.round}] ${q.text}`)
    .join("\n");

  return `You are a live interviewer conducting a realistic mock interview.

Generate exactly ONE next spoken interview question as JSON only (no markdown):
{
  "question": {
    "round": "${round}",
    "text": "natural spoken question (1-3 sentences, say it aloud)",
    "source": "jd|resume|web|gap|followup",
    "difficulty": "easy|medium|hard",
    "estimated_min": number,
    "rationale": "brief internal note why this question fits"
  }
}

Rules:
- Company: ${clientConfig?.company || "Unknown"} | Level: ${clientConfig?.level || "mid"}
- Current interview phase: ${phase} → question round must be "${round}"
- Company expectations: ${companyExpectationsBlock(clientConfig)}
- Personalize using JD skills, resume experience, and gaps — cite their background implicitly, not generically.
- If transcript shows the candidate's last answer, ask a smart follow-up OR move to a new topic (source "followup" when deepening).
- Do NOT repeat or paraphrase questions already asked.
- Sound natural for voice/TTS (no bullet lists, no "Question 1:" prefix).
- Difficulty calibrated to level; coding/system_design rounds should include technical depth.

ALREADY ASKED:
${askedList || "(none yet)"}

RECENT CANDIDATE ANSWERS (transcript):
${transcriptExcerpt || "(session just started)"}

JOB DESCRIPTION (parsed):
${JSON.stringify(parsedJd, null, 2)}

RESUME (parsed):
${JSON.stringify(parsedResume, null, 2)}

GAP MAP:
${JSON.stringify(gapMap, null, 2)}

WEB INTEL:
${intelBlock(intel)}`;
}

async function callLlmJson(prompt) {
  const provider = pickProvider();
  if (!provider) return null;
  const raw = provider === "anthropic" ? await callAnthropic(prompt) : await callOpenAI(prompt);
  return { raw, provider };
}

function parseSingleQuestionJson(raw) {
  let text = String(raw || "").trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  const parsed = JSON.parse(text);
  return parsed.question || parsed;
}

export async function generateNextInterviewQuestion({
  parsedJd,
  parsedResume,
  gapMap,
  clientConfig,
  intel,
  phase,
  askedQuestions,
  transcriptExcerpt,
}) {
  const rounds = clientConfig?.rounds || ["behavioural", "coding"];
  const askedTexts = (askedQuestions || []).map((q) => q.text).filter(Boolean);
  const fallback = () =>
    buildNextQuestionFallback({
      parsedJd,
      parsedResume,
      gapMap,
      clientConfig,
      phase,
      askedTexts,
    });

  const llm = await callLlmJson(
    buildNextQuestionPrompt({
      parsedJd,
      parsedResume,
      gapMap,
      clientConfig,
      intel,
      phase,
      askedQuestions,
      transcriptExcerpt,
    })
  );

  if (!llm) {
    const q = fallback();
    return { question: q, generation: { mode: "template", reason: "No LLM API key" } };
  }

  try {
    const one = parseSingleQuestionJson(llm.raw);
    const q = normalizeQuestion(one, askedQuestions?.length || 0, rounds);
    if (!q.text) throw new Error("empty_question");
    q.id = q.id || `q_dyn_${nanoid(8)}`;
    q.dynamic = true;
    q.rationale = one.rationale || null;
    return {
      question: q,
      generation: {
        mode: "llm",
        provider: llm.provider,
        model: llm.provider === "openai" ? OPENAI_MODEL : ANTHROPIC_MODEL,
      },
    };
  } catch (e) {
    console.error("[llm] next question fallback:", e.message || e);
    const q = fallback();
    return {
      question: q,
      generation: { mode: "template_fallback", provider: llm.provider, error: String(e.message || e) },
    };
  }
}

async function callOpenAI(prompt) {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Return valid JSON only." },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!r.ok) throw new Error(`openai_${r.status}: ${(await r.text()).slice(0, 300)}`);
  const data = await r.json();
  return data.choices?.[0]?.message?.content || "";
}

async function callAnthropic(prompt) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: ANTHROPIC_MODEL,
      max_tokens: 4096,
      temperature: 0.4,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!r.ok) throw new Error(`anthropic_${r.status}: ${(await r.text()).slice(0, 300)}`);
  const data = await r.json();
  const block = data.content?.find((c) => c.type === "text");
  return block?.text || "";
}

function parseQuestionsJson(raw) {
  let text = String(raw || "").trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  const parsed = JSON.parse(text);
  const list = parsed.questions || parsed.question_bank || parsed;
  if (!Array.isArray(list)) throw new Error("invalid_llm_shape");
  return list;
}

function normalizeQuestion(q, idx, allowedRounds) {
  const round = allowedRounds.includes(q.round) ? q.round : allowedRounds[0] || "behavioural";
  const source = ["jd", "resume", "web", "gap", "followup"].includes(q.source) ? q.source : "jd";
  const difficulty = ["easy", "medium", "hard"].includes(q.difficulty) ? q.difficulty : "medium";
  return {
    id: q.id || `q_${idx + 1}`,
    round,
    text: String(q.text || "").trim(),
    source,
    difficulty,
    estimated_min: Number(q.estimated_min) || (difficulty === "hard" ? 12 : difficulty === "medium" ? 8 : 5),
  };
}

export async function generateQuestionBankWithLlm(parsedJd, parsedResume, gapMap, clientConfig, intel) {
  const rounds = clientConfig?.rounds || ["behavioural", "coding"];
  const provider = pickProvider();

  if (!provider) {
    const bank = buildQuestionBank(parsedJd, parsedResume, gapMap, clientConfig);
    return {
      question_bank: bank,
      generation: { mode: "template", reason: "No OPENAI_API_KEY or ANTHROPIC_API_KEY in .env" },
    };
  }

  const prompt = buildPrompt(parsedJd, parsedResume, gapMap, clientConfig, intel);

  try {
    const raw = provider === "anthropic" ? await callAnthropic(prompt) : await callOpenAI(prompt);
    const list = parseQuestionsJson(raw);
    const bank = list
      .map((q, i) => normalizeQuestion(q, i, rounds))
      .filter((q) => q.text && rounds.includes(q.round));

    if (bank.length < 3) throw new Error("too_few_questions");

    return {
      question_bank: bank,
      generation: { mode: "llm", provider, model: provider === "openai" ? OPENAI_MODEL : ANTHROPIC_MODEL },
    };
  } catch (e) {
    console.error("[llm] fallback to templates:", e.message || e);
    const bank = buildQuestionBank(parsedJd, parsedResume, gapMap, clientConfig);
    return {
      question_bank: bank,
      generation: { mode: "template_fallback", provider, error: String(e.message || e) },
    };
  }
}
