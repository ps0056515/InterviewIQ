import { execSync } from "child_process";

const PORTS = [8787, 8790, 5173];

function freePortWin(port) {
  try {
    const out = execSync("netstat -ano | findstr :" + port, { encoding: "utf8" });
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      const m = line.trim().match(/\s+(\d+)\s*$/);
      if (m) pids.add(m[1]);
    }
    for (const pid of pids) {
      if (pid === "0") continue;
      try {
        execSync("taskkill /PID " + pid + " /F", { stdio: "ignore" });
        console.log("[free-ports] Killed PID " + pid + " on port " + port);
      } catch (_) {}
    }
  } catch (_) {}
}

if (process.platform === "win32") {
  for (const port of PORTS) freePortWin(port);
}
console.log("[free-ports] Done");