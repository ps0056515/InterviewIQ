const fs = require("fs");
const p = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/api/src/index.js";
let t = fs.readFileSync(p, "utf8");
const old = `    ws.on("close", () => {
      peers.delete(ws);
    });`;
const neu = `    ws.on("close", () => {
      const set = rooms.get(sessionId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) rooms.delete(sessionId);
      }
    });`;
if (!t.includes(old)) { console.error("close block missing"); process.exit(1); }
t = t.replace(old, neu);
fs.writeFileSync(p, t, "utf8");
console.log("ws close fixed");