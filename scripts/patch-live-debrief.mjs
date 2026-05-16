import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function fixUtf16(filePath) {
  let b = fs.readFileSync(filePath);
  if (!b.includes(0)) return b.toString("utf8");
  const o = Buffer.allocUnsafe(b.length);
  for (let i = 0; i < b.length; i += 2) {
    o[i] = b[i + 1] || 0;
    o[i + 1] = b[i] || 0;
  }
  return o.toString("utf16le");
}

// LiveSession
const livePath = path.join(root, "apps/web/src/pages/candidate/LiveSession.jsx");
let live = fixUtf16(livePath);

if (!live.includes("completing")) {
  live = live.replace(
    "const [autoTts, setAutoTts] = useState(true);\n  const wsRef = useRef(null);",
    "const [autoTts, setAutoTts] = useState(true);\n  const [completing, setCompleting] = useState(false);\n  const [completeError, setCompleteError] = useState(\"\");\n  const wsRef = useRef(null);"
  );
}

if (!live.includes("async function complete() {\n    setCompleteError")) {
  live = live.replace(
    `async function complete() {
    await api(\`/api/v1/sessions/\${id}/complete\`, { method: "POST", body: {} });
    nav(\`/app/debrief/\${id}\`);
  }`,
    `async function complete() {
    setCompleteError("");
    setCompleting(true);
    voice.stopListening();
    voice.cancelSpeak();
    try {
      const res = await api(\`/api/v1/sessions/\${id}/complete\`, {
        method: "POST",
        body: {
          transcript,
          scores,
          sd_notes: sdNotes,
          code_submission: { language: lang, code },
          star,
        },
      });
      nav(\`/app/debrief/\${id}\`, { state: { debrief: res.debrief } });
    } catch (ex) {
      if (ex.status === 500 || ex.status === 502) {
        setCompleteError("API is not running. Run npm run dev in the project folder, then try again.");
      } else {
        setCompleteError(ex.data?.detail || ex.message || "Could not finish session");
      }
    } finally {
      setCompleting(false);
    }
  }`
  );
}

live = live.replace(
  `<button type="button" className="rounded bg-emerald px-3 py-1 text-sm font-bold text-white" onClick={complete}>
            End and debrief
          </button>`,
  `<button
            type="button"
            className="rounded bg-emerald px-3 py-1 text-sm font-bold text-white disabled:opacity-60"
            onClick={complete}
            disabled={completing}
          >
            {completing ? "Generating debrief…" : "End and debrief"}
          </button>`
);

if (!live.includes("completeError &&")) {
  live = live.replace(
    `        </motion.div>
      </motion.div>

      <div className="flex flex-wrap gap-2 text-xs font-bold">`,
    `        </motion.div>
      </motion.div>
      {completeError && (
        <p className="rounded border border-coral bg-coral-light px-3 py-2 text-sm text-coral-deep">{completeError}</p>
      )}

      <div className="flex flex-wrap gap-2 text-xs font-bold">`
  );
}
if (!live.includes("completeError &&")) {
  live = live.replace(
    `        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs font-bold">`,
    `        </div>
      </div>
      {completeError && (
        <p className="rounded border border-coral bg-coral-light px-3 py-2 text-sm text-coral-deep">{completeError}</p>
      )}

      <motion.div className="flex flex-wrap gap-2 text-xs font-bold">`.replace(
      "<motion.div",
      "<motion.div"
    )
  );
}
if (!live.includes("completeError &&")) {
  live = live.replace(
    `        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs font-bold">`,
    `        </div>
      </div>
      {completeError && (
        <p className="rounded border border-coral bg-coral-light px-3 py-2 text-sm text-coral-deep">{completeError}</p>
      )}

      <div className="flex flex-wrap gap-2 text-xs font-bold">`
  );
}

fs.writeFileSync(livePath, live, "utf8");

// Debrief page
const debriefPath = path.join(root, "apps/web/src/pages/candidate/Debrief.jsx");
let debrief = fixUtf16(debriefPath);

if (!debrief.includes("useLocation")) {
  debrief = debrief.replace(
    'import { Link, useParams } from "react-router-dom";',
    'import { Link, useParams, useLocation } from "react-router-dom";'
  );
}

if (!debrief.includes("location.state")) {
  debrief = debrief.replace(
    `export default function Debrief() {
  const { id } = useParams();
  const [data, setData] = useState(null);

  useEffect(() => {
    api(\`/api/v1/sessions/\${id}/report\`)
      .then(setData)
      .catch(() => setData(null));
  }, [id]);

  if (!data)
    return (
      <div className="rounded border border-amber bg-amber-light p-4 text-sm text-amber-dark">
        No debrief yet. Complete the session from the live screen first.`,
    `export default function Debrief() {
  const { id } = useParams();
  const location = useLocation();
  const [data, setData] = useState(location.state?.debrief || null);
  const [loading, setLoading] = useState(!location.state?.debrief);
  const [error, setError] = useState("");

  useEffect(() => {
    if (location.state?.debrief) {
      setData(location.state.debrief);
      setLoading(false);
      return;
    }
    setLoading(true);
    api(\`/api/v1/sessions/\${id}/report\`)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((ex) => {
        setData(null);
        setError(ex.data?.error === "not_completed" ? "Session not finished yet. Click End and debrief on the live screen." : ex.message || "Could not load debrief");
      })
      .finally(() => setLoading(false));
  }, [id, location.state?.debrief]);

  if (loading) return <p className="text-sm text-slate">Loading debrief…</p>;

  if (!data)
    return (
      <div className="rounded border border-amber bg-amber-light p-4 text-sm text-amber-dark">
        {error || "No debrief yet. Complete the session from the live screen first."}`
  );
}

