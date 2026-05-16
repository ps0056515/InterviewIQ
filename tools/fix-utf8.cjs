const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..", "apps", "web", "src");

function decode(buf) {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) buf = buf.slice(3);
  if (buf.length > 2 && buf[1] === 0) return buf.toString("utf16le");
  if (buf.length > 2 && buf[0] === 0) {
    const le = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i += 2) {
      le[i] = buf[i + 1];
      le[i + 1] = buf[i];
    }
    return le.toString("utf16le");
  }
  return buf.toString("utf8");
}

function isUtf16(buf) {
  if (buf.length < 4) return false;
  if (buf[0] === 0 && buf[2] === 0) return true;
  if (buf[1] === 0 && buf[3] === 0) return true;
  return false;
}

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (/\.(jsx?|cjs|mjs)$/.test(ent.name)) {
      const buf = fs.readFileSync(p);
      if (!isUtf16(buf)) continue;
      let text = decode(buf);
      text = text.replace(/<\/?motion\.motion\.div/g, (m) => m.replace("motion.", ""));
      text = text.replace(/<\/?motion\.motion\.div/g, (m) => m.replace("motion.", ""));
      text = text.replace(/<\/?motion\.div/g, (m) => m.replace("motion.", ""));
      fs.writeFileSync(p, text, "utf8");
      console.log("fixed", p);
    }
  }
}

walk(root);

const authPath = path.join(root, "authContext.jsx");
fs.writeFileSync(
  authPath,
  `import { createContext, useContext } from "react";

export const AuthCtx = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used within AuthCtx.Provider");
  return ctx;
}
`,
  "utf8"
);

const appPath = path.join(root, "App.jsx");
let app = decode(fs.readFileSync(appPath));
app = app.replace(
  'import { AuthCtx } from "./authContext.jsx";',
  'import { AuthCtx, useAuth } from "./authContext.jsx";'
);
fs.writeFileSync(appPath, app, "utf8");
console.log("patched App.jsx");