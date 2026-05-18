/** Lightweight JD/resume extraction without external LLM (pluggable later). */

const SKILL_LEX = [
  "python",
  "javascript",
  "typescript",
  "java",
  "go",
  "rust",
  "react",
  "node",
  "aws",
  "kubernetes",
  "docker",
  "sql",
  "postgres",
  "mongodb",
  "redis",
  "kafka",
  "system design",
  "machine learning",
  "nlp",
  "llm",
  "leadership",
  "communication",
];

export function extractFromText(text) {
  const lower = String(text || "").toLowerCase();
  const skills = [];
  for (const s of SKILL_LEX) {
    if (lower.includes(s.replace(/\s+/g, " "))) skills.push(s);
  }
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const titleGuess = lines[0]?.slice(0, 120) || "Role";
  return {
    role: titleGuess,
    skills: [...new Set(skills)],
    responsibilities: lines.slice(1, 8),
    titleGuess,
  };
}

export function gapAnalysis(jdSkills, resumeSkills) {
  const jd = new Set((jdSkills || []).map((s) => s.toLowerCase()));
  const rs = new Set((resumeSkills || []).map((s) => s.toLowerCase()));
  const matched = [];
  const partial = [];
  const missing = [];
  for (const s of jd) {
    if (rs.has(s)) matched.push(s);
    else {
      const p = [...rs].find((r) => r.includes(s) || s.includes(r));
      if (p) partial.push({ need: s, related: p });
      else missing.push(s);
    }
  }
  for (const s of rs) {
    if (!jd.has(s)) {
      /* resume-only skill */
    }
  }
  return { matched, partial, missing };
}

export function buildQuestionBank(parsedJd, parsedResume, gapMap, clientConfig) {
  const company = clientConfig?.company || "Target company";
  const level = clientConfig?.level || "mid";
  const rounds = clientConfig?.rounds || ["behavioural", "coding"];

  const q = [];
  const push = (round, text, source, difficulty) => {
    q.push({
      id: `q_${q.length + 1}`,
      round,
      text,
      source,
      difficulty,
      estimated_min: difficulty === "hard" ? 12 : difficulty === "medium" ? 8 : 5,
    });
  };

  for (const skill of parsedJd.skills.slice(0, 4)) {
    push("coding", `Implement or discuss an optimized solution involving ${skill} for the ${parsedJd.role || "role"}.`, "jd", "medium");
  }
  push("behavioural", `Tell me about a time you influenced a technical decision at scale, relevant to ${parsedJd.role || "this role"}.`, "jd", "medium");

  if (parsedResume.experiences?.length) {
    const ex = parsedResume.experiences[0];
    push("behavioural", `Walk me through your work on "${ex}" — tradeoffs, metrics, and what you would improve.`, "resume", "medium");
  } else {
    push("behavioural", "Walk me through the project on your resume you are most proud of.", "resume", "easy");
  }

  for (const m of gapMap.missing.slice(0, 3)) {
    push("behavioural", `The role expects ${m}. You have limited signal on your resume — give a concrete example or how you would close that gap.`, "gap", "hard");
  }

  push("coding", `Solve a problem typical of ${company} ${level} interviews: efficient data structures and clear complexity analysis.`, "web", "hard");
  push("behavioural", `Why ${company}, and how does this role map to your next 24 months?`, "web", "easy");

  return q.filter((item) => rounds.includes(item.round));
}

const PHASE_ROUND = {
  intro: "intro",
  behavioural: "behavioural",
  coding: "coding",
  system_design: "system_design",
  hr: "hr",
  debrief: "hr",
};

export function phaseToRound(phase, rounds = ["behavioural", "coding"]) {
  const want = PHASE_ROUND[phase] || "behavioural";
  if (rounds.includes(want)) return want;
  if (phase === "intro" && rounds.includes("behavioural")) return "behavioural";
  return rounds[0] || "behavioural";
}

export function buildNextQuestionFallback({
  parsedJd,
  parsedResume,
  gapMap,
  clientConfig,
  phase,
  askedTexts = [],
}) {
  const company = clientConfig?.company || "the company";
  const level = clientConfig?.level || "mid";
  const rounds = clientConfig?.rounds || ["behavioural", "coding"];
  const round = phaseToRound(phase, rounds);
  const asked = new Set(askedTexts.map((t) => String(t).toLowerCase().slice(0, 80)));
  const candidates = [];

  const push = (text, source, difficulty = "medium") => {
    const key = text.toLowerCase().slice(0, 80);
    if (!asked.has(key)) candidates.push({ round, text, source, difficulty });
  };

  if (round === "intro") {
    push(
      `Welcome — I'm interviewing you for ${parsedJd?.role || "this role"} at ${company}. Briefly introduce yourself and why this ${level} position fits your experience.`,
      "jd",
      "easy"
    );
  } else if (round === "coding") {
    const skill = (parsedJd?.skills || [])[askedTexts.length % Math.max(1, (parsedJd?.skills || []).length)] || "algorithms";
    push(
      `Let's work through a ${level}-level problem using ${skill}. Talk through your approach, then code if applicable.`,
      "jd",
      "hard"
    );
  } else if (round === "system_design") {
    push(
      `Design a scalable system for a core ${company} use case related to ${(parsedJd?.skills || ["APIs"])[0]}. Clarify requirements, estimate scale, and draw the main components.`,
      "jd",
      "hard"
    );
  } else if (round === "hr") {
    push(`What are your compensation expectations and earliest start date for ${company}?`, "web", "easy");
  } else {
    const gap = (gapMap?.missing || [])[0];
    if (gap) {
      push(
        `The JD emphasizes ${gap}, which is light on your resume. How have you built this skill, or how would you ramp in the first 90 days?`,
        "gap",
        "hard"
      );
    }
    if (parsedResume?.experiences?.length) {
      const ex = parsedResume.experiences[askedTexts.length % parsedResume.experiences.length];
      push(
        `On your resume you mention "${ex}". Walk me through your specific contribution and measurable impact.`,
        "resume",
        "medium"
      );
    }
    push(
      `Why ${company} at ${level}, and how does this role align with your career goals over the next two years?`,
      "web",
      "medium"
    );
  }

  const pick = candidates[0] || {
    round,
    text: `Tell me about a challenging situation relevant to ${parsedJd?.role || "this role"} at ${company}.`,
    source: "jd",
    difficulty: "medium",
  };

  return {
    id: `q_dyn_${Date.now()}`,
    round: pick.round,
    text: pick.text,
    source: pick.source,
    difficulty: pick.difficulty,
    estimated_min: pick.difficulty === "hard" ? 12 : 8,
    dynamic: true,
  };
}
