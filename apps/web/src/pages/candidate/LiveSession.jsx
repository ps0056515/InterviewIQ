import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router-dom";
import { api, apiUpload, getToken, wsUrl } from "../../api.js";
import { LANGUAGE_OPTIONS, getStarter } from "../../lib/codeStarters.js";
import { useWebSpeech } from "../../hooks/useWebSpeech.js";
import { useWhisperSTT } from "../../hooks/useWhisperSTT.js";
import { SPEECH_LANGUAGES, toBrowserTtsLang } from "../../lib/speechLanguages.js";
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
  const [sttLang, setSttLang] = useState("en");
  const [autoTts, setAutoTts] = useState(true);
  const [completing, setCompleting] = useState(false);
  const [completeError, setCompleteError] = useState("");
  const [codeComplexity, setCodeComplexity] = useState("");
  const [sdChecklist, setSdChecklist] = useState({});
  const [lpFocus, setLpFocus] = useState("");
  const [whisperCopilot, setWhisperCopilot] = useState(true);
  const [overlayMode, setOverlayMode] = useState(false);
  const [proctorEvents, setProctorEvents] = useState([]);
  const [recording, setRecording] = useState(false);
  const mediaRef = useRef(null);
  const chunksRef = useRef([]);
  const wsRef = useRef(null);
  const voice = useWebSpeech();
  const whisper = useWhisperSTT();
  const sttActive = whisper.listening || voice.listening;

  const allQuestions = useMemo(() => session?.question_bank || [], [session]);

  const currentQuestion = allQuestions[qIndex] || null;

  const speakQuestion = useCallback(() => {
    if (!currentQuestion?.text) return;
    voice.speak(currentQuestion.text, { lang: toBrowserTtsLang(sttLang) });
  }, [currentQuestion, sttLang, voice]);

  useEffect(() => {
    api(`/api/v1/sessions/${id}`).then((d) => {
      setSession(d.session);
      setPhase(d.session.phase || "intro");
      setTranscript(d.session.transcript || []);
      setScores(d.session.scores || {});
    });
  }, [id]);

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

  useEffect(() => {
    if (!autoTts || !currentQuestion?.text) return;
    const t = setTimeout(() => voice.speak(currentQuestion.text, { lang: toBrowserTtsLang(sttLang) }), 300);
    return () => clearTimeout(t);
  }, [qIndex, autoTts, currentQuestion?.text, sttLang, voice]);

  function send(msg) {
    if (wsRef.current?.readyState === 1) wsRef.current.send(JSON.stringify(msg));
  }

  function pushTranscript(text) {
    if (!text?.trim()) return;
    send({ type: "transcript_chunk", text: text.trim() });
    send({ type: "score_tick", delta: 1 });
  }

  function startMic() {
    if (whisper.whisperAvailable) {
      whisper.startListening({ language: sttLang, onFinal: (t) => pushTranscript(t) });
      return;
    }
    voice.startListening({
      lang: toBrowserTtsLang(sttLang),
      continuous: true,
      interimResults: true,
      onFinal: (t) => pushTranscript(t),
    });
  }

  function stopMic() {
    whisper.stopListening();
    voice.stopListening();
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
    voice.cancelSpeak();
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
          <p className="text-xs text-mist">Phase: {phase} · Q {allQuestions.length ? qIndex + 1 : 0}/{allQuestions.length}{assessmentMode && proctorEvents.length ? " · flags: " + proctorEvents.length : ""}</p>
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
            <h2 className="text-sm font-bold text-ocean">Voice (Whisper STT + TTS)</h2>
            <p className="text-xs text-slate">
              {whisper.whisperAvailable
                ? `Speech-to-text via Whisper (${whisper.config?.stt_provider}). Answers are sent every ~${(whisper.config?.chunk_hint_ms || 4000) / 1000}s while the mic is on.`
                : "Whisper is not configured on the server — using browser speech recognition as fallback. Set OPENAI_API_KEY or install faster-whisper locally."}
            </p>
            {!whisper.whisperAvailable && !voice.recognitionSupported && (
              <p className="text-xs text-coral">No STT available. Configure Whisper on the API or use Chrome/Edge for browser fallback.</p>
            )}
            {!voice.speechSupported && <p className="text-xs text-coral">Speech synthesis is not available in this browser.</p>}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="font-bold text-ink">STT language</label>
              <select className="rounded border border-border px-2 py-1" value={sttLang} onChange={(e) => setSttLang(e.target.value)}>
                {SPEECH_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
              <label className="ml-2 flex items-center gap-1">
                <input type="checkbox" checked={autoTts} onChange={(e) => setAutoTts(e.target.checked)} />
                Auto-read questions (TTS)
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={`rounded px-3 py-2 text-xs font-bold text-white ${sttActive ? "bg-coral" : "bg-emerald"}`}
                onClick={() => (sttActive ? stopMic() : startMic())}
                disabled={!whisper.whisperAvailable && !voice.recognitionSupported}
              >
                {sttActive ? "Stop microphone" : "Start microphone"}
              </button>
              <button type="button" className="rounded bg-ocean px-3 py-2 text-xs font-bold text-white" onClick={speakQuestion} disabled={!voice.speechSupported}>
                Read question aloud
              </button>
              <button type="button" className="rounded border border-border px-3 py-2 text-xs" onClick={() => voice.cancelSpeak()}>
                Stop speech
              </button>
            </div>
            {(whisper.sttError || voice.sttError) && (
              <p className="text-xs text-coral">{whisper.sttError || voice.sttError}</p>
            )}
            {whisper.processing && <p className="rounded bg-stone p-2 text-xs text-charcoal">Transcribing…</p>}
            {!whisper.processing && voice.partial && (
              <p className="rounded bg-stone p-2 text-xs text-charcoal">Listening: {voice.partial}</p>
            )}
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
                  Next
                </button>
              </div>
            </div>
            {currentQuestion ? (
              <div>
                <p className="text-[10px] font-bold uppercase text-mist">{currentQuestion.round}</p>
                <p className="text-sm text-charcoal">{currentQuestion.text}</p>
              </div>
            ) : (
              <p className="text-sm text-mist">No questions in this session bank.</p>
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
