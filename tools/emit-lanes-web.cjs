const fs = require("fs");
const path = require("path");
const root = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/web/src";

function clean(s) {
  return s.replace(/<\/?motion\.div/g, (m) => m.replace("motion.", ""));
}

function w(rel, content) {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, clean(content), "utf8");
  console.log("wrote", rel, content.length);
}

w(
  "pages/Pricing.jsx",
  `import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";

export default function Pricing() {
  const [plans, setPlans] = useState([]);
  const [billing, setBilling] = useState(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api("/api/v1/billing/plans").then((d) => setPlans(d.plans || []));
    api("/api/v1/me").then((d) => setBilling(d.billing)).catch(() => {});
  }, []);

  async function subscribe(planId) {
    setMsg("");
    try {
      await api("/api/v1/billing/subscribe", { method: "POST", body: { plan_id: planId } });
      const me = await api("/api/v1/me");
      setBilling(me.billing);
      setMsg("Plan updated (mock checkout).");
    } catch (ex) {
      setMsg(ex.data?.error || ex.message);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Plans</h1>
        <p className="text-sm text-slate">Freemium · OphyAI $9 · Revarta $49 · Enterprise</p>
        {billing && (
          <p className="mt-2 text-xs text-ocean font-bold">Current: {billing.plan_id}</p>
        )}
      </div>
      {msg && <p className="rounded border border-amber bg-amber-light px-3 py-2 text-sm">{msg}</p>}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => (
          <div key={p.id} className="rounded-lg border border-border bg-white p-4 flex flex-col">
            <p className="font-bold text-ocean">{p.name}</p>
            <p className="text-2xl font-bold text-ink">{p.price == null ? "Custom" : p.price === 0 ? "Free" : "$" + p.price + "/mo"}</p>
            <p className="text-xs text-slate mt-1">{p.tagline}</p>
            <ul className="mt-3 text-xs text-charcoal space-y-1 flex-1">
              <li>{p.limits.sessions_per_month} sessions/mo</li>
              <li>{p.limits.copilot_per_month} copilot hints</li>
              <li>{p.limits.assessments_per_month} assessments</li>
              {p.limits.video_coaching && <li>Video behavioral coaching</li>}
            </ul>
            <button type="button" className="mt-3 rounded bg-ocean px-3 py-2 text-xs font-bold text-white" onClick={() => subscribe(p.id)} disabled={billing?.plan_id === p.id}>
              {billing?.plan_id === p.id ? "Current" : "Select"}
            </button>
          </div>
        ))}
      </div>
      <Link className="text-sm text-ocean" to="/app/dashboard">← Dashboard</Link>
    </div>
  );
}
`
);

w(
  "pages/candidate/IdeCopilot.jsx",
  `import { useState } from "react";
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
    </motion.div>
  );
}
`
);

w(
  "pages/candidate/BehavioralCoach.jsx",
  `import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, apiUpload } from "../../api.js";
import { LP_PRINCIPLES } from "../../lib/productSpecContent.js";

export default function BehavioralCoach() {
  const { id } = useParams();
  const [lp, setLp] = useState("");
  const [plan, setPlan] = useState(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api("/api/v1/behavioral/coach/" + id).then((d) => setPlan(d.plan)).catch(() => {});
  }, [id]);

  async function generate() {
    const res = await api("/api/v1/behavioral/coach", { method: "POST", body: { session_id: id, lp_focus: lp } });
    setPlan(res.plan);
  }

  async function uploadVideo(file) {
    if (!file) return;
    const fd = new FormData();
    fd.append("video", file);
    fd.append("session_id", id);
    fd.append("lp_focus", lp);
    await apiUpload("/api/v1/behavioral/video", fd);
    setMsg("Video uploaded for coaching review.");
  }

  return (
    <div className="space-y-4">
      <Link className="text-sm text-ocean" to={"/app/debrief/" + id}>← Debrief</Link>
      <h1 className="text-xl font-bold text-ink">Behavioral coaching</h1>
      <p className="text-sm text-slate">Revarta-style 7-day LP plan + video review (Pro plan)</p>
      <select className="rounded border px-2 py-1 text-sm" value={lp} onChange={(e) => setLp(e.target.value)}>
        <option value="">Pick LP</option>
        {LP_PRINCIPLES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <button type="button" className="rounded bg-emerald px-3 py-1 text-sm font-bold text-white" onClick={generate}>Generate plan</button>
      <input type="file" accept="video/*" onChange={(e) => uploadVideo(e.target.files?.[0])} className="text-xs" />
      {msg && <p className="text-xs text-emerald">{msg}</p>}
      {plan && (
        <div className="space-y-3">
          <p className="text-sm font-bold text-ink">{plan.summary}</p>
          <div className="grid gap-2 md:grid-cols-2">{plan.days?.map((d) => (
            <motion.div key={d.day} className="rounded border border-emerald-light bg-emerald-light p-3 text-sm">
              <p className="text-xs font-bold">Day {d.day}</p>
              <p className="font-bold">{d.title}</p>
              <p className="text-xs">{d.detail}</p>
            </motion.div>
          ))}</motion.div>
        </motion.div>
      )}
    </motion.div>
  );
}
`
);

