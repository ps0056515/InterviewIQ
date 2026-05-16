/** ATS webhook dispatch (Greenhouse / Lever / generic). */

export async function dispatchAtsWebhook(db, sessionId, debrief) {
  const link = db
    .prepare(
      `SELECT pc.*, j.owner_id, j.title as job_title FROM pipeline_candidates pc
       JOIN jobs j ON j.id = pc.job_id WHERE pc.session_id = ? LIMIT 1`
    )
    .get(sessionId);
  if (!link) return { sent: false, reason: "no_pipeline_link" };
  const orgMember = db
    .prepare("SELECT om.org_id FROM org_members om WHERE om.user_id = ? LIMIT 1")
    .get(link.owner_id);
  if (!orgMember) return { sent: false, reason: "no_org" };
  const ats = db.prepare("SELECT * FROM ats_integrations WHERE org_id = ?").get(orgMember.org_id);
  if (!ats?.webhook_url) return { sent: false, reason: "no_webhook" };
  const payload = {
    event: "interviewiq.debrief.completed",
    candidate: { name: link.name, email: link.email, session_id: sessionId },
    job: { title: link.job_title },
    score: debrief.overall_score,
    percentile: debrief.percentile,
    strengths: debrief.strengths,
    priorities: debrief.priorities,
    completed_at: new Date().toISOString(),
  };
  try {
    const r = await fetch(ats.webhook_url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-InterviewIQ-Provider": ats.provider || "generic" },
      body: JSON.stringify(payload),
    });
    return { sent: true, status: r.status };
  } catch (e) {
    console.error("[ats]", e.message || e);
    return { sent: false, error: String(e.message || e) };
  }
}
