import { useEffect, useState } from "react";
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
