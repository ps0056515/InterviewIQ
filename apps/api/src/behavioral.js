/** Revarta-style behavioral coaching plans. */

export function buildBehavioralCoachingPlan({ lp_focus, debrief, transcript_excerpt }) {
  const lp = lp_focus || "ownership";
  const priorities = debrief?.priorities || ["Add measurable outcomes to stories"];
  const days = [
    { day: 1, title: `LP drill: ${lp}`, detail: "Write one STAR story mapped to this principle (250 words)." },
    { day: 2, title: "Video self-review", detail: "Record 3 min answer; note fillers and pacing." },
    { day: 3, title: priorities[0] || "Depth", detail: "Rewrite weakest answer with metrics and tradeoffs." },
    { day: 4, title: "Peer mock", detail: "15 min behavioural round with a friend or mirror." },
    { day: 5, title: "Curveball practice", detail: "Answer 2 follow-ups without pausing >3s." },
    { day: 6, title: "Company stories", detail: "Prepare 3 stories aligned to target company values." },
    { day: 7, title: "Final polish", detail: "Run full behavioural set under time pressure." },
  ];
  return {
    lp_focus: lp,
    summary: `7-day Revarta-style plan emphasizing ${lp} with video checkpoints.`,
    days,
    tips: [
      "Lead with Situation in one sentence, then Task.",
      "Quantify Impact: %, $, latency, users.",
      transcript_excerpt ? "Review your session transcript for filler words." : "Record answers to catch pacing issues.",
    ],
  };
}
