import { useEffect, useState } from "react";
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
    </div>
  );
}
