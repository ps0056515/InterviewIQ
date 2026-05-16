import fs from "fs";
import path from "path";
import express from "express";

export function assertProductionEnv() {
  if (process.env.NODE_ENV !== "production") return;
  const secret = process.env.JWT_SECRET || "";
  if (!secret || secret.includes("dev-secret")) {
    console.error("[api] Production requires JWT_SECRET (32+ random chars, not dev default)");
    process.exit(1);
  }
}

export function securityHeaders() {
  return (_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    if (process.env.NODE_ENV === "production") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  };
}

export function mountWebDist(app, repoRoot) {
  const dist = process.env.WEB_DIST || path.join(repoRoot, "apps", "web", "dist");
  if (!fs.existsSync(path.join(dist, "index.html"))) {
    console.warn("[api] Web dist missing — run: npm run build. SPA not served from API.");
    return;
  }
  app.use(express.static(dist, { maxAge: "1d", index: false }));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/ws")) return next();
    res.sendFile(path.join(dist, "index.html"));
  });
  console.log("[api] Serving web from", dist);
}