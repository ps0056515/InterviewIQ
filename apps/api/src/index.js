import "./env.js";
import { REPO_ROOT } from "./env.js";
import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import multer from "multer";
import { nanoid } from "nanoid";
import pdfParse from "pdf-parse";
import mammoth from "mammoth";
import { WebSocketServer } from "ws";
import { createServer } from "http";
import { openDb } from "./db.js";
import {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  authMiddleware,
  requireRole,
} from "./auth.js";
import { extractFromText, gapAnalysis } from "./parse.js";
import { generateQuestions, testFetchIntel } from "./questions.js";
import { setIntelCacheDir } from "./intel.js";
import { mergeSessionPayload, finalizeDebrief } from "./debrief.js";
import { mountExtraRoutes, dispatchAtsWebhook } from "./extraRoutes.js";
import { generateCopilotHint } from "./copilot.js";
import { checkQuota, incrementUsage, getUsage } from "./billing.js";
import { buildBehavioralCoachingPlan } from "./behavioral.js";
import { assertProductionEnv, securityHeaders, mountWebDist } from "./production.js";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me-32chars-minimum";
const DB_PATH = process.env.DATABASE_PATH || path.join(REPO_ROOT, "data", "interviewiq.sqlite");
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(REPO_ROOT, "data", "uploads");
const CODE_RUNNER_BASE_URL = (process.env.CODE_RUNNER_BASE_URL || "http://127.0.0.1:8790").replace(/\/$/, "");
const CODE_RUNNER_API_KEY = process.env.CODE_RUNNER_API_KEY || "";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://127.0.0.1:5173,http://localhost:5173";
const CORS_ORIGINS = CORS_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
setIntelCacheDir(path.join(REPO_ROOT, "data", "intel-cache"));

const db = openDb(DB_PATH);
const app = express();
const server = createServer(app);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || CORS_ORIGINS.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "4mb" }));
assertProductionEnv();
app.use(securityHeaders());

const upload = multer({ dest: UPLOAD_DIR, limits: { fileSize: 12 * 1024 * 1024 } });

function rowUser(r) {
  return { id: r.id, email: r.email, name: r.name, role: r.role };
}

async function readTextFromFile(filePath, mimetype, originalname) {
  const lower = (originalname || "").toLowerCase();
  if (mimetype === "application/pdf" || lower.endsWith(".pdf")) {
    const buf = await fs.promises.readFile(filePath);
    const data = await pdfParse(buf);
    return data.text || "";
  }
  if (
    mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lower.endsWith(".docx")
  ) {
    const buf = await fs.promises.readFile(filePath);
    const { value } = await mammoth.extractRawText({ buffer: buf });
    return value || "";
  }
  return fs.promises.readFile(filePath, "utf8");
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "interviewiq-api", env: process.env.NODE_ENV || "development", ts: Date.now() }));

app.post("/api/v1/auth/register", (req, res) => {
  const { email, password, name, role = "candidate" } = req.body || {};
  if (!email || !password || !name) return res.status(400).json({ error: "missing_fields" });
  const r = String(role);
  if (!["candidate", "recruiter"].includes(r)) return res.status(400).json({ error: "invalid_role" });
  const id = nanoid();
  const now = new Date().toISOString();
  try {
    db.prepare(
      "INSERT INTO users (id,email,password_hash,name,role,created_at) VALUES (?,?,?,?,?,?)"
    ).run(id, String(email).toLowerCase(), hashPassword(password), name, r, now);
  } catch {
    return res.status(409).json({ error: "email_in_use" });
  }
  const user = { id, email: String(email).toLowerCase(), name, role: r };
  res.json({ token: signToken(user, JWT_SECRET), user });
});

app.post("/api/v1/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(String(email || "").toLowerCase());
  if (!row || !verifyPassword(password || "", row.password_hash)) {
    return res.status(401).json({ error: "invalid_credentials" });
  }
  const user = rowUser(row);
  res.json({ token: signToken(user, JWT_SECRET), user });
});

