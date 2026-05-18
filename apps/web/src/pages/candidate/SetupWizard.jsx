import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api.js";
import { INPUT_STATS, FLOW_STEPS, SOURCE_STATS } from "../../lib/productSpecContent.js";

const SOURCES = [
  { id: "reddit", label: "Reddit" },
  { id: "glassdoor", label: "Glassdoor" },
  { id: "leetcode", label: "LeetCode discuss" },
  { id: "tavily", label: "Web search (Tavily)" },
];

function SourceDot({ source }) {
  const map = {
    jd: "bg-ocean",
    resume: "bg-emerald",
    web: "bg-violet",
    gap: "bg-coral",
  };
  return <span className={`inline-block h-2 w-2 rounded-full ${map[source] || "bg-mist"}`} title={source} />;
}

export default function SetupWizard() {
  const nav = useNavigate();
  const [step, setStep] = useState(1);
  const [jdText, setJdText] = useState(
    "Senior Backend Engineer. Python, AWS, Postgres, Kafka. Lead design of APIs."
  );
  const [resumeText, setResumeText] = useState(
    "Jane Doe\nSkills: Python, SQL, Redis\nExperience: Built payments service handling 2k rps."
  );
  const [parsedJd, setParsedJd] = useState(null);
  const [parsedResume, setParsedResume] = useState(null);
  const [gapMap, setGapMap] = useState(null);
  const [company, setCompany] = useState("Contoso");
  const [level, setLevel] = useState("L5");
  const [rounds, setRounds] = useState(["behavioural", "coding"]);
  const [sources, setSources] = useState(["tavily"]);
  const [duration, setDuration] = useState(60);
  const [perRound, setPerRound] = useState({ behavioural: 20, coding: 30 });
  const [qCount, setQCount] = useState({ behavioural: 3, coding: 2 });
  const [difficulty, setDifficulty] = useState("mid");
  const [answerLimit, setAnswerLimit] = useState(5);
  const [bank, setBank] = useState([]);
  const [selected, setSelected] = useState({});
  const [genMeta, setGenMeta] = useState(null);
  const [fetchCounts, setFetchCounts] = useState(null);
  const [fetching, setFetching] = useState(false);

  const plan = useMemo(() => {
    return rounds.map((r) => ({
      round: r,
      minutes: perRound[r] || 15,
      questions: qCount[r] || 2,
      perQ: Math.max(1, Math.floor((perRound[r] || 15) / Math.max(1, qCount[r] || 2))),
    }));
  }, [rounds, perRound, qCount]);

  async function testWebFetch() {
    setFetching(true);
    try {
      const jd = parsedJd || (await api("/api/v1/parse/jd", { method: "POST", body: { text: jdText } })).parsed_jd;
      const out = await api("/api/v1/scraper/fetch", {
        method: "POST",
        body: { client_config: { company, level, rounds, sources }, parsed_jd: jd },
      });
      setFetchCounts(out.counts || {});
      if (out.warning) setGenMeta((m) => ({ ...(m || {}), intel: { ...(m?.intel || {}), warning: out.warning } }));
    } catch (ex) {
      setFetchCounts({ error: ex.message });
    } finally {
      setFetching(false);
    }
  }

  async function runParse() {
    const jd = await api("/api/v1/parse/jd", { method: "POST", body: { text: jdText } });
    const rs = await api("/api/v1/parse/resume", { method: "POST", body: { text: resumeText, name: "You" } });
    setParsedJd(jd.parsed_jd);
    setParsedResume(rs.parsed_resume);
    const g = await api("/api/v1/questions/generate", {
      method: "POST",
      body: {
        parsed_jd: jd.parsed_jd,
        parsed_resume: rs.parsed_resume,
        client_config: { company, level, rounds, sources },
      },
    });
    setGapMap(g.gap_map);
    setBank(g.question_bank);
    setGenMeta({ intel: g.intel, generation: g.generation });
    const sel = {};
    for (const q of g.question_bank) sel[q.id] = true;
    setSelected(sel);
  }

  useEffect(() => {
    if (step !== 3) return;
    if (bank.length || !parsedJd || !parsedResume) return;
    (async () => {
      const g = await api("/api/v1/questions/generate", {
        method: "POST",
        body: {
          parsed_jd: parsedJd,
          parsed_resume: parsedResume,
          client_config: { company, level, rounds, sources },
          gap_map: gapMap,
        },
      });
      setBank(g.question_bank);
      setGenMeta({ intel: g.intel, generation: g.generation });
      const sel = {};
      for (const q of g.question_bank) sel[q.id] = true;
      setSelected(sel);
    })();
  }, [step, bank.length, parsedJd, parsedResume, company, level, rounds, sources, gapMap]);

  async function launch() {
    const chosen = bank.filter((q) => selected[q.id]);
    const cfg = {
      company,
      level,
      rounds,
      sources,
      duration_min: duration,
      per_round: perRound,
      q_count: qCount,
      difficulty,
      answer_limit_min: answerLimit,
      plan,
      dynamic_questions: true,
      parsed_jd: parsedJd,
      parsed_resume: parsedResume,
      gap_map: gapMap,
      intel: genMeta?.intel || null,
      company_expectations: `${company} ${level} interview: role-aligned depth, ownership, communication, and culture fit typical of ${company}.`,
      jd_preview: jdText.slice(0, 4000),
      resume_preview: resumeText.slice(0, 4000),
    };
    const session = await api("/api/v1/sessions", {
      method: "POST",
      body: { config: cfg, question_bank: chosen },
    });
    nav(`/app/session/${session.session_id}`);
  }

  function toggleRound(r) {
    setRounds((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">Interview setup</h1>
        <p className="text-sm text-slate">JD + resume + company context. Live interview questions are generated dynamically by AI and read aloud.</p>
      </div>
      <div className="flex gap-2 text-sm">
        {[1, 2, 3, 4].map((s) => (
          <button
            key={s}
            type="button"
            className={`rounded px-3 py-1 font-bold ${step === s ? "bg-ocean text-white" : "bg-white text-charcoal border border-border"}`}
            onClick={() => setStep(s)}
          >
            Step {s}
          </button>
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {INPUT_STATS.map((s) => (
              <div key={s.label} className="rounded-lg border border-ocean-light bg-white p-4 text-center">
                <p className="text-xs font-bold text-ocean">{s.label}</p>
                <p className="text-sm text-charcoal">{s.value}</p>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-emerald-light bg-emerald-light p-4 text-sm text-emerald">
            <p className="font-bold">E2E flow</p>
            <ol className="mt-2 list-decimal pl-5 space-y-1">
              {FLOW_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        <div className="grid gap-6 rounded-lg border border-border bg-white p-6 md:grid-cols-2">
          <div>
            <h2 className="text-sm font-bold text-ocean">Job description</h2>
            <textarea className="mt-2 h-40 w-full rounded border border-border p-2 text-sm" value={jdText} onChange={(e) => setJdText(e.target.value)} />
            <p className="mt-2 text-xs text-mist">PDF/DOCX upload can be added via multipart; paste works for MVP.</p>
          </div>
          <div>
            <h2 className="text-sm font-bold text-ocean">Resume</h2>
            <textarea className="mt-2 h-40 w-full rounded border border-border p-2 text-sm" value={resumeText} onChange={(e) => setResumeText(e.target.value)} />
          </div>
          <div className="md:col-span-2 grid gap-4 md:grid-cols-3">            <div>
              <label className="text-xs font-bold text-ink">Company</label>
              <input className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" value={company} onChange={(e) => setCompany(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-bold text-ink">Level</label>
              <input className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" value={level} onChange={(e) => setLevel(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-bold text-ink">Rounds</label>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {["intro", "coding", "system_design", "behavioural", "hr"].map((r) => (
                  <label key={r} className="flex items-center gap-1 rounded border border-border px-2 py-1">
                    <input type="checkbox" checked={rounds.includes(r)} onChange={() => toggleRound(r)} />
                    {r}
                  </label>
                ))}
              </div>
            </div>
            <div className="md:col-span-3">
              <label className="text-xs font-bold text-ink">Web sources (toggle)</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {SOURCES.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 rounded border border-border bg-violet-light px-3 py-1 text-xs">
                    <input
                      type="checkbox"
                      checked={sources.includes(s.id)}
                      onChange={() =>
                        setSources((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]))
                      }
                    />
                    {s.label}
                  </label>
                ))}
              </div>
            </div>
            <div className="md:col-span-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="rounded border border-violet-dark bg-violet-light px-3 py-1 text-xs font-bold text-violet-deep"
                disabled={fetching}
                onClick={testWebFetch}
              >
                {fetching ? "Searching..." : "Test-fetch web sources"}
              </button>
              {fetchCounts && (
                <span className="text-xs text-slate">
                  {Object.entries(fetchCounts)
                    .map(([k, v]) => k + ": " + v)
                    .join(" | ")}
                </span>
              )}
            </div>
          </div>
          <div className="md:col-span-2 flex justify-end">
            <button
              type="button"
              className="rounded bg-ocean px-4 py-2 text-sm font-bold text-white hover:bg-ocean-deep"
              onClick={async () => {
                await runParse();
                setStep(2);
              }}
            >
              Continue
            </button>
          </div>
          {parsedJd && gapMap && (
            <div className="md:col-span-2 rounded border border-border bg-stone p-4 text-sm">
              <h3 className="font-bold text-ink">Gap analysis</h3>
              <div className="mt-2 grid gap-2 md:grid-cols-3">                <div>
                  <p className="text-xs font-bold text-emerald">Matched</p>
                  <p className="text-xs text-charcoal">{gapMap.matched.join(", ") || "—"}</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-amber">Partial</p>
                  <p className="text-xs text-charcoal">
                    {gapMap.partial.map((x) => x.need + " ~ " + x.related).join(", ") || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-coral">Gaps</p>
                  <p className="text-xs text-charcoal">{gapMap.missing.join(", ") || "—"}</p>
                </div>
              </div>
            </div>
          )}
        </div>
        </div>
      )}

      {step === 2 && (
        <div className="rounded-lg border border-border bg-white p-6 space-y-4">
          <h2 className="text-sm font-bold text-ocean">Timing</h2>
          <label className="text-xs font-bold text-ink">Total duration: {duration} min</label>
          <input type="range" min={30} max={180} step={15} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="w-full" />
          {rounds.map((r) => (
            <div key={r} className="grid gap-2 md:grid-cols-2">
              <div>                <p className="text-xs font-bold capitalize text-slate">{r} minutes</p>
                <input type="range" min={10} max={90} step={5} value={perRound[r] || 15} onChange={(e) => setPerRound((p) => ({ ...p, [r]: Number(e.target.value) }))} className="w-full" />
              </div>
              <div>
                <p className="text-xs font-bold capitalize text-slate">{r} questions</p>
                <input type="range" min={1} max={8} step={1} value={qCount[r] || 2} onChange={(e) => setQCount((p) => ({ ...p, [r]: Number(e.target.value) }))} className="w-full" />
              </div>
            </div>
          ))}
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-ink">Difficulty</label>
              <select className="mt-1 w-full rounded border border-border px-2 py-1 text-sm" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="entry">Entry</option>
                <option value="mid">Mid</option>
                <option value="senior">Senior</option>
                <option value="staff+">Staff+</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-ink">Answer limit (min)</label>
              <input type="range" min={1} max={10} value={answerLimit} onChange={(e) => setAnswerLimit(Number(e.target.value))} className="mt-2 w-full" />
              <p className="text-xs text-mist">{answerLimit} min / question</p>
            </div>
          </div>
          <div className="rounded border border-ocean-light bg-ocean-light p-4 text-sm text-ocean-deep">
            <p className="font-bold">Live plan</p>
            <ul className="mt-2 space-y-1">
              {plan.map((p) => (
                <li key={p.round}>
                  {p.round}: {p.minutes} min · {p.questions} Q · ~{p.perQ} min/Q
                </li>
              ))}
            </ul>
          </div>
          <div className="flex justify-between">
            <button type="button" className="text-sm text-ocean" onClick={() => setStep(1)}>Back</button>
            <button type="button" className="rounded bg-ocean px-4 py-2 text-sm font-bold text-white" onClick={() => setStep(3)}>Continue</button>
          </div>
        </div>
      )}
      {step === 3 && (
        <div className="rounded-lg border border-border bg-white p-6 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {SOURCE_STATS.map((s) => (
              <div key={s.id} className="rounded border border-border p-2 text-xs">
                <span className={`inline-block h-2 w-2 rounded-full ${s.color}`} />{" "}
                <span className="font-bold text-ink">{s.label}</span>
                <p className="text-mist">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-ocean">Question bank</h2>
            <button
              type="button"
              className="text-xs font-bold text-ocean"
              onClick={async () => {
                const g = await api("/api/v1/questions/generate", {
                  method: "POST",
                  body: {
                    parsed_jd: parsedJd,
                    parsed_resume: parsedResume,
                    client_config: { company, level, rounds, sources },
                    gap_map: gapMap,
                  },
                });
                setBank(g.question_bank);
                setGenMeta({ intel: g.intel, generation: g.generation });
                const sel = {};
                for (const q of g.question_bank) sel[q.id] = true;
                setSelected(sel);
              }}
            >
              Regenerate
            </button>
          </div>
          {genMeta && (
            <p className="text-xs rounded bg-ocean-light text-ocean-deep px-2 py-1">
              {genMeta.generation?.mode === "llm"
                ? "AI + web search: " + (genMeta.intel?.snippet_count || 0) + " snippets (" + genMeta.generation.provider + ")"
                : genMeta.generation?.mode === "template_fallback"
                  ? "Templates (LLM failed)"
                  : "Templates only — add TAVILY_API_KEY and OPENAI_API_KEY to .env"}
              {genMeta.intel?.warning ? " — " + genMeta.intel.warning : ""}
            </p>
          )}
          <p className="text-xs text-mist">Selected: {Object.values(selected).filter(Boolean).length}</p>
          <div className="space-y-2 max-h-[420px] overflow-auto">
            {bank.map((q) => (
              <label key={q.id} className="flex cursor-pointer gap-3 rounded border border-border p-3 hover:bg-stone">
                <input
                  type="checkbox"
                  checked={!!selected[q.id]}
                  onChange={(e) => setSelected((s) => ({ ...s, [q.id]: e.target.checked }))}
                />
                <div className="flex-1 text-sm">
                  <div className="flex items-center gap-2">
                    <SourceDot source={q.source} />
                    <span className="text-xs uppercase text-mist">{q.round}</span>
                    <span className="rounded bg-stone px-2 text-[10px] font-bold uppercase text-charcoal">{q.difficulty}</span>
                  </div>
                  <p className="mt-1 text-charcoal">{q.text}</p>
                </div>
              </label>
            ))}
          </div>          <div className="flex justify-between pt-2">
            <button type="button" className="text-sm text-ocean" onClick={() => setStep(2)}>Back</button>
            <button type="button" className="rounded bg-ocean px-4 py-2 text-sm font-bold text-white" onClick={() => setStep(4)}>Continue</button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="rounded-lg border border-border bg-white p-6 space-y-4">
          <h2 className="text-sm font-bold text-ocean">Review</h2>
          <p className="text-sm text-charcoal">
            {company} · {level} · {duration} min · {Object.values(selected).filter(Boolean).length} questions
          </p>
          <div className="flex justify-between">
            <button type="button" className="text-sm text-ocean" onClick={() => setStep(3)}>Back</button>
            <button type="button" className="rounded bg-emerald px-4 py-2 text-sm font-bold text-white" onClick={launch}>
              Launch live session
            </button>
          </div>
        </div>
      )}
    </div>
  );
}