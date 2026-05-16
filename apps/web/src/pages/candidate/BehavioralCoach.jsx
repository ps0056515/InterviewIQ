import { useEffect, useState } from "react";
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
            <div key={d.day} className="rounded border border-emerald-light bg-emerald-light p-3 text-sm">
              <p className="text-xs font-bold">Day {d.day}</p>
              <p className="font-bold">{d.title}</p>
              <p className="text-xs">{d.detail}</p>
            </div>
          ))}</div>
        </div>
      )}
    </div>
  );
}
