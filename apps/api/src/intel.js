import "./env.js";
/**
 * Company / role web intel via Tavily (optional). Cached 24h on disk.
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";

const TAVILY_API_KEY = process.env.TAVILY_API_KEY || "";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

let cacheDir = null;

export function setIntelCacheDir(dir) {
  cacheDir = dir;
}

function cacheKey(company, role, sources) {
  const raw = `${company}|${role}|${(sources || []).sort().join(",")}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 32);
}

function readCache(key) {
  if (!cacheDir) return null;
  const file = path.join(cacheDir, `${key}.json`);
  try {
    const row = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Date.now() - row.ts > CACHE_TTL_MS) return null;
    return row.data;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  if (!cacheDir) return;
  fs.mkdirSync(cacheDir, { recursive: true });
  const file = path.join(cacheDir, `${key}.json`);
  fs.writeFileSync(file, JSON.stringify({ ts: Date.now(), data }), "utf8");
}

function sourceQuerySuffix(sourceId) {
  const map = {
    reddit: "site:reddit.com",
    glassdoor: "site:glassdoor.com interview",
    leetcode: "leetcode discuss interview",
    tavily: "",
  };
  return map[sourceId] || "";
}

async function tavilySearch(query, maxResults = 5) {
  if (!TAVILY_API_KEY) return [];
  const r = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: TAVILY_API_KEY,
      query,
      search_depth: "basic",
      max_results: maxResults,
      include_answer: true,
    }),
  });
  if (!r.ok) {
    const err = await r.text();
    throw new Error(`tavily_http_${r.status}: ${err.slice(0, 200)}`);
  }
  const data = await r.json();
  const out = [];
  if (data.answer) {
    out.push({
      title: "Summary",
      url: "",
      snippet: String(data.answer).slice(0, 1200),
      source: "tavily",
    });
  }
  for (const hit of data.results || []) {
    out.push({
      title: hit.title || "",
      url: hit.url || "",
      snippet: (hit.content || "").slice(0, 800),
      source: inferSourceFromUrl(hit.url),
    });
  }
  return out;
}

function inferSourceFromUrl(url) {
  const u = String(url || "").toLowerCase();
  if (u.includes("reddit.com")) return "reddit";
  if (u.includes("glassdoor.com")) return "glassdoor";
  if (u.includes("leetcode.com")) return "leetcode";
  return "web";
}

/**
 * Fetch ranked snippets for company + role. Respects enabled source toggles in client_config.sources.
 */
export async function fetchCompanyIntel(clientConfig = {}, parsedJd = {}) {
  const company = clientConfig.company || "Target company";
  const role = clientConfig.role || parsedJd.role || "software engineer";
  const level = clientConfig.level || "";
  const enabled = Array.isArray(clientConfig.sources) ? clientConfig.sources : ["tavily"];
  const skills = (parsedJd.skills || []).slice(0, 5).join(" ");

  const key = cacheKey(company, role, enabled);
  const cached = readCache(key);
  if (cached) return { ...cached, from_cache: true };

  const counts = {};
  const snippets = [];
  const baseQuery = `${company} ${level} ${role} interview questions experience ${skills}`.trim();

  if (!TAVILY_API_KEY) {
    return {
      company,
      role,
      enabled_sources: enabled,
      snippets: [],
      counts,
      from_cache: false,
      warning: "TAVILY_API_KEY not set — web intel skipped. Add key to .env for company-specific questions.",
    };
  }

  if (enabled.includes("tavily")) {
    try {
      const hits = await tavilySearch(baseQuery, 8);
      counts.tavily = hits.length;
      snippets.push(...hits);
    } catch (e) {
      counts.tavily = 0;
      counts.tavily_error = String(e.message || e);
    }
  }

  for (const src of enabled.filter((s) => s !== "tavily")) {
    try {
      const q = `${baseQuery} ${sourceQuerySuffix(src)}`.trim();
      const hits = await tavilySearch(q, 4);
      counts[src] = hits.length;
      snippets.push(...hits.map((h) => ({ ...h, source: src })));
    } catch (e) {
      counts[src] = 0;
      counts[`${src}_error`] = String(e.message || e);
    }
  }

  const deduped = dedupeSnippets(snippets).slice(0, 20);
  const payload = {
    company,
    role,
    enabled_sources: enabled,
    snippets: deduped,
    counts,
    from_cache: false,
  };
  writeCache(key, payload);
  return payload;
}

function dedupeSnippets(list) {
  const seen = new Set();
  const out = [];
  for (const s of list) {
    const k = (s.url || s.snippet || "").slice(0, 120);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
  }
  return out;
}

export async function testFetchIntel(clientConfig = {}, parsedJd = {}) {
  const intel = await fetchCompanyIntel(clientConfig, parsedJd);
  const counts = { ...intel.counts };
  for (const s of intel.enabled_sources || []) {
    if (counts[s] == null) counts[s] = 0;
  }
  return { counts, snippet_count: intel.snippets.length, warning: intel.warning };
}
