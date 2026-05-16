import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api.js";

export default function Dashboard() {
  const [sessions, setSessions] = useState([]);

  useEffect(() => {
    api("/api/v1/sessions").then((d) => setSessions(d.sessions || []));
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-ink">Candidate dashboard</h1>
          <p className="text-sm text-slate">Sessions and quick actions</p>
        </div>
        <Link className="rounded bg-ocean px-4 py-2 text-sm font-bold text-white hover:bg-ocean-deep" to="/app/setup">
          New interview
        </Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
        <Link to="/app/pricing" className="rounded-lg border border-ocean-light bg-white p-4 hover:border-ocean"><p className="font-bold text-ocean">Plans</p><p className="text-xs text-slate">Final Round freemium · Ophy $9 · Revarta $49</p></Link>
        <Link to="/app/ide" className="rounded-lg border border-violet-light bg-white p-4 hover:border-violet"><p className="font-bold text-violet-deep">IDE copilot</p><p className="text-xs text-slate">LockedIn-style live coding help</p></Link>
        <Link to="/app/assessments" className="rounded-lg border border-coral-light bg-white p-4 hover:border-coral"><p className="font-bold text-coral">Assessments</p><p className="text-xs text-slate">HackerEarth proctored tests</p></Link>
      </div>
      <div className="rounded-lg border border-border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink text-white">
            <tr>
              <th className="px-3 py-2 text-xs font-bold">Session</th>
              <th className="px-3 py-2 text-xs font-bold">Status</th>
              <th className="px-3 py-2 text-xs font-bold">Phase</th>
              <th className="px-3 py-2 text-xs font-bold">Updated</th>
              <th className="px-3 py-2 text-xs font-bold"> </th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id} className="border-t border-border">
                <td className="px-3 py-2 font-mono text-xs">{s.id}</td>
                <td className="px-3 py-2">{s.status}</td>
                <td className="px-3 py-2 capitalize">{s.phase}</td>
                <td className="px-3 py-2 text-xs text-mist">{s.updated_at}</td>
                <td className="px-3 py-2 text-xs">
                  <Link className="text-ocean" to={`/app/session/${s.id}`}>
                    Open
                  </Link>{" "}
                  ·{" "}
                  <Link className="text-ocean" to={`/app/debrief/${s.id}`}>
                    Debrief
                  </Link>
                </td>
              </tr>
            ))}
            {sessions.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-mist">
                  No sessions yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