if (!debrief.includes("transcript_summary")) {
  debrief = debrief.replace(
    `      <div className="rounded-lg border border-border bg-white p-4">
        <h2 className="text-sm font-bold text-ocean">7-day action plan</h2>`,
    `      {(data.transcript_summary?.length > 0) && (
        <div className="rounded-lg border border-border bg-white p-4">
          <h2 className="text-sm font-bold text-ocean">Session transcript (excerpt)</h2>
          <ul className="mt-2 max-h-48 space-y-1 overflow-auto text-sm text-charcoal">
            {data.transcript_summary.map((line, i) => (
              <li key={i}>{line.text || line}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="rounded-lg border border-border bg-white p-4">
        <h2 className="text-sm font-bold text-ocean">7-day action plan</h2>`
  );
}

fs.writeFileSync(debriefPath, debrief, "utf8");

// API complete merge
const apiPath = path.join(root, "apps/api/src/index.js");
let api = fixUtf16(apiPath);

if (!api.includes("mergeSessionPayload")) {
  api = api.replace(
    `function finalizeDebrief(sessionRow) {
  const scores = JSON.parse(sessionRow.scores_json || "{}");
  const transcript = JSON.parse(sessionRow.transcript_json || "[]");`,
    `function mergeSessionPayload(row, body) {
  const transcript = JSON.parse(row.transcript_json || "[]");
  const scores = JSON.parse(row.scores_json || "{}");
  if (Array.isArray(body?.transcript) && body.transcript.length) {
    const merged = [...transcript];
    for (const line of body.transcript) {
      if (line?.text) merged.push(typeof line === "string" ? { t: new Date().toISOString(), text: line } : line);
    }
    row.transcript_json = JSON.stringify(merged);
  }
  if (body?.scores && typeof body.scores === "object") {
    row.scores_json = JSON.stringify({ ...scores, ...body.scores });
  }
  return row;
}

function finalizeDebrief(sessionRow, extras = {}) {
  const scores = JSON.parse(sessionRow.scores_json || "{}");
  const transcript = JSON.parse(sessionRow.transcript_json || "[]");`
  );

  api = api.replace(
    `  const cfg = JSON.parse(sessionRow.config_json || "{}");
  const overall = Math.min(100, Math.max(0, Number(scores.overall) || 72));`,
    `  const cfg = JSON.parse(sessionRow.config_json || "{}");
  const base = Number(scores.overall);
  const overall = Math.min(
    100,
    Math.max(0, base > 0 ? base : Math.min(85, 55 + transcript.length * 3 + (extras.code_submission ? 10 : 0)))
  );`
  );

  api = api.replace(
    `    strengths: ["Structured answers", "Honest tradeoffs"],
    priorities: ["Tighter complexity statements", "More quantified impact"],`,
    `    strengths:
      transcript.length > 0
        ? ["Captured answers in transcript", "Participated across session phases"]
        : ["Session completed", "Review questions and retry with voice or typed answers"],
    priorities:
      transcript.length < 3
        ? ["Use microphone or Send typed for each question", "Run coding tests before ending"]
        : ["Tighter complexity statements", "More quantified impact in behavioural answers"],`
  );

  api = api.replace(
    `    speech: { wpm: 142, fillers: 12, long_silences: 2 },`,
    `    speech: {
      wpm: transcript.length > 5 ? 142 : 120,
      fillers: Math.max(0, 15 - transcript.length),
      long_silences: transcript.length < 2 ? 2 : 0,
    },
    extras: {
      sd_notes: extras.sd_notes || "",
      code_submission: extras.code_submission || null,
      star: extras.star || {},
    },`
  );

  api = api.replace(
    `app.post("/api/v1/sessions/:id/complete", auth, (req, res) => {
  const row = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(req.params.id);
  if (!row || row.user_id !== req.user.sub) return res.status(404).json({ error: "not_found" });
  const debrief = finalizeDebrief(row);`,
    `app.post("/api/v1/sessions/:id/complete", auth, (req, res) => {
  try {
    let row = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(req.params.id);
    if (!row || row.user_id !== req.user.sub) return res.status(404).json({ error: "not_found" });
    row = mergeSessionPayload(row, req.body || {});
    db.prepare("UPDATE interview_sessions SET transcript_json = ?, scores_json = ?, updated_at = ? WHERE id = ?").run(
      row.transcript_json,
      row.scores_json,
      new Date().toISOString(),
      row.id
    );
    const debrief = finalizeDebrief(row, req.body || {});`
  );

  api = api.replace(
    `  res.json({ debrief });
});

app.get("/api/v1/sessions/:id/report"`,
    `  res.json({ debrief });
  } catch (e) {
    console.error("[complete]", e);
    res.status(500).json({ error: "server_error", detail: String(e?.message || e) });
  }
});

app.get("/api/v1/sessions/:id/report"`
  );
}

fs.writeFileSync(apiPath, api, "utf8");
console.log("patched live, debrief, api");
