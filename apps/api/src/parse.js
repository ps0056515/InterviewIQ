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
