/**
 * interviewIQ Code Runner — local/LAN HTTP execution (extend with more compilers).
 */
import "dotenv/config";
import express from "express";
import cors from "cors";
import { spawn } from "child_process";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";

const PORT = Number(process.env.RUNNER_PORT || 8790);
const HOST = process.env.RUNNER_HOST || "127.0.0.1";
const API_KEY = process.env.RUNNER_API_KEY || "";

const app = express();
app.use(cors({ origin: true }));
app.use(express.json({ limit: "2mb" }));

function auth(req, res, next) {
  if (!API_KEY) return next();
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : req.headers["x-api-key"];
  if (token !== API_KEY) return res.status(401).json({ error: "unauthorized" });
  next();
}

function hasCmd(cmd) {
  try {
    if (process.platform === "win32") {
      execFileSync("where", [cmd], { stdio: "ignore" });
    } else {
      execFileSync("command", ["-v", cmd], { stdio: "ignore" });
    }
    return true;
  } catch {
    return false;
  }
}

function runProcess(cmd, args, opts, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      ...opts,
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        /* ignore */
      }
    }, timeoutMs);
    child.stdout?.on("data", (d) => (stdout += d.toString()));
    child.stderr?.on("data", (d) => (stderr += d.toString()));
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, signal, stdout, stderr });
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: 1, signal: null, stdout, stderr: stderr + String(err) });
    });
  });
}

async function runInTemp(prefix, writeFiles, run, timeoutMs) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), prefix));
  try {
    await writeFiles(dir);
    return await run(dir);
  } finally {
    fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function runPython(code, timeoutMs) {
  return runInTemp(
    "iq-py-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "user.py"), code, "utf8");
    },
    (dir) =>
      runProcess("python", ["-B", path.join(dir, "user.py")], { cwd: dir, env: { ...process.env, PYTHONUNBUFFERED: "1" } }, timeoutMs),
    timeoutMs
  );
}

async function runJavaScript(code, timeoutMs) {
  return runInTemp(
    "iq-js-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "user.mjs"), code, "utf8");
    },
    (dir) => runProcess(process.execPath, [path.join(dir, "user.mjs")], { cwd: dir }, timeoutMs),
    timeoutMs
  );
}

async function runTypeScript(code, timeoutMs) {
  return runInTemp(
    "iq-ts-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "user.ts"), code, "utf8");
    },
    (dir) =>
      runProcess(
        process.execPath,
        ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", path.join(dir, "user.ts")],
        { cwd: dir },
        timeoutMs
      ),
    timeoutMs
  );
}

async function runGo(code, timeoutMs) {
  return runInTemp(
    "iq-go-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "main.go"), code, "utf8");
    },
    (dir) => runProcess("go", ["run", path.join(dir, "main.go")], { cwd: dir, env: { ...process.env, GOTOOLCHAIN: "local" } }, timeoutMs),
    timeoutMs
  );
}

async function runRust(code, timeoutMs) {
  return runInTemp(
    "iq-rs-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "main.rs"), code, "utf8");
    },
    async (dir) => {
      const bin = process.platform === "win32" ? path.join(dir, "main.exe") : path.join(dir, "main");
      const c1 = await runProcess("rustc", [path.join(dir, "main.rs"), "-o", bin], { cwd: dir }, timeoutMs);
      if (c1.code !== 0) return c1;
      return runProcess(bin, [], { cwd: dir }, timeoutMs);
    },
    timeoutMs
  );
}

async function runC(code, timeoutMs) {
  return runInTemp(
    "iq-c-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "main.c"), code, "utf8");
    },
    async (dir) => {
      const out = process.platform === "win32" ? path.join(dir, "a.exe") : path.join(dir, "a.out");
      const c1 = await runProcess("gcc", [path.join(dir, "main.c"), "-o", out], { cwd: dir }, timeoutMs);
      if (c1.code !== 0) return c1;
      return runProcess(out, [], { cwd: dir }, timeoutMs);
    },
    timeoutMs
  );
}

async function runCpp(code, timeoutMs) {
  return runInTemp(
    "iq-cpp-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "main.cpp"), code, "utf8");
    },
    async (dir) => {
      const out = process.platform === "win32" ? path.join(dir, "a.exe") : path.join(dir, "a.out");
      const c1 = await runProcess("g++", [path.join(dir, "main.cpp"), "-o", out, "-std=c++17"], { cwd: dir }, timeoutMs);
      if (c1.code !== 0) return c1;
      return runProcess(out, [], { cwd: dir }, timeoutMs);
    },
    timeoutMs
  );
}

async function runJava(code, timeoutMs) {
  return runInTemp(
    "iq-java-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "Main.java"), code, "utf8");
    },
    async (dir) => {
      const c1 = await runProcess("javac", [path.join(dir, "Main.java")], { cwd: dir }, timeoutMs);
      if (c1.code !== 0) return c1;
      return runProcess("java", ["-cp", dir, "Main"], { cwd: dir }, timeoutMs);
    },
    timeoutMs
  );
}

