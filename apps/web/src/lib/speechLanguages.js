/** UI language list — server Whisper uses same ids (ISO 639-1 / BCP-47 style). */
export const SPEECH_LANGUAGES = [
  { id: "en", label: "English" },
  { id: "hi", label: "Hindi" },
  { id: "bn", label: "Bengali" },
  { id: "te", label: "Telugu" },
  { id: "mr", label: "Marathi" },
  { id: "ta", label: "Tamil" },
  { id: "gu", label: "Gujarati" },
  { id: "kn", label: "Kannada" },
  { id: "ml", label: "Malayalam" },
  { id: "pa", label: "Punjabi" },
  { id: "or", label: "Odia" },
  { id: "as", label: "Assamese" },
  { id: "ur", label: "Urdu" },
  { id: "sa", label: "Sanskrit" },
  { id: "ne", label: "Nepali" },
  { id: "sd", label: "Sindhi" },
  { id: "kok", label: "Konkani" },
  { id: "mai", label: "Maithili" },
  { id: "doi", label: "Dogri" },
  { id: "mni", label: "Manipuri" },
  { id: "brx", label: "Bodo" },
  { id: "sat", label: "Santali" },
  { id: "ks", label: "Kashmiri" },
];

/** Map legacy browser locale ids to Whisper language hints. */
export function toWhisperLanguage(id) {
  if (!id) return "en";
  const base = id.split("-")[0].toLowerCase();
  if (SPEECH_LANGUAGES.some((l) => l.id === base)) return base;
  return base;
}

/** BCP-47 tag for browser TTS (best-effort). */
export function toBrowserTtsLang(whisperId) {
  const map = {
    en: "en-IN",
    hi: "hi-IN",
    bn: "bn-IN",
    te: "te-IN",
    mr: "mr-IN",
    ta: "ta-IN",
    gu: "gu-IN",
    kn: "kn-IN",
    ml: "ml-IN",
    pa: "pa-IN",
    or: "or-IN",
    as: "as-IN",
    ur: "ur-IN",
  };
  return map[whisperId] || `${whisperId}-IN`;
}
