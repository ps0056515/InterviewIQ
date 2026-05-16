const fs = require("fs");
const p = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/api/src/index.js";
let text = fs.readFileSync(p, "utf8");
const qOld = /app\.post\("\/api\/v1\/questions\/generate", auth, \(req, res\) => \{[\s\S]*?\n\}\);/;
const qNew = `app.post("/api/v1/questions/generate", auth, async (req, res) => {
  try {
    const { parsed_jd, parsed_resume, client_config, gap_map } = req.body || {};
    const out = await generateQuestions({
      parsed_jd: parsed_jd || {},
      parsed_resume: parsed_resume || {},
      client_config: client_config || {},
      gap_map,
    });
    res.json(out);
  } catch (e) {
    console.error("[questions/generate]", e);
    res.status(500).json({ error: "generation_failed", detail: String(e.message || e) });
  }
});

app.post("/api/v1/scraper/fetch", auth, async (req, res) => {
  try {
    const { parsed_jd, parsed_resume, client_config } = req.body || {};
    const out = await testFetchIntel({
      parsed_jd: parsed_jd || {},
      parsed_resume: parsed_resume || {},
      client_config: client_config || {},
    });
    res.json(out);
  } catch (e) {
    console.error("[scraper/fetch]", e);
    res.status(500).json({ error: "fetch_failed", detail: String(e.message || e) });
  }
});`;
if (!qOld.test(text)) { console.error("questions block missing"); process.exit(1); }
text = text.replace(qOld, qNew);
if (!text.includes('app.get("/api/v1/sessions", auth')) {
  text = text.replace(
    'app.post("/api/v1/sessions", auth, (req, res) => {',
    `app.get("/api/v1/sessions", auth, (req, res) => {
  const rows = db
    .prepare(
      "SELECT id, status, phase, config_json, scores_json, created_at, updated_at FROM interview_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50"
    )
    .all(req.user.sub);
  res.json({
    sessions: rows.map((r) => ({
      id: r.id,
      status: r.status,
      phase: r.phase,
      config: JSON.parse(r.config_json || "{}"),
      scores: JSON.parse(r.scores_json || "{}"),
      created_at: r.created_at,
      updated_at: r.updated_at,
    })),
  });
});

app.post("/api/v1/sessions", auth, (req, res) => {`
  );
}
if (!text.includes('app.get("/api/v1/code/languages"')) {
  text = text.replace(
    'app.post("/api/v1/code/execute", auth, async (req, res) => {',
    `app.get("/api/v1/code/languages", auth, async (_req, res) => {
  const headers = {};
  if (CODE_RUNNER_API_KEY) headers.Authorization = \`Bearer \${CODE_RUNNER_API_KEY}\`;
  try {
    const r = await fetch(\`\${CODE_RUNNER_BASE_URL}/v1/languages\`, { headers });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: "runner_unreachable", detail: String(e.message || e) });
  }
});

app.post("/api/v1/code/execute", auth, async (req, res) => {`
  );
}
fs.writeFileSync(p, text, "utf8");
console.log("part2 ok");