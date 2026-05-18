/**
 * Single source for interview voice languages (STT + TTS).
 * whisper: ISO code sent to Whisper, or null = auto-detect (best for mixed speech).
 * tts: BCP-47 locale for browser speechSynthesis.
 */
export const INTERVIEW_LANGUAGES = [
  { id: "en", label: "English", whisper: "en", tts: "en-IN" },
  { id: "hi", label: "Hindi", whisper: "hi", tts: "hi-IN" },
  { id: "bn", label: "Bengali", whisper: "bn", tts: "bn-IN" },
  { id: "te", label: "Telugu", whisper: "te", tts: "te-IN" },
  { id: "ta", label: "Tamil", whisper: "ta", tts: "ta-IN" },
  { id: "mr", label: "Marathi", whisper: "mr", tts: "mr-IN" },
  { id: "gu", label: "Gujarati", whisper: "gu", tts: "gu-IN" },
  { id: "kn", label: "Kannada", whisper: "kn", tts: "kn-IN" },
  { id: "ml", label: "Malayalam", whisper: "ml", tts: "ml-IN" },
  { id: "pa", label: "Punjabi", whisper: "pa", tts: "pa-IN" },
  { id: "ur", label: "Urdu", whisper: "ur", tts: "ur-IN" },
  { id: "auto", label: "Auto-detect (Hinglish / mixed)", whisper: null, tts: "en-IN" },
];

export function getLanguageOption(id) {
  return INTERVIEW_LANGUAGES.find((l) => l.id === id) || INTERVIEW_LANGUAGES[0];
}

export function whisperLangFor(id) {
  const opt = getLanguageOption(id);
  return opt.whisper || "";
}

export function ttsLocaleFor(id) {
  return getLanguageOption(id).tts;
}

/** @deprecated use INTERVIEW_LANGUAGES */
export const SPEECH_LANGUAGES = INTERVIEW_LANGUAGES.map(({ id, label }) => ({ id, label }));

export function toWhisperLanguage(id) {
  return whisperLangFor(id) || "en";
}

export function toBrowserTtsLang(id) {
  return ttsLocaleFor(id);
}
