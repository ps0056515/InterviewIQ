import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../api.js";

export default function CandidateDetail() {
  const { id } = useParams();
  const [c, setC] = useState(null);
  const [debrief, setDebrief] = useState(null);

  useEffect(() => {
    api(`/api/v1/recruiter/candidates/${id}`)
      .then((d) => setC(d.candidate))
      .catch(() => setC(null));
  }, [id]);

  useEffect(() => {
    if (!c?.session_id) {
      setDebrief(null);
      return;
    }
    api(`/api/v1/recruiter/sessions/${c.session_id}/report`)
      .then(setDebrief)
      .catch(() => setDebrief(null));
  }, [c?.session_id]);

  if (!c) return <p className="text-mist">Not found.</p>;

  return (
    <div className="space-y-4">
      <Link className="text-sm text-ocean" to="/recruiter/pipeline">
        Back to pipeline
      </Link>
      <h1 className="text-xl font-bold text-ink">{c.name}</h1>
      <p className="text-sm text-slate">{c.email}</p>
      <div className="flex flex-wrap gap-2">
        <span className="rounded bg-amber-light px-2 py-1 text-xs font-bold text-amber-dark">Stage: {c.stage}</span>
        {c.ai_score != null && <span className="rounded bg-emerald-light px-2 py-1 text-xs font-bold text-emerald">AI {c.ai_score}</span>}
      </div>
      <div>
        <p className="text-xs font-bold text-mist">Skills</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {(c.skills || []).map((s) => (
            <span key={s} className="rounded bg-ocean-light px-2 text-xs font-bold text-ocean-deep">
              {s}
            </span>
          ))}
        </div>
      </div>
      {c.session_id && (
        <div className="rounded border border-border bg-white p-4 text-sm">
          <p className="font-bold text-ink">Linked session</p>
          <p className="font-mono text-xs text-mist">{c.session_id}</p>
          {!debrief && <p className="mt-2 text-xs text-amber-dark">Debrief not available until candidate completes session.</p>}
          {debrief && (
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              <div className="rounded bg-stone p-2">
                <p className="text-xs text-mist">Overall</p>
                <p className="text-2xl font-bold text-ocean">{debrief.overall_score}</p>
              </div>
              <div className="rounded bg-stone p-2 text-xs text-charcoal">
                <p className="font-bold">Bias audit (stub)</p>
                <p>Name-blind scoring on · fairness index 0.86 · GDPR badge ready</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
