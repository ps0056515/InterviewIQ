import fs from "fs";
import path from "path";
import Database from "better-sqlite3";

export function openDb(dbPath) {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  initSchema(db);
  migrateSchema(db);
  seedLibrary(db);
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('candidate','recruiter','admin')),
      org_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id),
      org_id TEXT,
      title TEXT NOT NULL,
      company TEXT,
      weights_json TEXT NOT NULL DEFAULT '{}',
      rubric_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pipeline_candidates (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id),
      candidate_user_id TEXT REFERENCES users(id),
      name TEXT NOT NULL,
      email TEXT,
      stage TEXT NOT NULL DEFAULT 'applied',
      ai_score INTEGER,
      skills_json TEXT DEFAULT '[]',
      session_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS interview_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      job_id TEXT REFERENCES jobs(id),
      status TEXT NOT NULL DEFAULT 'draft',
      phase TEXT NOT NULL DEFAULT 'intro',
      session_mode TEXT NOT NULL DEFAULT 'mock',
      config_json TEXT NOT NULL DEFAULT '{}',
      question_bank_json TEXT NOT NULL DEFAULT '[]',
      transcript_json TEXT NOT NULL DEFAULT '[]',
      scores_json TEXT NOT NULL DEFAULT '{}',
      debrief_json TEXT,
      recording_path TEXT,
      proctoring_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploads (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL,
      filename TEXT NOT NULL,
      path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      user_id TEXT PRIMARY KEY REFERENCES users(id),
      plan_id TEXT NOT NULL DEFAULT 'free',
      status TEXT NOT NULL DEFAULT 'active',
      usage_json TEXT NOT NULL DEFAULT '{}',
      period_key TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id),
      sso_provider TEXT,
      sso_config_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS org_members (
      org_id TEXT NOT NULL REFERENCES organizations(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      role TEXT NOT NULL DEFAULT 'member',
      PRIMARY KEY (org_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS team_rubrics (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organizations(id),
      name TEXT NOT NULL,
      dimensions_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ats_integrations (
      org_id TEXT PRIMARY KEY REFERENCES organizations(id),
      provider TEXT NOT NULL DEFAULT 'generic',
      webhook_url TEXT,
      config_json TEXT DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS question_library (
      id TEXT PRIMARY KEY,
      org_id TEXT,
      round TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'mid',
      title TEXT NOT NULL,
      text TEXT NOT NULL,
      tags_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessment_templates (
      id TEXT PRIMARY KEY,
      org_id TEXT,
      owner_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 60,
      questions_json TEXT NOT NULL DEFAULT '[]',
      proctoring_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assessment_attempts (
      id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL REFERENCES assessment_templates(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      session_id TEXT REFERENCES interview_sessions(id),
      status TEXT NOT NULL DEFAULT 'in_progress',
      proctoring_events_json TEXT NOT NULL DEFAULT '[]',
      score INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS behavioral_coaching (
      session_id TEXT PRIMARY KEY REFERENCES interview_sessions(id),
      lp_focus TEXT,
      video_path TEXT,
      plan_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON interview_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_pipeline_job ON pipeline_candidates(job_id);
    CREATE INDEX IF NOT EXISTS idx_library_org ON question_library(org_id);
  `);
}

function migrateSchema(db) {
  const add = (sql) => {
    try {
      db.exec(sql);
    } catch {
      /* column exists */
    }
  };
  add("ALTER TABLE users ADD COLUMN org_id TEXT");
  add("ALTER TABLE jobs ADD COLUMN org_id TEXT");
  add("ALTER TABLE jobs ADD COLUMN rubric_id TEXT");
  add("ALTER TABLE interview_sessions ADD COLUMN session_mode TEXT NOT NULL DEFAULT 'mock'");
  add("ALTER TABLE interview_sessions ADD COLUMN recording_path TEXT");
  add("ALTER TABLE interview_sessions ADD COLUMN proctoring_json TEXT");
}

function seedLibrary(db) {
  const n = db.prepare("SELECT COUNT(*) as c FROM question_library WHERE org_id IS NULL").get().c;
  if (n > 0) return;
  const now = new Date().toISOString();
  const seeds = [
    ["coding", "mid", "Two sum variant", "Given an array, return indices of two numbers that add to target."],
    ["coding", "senior", "LRU cache", "Design and implement an LRU cache with O(1) operations."],
    ["system_design", "senior", "URL shortener", "Design a URL shortener at 10k RPS."],
    ["behavioural", "mid", "Conflict", "Tell me about a time you disagreed with your manager."],
    ["behavioural", "senior", "Failure", "Describe a project that failed and what you learned."],
    ["hr", "entry", "Why us", "Why this company and role?"],
  ];
  const ins = db.prepare(
    "INSERT INTO question_library (id, org_id, round, difficulty, title, text, tags_json, created_at) VALUES (?,?,?,?,?,?,?,?)"
  );
  for (const [round, diff, title, text] of seeds) {
    ins.run(`lib_${round}_${title.replace(/\W/g, "").slice(0, 8)}`, null, round, diff, title, text, "[]", now);
  }
  const at = db.prepare("SELECT COUNT(*) as c FROM assessment_templates").get().c;
  const anyUser = db.prepare("SELECT id FROM users LIMIT 1").get();
  if (at === 0 && anyUser) {
    db.prepare(
      `INSERT INTO assessment_templates (id,org_id,owner_id,title,duration_min,questions_json,proctoring_json,created_at) VALUES (?,?,?,?,?,?,?,?)`
    ).run(
      "tpl_default_coding",
      null,
      anyUser.id,
      "Default coding screen",
      45,
      JSON.stringify([
        { id: "q1", round: "coding", text: "Implement two-sum with O(n) time." },
        { id: "q2", round: "coding", text: "Explain and code a function to reverse a linked list." },
      ]),
      JSON.stringify({ fullscreen: true, tab_switch: true }),
      now
    );
  }
}
