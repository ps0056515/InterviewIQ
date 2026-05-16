import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../../..");

dotenv.config({ path: path.join(REPO_ROOT, ".env") });

/** Resolve ./data/... paths from .env against repo root (not npm workspace cwd). */
export function resolveRepoPath(relOrAbs, defaultRel) {
  const raw = (relOrAbs || defaultRel).replace(/\\/g, "/");
  if (path.isAbsolute(raw)) return raw;
  return path.join(REPO_ROOT, raw.replace(/^\.\//, ""));
}