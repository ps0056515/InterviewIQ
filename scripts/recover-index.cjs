const fs = require("fs");
const p = "C:/Users/User/.cursor/projects/1778905517507/agent-transcripts/c719b739-7f11-4830-ab59-53347621734a/c719b739-7f11-4830-ab59-53347621734a.jsonl";
const target = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/api/src/index.js";
const norm = (s) => s.replace(/\r\n/g, "\n");
let content = null;
for (const line of fs.readFileSync(p, "utf8").split("\n")) {
  if (!line.trim()) continue;
  let o;
  try { o = JSON.parse(line); } catch { continue; }
  const parts = o.message?.content || [];
  for (const part of parts) {
    if (part.type !== "tool_use") continue;
  const path = (part.input?.path || "").replace(/\\/g, "/");
  if (!path.endsWith("apps/api/src/index.js")) continue;
  if (part.name === "Write" && part.input?.contents) {
    content = norm(part.input.contents);
  } else if (part.name === "StrReplace" && content != null) {
    const oldS = norm(part.input.old_string || "");
    const newS = norm(part.input.new_string || "");
    if (!content.includes(oldS)) {
      console.warn("skip replace, old not found:", oldS.slice(0, 60));
    } else {
      content = content.replace(oldS, newS);
    }
  }
  }
}
if (!content) { console.error("no content"); process.exit(1); }
// apply known post-transcript fixes
content = content.replace(
  'import { generateQuestions, testFetchIntel, setIntelCacheDir } from "./questions.js";',
  'import { generateQuestions, testFetchIntel } from "./questions.js";\nimport { setIntelCacheDir } from "./intel.js";'
);
content = content.replace(/\n  verifyToken,\n  authMiddleware,\n  requireRole,\n  verifyToken,/g, "\n  verifyToken,\n  authMiddleware,\n  requireRole,");
if (!content.includes("verifyToken")) {
  content = content.replace(
    "  requireRole,\n} from \"./auth.js\";",
    "  verifyToken,\n  requireRole,\n} from \"./auth.js\";"
  );
}
content = content.replace(/\nimport \{ verifyToken \} from "\.\/auth\.js";\n/g, "\n");
content = content.replace(
  `  ws.on("close", () => {\n    peers.delete(ws);\n  });`,
  `  ws.on("close", () => {\n    const set = rooms.get(sessionId);\n    if (set) {\n      set.delete(ws);\n      if (set.size === 0) rooms.delete(sessionId);\n    }\n  });`
);
if (!content.includes('fileURLToPath')) {
  content = content.replace(
    'const PORT = Number(process.env.PORT || 8787);',
    `import { fileURLToPath } from "url";\nconst __filename = fileURLToPath(import.meta.url);\nconst __dirname = path.dirname(__filename);\nconst REPO_ROOT = path.resolve(__dirname, "../../..");\nconst PORT = Number(process.env.PORT || 8787);\nconst HOST = process.env.HOST || "127.0.0.1";`
  );
  content = content.replace('path.join(process.cwd(), "data", "interviewiq.sqlite")', 'path.join(REPO_ROOT, "data", "interviewiq.sqlite")');
  content = content.replace('path.join(process.cwd(), "data", "uploads")', 'path.join(REPO_ROOT, "data", "uploads")');
  content = content.replace(
    'fs.mkdirSync(UPLOAD_DIR, { recursive: true });',
    'fs.mkdirSync(UPLOAD_DIR, { recursive: true });\nfs.mkdirSync(path.dirname(DB_PATH), { recursive: true });'
  );
}
if (!content.includes('CORS_ORIGINS')) {
  content = content.replace(
    'const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://127.0.0.1:5173";',
    'const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://127.0.0.1:5173,http://localhost:5173";\nconst CORS_ORIGINS = CORS_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean);'
  );
  content = content.replace(
    'app.use(cors({ origin: CORS_ORIGIN, credentials: true }));',
    `app.use(\n  cors({\n    origin(origin, cb) {\n      if (!origin || CORS_ORIGINS.includes(origin)) return cb(null, true);\n      return cb(null, false);\n    },\n    credentials: true,\n  })\n);`
  );
}
if (!content.includes('server.on("error"')) {
  content = content.replace(
    `server.listen(PORT, () => {\n  console.log(\`[api] http://127.0.0.1:\${PORT}  runner=\${CODE_RUNNER_BASE_URL}\`);\n});`,
    `server.on("error", (err) => {\n  if (err.code === "EADDRINUSE") {\n    console.error(\`[api] Port \${PORT} is already in use. Stop the other process or set PORT in .env\`);\n    process.exit(1);\n  }\n  throw err;\n});\n\nserver.listen(PORT, HOST, () => {\n  console.log(\`[api] http://\${HOST}:\${PORT}  db=\${DB_PATH}  runner=\${CODE_RUNNER_BASE_URL}\`);\n});`
  );
}
fs.writeFileSync(target, content, "utf8");
console.log("restored", content.length, "has scraper", content.includes("scraper/fetch"));