async function runPhp(code, timeoutMs) {
  return runInTemp(
    "iq-php-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "main.php"), code, "utf8");
    },
    (dir) => runProcess("php", [path.join(dir, "main.php")], { cwd: dir }, timeoutMs),
    timeoutMs
  );
}

async function runRuby(code, timeoutMs) {
  return runInTemp(
    "iq-rb-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "main.rb"), code, "utf8");
    },
    (dir) => runProcess("ruby", [path.join(dir, "main.rb")], { cwd: dir }, timeoutMs),
    timeoutMs
  );
}

async function runCSharp(code, timeoutMs) {
  const dotnetMs = Math.min(timeoutMs + 25000, 60000);
  return runInTemp(
    "iq-cs-",
    async (dir) => {
      await fs.promises.writeFile(path.join(dir, "Program.cs"), code, "utf8");
      await fs.promises.writeFile(
        path.join(dir, "iq.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable></PropertyGroup></Project>`,
        "utf8"
      );
    },
    (dir) =>
      runProcess(
        "dotnet",
        ["run", "--project", dir],
        { cwd: dir, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1" } },
        dotnetMs
      ),
    dotnetMs
  );
}

const LANG_ALIASES = {
  py: "python",
  js: "javascript",
  node: "javascript",
  ts: "typescript",
  "c++": "cpp",
  cs: "csharp",
};

async function runLanguage(langNorm, code, timeoutMs) {
  switch (langNorm) {
    case "python":
      return runPython(code, timeoutMs);
    case "javascript":
      return runJavaScript(code, timeoutMs);
    case "typescript":
      return runTypeScript(code, timeoutMs);
    case "go":
      return runGo(code, timeoutMs);
    case "rust":
      return runRust(code, timeoutMs);
    case "c":
      return runC(code, timeoutMs);
    case "cpp":
      return runCpp(code, timeoutMs);
    case "java":
      return runJava(code, timeoutMs);
    case "php":
      return runPhp(code, timeoutMs);
    case "ruby":
      return runRuby(code, timeoutMs);
    case "csharp":
      return runCSharp(code, timeoutMs);
    default:
      return null;
  }
}

function languageAvailability() {
  const py = hasCmd("python") || hasCmd("py");
  return [
    { id: "python", label: "Python", available: py },
    { id: "javascript", label: "JavaScript", available: true },
    { id: "typescript", label: "TypeScript", available: true },
    { id: "go", label: "Go", available: hasCmd("go") },
    { id: "rust", label: "Rust", available: hasCmd("rustc") },
    { id: "c", label: "C", available: hasCmd("gcc") },
    { id: "cpp", label: "C++", available: hasCmd("g++") },
    { id: "java", label: "Java", available: hasCmd("javac") && hasCmd("java") },
    { id: "php", label: "PHP", available: hasCmd("php") },
    { id: "ruby", label: "Ruby", available: hasCmd("ruby") },
    { id: "csharp", label: "C# (.NET)", available: hasCmd("dotnet") },
  ];
}

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "interviewiq-code-runner" });
});

app.get("/v1/languages", (_req, res) => {
  res.json({ languages: languageAvailability() });
});

app.post("/v1/execute", auth, async (req, res) => {
  try {
    const { language = "python", code = "", timeout_ms = 5000, test_cases = [] } = req.body || {};

    const timeoutMs = Math.min(Math.max(Number(timeout_ms) || 5000, 500), 60000);
    let lang = String(language).toLowerCase();
    lang = LANG_ALIASES[lang] || lang;

    const results = [];
    const cases = test_cases.length > 0 ? test_cases : [{ name: "run", expected: null }];

    for (let i = 0; i < cases.length; i++) {
      const tc = cases[i] || {};
      const name = tc.name || `case_${i + 1}`;
      const expected = tc.expected != null ? String(tc.expected) : null;
      const contains = Array.isArray(tc.contains) ? tc.contains.map(String) : null;

      const proc = await runLanguage(lang, code, timeoutMs);
      if (!proc) {
        return res.status(400).json({
          error: "unsupported_language",
          language: lang,
          languages: languageAvailability(),
        });
      }

      const timedOut = proc.signal === "SIGKILL";
      const out = (proc.stdout || "").replace(/\r\n/g, "\n").trimEnd();
      const err = (proc.stderr || "").replace(/\r\n/g, "\n").trimEnd();
      let passed = proc.code === 0 && !timedOut;
      if (passed && expected != null) {
        passed = out.trim() === expected.trim();
      }
      if (passed && contains && contains.length) {
        passed = contains.every((c) => out.includes(c));
      }

      results.push({
        name,
        passed,
        stdout: out,
        stderr: timedOut ? `${err}\n[timeout]`.trim() : err,
        runtime_ms: null,
        memory_kb: null,
      });
    }

    const allPass = results.length ? results.every((r) => r.passed) : true;
    res.json({
      correlation_id: req.body?.correlation_id || crypto.randomUUID(),
      results,
      ok: allPass,
      error: null,
    });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`[code-runner] http://${HOST}:${PORT} auth=${API_KEY ? "on" : "off"}`);
});