const auth = authMiddleware(JWT_SECRET);

mountExtraRoutes(app, { db, auth, requireRole, upload, UPLOAD_DIR, JWT_SECRET, hashPassword });

app.get("/api/v1/me", auth, (req, res) => {
  const row = db.prepare("SELECT id,email,name,role,org_id FROM users WHERE id = ?").get(req.user.sub);
  const u = getUsage(db, req.user.sub);
  res.json({ user: row, billing: { plan_id: u.plan.id, usage: u.usage, limits: u.limits } });
});

app.post("/api/v1/parse/jd", auth, upload.single("file"), async (req, res) => {
  try {
    let text = req.body?.text || "";
    if (req.file) {
      text = await readTextFromFile(req.file.path, req.file.mimetype, req.file.originalname);
    }
    const ex = extractFromText(text);
    res.json({
      parsed_jd: {
        role: ex.role,
        level: req.body?.level || "mid",
        skills: ex.skills,
        responsibilities: ex.responsibilities,
        raw_preview: text.slice(0, 2000),
      },
    });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

app.post("/api/v1/parse/resume", auth, upload.single("file"), async (req, res) => {
  try {
    let text = "";
    if (req.file) {
      text = await readTextFromFile(req.file.path, req.file.mimetype, req.file.originalname);
    } else if (req.body?.text) {
      text = String(req.body.text);
    }
    const ex = extractFromText(text);
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 4);
    const experiences = lines.slice(0, 5);
    res.json({
      parsed_resume: {
        name: req.body?.name || "Candidate",
        skills: ex.skills,
        years: req.body?.years || 0,
        experiences,
        raw_preview: text.slice(0, 2000),
      },
    });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

app.post("/api/v1/questions/generate", auth, async (req, res) => {
  try {
    const result = await generateQuestions(req.body || {});
    res.json(result);
  } catch (e) {
    console.error("[questions/generate]", e);
    res.status(500).json({ error: "generation_failed", detail: String(e?.message || e) });
  }
});

app.post("/api/v1/scraper/fetch", auth, async (req, res) => {
  try {
    const { client_config, parsed_jd } = req.body || {};
    const out = await testFetchIntel(client_config || {}, parsed_jd || {});
    res.json(out);
  } catch (e) {
    console.error("[scraper/fetch]", e);
    res.status(500).json({ error: "scraper_failed", detail: String(e?.message || e) });
  }
});

app.post("/api/v1/sessions", auth, (req, res) => {
  const sq = checkQuota(db, req.user.sub, "session");
  if (!sq.ok) return res.status(402).json({ error: sq.error, ...sq });
  const id = nanoid();
  const now = new Date().toISOString();
  const config = req.body?.config || {};
  const questions = req.body?.question_bank || [];
  db.prepare(
    `INSERT INTO interview_sessions (id,user_id,job_id,status,phase,config_json,question_bank_json,transcript_json,scores_json,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    req.user.sub,
    req.body?.job_id || null,
    "ready",
    "intro",
    JSON.stringify(config),
    JSON.stringify(questions),
    "[]",
    JSON.stringify({ overall: 0, dimensions: {} }),
    now,
    now
  );
  incrementUsage(db, req.user.sub, "session");
  res.json({ session_id: id, ws_path: `/ws/session/${id}` });
});

app.get("/api/v1/sessions", auth, (req, res) => {
  const rows = db
    .prepare(
      "SELECT id,status,phase,created_at,updated_at FROM interview_sessions WHERE user_id = ? ORDER BY datetime(created_at) DESC LIMIT 100"
    )
    .all(req.user.sub);
  res.json({ sessions: rows });
});

app.get("/api/v1/sessions/:id", auth, (req, res) => {
  const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(req.params.id);
  if (!row || row.user_id !== req.user.sub) return res.status(404).json({ error: "not_found" });
  res.json({
    session: {
      id: row.id,
      status: row.status,
      phase: row.phase,
      config: JSON.parse(row.config_json || "{}"),
      question_bank: JSON.parse(row.question_bank_json || "[]"),
      transcript: JSON.parse(row.transcript_json || "[]"),
      scores: JSON.parse(row.scores_json || "{}"),
      debrief: row.debrief_json ? JSON.parse(row.debrief_json) : null,
      updated_at: row.updated_at,
    },
  });
});

app.post("/api/v1/code/execute", auth, async (req, res) => {
  const headers = { "Content-Type": "application/json" };
  if (CODE_RUNNER_API_KEY) headers.Authorization = `Bearer ${CODE_RUNNER_API_KEY}`;
  try {
    const r = await fetch(`${CODE_RUNNER_BASE_URL}/v1/execute`, {
      method: "POST",
      headers,
      body: JSON.stringify(req.body || {}),
    });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: "runner_unreachable", detail: String(e.message || e) });
  }
});

app.get("/api/v1/code/languages", auth, async (_req, res) => {
  const headers = {};
  if (CODE_RUNNER_API_KEY) headers.Authorization = `Bearer ${CODE_RUNNER_API_KEY}`;
  try {
    const r = await fetch(`${CODE_RUNNER_BASE_URL}/v1/languages`, { headers });
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (e) {
    res.status(502).json({ error: "runner_unreachable", detail: String(e.message || e) });
  }
});

app.post("/api/v1/sessions/:id/complete", auth, async (req, res) => {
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
    );

  const cand = db
    .prepare("SELECT * FROM pipeline_candidates WHERE session_id = ? ORDER BY updated_at DESC LIMIT 1")
    .get(row.id);
  if (cand) {
    db.prepare("UPDATE pipeline_candidates SET ai_score = ?, stage = ?, updated_at = ? WHERE id = ?").run(
      debrief.overall_score,
      "ai_screen",
      now,
      cand.id
    );
  }

    try {
      await dispatchAtsWebhook(db, row.id, debrief);
    } catch (atsErr) {
      console.error("[ats]", atsErr.message || atsErr);
    }
    const sub = db.prepare("SELECT plan_id FROM subscriptions WHERE user_id = ?").get(req.user.sub);
    const planId = sub?.plan_id || "free";
    if (planId === "pro" || planId === "enterprise") {
      const cfg = JSON.parse(merged.config_json || "{}");
      const planJson = buildBehavioralCoachingPlan({
        lp_focus: cfg.lp_focus,
        debrief,
        transcript_excerpt: JSON.parse(merged.transcript_json || "[]")
          .slice(-8)
          .map((l) => l.text)
          .join(" "),
      });
      db.prepare(
        `INSERT INTO behavioral_coaching (session_id,lp_focus,plan_json,updated_at) VALUES (?,?,?,?)
         ON CONFLICT(session_id) DO UPDATE SET plan_json=excluded.plan_json, updated_at=excluded.updated_at`
      ).run(row.id, cfg.lp_focus || "", JSON.stringify(planJson), now);
    }

    res.json({ debrief });
  } catch (e) {
    console.error("[sessions/complete]", e);
    res.status(500).json({ error: "debrief_failed", detail: String(e.message || e) });
  }
});

app.get("/api/v1/sessions/:id/report", auth, (req, res) => {
  const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(req.params.id);
  if (!row || row.user_id !== req.user.sub) return res.status(404).json({ error: "not_found" });
  if (!row.debrief_json) return res.status(400).json({ error: "not_completed" });
  res.json(JSON.parse(row.debrief_json));
});

app.get("/api/v1/recruiter/sessions/:id/report", auth, requireRole("recruiter", "admin"), (req, res) => {
  const sessionId = req.params.id;
  const link = db
    .prepare(
      `SELECT pc.id as pcid, j.owner_id FROM pipeline_candidates pc JOIN jobs j ON j.id = pc.job_id WHERE pc.session_id = ?`
    )
    .get(sessionId);
  if (!link || link.owner_id !== req.user.sub) return res.status(403).json({ error: "forbidden" });
  const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(sessionId);
  if (!row?.debrief_json) return res.status(400).json({ error: "not_completed" });
  res.json(JSON.parse(row.debrief_json));
});

app.get("/api/v1/recruiter/candidates/:id", auth, requireRole("recruiter", "admin"), (req, res) => {
  const row = db.prepare("SELECT * FROM pipeline_candidates WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "not_found" });
  const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(row.job_id);
  if (!job || job.owner_id !== req.user.sub) return res.status(403).json({ error: "forbidden" });
  res.json({ candidate: { ...row, skills: JSON.parse(row.skills_json || "[]") } });
});

app.get("/api/v1/recruiter/pipeline", auth, requireRole("recruiter", "admin"), (req, res) => {
  const jobId = req.query.job_id;
  let rows;
  if (jobId) {
    const job = db.prepare("SELECT * FROM jobs WHERE id = ? AND owner_id = ?").get(jobId, req.user.sub);
    if (!job) return res.status(403).json({ error: "forbidden" });
    rows = db.prepare("SELECT * FROM pipeline_candidates WHERE job_id = ? ORDER BY updated_at DESC").all(jobId);
  } else {
    rows = db
      .prepare(
        `SELECT pc.* FROM pipeline_candidates pc
         INNER JOIN jobs j ON j.id = pc.job_id
         WHERE j.owner_id = ?
         ORDER BY pc.updated_at DESC LIMIT 200`
      )
      .all(req.user.sub);
  }
  res.json({
    items: rows.map((r) => ({
      ...r,
      skills: JSON.parse(r.skills_json || "[]"),
    })),
  });
});

app.post("/api/v1/recruiter/jobs", auth, requireRole("recruiter", "admin"), (req, res) => {
  const id = nanoid();
  const now = new Date().toISOString();
  const title = req.body?.title || "New role";
  const company = req.body?.company || "";
  const weights = req.body?.weights || {};
  db.prepare(
    "INSERT INTO jobs (id,owner_id,title,company,weights_json,created_at) VALUES (?,?,?,?,?,?)"
  ).run(id, req.user.sub, title, company, JSON.stringify(weights), now);
  res.json({ job: { id, title, company, created_at: now } });
});

app.get("/api/v1/recruiter/jobs", auth, requireRole("recruiter", "admin"), (req, res) => {
  const rows = db
    .prepare("SELECT id,title,company,created_at FROM jobs WHERE owner_id = ? ORDER BY created_at DESC")
    .all(req.user.sub);
  res.json({ jobs: rows });
});

app.post("/api/v1/recruiter/pipeline", auth, requireRole("recruiter", "admin"), (req, res) => {
  const id = nanoid();
  const now = new Date().toISOString();
  const { job_id, name, email, skills = [], session_id } = req.body || {};
  if (!job_id || !name) return res.status(400).json({ error: "missing_fields" });
  db.prepare(
    `INSERT INTO pipeline_candidates (id,job_id,candidate_user_id,name,email,stage,ai_score,skills_json,session_id,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    job_id,
    null,
    name,
    email || "",
    "applied",
    null,
    JSON.stringify(skills),
    session_id || null,
    now,
    now
  );
  res.json({ candidate: { id } });
});

app.delete("/api/v1/users/:id/data", auth, requireRole("admin"), (req, res) => {
  res.json({ ok: true, note: "admin-only stub: wire full erasure in production" });
});

/** --- WebSocket live session --- */
const wss = new WebSocketServer({ noServer: true });
const rooms = new Map();

function loadSessionRow(sessionId) {
  return db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(sessionId);
}

server.on("upgrade", (request, socket, head) => {
  const url = new URL(request.url || "", `http://${request.headers.host}`);
  const m = url.pathname.match(/^\/ws\/session\/([^/]+)$/);
  if (!m) {
    socket.destroy();
    return;
  }
  const sessionId = m[1];
  const token = url.searchParams.get("token");
  let user;
  try {
    user = verifyToken(token || "", JWT_SECRET);
  } catch {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    socket.destroy();
    return;
  }
  const row = loadSessionRow(sessionId);
  if (!row || row.user_id !== user.sub) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(request, socket, head, (ws) => {
    if (!rooms.has(sessionId)) rooms.set(sessionId, new Set());
    rooms.get(sessionId).add(ws);
    ws.send(JSON.stringify({ type: "hello", phase: row.phase, session_id: sessionId }));

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      const peers = rooms.get(sessionId);
      if (!peers) return;
      const live = loadSessionRow(sessionId);
      if (!live) return;

      if (msg.type === "transcript_chunk") {
        const arr = JSON.parse(live.transcript_json || "[]");
        arr.push({ t: new Date().toISOString(), text: msg.text, speaker: msg.speaker || "candidate" });
        const tj = JSON.stringify(arr);
        db.prepare("UPDATE interview_sessions SET transcript_json = ?, updated_at = ? WHERE id = ?").run(
          tj,
          new Date().toISOString(),
          sessionId
        );
        broadcast(sessionId, { type: "transcript_chunk", ...msg }, ws);
      } else if (msg.type === "phase") {
        db.prepare("UPDATE interview_sessions SET phase = ?, updated_at = ? WHERE id = ?").run(
          msg.phase,
          new Date().toISOString(),
          sessionId
        );
        broadcast(sessionId, { type: "phase", phase: msg.phase });
      } else if (msg.type === "score_tick") {
        const sc = JSON.parse(live.scores_json || "{}");
        sc.overall = Math.min(100, (sc.overall || 65) + (msg.delta || 1));
        sc.dimensions = sc.dimensions || {};
        for (const k of ["clarity", "structure", "depth", "confidence"]) {
          sc.dimensions[k] = Math.min(100, (sc.dimensions[k] || 60) + 1);
        }
        const sj = JSON.stringify(sc);
        db.prepare("UPDATE interview_sessions SET scores_json = ?, updated_at = ? WHERE id = ?").run(
          sj,
          new Date().toISOString(),
          sessionId
        );
        broadcast(sessionId, { type: "scores", scores: sc });
      } else if (msg.type === "copilot_request") {
        (async () => {
          const phase = msg.phase || live.phase || "intro";
          const whisper = msg.whisper !== false;
          const arr = JSON.parse(live.transcript_json || "[]");
          const hint = await generateCopilotHint({
            phase,
            whisper,
            code: msg.code,
            question: msg.question,
            lp_focus: msg.lp_focus,
            transcript_excerpt: arr
              .slice(-6)
              .map((l) => l.text)
              .join(" "),
          });
          ws.send(JSON.stringify({ type: "copilot_hint", text: hint.text, mode: hint.mode }));
        })().catch(() => {
          ws.send(JSON.stringify({ type: "copilot_hint", text: "Hint: structure your answer, then add metrics." }));
        });
      } else if (msg.type === "star_update") {
        broadcast(sessionId, { type: "star", coverage: msg.coverage || {} }, ws);
      }
    });

    ws.on("close", () => {
      const set = rooms.get(sessionId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) rooms.delete(sessionId);
      }
    });
  });
});

function broadcast(sessionId, payload, except) {
  const peers = rooms.get(sessionId);
  if (!peers) return;
  const data = JSON.stringify(payload);
  for (const c of peers) {
    if (c !== except && c.readyState === 1) c.send(data);
  }
}

mountWebDist(app, REPO_ROOT);

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`[api] Port ${PORT} is already in use. Stop the other process or set PORT in .env`);
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, HOST, () => {
  console.log(`[api] http://${HOST}:${PORT}  db=${DB_PATH}  runner=${CODE_RUNNER_BASE_URL}`);
});
