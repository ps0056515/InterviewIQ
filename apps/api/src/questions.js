import { gapAnalysis } from "./parse.js";
import { fetchCompanyIntel, testFetchIntel, setIntelCacheDir } from "./intel.js";
import { generateQuestionBankWithLlm } from "./llm.js";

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
