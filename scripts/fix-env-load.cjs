const fs = require("fs");
const p = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/api/src/index.js";
let t = fs.readFileSync(p, "utf8");
if (!t.startsWith('import "./env.js"')) {
  t = t.replace('import express from "express";', 'import "./env.js";\nimport { REPO_ROOT } from "./env.js";\nimport express from "express";');
  t = t.replace('import "dotenv/config";\n\n', '');
  t = t.replace('import { setIntelCacheDir } from "./intel.js";\n\nimport { fileURLToPath } from "url";\nconst __filename = fileURLToPath(import.meta.url);\nconst __dirname = path.dirname(__filename);\nconst REPO_ROOT = path.resolve(__dirname, "../../..");\n', 'import { setIntelCacheDir } from "./intel.js";\n\n');
}
fs.writeFileSync(p, t, "utf8");
console.log("index ok", t.includes('import "./env.js"'));