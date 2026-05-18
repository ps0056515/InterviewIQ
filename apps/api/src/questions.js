import { fetchCompanyIntel, testFetchIntel, setIntelCacheDir } from "./intel.js";
import { generateQuestionBankWithLlm, generateNextInterviewQuestion } from "./llm.js";
import { gapAnalysis } from "./parse.js";

export { setIntelCacheDir, testFetchIntel, fetchCompanyIntel };

export async function generateQuestions({ parsed_jd, parsed_resume, client_config, gap_map }) {
  const jdSkills = parsed_jd?.skills || [];
  const rsSkills = parsed_resume?.skills || [];
  const gap = gap_map || gapAnalysis(jdSkills, rsSkills);

  const intel = await fetchCompanyIntel(client_config || {}, parsed_jd || {});
  const { question_bank, generation } = await generateQuestionBankWithLlm(
    parsed_jd || {},
    parsed_resume || {},
    gap,
    client_config || {},
    intel
  );

  return {
    question_bank,
    gap_map: gap,
    intel: {
      company: intel.company,
      snippet_count: intel.snippets?.length || 0,
      counts: intel.counts || {},
      from_cache: !!intel.from_cache,
      warning: intel.warning,
    },
    generation,
  };
}

export async function generateNextQuestionForSession({
  config,
  question_bank,
  transcript,
  phase,
}) {
  const parsed_jd = config?.parsed_jd || {};
  const parsed_resume = config?.parsed_resume || {};
  const gap_map =
    config?.gap_map ||
    gapAnalysis(parsed_jd?.skills || [], parsed_resume?.skills || []);
  const client_config = {
    company: config?.company,
    level: config?.level,
    rounds: config?.rounds,
    sources: config?.sources,
    company_expectations: config?.company_expectations,
    difficulty: config?.difficulty,
  };
  const intel = config?.intel || { snippets: [] };
  const transcriptExcerpt = (transcript || [])
    .slice(-8)
    .map((l) => l.text)
    .filter(Boolean)
    .join("\n");

  const { question, generation } = await generateNextInterviewQuestion({
    parsedJd: parsed_jd,
    parsedResume: parsed_resume,
    gapMap: gap_map,
    clientConfig: client_config,
    intel,
    phase: phase || "behavioural",
    askedQuestions: question_bank || [],
    transcriptExcerpt,
  });

  return { question, generation };
}
