import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const p = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps", "api", "src", "index.js");
let s = fs.readFileSync(p, "utf8");

if (!s.includes("fileURLToPath")) {
  s = s.replace(
    'import { createServer } from "http";\nimport "dotenv/config";',
    'import { createServer } from "http";\nimport { fileURLToPath } from "url";\nimport "dotenv/config";'
  );
}

if (!s.includes("REPO_ROOT")) {
  s = s.replace(
    `const PORT = Number(process.env.PORT || 8787);
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me-32chars-minimum";
const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "interviewiq.sqlite");
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "uploads");
const CODE_RUNNER_BASE_URL = (process.env.CODE_RUNNER_BASE_URL || "http://127.0.0.1:8790").replace(/\\/$/, "");
const CODE_RUNNER_API_KEY = process.env.CODE_RUNNER_API_KEY || "";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://127.0.0.1:5173";`,
    `const __apiDir = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__apiDir, "../../..");
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me-32chars-minimum";
const DB_PATH = process.env.DATABASE_PATH || path.join(REPO_ROOT, "data", "interviewiq.sqlite");
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(REPO_ROOT, "data", "uploads");
const CODE_RUNNER_BASE_URL = (process.env.CODE_RUNNER_BASE_URL || "http://127.0.0.1:8790").replace(/\\/$/, "");
const CODE_RUNNER_API_KEY = process.env.CODE_RUNNER_API_KEY || "";
const CORS_ORIGINS = (process.env.CORS_ORIGIN || "http://127.0.0.1:5173,http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);`
  );
}

s = s.replace(
  "app.use(cors({ origin: CORS_ORIGIN, credentials: true }));",
  "app.use(cors({ origin: CORS_ORIGINS, credentials: true }));"
);

if (!s.includes("[login]")) {
  s = s.replace(
    `app.post("/api/v1/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(String(email || "").toLowerCase());
  if (!row || !verifyPassword(password || "", row.password_hash)) {
    return res.status(401).json({ error: "invalid_credentials" });
  }
  const user = rowUser(row);
  res.json({ token: signToken(user, JWT_SECRET), user });
});`,
    `app.post("/api/v1/auth/login", (req, res) => {
  try {
    const { email, password } = req.body || {};
    const row = db.prepare("SELECT * FROM users WHERE email = ?").get(String(email || "").toLowerCase());
    if (!row) return res.status(401).json({ error: "invalid_credentials" });
    let ok = false;
    try {
      ok = verifyPassword(password || "", row.password_hash);
    } catch {
      return res.status(401).json({ error: "invalid_credentials" });
    }
    if (!ok) return res.status(401).json({ error: "invalid_credentials" });
    const user = rowUser(row);
    res.json({ token: signToken(user, JWT_SECRET), user });
  } catch (e) {
    console.error("[login]", e);
    res.status(500).json({ error: "server_error", detail: String(e?.message || e) });
  }
});`
  );
}

if (!s.includes("EADDRINUSE")) {
  s = s.replace(
    `server.listen(PORT, () => {
  console.log(\`[api] http://127.0.0.1:\${PORT}  runner=\${CODE_RUNNER_BASE_URL}\`);
});`,
    `server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(\`[api] Port \${PORT} is already in use. Run: npm run free-ports\`);
  } else {
    console.error("[api] Server error:", err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(\`[api] http://\${HOST}:\${PORT}  db=\${DB_PATH}  runner=\${CODE_RUNNER_BASE_URL}\`);
});`
  );
}

fs.writeFileSync(p, s, "utf8");
console.log("patched");