import "./env.js";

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
  if (LLM_PROVIDER === "anthropic" && ANTHROPIC_API_KEY) return "anthropic";
  if (LLM_PROVIDER === "openai" && OPENAI_API_KEY) return "openai";
  if (ANTHROPIC_API_KEY) return "anthropic";
  if (OPENAI_API_KEY) return "openai";
  return null;
}

const FALLBACK = {
  intro: {
    whisper: "Whisper: confirm role, level, and agenda.",
    full: "Open with role fit and what you want to practice.",
  },
  coding: {
    whisper: "Whisper: restate constraints; name target complexity before coding.",
    full: "Outline approach, then code; state time/space complexity.",
  },
  system_design: {
    whisper: "Whisper: clarify scale and SLAs before components.",
    full: "Cover requirements, API, data model, caching, failure modes.",
  },
  behavioural: {
    whisper: "Whisper: pick one LP and anchor a STAR story.",
    full: "STAR with metrics; tie to your leadership principle.",
  },
  hr: {
    whisper: "Whisper: concise motivation and level fit.",
    full: "Why this company, why now, what you want to learn.",
  },
  overlay: {
    whisper: "Whisper: listen fully, then structure your answer in 3 bullets.",
    full: "Mirror the question, answer in STAR or tradeoff framework.",
  },
  assessment: {
    whisper: "Whisper: read all test cases before coding.",
    full: "Brute force first if stuck, then optimize; watch time.",
  },
};

function fallbackHint(phase, whisper) {
  const p = FALLBACK[phase] || FALLBACK.intro;
  return whisper ? p.whisper : p.full;
}

async function callOpenAI(prompt) {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.35,
      max_tokens: 220,
      messages: [
        {
          role: "system",
          content:
            "You are an interview copilot. Give ONE short hint (2-3 sentences). Never write full answers or complete code. Whisper mode = subtle nudge only.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!r.ok) throw new Error("openai_" + r.status);
  const data = await r.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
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
      max_tokens: 220,
      temperature: 0.35,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!r.ok) throw new Error("anthropic_" + r.status);
  const data = await r.json();
  return data.content?.find((c) => c.type === "text")?.text?.trim() || "";
}

export async function generateCopilotHint(ctx = {}) {
  const phase = ctx.phase || "intro";
  const whisper = ctx.whisper !== false;
  const provider = pickProvider();
  if (!provider) {
    return { text: fallbackHint(phase, whisper), mode: "rules" };
  }
  const prompt = [
    `Phase: ${phase}`,
    `Whisper mode: ${whisper}`,
    ctx.question ? `Question: ${ctx.question}` : "",
    ctx.code ? `Code snippet (do not rewrite): ${String(ctx.code).slice(0, 1200)}` : "",
    ctx.transcript_excerpt ? `Recent transcript: ${ctx.transcript_excerpt}` : "",
    ctx.lp_focus ? `Leadership principle: ${ctx.lp_focus}` : "",
    "Respond with plain text hint only.",
  ]
    .filter(Boolean)
    .join("\n");
  try {
    const text =
      provider === "anthropic" ? await callAnthropic(prompt) : await callOpenAI(prompt);
    return { text: text || fallbackHint(phase, whisper), mode: "llm" };
  } catch (e) {
    console.error("[copilot]", e.message || e);
    return { text: fallbackHint(phase, whisper), mode: "rules_fallback" };
  }
}
