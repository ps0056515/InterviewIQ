import { Link } from "react-router-dom";
import {
  INPUT_STATS,
  FLOW_STEPS,
  PROBLEM_ROWS,
  SOURCE_STATS,
  DEBRIEF_OUTPUTS,
  RECRUITER_FEATURES,
  PERF_STATS,
  ARCH_STACK,
  ARCH_COMPONENTS,
  COLOR_RAMPS,
  ROUND_IDENTITY,
  ROADMAP,
  RISKS,
  SUCCESS_METRICS,
} from "../lib/productSpecContent.js";

function Section({ n, title, children }) {
  return (
    <section id={`s${n}`} className="scroll-mt-6 rounded-lg border border-border bg-white p-5">
      <p className="text-[10px] font-bold uppercase tracking-wide text-mist">Section {n}</p>
      <h2 className="mt-1 text-lg font-bold text-ink">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function ProductSpec() {
  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-ink">interviewIQ product spec</h1>
          <p className="text-sm text-slate">11 sections ï뾽 scannable ï뾽 maps to MVP screens</p>
        </div>
        <Link className="text-sm font-bold text-ocean" to="/app/dashboard">
          ⇯뾽 Back
        </Link>
      </div>

      <nav className="flex flex-wrap gap-2 text-xs">
        {[
          "What is it",
          "Problem",
          "Features",
          "Live",
          "Debrief",
          "Recruiter",
          "Architecture",
          "Colours",
          "Roadmap",
          "Risks",
          "Success",
        ].map((label, i) => (
          <a key={label} href={`#s${i + 1}`} className="rounded border border-border bg-stone px-2 py-1 hover:border-ocean">
            {i + 1}. {label}
          </a>
        ))}
      </nav>

      <Section n={1} title="What is it">
        <div className="grid gap-3 sm:grid-cols-3">
          {INPUT_STATS.map((s) => (
            <div key={s.label} className="rounded border border-ocean-light bg-ocean-light/40 p-3 text-sm">
              <p className="font-bold text-ocean">{s.label}</p>
              <p className="text-charcoal">{s.value}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded border border-emerald-light bg-emerald-light p-3 text-sm text-emerald">
          <p className="font-bold">E2E flow</p>
          <ol className="mt-2 list-decimal pl-5 space-y-1">
            {FLOW_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </Section>

      <Section n={2} title="Problem">
        <table className="w-full text-left text-sm">
          <tbody>
            {PROBLEM_ROWS.map(([who, pain]) => (
              <tr key={who} className="border-b border-stone">
                <td className="py-2 pr-4 font-bold text-ink">{who}</td>
                <td className="py-2 text-charcoal">{pain}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section n={3} title="Key features">
        <p className="text-sm text-slate mb-3">Smart input ï뾽 Planner ï뾽 AI question generation with four sources.</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {SOURCE_STATS.map((s) => (
            <div key={s.id} className="rounded border border-border p-3 text-sm">
              <span className={`inline-block h-2 w-2 rounded-full ${s.color}`} />{" "}
              <span className="font-bold text-ink">{s.label}</span>
              <p className="text-xs text-mist mt-1">{s.desc}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section n={4} title="Live session">
        <ul className="list-disc pl-5 text-sm text-charcoal space-y-1">
          <li>Coding workspace + complexity field + local runner</li>
          <li>System design notes + checklist</li>
          <li>Behavioural STAR + leadership principle map</li>
          <li>Copilot with whisper mode (subtle hints)</li>
        </ul>
      </Section>

      <Section n={5} title="Debrief">
        <table className="w-full text-left text-xs">
          <tbody>
            {DEBRIEF_OUTPUTS.map(([name, desc]) => (
              <tr key={name} className="border-b border-stone">
                <td className="py-2 pr-2 font-bold text-ink">{name}</td>
                <td className="py-2 text-slate">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section n={6} title="Recruiter">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 mb-4">
          {PERF_STATS.map((p) => (
            <div key={p.label} className="rounded border border-violet-light bg-violet-light p-3 text-center">
              <p className="text-2xl font-bold text-violet-deep">{p.value}</p>
              <p className="text-xs font-bold text-ink">{p.label}</p>
              <p className="text-[10px] text-mist">{p.sub}</p>
            </div>
          ))}
        </div>
        <table className="w-full text-left text-xs">
          <tbody>
            {RECRUITER_FEATURES.map(([feat, detail]) => (
              <tr key={feat} className="border-b border-stone">
                <td className="py-2 pr-2 font-bold text-ink">{feat}</td>
                <td className="py-2 text-slate">{detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section n={7} title="Architecture">
        <p className="rounded bg-stone p-3 text-xs font-mono text-charcoal">{ARCH_STACK}</p>
        <table className="mt-3 w-full text-left text-sm">
          <tbody>
            {ARCH_COMPONENTS.map(([name, desc]) => (
              <tr key={name} className="border-b border-stone">
                <td className="py-2 pr-4 font-bold text-ocean">{name}</td>
                <td className="py-2 text-charcoal">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section n={8} title="Colour palette">
        <div className="grid gap-2 sm:grid-cols-2">
          {COLOR_RAMPS.map((c) => (
            <div key={c.name} className="rounded border border-border p-2 text-xs">
              <p className="font-bold text-ink">{c.name}</p>
              <p className="text-mist">{c.tokens}</p>
              <p className="text-charcoal">{c.hex}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate">Round identity: {ROUND_IDENTITY.map(([r, c]) => `${r} (${c})`).join(" ï뾽 ")}</p>
      </Section>

      <Section n={9} title="Roadmap">
        <ul className="text-sm space-y-2">
          {ROADMAP.map(([q, item]) => (
            <li key={q}>
              <span className="font-bold text-ocean">{q}</span> — {item}
            </li>
          ))}
        </ul>
      </Section>

      <Section n={10} title="Risks">
        <ul className="text-sm space-y-2">
          {RISKS.map(([risk, mit]) => (
            <li key={risk}>
              <span className="font-bold text-coral">{risk}</span> — {mit}
            </li>
          ))}
        </ul>
      </Section>

      <Section n={11} title="Success metrics">
        <ul className="text-sm space-y-2">
          {SUCCESS_METRICS.map(([metric, target]) => (
            <li key={metric}>
              <span className="font-bold text-emerald">{metric}</span> — {target}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
