import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router-dom";
import { api, apiUpload, getToken, wsUrl } from "../../api.js";
import { LANGUAGE_OPTIONS, getStarter } from "../../lib/codeStarters.js";
import { useInterviewVoice } from "../../hooks/useInterviewVoice.js";
import { getLanguageOption } from "../../lib/speechLanguages.js";
import { LP_PRINCIPLES, SD_CHECKLIST_ITEMS } from "../../lib/productSpecContent.js";

export default function LiveSession() {
  const { id } = useParams();
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const assessmentMode = searchParams.get("assessment") === "1";
  const [session, setSession] = useState(null);
  const [phase, setPhase] = useState("intro");
  const [qIndex, setQIndex] = useState(0);
  const [transcript, setTranscript] = useState([]);
  const [scores, setScores] = useState(null);
  const [hint, setHint] = useState("");
  const [star, setStar] = useState({ S: false, T: false, A: false, R: false });
  const [typedAnswer, setTypedAnswer] = useState("");
  const [sdNotes, setSdNotes] = useState("");
  const [code, setCode] = useState(getStarter("python"));
  const [lang, setLang] = useState("python");
  const [runOut, setRunOut] = useState(null);
  const [runnerLangs, setRunnerLangs] = useState(null);
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState("");
  const [codeComplexity, setCodeComplexity] = useState("");
  const [sdChecklist, setSdChecklist] = useState({});
  const [lpFocus, setLpFocus] = useState("");
  const [whisperCopilot, setWhisperCopilot] = useState(true);
  const [overlayMode, setOverlayMode] = useState(false);
  const [proctorEvents, setProctorEvents] = useState([]);
  const [recording, setRecording] = useState(false);
  const [loadingNextQ, setLoadingNextQ] = useState(false);
  const [qGenMeta, setQGenMeta] = useState(null);
  const mediaRef = useRef(null);
  const chunksRef = useRef([]);
  const wsRef = useRef(null);
  const bootstrappedRef = useRef(false);
  const iv = useInterviewVoice();

  const dynamicMode = useMemo(
    () =>
      session?.config?.dynamic_questions !== false &&
      !!(session?.config?.parsed_jd || session?.config?.parsed_resume),
    [session]
  );

  const allQuestions = useMemo(() => session?.question_bank || [], [session]);

  const currentQuestion = allQuestions[qIndex] || null;

  const speakText = useCallback(
    (text) => {
      if (!text?.trim()) return;
      iv.speak(text);
    },
    [iv]
  );

  const speakQuestion = useCallback(() => {
    speakText(currentQuestion?.text);
  }, [currentQuestion, speakText]);

  const fetchNextQuestion = useCallback(
    async (phaseOverride) => {
      setLoadingNextQ(true);
      try {
        const res = await api(`/api/v1/sessions/${id}/questions/next`, {
          method: "POST",
          body: { phase: phaseOverride || phase },
        });
        setSession((s) => ({
          ...s,
          question_bank: [...(s?.question_bank || []), res.question],
        }));
        setQIndex(res.question_index);
        setQGenMeta(res.generation);
        setHint("");
        if (iv.autoRead && res.question?.text) {
          setTimeout(() => speakText(res.question.text), 500);
        }
      } catch (ex) {
        setHint(ex.data?.detail || ex.message || "Could not generate next question");
      } finally {
        setLoadingNextQ(false);
      }
    },
    [id, phase, iv.autoRead, speakText]
  );

  useEffect(() => {
    api(`/api/v1/sessions/${id}`).then((d) => {
      setSession(d.session);
      setPhase(d.session.phase || "intro");
      setTranscript(d.session.transcript || []);
      setScores(d.session.scores || {});
      const bank = d.session.question_bank || [];
      if (bank.length) setQIndex(bank.length - 1);
    });
  }, [id]);

  useEffect(() => {
    if (!session || bootstrappedRef.current) return;
    const dynamic =
      session.config?.dynamic_questions !== false &&
      (session.config?.parsed_jd || session.config?.parsed_resume);
    if (!dynamic) return;
    bootstrappedRef.current = true;
    if ((session.question_bank || []).length === 0) {
      fetchNextQuestion(session.phase || "intro");
    }
  }, [session, fetchNextQuestion]);

  useEffect(() => {
    api("/api/v1/code/languages")
      .then((d) => setRunnerLangs(d.languages || null))
      .catch(() => setRunnerLangs(null));
  }, []);

  useEffect(() => {
    if (!assessmentMode) return;
    const onVis = () => {
      if (document.hidden) setProctorEvents((e) => [...e, "tab_switch"]);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [assessmentMode]);

  async function llmHint() {
    try {
      const res = await api("/api/v1/copilot/hint", {
        method: "POST",
        body: { phase, whisper: whisperCopilot, code, session_id: id, question: currentQuestion?.text, lp_focus: lpFocus },
      });
      setHint(res.text + (res.mode ? " (" + res.mode + ")" : ""));
    } catch (ex) {
      setHint(ex.data?.error || ex.message);
    }
  }

  function toggleRecord() {
    if (recording && mediaRef.current) {
      mediaRef.current.stop();
      setRecording(false);
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const fd = new FormData();
        fd.append("recording", blob, "session.webm");
        try { await apiUpload(`/api/v1/sessions/${id}/recording`, fd); } catch {}
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRef.current = rec;
      rec.start();
      setRecording(true);
    }).catch(() => setHint("Allow microphone for session recording."));
  }

  useEffect(() => {
    const token = getToken();
    const ws = new WebSocket(`${wsUrl("")}/ws/session/${id}?token=${encodeURIComponent(token)}`);
    wsRef.current = ws;
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === "hello") setPhase(msg.phase);
      if (msg.type === "transcript_chunk") setTranscript((t) => [...t, { t: new Date().toISOString(), text: msg.text }]);
      if (msg.type === "scores") setScores(msg.scores);
      if (msg.type === "copilot_hint") setHint(msg.text);
      if (msg.type === "phase") setPhase(msg.phase);
      if (msg.type === "star") setStar((s) => ({ ...s, ...msg.coverage }));
    };
    return () => ws.close();
  }, [id]);

  const lastSpokenQRef = useRef(null);
  useEffect(() => {
    if (!iv.autoRead || !currentQuestion?.text) return;
    if (lastSpokenQRef.current === currentQuestion.id + currentQuestion.text) return;
    lastSpokenQRef.current = currentQuestion.id + currentQuestion.text;
    const t = setTimeout(() => speakText(currentQuestion.text), 400);
    return () => clearTimeout(t);
  }, [qIndex, iv.autoRead, currentQuestion?.id, currentQuestion?.text, speakText]);

  function send(msg) {
    if (wsRef.current?.readyState === 1) wsRef.current.send(JSON.stringify(msg));
  }

  function pushTranscript(text) {
    if (!text?.trim()) return;
    send({ type: "transcript_chunk", text: text.trim() });
    send({ type: "score_tick", delta: 1 });
  }

  function startMic() {
    iv.startMic((t) => pushTranscript(t));
  }

  function stopMic() {
    iv.stopMic();
  }

  async function runCode() {
    setRunOut(null);
    const test_cases = [{ name: "demo", expected: "3" }];
    const body = { language: lang, code, timeout_ms: 15000, test_cases, correlation_id: id };
    try {
      const res = await api("/api/v1/code/execute", { method: "POST", body });
      setRunOut(res);
    } catch (e) {
      setRunOut({ error: e.message, detail: e.data });
    }
  }

  async function complete() {
    setCompleteError("");
    setCompleting(true);
    stopMic();
    iv.cancelSpeak();
    try {
      const res = await api(`/api/v1/sessions/${id}/complete`, {
        method: "POST",
        body: {
          transcript,
          scores,
          sd_notes: sdNotes,
          code_submission: { language: lang, code },
          code_run_result: runOut || undefined,
          code_complexity: codeComplexity,
          sd_checklist: sdChecklist,
          lp_focus: lpFocus,
          star,
        },
      });
      nav(`/app/debrief/${id}`, { state: { debrief: res.debrief } });
    } catch (ex) {
      if (ex.status === 500 || ex.status === 502) {
        setCompleteError("API is not running. Run npm run dev in the project folder, then try again.");
      } else {
        setCompleteError(ex.data?.detail || ex.message || "Could not finish session");
      }
    } finally {
      setCompleting(false);
    }
  }

  function mergeLangOptions() {
    const map = new Map((runnerLangs || []).map((l) => [l.id, l]));
    return LANGUAGE_OPTIONS.map((o) => ({
      ...o,
      available: map.has(o.id) ? map.get(o.id).available : true,
    }));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-ink">{assessmentMode ? "Proctored assessment" : overlayMode ? "Live overlay" : "Live interview"}</h1>
          <p className="text-xs text-mist">
            Phase: {phase} · Q {allQuestions.length ? qIndex + 1 : 0}/{allQuestions.length}
            {dynamicMode ? " · AI questions" : ""}
            {qGenMeta?.mode ? ` · gen: ${qGenMeta.mode}` : ""}
            {assessmentMode && proctorEvents.length ? " · flags: " + proctorEvents.length : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="rounded border border-border bg-white px-3 py-1 text-sm" to={"/app/ide?session=" + id}>IDE</Link>
          <button type="button" className="rounded border border-border bg-white px-3 py-1 text-sm" onClick={() => setOverlayMode((o) => !o)}>{overlayMode ? "Full" : "Overlay"}</button>
          <button type="button" className={"rounded px-3 py-1 text-sm " + (recording ? "bg-coral text-white" : "border border-border bg-white")} onClick={toggleRecord}>{recording ? "Stop rec" : "Record"}</button>
          <Link className="rounded border border-border bg-white px-3 py-1 text-sm" to="/app/dashboard">
            Exit
          </Link>
          <button
            type="button"
            className="rounded bg-emerald px-3 py-1 text-sm font-bold text-white disabled:opacity-60"
            onClick={complete}
            disabled={completing}
          >
            {completing ? "Generating debrief…" : "End and debrief"}
          </button>
        </div>
      </div>

      {completeError && (
        <p className="rounded border border-coral bg-coral-light px-3 py-2 text-sm text-coral-deep">{completeError}</p>
      )}

      <div className="flex flex-wrap gap-2 text-xs font-bold">
        {["intro", "coding", "system_design", "behavioural", "hr", "debrief"].map((p) => (
          <button
            key={p}
            type="button"
            className={`rounded px-2 py-1 capitalize ${phase === p ? "bg-ocean text-white" : "bg-white border border-border text-charcoal"}`}
            onClick={() => {
              setPhase(p);
              send({ type: "phase", phase: p });
            }}
          >
            {p.replace("_", " ")}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <section className="rounded-lg border border-border bg-white p-4 space-y-3">
            <h2 className="text-sm font-bold text-ocean">Voice interview</h2>
            <p className="text-xs text-slate">
              One language for STT and TTS. Whisper ({iv.speechConfig?.stt_provider || "off"}) transcribes every ~6s while recording.
              TTS uses browser voice ({getLanguageOption(iv.langId).tts}). Chrome/Edge recommended.
            </p>
            {!iv.whisperOk && (
              <p className="text-xs text-coral">Whisper STT is off — pip install -r scripts/requirements-whisper.txt, then restart npm run dev.</p>
            )}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="font-bold text-ink">Interview language</label>
              <select
                className="rounded border border-border px-2 py-1 min-w-[12rem]"
                value={iv.langId}
                onChange={(e) => iv.setLangId(e.target.value)}
                disabled={iv.listening}
              >
                {iv.languages.map((l) => (
                  <option key={l.id} value={l.id}>{l.label}</option>
                ))}
              </select>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={iv.autoRead} onChange={(e) => iv.setAutoRead(e.target.checked)} />
                Auto-read questions
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={`rounded px-3 py-2 text-xs font-bold text-white ${iv.listening ? "bg-coral" : "bg-emerald"}`}
                onClick={() => (iv.listening ? stopMic() : startMic())}
                disabled={!iv.whisperOk || iv.speaking}
              >
                {iv.listening ? "Stop and transcribe" : "Record answer"}
              </button>
              <button
                type="button"
                className="rounded bg-ocean px-3 py-2 text-xs font-bold text-white"
                onClick={speakQuestion}
                disabled={!iv.ttsOk || !currentQuestion?.text || iv.listening}
              >
                {iv.speaking ? "Speaking…" : "Read question"}
              </button>
              <button type="button" className="rounded border border-border px-3 py-2 text-xs" onClick={() => iv.cancelSpeak()}>
                Stop speech
              </button>
            </div>
            {iv.error && <p className="text-xs text-coral">{iv.error}</p>}
            {iv.processing && <p className="rounded bg-stone p-2 text-xs text-charcoal">Transcribing your answer…</p>}
            {iv.listening && !iv.processing && (
              <p className="rounded bg-stone p-2 text-xs text-charcoal">Recording… speak clearly, then stop or wait ~6s.</p>
            )}
            {iv.speaking && <p className="text-xs text-emerald">Reading question aloud…</p>}
          </section>

          <section className="rounded-lg border border-border bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink">Current question</h2>
              <div className="flex gap-2 text-xs">
                <button type="button" className="rounded border border-border px-2 py-1" disabled={qIndex <= 0} onClick={() => setQIndex((i) => Math.max(0, i - 1))}>
                  Prev
                </button>
                <button
                  type="button"
                  className="rounded border border-border px-2 py-1"
                  disabled={qIndex >= allQuestions.length - 1}
                  onClick={() => setQIndex((i) => Math.min(allQuestions.length - 1, i + 1))}
                >
                  Review next
                </button>
                {dynamicMode && (
                  <button
                    type="button"
                    className="rounded bg-emerald px-2 py-1 font-bold text-white disabled:opacity-60"
                    disabled={loadingNextQ}
                    onClick={() => fetchNextQuestion()}
                  >
                    {loadingNextQ ? "Generating…" : "Ask next (AI)"}
                  </button>
                )}
              </div>
            </div>
            {dynamicMode && session?.config?.company && (
              <p className="text-[10px] text-slate">
                Personalized for {session.config.company} ({session.config.level}) from your JD, resume
                {session.config.gap_map?.missing?.length ? ` · gaps: ${session.config.gap_map.missing.slice(0, 3).join(", ")}` : ""}.
              </p>
            )}
            {currentQuestion ? (
              <div>
                <p className="text-[10px] font-bold uppercase text-mist">
                  {currentQuestion.round}
                  {currentQuestion.source ? ` · ${currentQuestion.source}` : ""}
                  {currentQuestion.dynamic ? " · live" : ""}
                </p>
                <p className="text-sm text-charcoal">{currentQuestion.text}</p>
              </div>
            ) : loadingNextQ ? (
              <p className="text-sm text-mist">Generating your first interview question…</p>
            ) : (
              <p className="text-sm text-mist">
                {dynamicMode ? "Click “Ask next (AI)” to generate a voice question from your JD and resume." : "No questions in this session bank."}
              </p>
            )}
            <textarea
              className="w-full rounded border border-border p-2 text-sm"
              rows={3}
              placeholder="Optional: type an answer, then Send typed"
              value={typedAnswer}
              onChange={(e) => setTypedAnswer(e.target.value)}
            />
            <button
              type="button"
              className="rounded bg-ocean px-3 py-1 text-xs font-bold text-white"
              onClick={() => {
                pushTranscript(typedAnswer);
                setTypedAnswer("");
              }}
            >
              Send typed
            </button>
            <div className="flex flex-wrap gap-2 text-xs">
              {["S", "T", "A", "R"].map((k) => (
                <label key={k} className="flex items-center gap-1 rounded border border-border px-2 py-1">
                  <input
                    type="checkbox"
                    checked={!!star[k]}
                    onChange={(e) => {
                      const next = { ...star, [k]: e.target.checked };
                      setStar(next);
                      send({ type: "star_update", coverage: next });
                    }}
                  />
                  {k}
                </label>
              ))}
            </div>
            {phase === "behavioural" && (
              <div className="rounded border border-emerald-light bg-emerald-light p-2 text-xs">
                <p className="font-bold text-emerald">Leadership principles (LP map)</p>
                <select className="mt-1 w-full rounded border border-border px-2 py-1" value={lpFocus} onChange={(e) => setLpFocus(e.target.value)}>
                  <option value="">Pick principle to emphasize</option>
                  {LP_PRINCIPLES.map((p) => (
                    <option key={p.id} value={p.id}>{p.label} → STAR {p.star}</option>
                  ))}
                </select>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-ocean bg-white p-4 space-y-2">
            <h2 className="text-sm font-bold text-ocean">Coding workspace</h2>
            <p className="text-xs text-slate">
              Runner executes on your desktop host (see CODE_RUNNER_BASE_URL). Languages need matching compilers installed (gcc, go, rustc, javac, dotnet, etc.).
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-bold text-ink">Language</label>
              <select
                className="rounded border border-border px-2 py-1 text-xs"
                value={lang}
                onChange={(e) => {
                  const l = e.target.value;
                  setLang(l);
                  setCode(getStarter(l));
                }}
              >
                {mergeLangOptions().map((o) => (
                  <option key={o.id} value={o.id} disabled={o.available === false}>
                    {o.label}
                    {o.available === false ? " (install toolchain)" : ""}
                  </option>
                ))}
              </select>
              <button type="button" className="rounded bg-ocean px-3 py-1 text-xs font-bold text-white" onClick={runCode}>
                Compile / run tests
              </button>
              <label className="text-xs font-bold text-ink">Complexity</label>
              <input
                className="w-28 rounded border border-border px-2 py-1 text-xs"
                placeholder="O(n)"
                value={codeComplexity}
                onChange={(e) => setCodeComplexity(e.target.value)}
              />
            </div>
            <textarea
              className="h-64 w-full rounded border border-border bg-ink p-2 font-mono text-xs text-white"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            {runOut && <pre className="max-h-48 overflow-auto rounded bg-stone p-2 text-xs">{JSON.stringify(runOut, null, 2)}</pre>}
          </section>

          <section className="rounded-lg border border-violet bg-violet-light p-4 space-y-2">
            <h2 className="text-sm font-bold text-violet-deep">System design notes</h2>
            <p className="text-xs text-violet-deep">Whiteboard canvas can plug in here; for now capture structure as text.</p>
            <textarea className="w-full rounded border border-violet-dark bg-white p-2 text-sm" rows={5} value={sdNotes} onChange={(e) => setSdNotes(e.target.value)} />
            <div className="grid gap-1 sm:grid-cols-2">
              {SD_CHECKLIST_ITEMS.map((item) => (
                <label key={item} className="flex items-center gap-2 text-xs text-violet-deep">
                  <input
                    type="checkbox"
                    checked={!!sdChecklist[item]}
                    onChange={(e) => setSdChecklist((c) => ({ ...c, [item]: e.target.checked }))}
                  />
                  {item}
                </label>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg border border-violet bg-violet-light p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-violet-deep">AI copilot</h3>
              <button type="button" className="text-[10px] font-bold text-ocean" onClick={() => send({ type: "copilot_request", whisper: whisperCopilot, phase, code })}>WS</button>
              <button type="button" className="text-[10px] font-bold text-violet-deep" onClick={llmHint}>LLM</button>
            </div>
            <label className="mt-2 flex items-center gap-2 text-[10px] text-violet-deep">
              <input type="checkbox" checked={whisperCopilot} onChange={(e) => setWhisperCopilot(e.target.checked)} />
              Whisper mode (subtle nudges only — not full answers)
            </label>
            <p className="mt-1 rounded bg-white/60 px-2 py-1 text-[10px] text-violet-deep">
              Copilot stays off-camera: short hints aligned to the current phase.
            </p>
            <p className="mt-2 text-xs text-violet-deep">{hint || "Ask for a hint anytime."}</p>
          </div>
          <div className="rounded-lg border border-border bg-white p-3 text-xs">
            <p className="font-bold text-ink">Live scores</p>
            <pre className="mt-2 overflow-auto text-mist">{JSON.stringify(scores, null, 2)}</pre>
          </div>
          <div className="rounded-lg border border-border bg-white p-3 text-xs">
            <p className="font-bold text-ink">Transcript</p>
            <ul className="mt-2 max-h-64 space-y-1 overflow-auto text-mist">
              {transcript.map((l, i) => (
                <li key={i}>{l.text}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
