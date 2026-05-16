import fs from "fs";
const p = "C:/Users/User/AppData/Local/Temp/interviewiq/apps/web/src/pages/candidate/SetupWizard.jsx";
let s = fs.readFileSync(p, "utf8");

if (!s.includes("genMeta")) {
  s = s.replace(
    "const [selected, setSelected] = useState({});",
    "const [selected, setSelected] = useState({});\n  const [genMeta, setGenMeta] = useState(null);\n  const [fetchCounts, setFetchCounts] = useState(null);\n  const [fetching, setFetching] = useState(false);"
  );
}

if (!s.includes("testWebFetch")) {
  s = s.replace(
    "async function runParse() {",
    `async function testWebFetch() {
    setFetching(true);
    try {
      const jd = parsedJd || (await api("/api/v1/parse/jd", { method: "POST", body: { text: jdText } })).parsed_jd;
      const out = await api("/api/v1/scraper/fetch", {
        method: "POST",
        body: { client_config: { company, level, rounds, sources }, parsed_jd: jd },
      });
      setFetchCounts(out.counts || {});
      if (out.warning) setGenMeta((m) => ({ ...(m || {}), warning: out.warning }));
    } catch (ex) {
      setFetchCounts({ error: ex.message });
    } finally {
      setFetching(false);
    }
  }

  async function runParse() {`
  );
}

if (!s.includes("setGenMeta({ intel")) {
  s = s.replace(
    "setGapMap(g.gap_map);\n    setBank(g.question_bank);",
    "setGapMap(g.gap_map);\n    setBank(g.question_bank);\n    setGenMeta({ intel: g.intel, generation: g.generation });"
  );
}

if (!s.includes("Test-fetch web sources")) {
  s = s.replace(
    `            </motion.div>
          </motion.div>
          <div className="md:col-span-2 flex justify-end">`,
    `            </motion.div>
            <div className="md:col-span-3 flex flex-wrap items-center gap-2">
              <button type="button" className="rounded border border-violet-dark bg-violet-light px-3 py-1 text-xs font-bold text-violet-deep" disabled={fetching} onClick={testWebFetch}>
                {fetching ? "Searching..." : "Test-fetch web sources"}
              </button>
              {fetchCounts && <span className="text-xs text-slate">{Object.entries(fetchCounts).map(([k,v]) => k + ": " + v).join(" | ")}</span>}
            </motion.div>
          </motion.div>
          <div className="md:col-span-2 flex justify-end">`
  );
}

// fix - file uses div not motion - try again
if (!s.includes("Test-fetch web sources")) {
  s = s.replace(
    `            </div>
          </div>
          <div className="md:col-span-2 flex justify-end">`,
    `            </div>
            <div className="md:col-span-3 flex flex-wrap items-center gap-2">
              <button type="button" className="rounded border border-violet-dark bg-violet-light px-3 py-1 text-xs font-bold text-violet-deep" disabled={fetching} onClick={testWebFetch}>
                {fetching ? "Searching..." : "Test-fetch web sources"}
              </button>
              {fetchCounts && <span className="text-xs text-slate">{Object.entries(fetchCounts).map(([k,v]) => k + ": " + v).join(" | ")}</span>}
            </motion.div>
          </motion.div>
          <div className="md:col-span-2 flex justify-end">`
  );
}

if (!s.includes("genMeta?.generation")) {
  s = s.replace(
    '<p className="text-xs text-mist">Selected:',
    `{genMeta && (
            <p className="text-xs rounded bg-ocean-light text-ocean-deep px-2 py-1">
              {genMeta.generation?.mode === "llm"
                ? "AI + web search: " + (genMeta.intel?.snippet_count || 0) + " snippets (" + genMeta.generation.provider + ")"
                : genMeta.generation?.mode === "template_fallback"
                  ? "Templates (LLM failed)"
                  : "Templates only - add TAVILY_API_KEY and OPENAI_API_KEY to .env"}
              {genMeta.intel?.warning ? " - " + genMeta.intel.warning : ""}
            </p>
          )}
          <p className="text-xs text-mist">Selected:`
  );
}

fs.writeFileSync(p, s, "utf8");
console.log("done", s.includes("Test-fetch"), s.includes("genMeta"));