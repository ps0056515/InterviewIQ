import { buildHeuristicDebrief, mergeSessionPayload } from "../apps/api/src/debrief.js";
const base = { scores_json: "{}", transcript_json: "[]", config_json: "{\"rounds\":[\"behavioural\"]}", question_bank_json: "[]" };
const rich = mergeSessionPayload({ ...base, transcript_json: JSON.stringify([{ t: "2026-01-01T00:00:00Z", text: "um led team with metrics" }]), scores_json: JSON.stringify({ overall: 72 }) }, { star: { S: 1, T: 1, A: 1, R: 1 } });
const empty = mergeSessionPayload({ ...base }, {});
const a = buildHeuristicDebrief(rich);
const b = buildHeuristicDebrief(empty);
console.log("rich", a.overall_score, a.speech);
console.log("empty", b.overall_score, a.speech);
console.log("different", a.overall_score !== b.overall_score);