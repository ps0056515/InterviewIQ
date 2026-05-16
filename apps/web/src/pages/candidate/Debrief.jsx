import { useEffect, useState } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import { api } from "../../api.js";
import { DEBRIEF_OUTPUTS } from "../../lib/productSpecContent.js";

function StatCard({ label, value, sub, tone = "ocean" }) {
  const border =
    tone === "emerald" ? "border-emerald-light" : tone === "coral" ? "border-coral-light" : "border-ocean-light";
  const text = tone === "emerald" ? "text-emerald" : tone === "coral" ? "text-coral" : "text-ocean";
  return (
    <div className={`rounded-lg border ${border} bg-white p-4 text-center`}>
      <p className="text-xs font-bold text-mist">{label}</p>
      <p className={`text-3xl font-bold ${text}`}>{value}</p>
      {sub && <p className="text-[10px] text-mist">{sub}</p>}
    </div>
  );
}

export default function Debrief() {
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
    api(`/api/v1/sessions/${id}/report`)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((ex) => {
        setData(null);
        setError(
          ex.data?.error === "not_completed"
            ? "Session not finished yet. Click End and debrief on the live screen."
            : ex.message || "Could not load debrief"
        );
      })
      .finally(() => setLoading(false));
  }, [id, location.state?.debrief]);

  function exportJson() {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `interviewiq-debrief-${id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <p className="text-sm text-slate">Loading debrief…</p>;

  if (!data)
    return (
      <div className="rounded border border-amber bg-amber-light p-4 text-sm text-amber-dark">
        {error || "No debrief yet. Complete the session from the live screen first."}
        <div className="mt-2">
          <Link className="text-ocean font-bold" to={`/app/session/${id}`}>
            Go to session
          </Link>
        </div>
      </div>
    );

  const rubricEntries = Object.entries(data.rubric || {}).filter(([, v]) => v != null);
  const speech = data.speech || {};

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-ink">Debrief</h1>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded border border-border bg-white px-3 py-1 text-sm font-bold text-ocean"
            onClick={exportJson}
          >
            Export JSON
          </button>
          <Link className="rounded border border-border bg-white px-3 py-1 text-sm text-ocean" to={`/app/behavioral/${id}`}>
            Behavioral coach
          </Link>
          <Link className="rounded border border-border bg-white px-3 py-1 text-sm text-ocean" to="/app/dashboard">
            Dashboard
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Overall" value={data.overall_score} sub={`Percentile ${data.percentile}`} />
        <StatCard label="Pace" value={`${speech.wpm || "—"} wpm`} sub="Speech analytics" tone="emerald" />
        <StatCard label="Fillers" value={speech.fillers ?? "—"} sub="Detected in transcript" tone="coral" />
        <StatCard label="Silences" value={speech.long_silences ?? "—"} sub="Long pauses" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-white p-4">
          <p className="text-xs font-bold text-emerald">Strengths</p>
          <ul className="mt-1 list-disc pl-4 text-sm text-charcoal">
            {(data.strengths || []).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-border bg-white p-4">
          <p className="text-xs font-bold text-coral">Priorities</p>
          <ul className="mt-1 list-disc pl-4 text-sm text-charcoal">
            {(data.priorities || []).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-white p-4">
        <h2 className="text-sm font-bold text-ocean">Eight debrief outputs</h2>
        <table className="mt-2 w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border text-mist">
              <th className="py-1 pr-2">Output</th>
              <th className="py-1">This session</th>
            </tr>
          </thead>
          <tbody>
            {DEBRIEF_OUTPUTS.map(([name, desc]) => {
              let status = "—";
              if (name.includes("Overall")) status = String(data.overall_score);
              else if (name.includes("Rubric"))
                status = rubricEntries.length ? rubricEntries.map(([k, v]) => `${k}: ${v}`).join(", ") : "—";
              else if (name.includes("Speech")) status = `${speech.wpm} wpm, ${speech.fillers} fillers`;
              else if (name.includes("Strengths")) status = `${(data.strengths || []).length} items`;
              else if (name.includes("Transcript")) status = `${(data.transcript_summary || []).length} lines`;
              else if (name.includes("Model")) status = `${(data.model_answers || []).length} outlines`;
              else if (name.includes("action")) status = `${(data.action_plan || []).length} days`;
              else if (name.includes("Export")) status = "Use Export JSON";
              return (
                <tr key={name} className="border-b border-stone">
                  <td className="py-2 pr-2 font-bold text-ink">{name}</td>
                  <td className="py-2 text-slate">
                    {desc} · <span className="font-bold text-charcoal">{status}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-white p-4">
          <h2 className="text-sm font-bold text-ocean">Rubric</h2>
          <div className="mt-2 grid gap-2 text-sm">
            {rubricEntries.map(([k, v]) => (
              <div key={k} className="flex justify-between rounded bg-stone px-2 py-1">
                <span className="capitalize text-slate">{k.replaceAll("_", " ")}</span>
                <span className="font-bold text-ink">{v}</span>
              </div>
            ))}
          </div>
        </div>
        {(data.transcript_summary?.length > 0) && (
          <div className="rounded-lg border border-border bg-white p-4">
            <h2 className="text-sm font-bold text-ocean">Transcript excerpt</h2>
            <ul className="mt-2 max-h-48 space-y-1 overflow-auto text-sm text-charcoal">
              {data.transcript_summary.map((line, i) => (
                <li key={i}>{line.text || line}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {(data.model_answers?.length > 0) && (
        <div className="rounded-lg border border-border bg-white p-4">
          <h2 className="text-sm font-bold text-ocean">Model answers</h2>
          <div className="mt-2 space-y-3">
            {data.model_answers.map((m, i) => (
              <div key={i} className="rounded border border-ocean-light bg-ocean-light/30 p-3 text-sm">
                <p className="font-bold text-ink">{m.question}</p>
                <p className="mt-1 text-charcoal">{m.outline}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-lg border border-border bg-white p-4">
        <h2 className="text-sm font-bold text-ocean">7-day action plan</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-4">
          {(data.action_plan || []).map((d) => (
            <div key={d.day} className="rounded border border-amber-light bg-amber-light p-3 text-sm">
              <p className="text-xs font-bold text-amber-dark">Day {d.day}</p>
              <p className="font-bold text-ink">{d.title}</p>
              <p className="text-xs text-slate">{d.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
