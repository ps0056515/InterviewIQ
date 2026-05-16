import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../../api.js";
import { LANGUAGE_OPTIONS, getStarter } from "../../lib/codeStarters.js";

export default function IdeCopilot() {
  const [params] = useSearchParams();
  const sessionId = params.get("session") || "";
  const [lang, setLang] = useState("python");
  const [code, setCode] = useState(getStarter("python"));
  const [hint, setHint] = useState("");
  const [whisper, setWhisper] = useState(true);
  const [loading, setLoading] = useState(false);

  async function ask() {
    setLoading(true);
    try {
      const res = await api("/api/v1/copilot/hint", {
        method: "POST",
        body: { phase: "coding", whisper, code, session_id: sessionId || undefined },
      });
      setHint(res.text + (res.mode ? " (" + res.mode + ")" : ""));
    } catch (ex) {
      setHint(ex.data?.error || ex.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[80vh] flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-ink">IDE copilot</h1>
          <p className="text-xs text-slate">LockedIn-style live coding help</p>
        </div>
        <Link className="text-sm text-ocean" to={sessionId ? "/app/session/" + sessionId : "/app/dashboard"}>← Back</Link>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <select className="rounded border px-2 py-1" value={lang} onChange={(e) => { setLang(e.target.value); setCode(getStarter(e.target.value)); }}>
          {LANGUAGE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <label className="flex items-center gap-1"><input type="checkbox" checked={whisper} onChange={(e) => setWhisper(e.target.checked)} /> Whisper</label>
        <button type="button" className="rounded bg-violet px-3 py-1 font-bold text-white" onClick={ask} disabled={loading}>{loading ? "…" : "Copilot hint"}</button>
      </div>
      <textarea className="flex-1 min-h-[50vh] rounded border bg-ink p-3 font-mono text-xs text-white" value={code} onChange={(e) => setCode(e.target.value)} />
      {hint && <p className="rounded border border-violet-light bg-violet-light p-3 text-sm text-violet-deep">{hint}</p>}
    </div>
  );
}
