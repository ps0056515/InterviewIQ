const fs = require("fs");
const p = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/api/src/index.js";
let t = fs.readFileSync(p, "utf8");
if (!t.includes('from "./debrief.js"')) {
  t = t.replace(
    'import { setIntelCacheDir } from "./intel.js";',
    'import { setIntelCacheDir } from "./intel.js";\nimport { mergeSessionPayload, finalizeDebrief } from "./debrief.js";'
  );
}
const oldFn = /function finalizeDebrief\(sessionRow\) \{[\s\S]*?\n\}\n\napp\.post\("\/api\/v1\/sessions\/:id\/complete"/;
if (oldFn.test(t)) {
  t = t.replace(oldFn, 'app.post("/api/v1/sessions/:id/complete"');
} else if (!t.includes("mergeSessionPayload")) {
  console.error("finalizeDebrief block not found");
  process.exit(1);
}
const oldComplete = `app.post("/api/v1/sessions/:id/complete", auth, (req, res) => {
  const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(req.params.id);
  if (!row || row.user_id !== req.user.sub) return res.status(404).json({ error: "not_found" });
  const debrief = finalizeDebrief(row);
  const now = new Date().toISOString();
  db.prepare("UPDATE interview_sessions SET status = ?, debrief_json = ?, updated_at = ? WHERE id = ?").run(
    "completed",
    JSON.stringify(debrief),
    now,
    row.id
  );`;
const newComplete = `app.post("/api/v1/sessions/:id/complete", auth, async (req, res) => {
  try {
    const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(req.params.id);
    if (!row || row.user_id !== req.user.sub) return res.status(404).json({ error: "not_found" });
    const merged = mergeSessionPayload(row, req.body || {});
    const now = new Date().toISOString();
    db.prepare(
      "UPDATE interview_sessions SET transcript_json = ?, scores_json = ?, config_json = ?, updated_at = ? WHERE id = ?"
    ).run(merged.transcript_json, merged.scores_json, merged.config_json, now, row.id);
    const debrief = await finalizeDebrief(merged);
    db.prepare("UPDATE interview_sessions SET status = ?, debrief_json = ?, updated_at = ? WHERE id = ?").run(
      "completed",
      JSON.stringify(debrief),
      now,
      row.id
    );`;
if (t.includes(oldComplete)) t = t.replace(oldComplete, newComplete);
else console.log("complete block may already be patched");
const oldEnd = `  res.json({ debrief });
});

app.get("/api/v1/sessions/:id/report"`;
const newEnd = `    res.json({ debrief });
  } catch (e) {
    console.error("[sessions/complete]", e);
    res.status(500).json({ error: "debrief_failed", detail: String(e.message || e) });
  }
});

app.get("/api/v1/sessions/:id/report"`;
if (t.includes(oldEnd) && !t.includes("debrief_failed")) t = t.replace(oldEnd, newEnd);
fs.writeFileSync(p, t, "utf8");
console.log("index patched");