/** Shared copy for in-app Product Spec (11 sections, scannable). */

export const INPUT_STATS = [
  { label: "Job description", value: "Skills · level · stack", tone: "ocean" },
  { label: "Resume", value: "Experience · gaps · signals", tone: "emerald" },
  { label: "Client config", value: "Company · rounds · sources", tone: "violet" },
];

export const FLOW_STEPS = [
  "Parse JD + resume → gap map",
  "Plan rounds & timing → generate question bank",
  "Live session (voice, code, design, STAR)",
  "End → dynamic debrief + recruiter pipeline",
];

export const PROBLEM_ROWS = [
  ["Candidate", "Unstructured prep, no realistic mock, weak feedback loop"],
  ["Recruiter", "Manual screens, inconsistent rubrics, slow shortlists"],
  ["Today", "LeetCode + ad-hoc peers; ATS tracks status only"],
  ["Our gap", "End-to-end mock with intel-driven Qs + scored debrief tied to hiring"],
];

export const SOURCE_STATS = [
  { id: "jd", label: "JD", desc: "Role skills & seniority", color: "bg-ocean" },
  { id: "resume", label: "Resume", desc: "Proof points & history", color: "bg-emerald" },
  { id: "gap", label: "Gap-bridge", desc: "Missing skills → targeted Qs", color: "bg-coral" },
  { id: "web", label: "Web", desc: "Company intel (Tavily)", color: "bg-violet" },
];

export const DEBRIEF_OUTPUTS = [
  ["Overall score & percentile", "Session-level rollup"],
  ["Rubric dimensions", "Problem solving, code, comms, design, culture"],
  ["Speech analytics", "WPM, fillers, long silences"],
  ["Strengths & priorities", "Actionable themes from transcript"],
  ["Transcript excerpt", "Last N lines for review"],
  ["Model answers", "Outlines tied to your questions"],
  ["7-day action plan", "Daily drills from priorities"],
  ["Export", "JSON download for coaches / ATS"],
];

export const RECRUITER_FEATURES = [
  ["Pipeline kanban", "Stages from applied → offer"],
  ["Job configuration", "Title, company, requirements"],
  ["Candidate linking", "Attach mock session to applicant"],
  ["AI screen score", "From debrief overall_score"],
  ["Debrief viewer", "Recruiter read-only report"],
  ["Name-blind scoring", "Bias audit stub on profile"],
  ["Fairness index", "0.94 target on cohort"],
  ["Time saved metric", "38 hrs / week (pilot)"],
  ["Screening SLA", "2 hr target per candidate"],
  ["Accuracy claim", "89% vs human panel (pilot)"],
];

export const PERF_STATS = [
  { label: "Screening time", value: "2 hr", sub: "per candidate target" },
  { label: "Panel accuracy", value: "89%", sub: "vs human benchmark" },
  { label: "Hours saved", value: "38", sub: "per recruiter / week" },
  { label: "Fairness index", value: "0.94", sub: "cohort audit" },
];

export const ARCH_STACK =
  "React + Vite + Tailwind (5173) · Express API + WS (8787) · SQLite · Code runner (8790) · Tavily + Anthropic/OpenAI for Qs & debrief";

export const ARCH_COMPONENTS = [
  ["Web", "Setup wizard, live session, debrief, recruiter UI"],
  ["API", "Auth, parse, questions, sessions, complete, pipeline"],
  ["Code runner", "Local compile/run (Python, JS, Go, …)"],
  ["Intel", "Tavily cache + scraper test-fetch"],
  ["LLM", "Question bank + debrief (Anthropic preferred)"],
  ["DB", "SQLite sessions, jobs, pipeline_candidates"],
  ["WS", "Transcript, scores, copilot, STAR sync"],
  ["Debrief engine", "Heuristic + LLM merge from session payload"],
];

export const COLOR_RAMPS = [
  { name: "Blue (ocean)", tokens: "ocean, ocean-light, ocean-deep", hex: "#185FA5" },
  { name: "Green (emerald)", tokens: "emerald, emerald-light", hex: "#1D9E75" },
  { name: "Amber", tokens: "amber, amber-light", hex: "#EF9F27" },
  { name: "Coral", tokens: "coral, coral-light", hex: "#D85A30" },
  { name: "Violet", tokens: "violet, violet-light", hex: "#7F77DD" },
  { name: "Neutrals", tokens: "ink, charcoal, slate, mist, stone, border", hex: "—" },
];

export const ROUND_IDENTITY = [
  ["intro", "mist / stone"],
  ["coding", "ocean"],
  ["system_design", "violet"],
  ["behavioural", "emerald"],
  ["hr", "amber"],
  ["debrief", "coral"],
];

export const ROADMAP = [
  ["Q2", "SD canvas whiteboard, PDF export, Java/C++ runner"],
  ["Q3", "Calendar scheduling, team rubrics, SSO"],
  ["Q4", "Multi-tenant, analytics warehouse"],
];

export const RISKS = [
  ["Runner security", "Arbitrary code on host — isolate runner machine"],
  ["LLM cost", "Cache intel; heuristic fallback"],
  ["STT variance", "Whisper (OpenAI or local faster-whisper); browser fallback; typed fallback"],
  ["Data privacy", "GDPR-ready posture; PII in SQLite"],
];

export const SUCCESS_METRICS = [
  ["Completion rate", ">70% sessions reach debrief"],
  ["Prep time", "<15 min setup to first question"],
  ["NPS", ">40 candidate post-mock"],
  ["Recruiter adoption", "3+ jobs active / org"],
];

export const LP_PRINCIPLES = [
  { id: "customer_obsession", label: "Customer obsession", star: "S/T" },
  { id: "ownership", label: "Ownership", star: "A/R" },
  { id: "invent", label: "Invent & simplify", star: "T/A" },
  { id: "learn", label: "Learn & be curious", star: "S/T" },
  { id: "hire", label: "Hire & develop the best", star: "A/R" },
  { id: "insist", label: "Insist on highest standards", star: "T/R" },
  { id: "think_big", label: "Think big", star: "S/A" },
  { id: "bias", label: "Bias for action", star: "A/R" },
];

export const COMPETITOR_LANES = [
  { id: "final_round", label: "Final Round AI", status: "Freemium plans + full mock flow" },
  { id: "lockedin", label: "LockedIn AI", status: "IDE copilot + LLM hints + code runner" },
  { id: "ophy", label: "OphyAI ($9)", status: "Starter plan + copilot quota" },
  { id: "revarta", label: "Revarta ($49)", status: "Pro plan + behavioral coach + video" },
  { id: "brighthire", label: "BrightHire", status: "Org, rubrics, ATS webhook, recordings" },
  { id: "hackerearth", label: "HackerEarth", status: "Question library + proctored assessments" },
];

export const SD_CHECKLIST_ITEMS = [
  "Requirements & scale",
  "API design",
  "Data model",
  "Caching layer",
  "Load balancing",
  "Failure modes",
  "Observability",
];
