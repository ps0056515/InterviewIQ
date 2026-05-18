import fs from "fs";
import path from "path";
import { nanoid } from "nanoid";
import { PLANS, getUsage, checkQuota, incrementUsage, setPlan } from "./billing.js";
import { generateCopilotHint } from "./copilot.js";
import { buildBehavioralCoachingPlan } from "./behavioral.js";
import { dispatchAtsWebhook } from "./ats.js";
import { signToken } from "./auth.js";
import { getSpeechConfig, transcribeAudioFile } from "./speech.js";
import { generateNextQuestionForSession } from "./questions.js";

export function mountExtraRoutes(app, ctx) {
  const { db, auth, requireRole, upload, UPLOAD_DIR, JWT_SECRET } = ctx;

  app.get("/api/v1/speech/config", auth, (_req, res) => {
    res.json(getSpeechConfig());
  });

  app.post("/api/v1/speech/transcribe", auth, upload.single("audio"), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "audio_required" });
    if (req.file.size < 800) {
      fs.promises.unlink(req.file.path).catch(() => {});
      return res.status(400).json({ error: "audio_too_short", detail: "Recording segment was empty or too short." });
    }
    const language = typeof req.body?.language === "string" ? req.body.language.trim() : "";
    let audioPath = req.file.path;
    if (!path.extname(audioPath)) {
      const ext = path.extname(req.file.originalname || "") || ".webm";
      const renamed = audioPath + ext;
      await fs.promises.rename(audioPath, renamed);
      audioPath = renamed;
      req.file.path = renamed;
    }
    try {
      const result = await transcribeAudioFile(audioPath, { language: language || undefined });
      res.json(result);
    } catch (e) {
      const code = e.code || e.message;
      if (code === "whisper_not_configured") {
        return res.status(503).json({
          error: "whisper_not_configured",
          detail: getSpeechConfig().setup?.message,
        });
      }
      res.status(502).json({ error: "transcribe_failed", detail: String(e.message || e) });
    } finally {
      fs.promises.unlink(req.file.path).catch(() => {});
    }
  });

  app.post("/api/v1/sessions/:id/questions/next", auth, async (req, res) => {
    const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ? AND user_id = ?").get(
      req.params.id,
      req.user.sub
    );
    if (!row) return res.status(404).json({ error: "not_found" });

    const config = JSON.parse(row.config_json || "{}");
    const bank = JSON.parse(row.question_bank_json || "[]");
    const transcript = JSON.parse(row.transcript_json || "[]");
    const phase = req.body?.phase || row.phase || "intro";

    if (!config.parsed_jd && !config.parsed_resume) {
      return res.status(400).json({
        error: "missing_context",
        detail: "Session has no JD/resume context. Complete setup wizard before dynamic questions.",
      });
    }

    try {
      const { question, generation } = await generateNextQuestionForSession({
        config,
        question_bank: bank,
        transcript,
        phase,
      });

      const nextBank = [...bank, question];
      const now = new Date().toISOString();
      db.prepare("UPDATE interview_sessions SET question_bank_json = ?, updated_at = ? WHERE id = ?").run(
        JSON.stringify(nextBank),
        now,
        row.id
      );

      res.json({
        question,
        question_index: nextBank.length - 1,
        total: nextBank.length,
        generation,
      });
    } catch (e) {
      console.error("[questions/next]", e);
      res.status(500).json({ error: "question_generation_failed", detail: String(e?.message || e) });
    }
  });

  app.get("/api/v1/billing/plans", (_req, res) => {
    res.json({ plans: Object.values(PLANS) });
  });

  app.get("/api/v1/billing/me", auth, (req, res) => {
    const u = getUsage(db, req.user.sub);
    res.json({
      plan: u.plan,
      usage: u.usage,
      limits: u.limits,
    });
  });

  app.post("/api/v1/billing/subscribe", auth, (req, res) => {
    const planId = req.body?.plan_id || req.body?.plan;
    if (!PLANS[planId]) return res.status(400).json({ error: "invalid_plan" });
    if (planId === "enterprise" && req.user.role !== "recruiter" && req.user.role !== "admin") {
      return res.status(403).json({ error: "enterprise_recruiter_only" });
    }
    setPlan(db, req.user.sub, planId);
    res.json({
      ok: true,
      plan_id: planId,
      checkout: { mode: "mock", message: "Stripe-ready stub — no charge in dev" },
    });
  });

  app.post("/api/v1/copilot/hint", auth, async (req, res) => {
    const q = checkQuota(db, req.user.sub, "copilot");
    if (!q.ok) return res.status(402).json({ error: q.error, ...q });
    const body = req.body || {};
    let transcript_excerpt = "";
    if (body.session_id) {
      const row = db.prepare("SELECT transcript_json FROM interview_sessions WHERE id = ? AND user_id = ?").get(
        body.session_id,
        req.user.sub
      );
      if (row) {
        const arr = JSON.parse(row.transcript_json || "[]");
        transcript_excerpt = arr
          .slice(-6)
          .map((l) => l.text)
          .join(" ");
      }
    }
    const hint = await generateCopilotHint({
      phase: body.phase,
      whisper: body.whisper,
      code: body.code,
      question: body.question,
      lp_focus: body.lp_focus,
      transcript_excerpt,
    });
    incrementUsage(db, req.user.sub, "copilot");
    res.json(hint);
  });

  app.get("/api/v1/auth/sso/providers", (_req, res) => {
    res.json({
      providers: [
        { id: "google", label: "Google Workspace", enabled: true },
        { id: "okta", label: "Okta", enabled: !!process.env.SSO_OKTA_MOCK },
        { id: "azure", label: "Microsoft Entra", enabled: !!process.env.SSO_AZURE_MOCK },
      ],
    });
  });

  app.post("/api/v1/auth/sso/login", (req, res) => {
    const { provider, email, name } = req.body || {};
    if (!provider || !email) return res.status(400).json({ error: "missing_fields" });
    const em = String(email).toLowerCase();
    let row = db.prepare("SELECT * FROM users WHERE email = ?").get(em);
    if (!row) {
      const id = nanoid();
      const now = new Date().toISOString();
      const { hashPassword } = ctx;
      db.prepare(
        "INSERT INTO users (id,email,password_hash,name,role,created_at) VALUES (?,?,?,?,?,?)"
      ).run(id, em, hashPassword(nanoid()), name || em.split("@")[0], "candidate", now);
      row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    }
    const user = { id: row.id, email: row.email, name: row.name, role: row.role };
    res.json({
      token: signToken(user, JWT_SECRET),
      user,
      sso: { provider, mode: "mock" },
    });
  });

  app.post("/api/v1/org", auth, requireRole("recruiter", "admin"), (req, res) => {
    const id = nanoid();
    const now = new Date().toISOString();
    const name = req.body?.name || "My hiring team";
    db.prepare("INSERT INTO organizations (id,name,owner_id,sso_provider,created_at) VALUES (?,?,?,?,?)").run(
      id,
      name,
      req.user.sub,
      req.body?.sso_provider || null,
      now
    );
    db.prepare("INSERT INTO org_members (org_id,user_id,role) VALUES (?,?,?)").run(id, req.user.sub, "owner");
    db.prepare("UPDATE users SET org_id = ? WHERE id = ?").run(id, req.user.sub);
    res.json({ org: { id, name } });
  });

  app.get("/api/v1/org/me", auth, requireRole("recruiter", "admin"), (req, res) => {
    const mem = db.prepare("SELECT * FROM org_members WHERE user_id = ?").get(req.user.sub);
    if (!mem) return res.json({ org: null });
    const org = db.prepare("SELECT * FROM organizations WHERE id = ?").get(mem.org_id);
    const rubrics = db.prepare("SELECT * FROM team_rubrics WHERE org_id = ?").all(mem.org_id);
    const ats = db.prepare("SELECT * FROM ats_integrations WHERE org_id = ?").get(mem.org_id);
    res.json({
      org,
      rubrics: rubrics.map((r) => ({ ...r, dimensions: JSON.parse(r.dimensions_json || "[]") })),
      ats: ats || null,
    });
  });

  app.post("/api/v1/org/rubrics", auth, requireRole("recruiter", "admin"), (req, res) => {
    const mem = db.prepare("SELECT org_id FROM org_members WHERE user_id = ?").get(req.user.sub);
    if (!mem) return res.status(400).json({ error: "no_org" });
    const id = nanoid();
    const now = new Date().toISOString();
    const dims = req.body?.dimensions || [
      { key: "problem_solving", weight: 25 },
      { key: "code_quality", weight: 25 },
      { key: "communication", weight: 20 },
      { key: "system_design", weight: 15 },
      { key: "culture_fit", weight: 15 },
    ];
    db.prepare(
      "INSERT INTO team_rubrics (id,org_id,name,dimensions_json,created_at) VALUES (?,?,?,?,?)"
    ).run(id, mem.org_id, req.body?.name || "Default rubric", JSON.stringify(dims), now);
    res.json({ rubric: { id, name: req.body?.name, dimensions: dims } });
  });

  app.post("/api/v1/org/ats", auth, requireRole("recruiter", "admin"), (req, res) => {
    const mem = db.prepare("SELECT org_id FROM org_members WHERE user_id = ?").get(req.user.sub);
    if (!mem) return res.status(400).json({ error: "no_org" });
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO ats_integrations (org_id,provider,webhook_url,config_json,updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT(org_id) DO UPDATE SET provider=excluded.provider, webhook_url=excluded.webhook_url, updated_at=excluded.updated_at`
    ).run(mem.org_id, req.body?.provider || "generic", req.body?.webhook_url || "", JSON.stringify(req.body?.config || {}), now);
    res.json({ ok: true });
  });

  app.get("/api/v1/library/questions", auth, (req, res) => {
    const orgId = req.query.org_id;
    let rows;
    if (orgId) {
      rows = db.prepare("SELECT * FROM question_library WHERE org_id = ? OR org_id IS NULL ORDER BY created_at DESC").all(orgId);
    } else {
      rows = db.prepare("SELECT * FROM question_library WHERE org_id IS NULL ORDER BY created_at DESC").all();
    }
    res.json({
      items: rows.map((r) => ({ ...r, tags: JSON.parse(r.tags_json || "[]") })),
    });
  });

  app.post("/api/v1/library/questions", auth, requireRole("recruiter", "admin"), (req, res) => {
    const mem = db.prepare("SELECT org_id FROM org_members WHERE user_id = ?").get(req.user.sub);
    const id = nanoid();
    const now = new Date().toISOString();
    const { round, difficulty, title, text, tags } = req.body || {};
    if (!round || !title || !text) return res.status(400).json({ error: "missing_fields" });
    db.prepare(
      "INSERT INTO question_library (id,org_id,round,difficulty,title,text,tags_json,created_at) VALUES (?,?,?,?,?,?,?,?)"
    ).run(id, mem?.org_id || null, round, difficulty || "mid", title, text, JSON.stringify(tags || []), now);
    res.json({ id });
  });

  app.get("/api/v1/assessments/templates", auth, (req, res) => {
    const rows = db
      .prepare("SELECT * FROM assessment_templates ORDER BY created_at DESC LIMIT 100")
      .all();
    res.json({
      templates: rows.map((t) => ({
        ...t,
        questions: JSON.parse(t.questions_json || "[]"),
        proctoring: JSON.parse(t.proctoring_json || "{}"),
      })),
    });
  });

  app.post("/api/v1/assessments/templates", auth, requireRole("recruiter", "admin"), (req, res) => {
    const id = nanoid();
    const now = new Date().toISOString();
    const mem = db.prepare("SELECT org_id FROM org_members WHERE user_id = ?").get(req.user.sub);
    db.prepare(
      `INSERT INTO assessment_templates (id,org_id,owner_id,title,duration_min,questions_json,proctoring_json,created_at)
       VALUES (?,?,?,?,?,?,?,?)`
    ).run(
      id,
      mem?.org_id || null,
      req.user.sub,
      req.body?.title || "Technical assessment",
      req.body?.duration_min || 60,
      JSON.stringify(req.body?.questions || []),
      JSON.stringify(
        req.body?.proctoring || { fullscreen: true, tab_switch: true, copy_paste: false, webcam: false }
      ),
      now
    );
    res.json({ template_id: id });
  });

  app.post("/api/v1/assessments/attempts", auth, async (req, res) => {
    const q = checkQuota(db, req.user.sub, "assessment");
    if (!q.ok) return res.status(402).json({ error: q.error, ...q });
    const template = db.prepare("SELECT * FROM assessment_templates WHERE id = ?").get(req.body?.template_id);
    if (!template) return res.status(404).json({ error: "template_not_found" });
    const sessionId = nanoid();
    const attemptId = nanoid();
    const now = new Date().toISOString();
    const questions = JSON.parse(template.questions_json || "[]");
    const proctoring = JSON.parse(template.proctoring_json || "{}");
    db.prepare(
      `INSERT INTO interview_sessions (id,user_id,status,phase,session_mode,config_json,question_bank_json,transcript_json,scores_json,proctoring_json,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      sessionId,
      req.user.sub,
      "ready",
      "coding",
      "assessment",
      JSON.stringify({ assessment_template_id: template.id, duration_min: template.duration_min }),
      JSON.stringify(questions.length ? questions : [{ id: "a1", round: "coding", text: "Solve the assigned problem." }]),
      "[]",
      JSON.stringify({ overall: 0, dimensions: {} }),
      JSON.stringify(proctoring),
      now,
      now
    );
    db.prepare(
      `INSERT INTO assessment_attempts (id,template_id,user_id,session_id,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)`
    ).run(attemptId, template.id, req.user.sub, sessionId, "in_progress", now, now);
    incrementUsage(db, req.user.sub, "assessment");
    res.json({ attempt_id: attemptId, session_id: sessionId, ws_path: `/ws/session/${sessionId}` });
  });

  app.post("/api/v1/assessments/attempts/:id/proctor", auth, (req, res) => {
    const att = db.prepare("SELECT * FROM assessment_attempts WHERE id = ? AND user_id = ?").get(req.params.id, req.user.sub);
    if (!att) return res.status(404).json({ error: "not_found" });
    const events = JSON.parse(att.proctoring_events_json || "[]");
    events.push({ t: new Date().toISOString(), ...(req.body || {}) });
    db.prepare("UPDATE assessment_attempts SET proctoring_events_json = ?, updated_at = ? WHERE id = ?").run(
      JSON.stringify(events),
      new Date().toISOString(),
      att.id
    );
    if (att.session_id) {
      db.prepare("UPDATE interview_sessions SET proctoring_json = ?, updated_at = ? WHERE id = ?").run(
        JSON.stringify({ events, flags: req.body }),
        new Date().toISOString(),
        att.session_id
      );
    }
    res.json({ ok: true, count: events.length });
  });

  app.post("/api/v1/sessions/:id/recording", auth, upload.single("recording"), async (req, res) => {
    const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ? AND user_id = ?").get(req.params.id, req.user.sub);
    if (!row) return res.status(404).json({ error: "not_found" });
    if (!req.file) return res.status(400).json({ error: "no_file" });
    const ext = path.extname(req.file.originalname || "") || ".webm";
    const dest = path.join(UPLOAD_DIR, `rec_${req.params.id}${ext}`);
    await fs.promises.rename(req.file.path, dest);
    db.prepare("UPDATE interview_sessions SET recording_path = ?, updated_at = ? WHERE id = ?").run(
      dest,
      new Date().toISOString(),
      req.params.id
    );
    res.json({ ok: true, path: dest });
  });

  app.get("/api/v1/sessions/:id/recording", auth, (req, res) => {
    const row = db.prepare("SELECT recording_path FROM interview_sessions WHERE id = ?").get(req.params.id);
    if (!row?.recording_path) return res.status(404).json({ error: "no_recording" });
    res.sendFile(path.resolve(row.recording_path));
  });

  app.post("/api/v1/behavioral/video", auth, upload.single("video"), async (req, res) => {
    const sessionId = req.body?.session_id;
    if (!sessionId) return res.status(400).json({ error: "missing_session_id" });
    const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ? AND user_id = ?").get(sessionId, req.user.sub);
    if (!row) return res.status(404).json({ error: "not_found" });
    const u = getUsage(db, req.user.sub);
    if (!u.limits.video_coaching) return res.status(402).json({ error: "pro_plan_required" });
    const dest = path.join(UPLOAD_DIR, `beh_${sessionId}_${Date.now()}.webm`);
    if (req.file) await fs.promises.rename(req.file.path, dest);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO behavioral_coaching (session_id,lp_focus,video_path,plan_json,updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT(session_id) DO UPDATE SET video_path=excluded.video_path, updated_at=excluded.updated_at`
    ).run(sessionId, req.body?.lp_focus || "", req.file ? dest : null, "{}", now);
    res.json({ ok: true, video_path: req.file ? dest : null });
  });

  app.post("/api/v1/behavioral/coach", auth, async (req, res) => {
    const sessionId = req.body?.session_id;
    const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ? AND user_id = ?").get(sessionId, req.user.sub);
    if (!row) return res.status(404).json({ error: "not_found" });
    const debrief = row.debrief_json ? JSON.parse(row.debrief_json) : null;
    const transcript = JSON.parse(row.transcript_json || "[]");
    const plan = buildBehavioralCoachingPlan({
      lp_focus: req.body?.lp_focus,
      debrief,
      transcript_excerpt: transcript
        .slice(-8)
        .map((l) => l.text)
        .join(" "),
    });
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO behavioral_coaching (session_id,lp_focus,plan_json,updated_at) VALUES (?,?,?,?)
       ON CONFLICT(session_id) DO UPDATE SET lp_focus=excluded.lp_focus, plan_json=excluded.plan_json, updated_at=excluded.updated_at`
    ).run(sessionId, plan.lp_focus, JSON.stringify(plan), now);
    res.json({ plan });
  });

  app.get("/api/v1/behavioral/coach/:sessionId", auth, (req, res) => {
    const row = db
      .prepare("SELECT * FROM behavioral_coaching WHERE session_id = ?")
      .get(req.params.sessionId);
    if (!row) return res.status(404).json({ error: "not_found" });
    res.json({ plan: JSON.parse(row.plan_json || "{}"), video_path: row.video_path, lp_focus: row.lp_focus });
  });

  app.get("/api/v1/recruiter/sessions/:id/recording", auth, requireRole("recruiter", "admin"), (req, res) => {
    const link = db
      .prepare(
        `SELECT pc.id FROM pipeline_candidates pc JOIN jobs j ON j.id = pc.job_id WHERE pc.session_id = ? AND j.owner_id = ?`
      )
      .get(req.params.id, req.user.sub);
    if (!link) return res.status(403).json({ error: "forbidden" });
    const row = db.prepare("SELECT recording_path FROM interview_sessions WHERE id = ?").get(req.params.id);
    if (!row?.recording_path) return res.status(404).json({ error: "no_recording" });
    res.sendFile(path.resolve(row.recording_path));
  });
}

export { dispatchAtsWebhook };
