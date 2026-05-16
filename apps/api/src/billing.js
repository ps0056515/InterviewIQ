/** Plan tiers and usage limits (Stripe-ready mock checkout). */

export const PLANS = {
  free: {
    id: "free",
    name: "Free",
    price: 0,
    tagline: "Final Round / LockedIn core",
    limits: { sessions_per_month: 3, copilot_per_month: 15, assessments_per_month: 1, video_coaching: false },
  },
  starter: {
    id: "starter",
    name: "Starter",
    price: 9,
    tagline: "OphyAI-style live copilot",
    limits: { sessions_per_month: 20, copilot_per_month: 500, assessments_per_month: 5, video_coaching: false },
  },
  pro: {
    id: "pro",
    name: "Pro",
    price: 49,
    tagline: "Revarta behavioral coaching",
    limits: { sessions_per_month: 100, copilot_per_month: 5000, assessments_per_month: 30, video_coaching: true },
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    price: null,
    tagline: "BrightHire + HackerEarth",
    limits: { sessions_per_month: 9999, copilot_per_month: 99999, assessments_per_month: 9999, video_coaching: true },
  },
};

function monthKey() {
  return new Date().toISOString().slice(0, 7);
}

export function getSubscription(db, userId) {
  const row = db.prepare("SELECT * FROM subscriptions WHERE user_id = ?").get(userId);
  if (!row) return { plan_id: "free", usage_json: "{}", period_key: monthKey() };
  return row;
}

export function ensureSubscription(db, userId) {
  const existing = getSubscription(db, userId);
  if (db.prepare("SELECT 1 FROM subscriptions WHERE user_id = ?").get(userId)) return existing;
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO subscriptions (user_id, plan_id, status, usage_json, period_key, updated_at) VALUES (?,?,?,?,?,?)"
  ).run(userId, "free", "active", "{}", monthKey(), now);
  return getSubscription(db, userId);
}

export function getUsage(db, userId) {
  const sub = ensureSubscription(db, userId);
  const plan = PLANS[sub.plan_id] || PLANS.free;
  const key = monthKey();
  let usage = {};
  try {
    usage = JSON.parse(sub.usage_json || "{}");
  } catch {
    usage = {};
  }
  if (sub.period_key !== key) {
    usage = {};
    db.prepare("UPDATE subscriptions SET usage_json = ?, period_key = ?, updated_at = ? WHERE user_id = ?").run(
      "{}",
      key,
      new Date().toISOString(),
      userId
    );
  }
  return { plan, usage, limits: plan.limits };
}

export function checkQuota(db, userId, kind) {
  const { plan, usage, limits } = getUsage(db, userId);
  const map = {
    session: "sessions_per_month",
    copilot: "copilot_per_month",
    assessment: "assessments_per_month",
  };
  const field = map[kind];
  if (!field) return { ok: true };
  const used = usage[field] || 0;
  const max = limits[field] ?? 999;
  if (used >= max) return { ok: false, error: "quota_exceeded", plan: plan.id, used, max };
  return { ok: true, used, max };
}

export function incrementUsage(db, userId, kind) {
  const sub = ensureSubscription(db, userId);
  const { usage } = getUsage(db, userId);
  const map = {
    session: "sessions_per_month",
    copilot: "copilot_per_month",
    assessment: "assessments_per_month",
  };
  const field = map[kind];
  if (!field) return;
  usage[field] = (usage[field] || 0) + 1;
  db.prepare("UPDATE subscriptions SET usage_json = ?, updated_at = ? WHERE user_id = ?").run(
    JSON.stringify(usage),
    new Date().toISOString(),
    userId
  );
}

export function setPlan(db, userId, planId) {
  if (!PLANS[planId]) throw new Error("invalid_plan");
  ensureSubscription(db, userId);
  db.prepare("UPDATE subscriptions SET plan_id = ?, status = ?, updated_at = ? WHERE user_id = ?").run(
    planId,
    "active",
    new Date().toISOString(),
    userId
  );
}
