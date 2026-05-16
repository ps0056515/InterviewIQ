const fs = require("fs");
for (const f of ["intel.js", "llm.js"]) {
  const p = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/api/src/" + f;
  let t = fs.readFileSync(p, "utf8");
  if (!t.includes('import "./env.js"')) {
    t = 'import "./env.js";\n' + t;
    fs.writeFileSync(p, t, "utf8");
  }
  console.log(f, "ok");
}