w(
  "pages/candidate/Assessments.jsx",
  `import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../api.js";

export default function Assessments() {
  const nav = useNavigate();
  const [templates, setTemplates] = useState([]);

  useEffect(() => {
    api("/api/v1/assessments/templates").then((d) => setTemplates(d.templates || [])).catch(() => setTemplates([]));
  }, []);

  async function start(templateId) {
    const res = await api("/api/v1/assessments/attempts", { method: "POST", body: { template_id: templateId } });
    nav("/app/session/" + res.session_id + "?assessment=1");
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-ink">Proctored assessments</h1>
      <p className="text-sm text-slate">HackerEarth-style technical tests with tab-switch monitoring</p>
      <div className="space-y-2">
        {templates.map((t) => (
          <div key={t.id} className="rounded border border-border bg-white p-4 flex justify-between items-center">
            <div>
              <p className="font-bold text-ink">{t.title}</p>
              <p className="text-xs text-mist">{t.duration_min} min · proctoring on</p>
            </div>
            <button type="button" className="rounded bg-coral px-3 py-1 text-xs font-bold text-white" onClick={() => start(t.id)}>Start</button>
          </div>
        ))}
        {templates.length === 0 && <p className="text-sm text-mist">No templates yet. Recruiter can create one in Enterprise settings.</p>}
      </div>
      <Link className="text-sm text-ocean" to="/app/dashboard">Dashboard</Link>
    </motion.div>
  );
}
`
);

w(
  "pages/recruiter/OrgSettings.jsx",
  `import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api.js";

export default function OrgSettings() {
  const [org, setOrg] = useState(null);
  const [webhook, setWebhook] = useState("");
  const [provider, setProvider] = useState("greenhouse");
  const [rubricName, setRubricName] = useState("Engineering bar");

  useEffect(() => {
    api("/api/v1/org/me").then((d) => { setOrg(d.org); if (d.ats) { setWebhook(d.ats.webhook_url || ""); setProvider(d.ats.provider || "generic"); } }).catch(() => {});
  }, []);

  async function createOrg() {
    const res = await api("/api/v1/org", { method: "POST", body: { name: "Hiring team" } });
    setOrg(res.org);
  }

  async function saveAts() {
    await api("/api/v1/org/ats", { method: "POST", body: { provider, webhook_url: webhook } });
    alert("ATS webhook saved");
  }

  async function addRubric() {
    await api("/api/v1/org/rubrics", { method: "POST", body: { name: rubricName } });
    const d = await api("/api/v1/org/me");
    setOrg(d.org);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-ink">Enterprise · BrightHire</h1>
      {!org ? (
        <button type="button" className="rounded bg-ocean px-4 py-2 text-sm font-bold text-white" onClick={createOrg}>Create organization</button>
      ) : (
        <p className="text-sm text-emerald">Org: {org.name}</p>
      )}
      <section className="rounded border border-border bg-white p-4 space-y-2">
        <h2 className="text-sm font-bold text-ocean">ATS integration</h2>
        <select className="rounded border px-2 py-1 text-sm" value={provider} onChange={(e) => setProvider(e.target.value)}>
          <option value="greenhouse">Greenhouse</option>
          <option value="lever">Lever</option>
          <option value="generic">Generic webhook</option>
        </select>
        <input className="w-full rounded border px-2 py-1 text-sm" placeholder="Webhook URL" value={webhook} onChange={(e) => setWebhook(e.target.value)} />
        <button type="button" className="rounded bg-violet px-3 py-1 text-xs font-bold text-white" onClick={saveAts}>Save ATS</button>
      </section>
      <section className="rounded border border-border bg-white p-4 space-y-2">
        <h2 className="text-sm font-bold text-ocean">Team rubrics</h2>
        <input className="rounded border px-2 py-1 text-sm" value={rubricName} onChange={(e) => setRubricName(e.target.value)} />
        <button type="button" className="rounded bg-emerald px-3 py-1 text-xs font-bold text-white" onClick={addRubric}>Add rubric</button>
      </section>
      <section className="rounded border border-border bg-white p-4">
        <h2 className="text-sm font-bold text-ocean">SSO (stub)</h2>
        <p className="text-xs text-slate">Configure Okta/Google via env SSO_*_MOCK. Login page supports SSO providers.</p>
      </section>
      <Link className="text-sm text-ocean" to="/recruiter/pipeline">Pipeline</Link>
    </motion.div>
  );
}
`
);

w(
  "pages/recruiter/QuestionLibrary.jsx",
  `import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api.js";

export default function QuestionLibrary() {
  const [items, setItems] = useState([]);
  const [round, setRound] = useState("coding");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");

  function load() {
    api("/api/v1/library/questions").then((d) => setItems(d.items || []));
  }

  useEffect(() => { load(); }, []);

  async function add() {
    await api("/api/v1/library/questions", { method: "POST", body: { round, title, text, difficulty: "mid" } });
    setTitle(""); setText(""); load();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-ink">Question library</h1>
      <p className="text-sm text-slate">HackerEarth-style item bank</p>
      <div className="rounded border bg-white p-4 space-y-2 text-sm">
        <select value={round} onChange={(e) => setRound(e.target.value)} className="rounded border px-2 py-1">
          <option value="coding">coding</option><option value="system_design">system_design</option><option value="behavioural">behavioural</option>
        </select>
        <input className="w-full rounded border px-2 py-1" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="w-full rounded border px-2 py-1" rows={2} placeholder="Question text" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className="rounded bg-ocean px-3 py-1 text-xs font-bold text-white" onClick={add}>Add</button>
      </div>
      <ul className="text-sm space-y-2">{items.map((q) => (
        <li key={q.id} className="rounded border border-border bg-stone p-2"><span className="font-bold">{q.title}</span> · {q.round}<p className="text-xs">{q.text}</p></li>
      ))}</ul>
      <Link to="/recruiter/pipeline" className="text-sm text-ocean">Pipeline</Link>
    </motion.div>
  );
}
`
);

console.log("all lane pages emitted");
