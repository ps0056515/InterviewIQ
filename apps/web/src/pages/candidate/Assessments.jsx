import { useEffect, useState } from "react";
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
    </div>
  );
}
