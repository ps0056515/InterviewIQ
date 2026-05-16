const fs = require("fs");
const p = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/api/src/index.js";
let text = fs.readFileSync(p, "utf8");
function R(old, neu) {
  if (!text.includes(old)) { console.error("MISSING:", JSON.stringify(old.slice(0, 80))); process.exit(1); }
  text = text.replace(old, neu);
}
R('import { extractFromText, gapAnalysis, buildQuestionBank } from "./parse.js";', `import { fileURLToPath } from "url";
import { extractFromText } from "./parse.js";
import { generateQuestions, testFetchIntel } from "./questions.js";
import { setIntelCacheDir } from "./intel.js";
import { verifyToken } from "./auth.js";`);
R('const PORT = Number(process.env.PORT || 8787);', `const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";`);
R('path.join(process.cwd(), "data", "interviewiq.sqlite")', 'path.join(REPO_ROOT, "data", "interviewiq.sqlite")');
R('path.join(process.cwd(), "data", "uploads")', 'path.join(REPO_ROOT, "data", "uploads")');
R('const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://127.0.0.1:5173";', `const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://127.0.0.1:5173,http://localhost:5173";
const CORS_ORIGINS = CORS_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean);`);
R('fs.mkdirSync(UPLOAD_DIR, { recursive: true });', `fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
setIntelCacheDir(path.join(REPO_ROOT, "data", "intel-cache"));`);
R('app.use(cors({ origin: CORS_ORIGIN, credentials: true }));', `app.use(
  cors({
    origin(origin, cb) {
      if (!origin || CORS_ORIGINS.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  })
);`);
fs.writeFileSync(p, text, "utf8");
console.log("part1 ok");