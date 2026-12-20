import { createHmac } from "node:crypto";

// Google verifies the subject. Keep it out of cookies, SQL and player analytics.
// The same account must share one allowance across sessions and production aliases.
export function playQuotaKey(env, subject) {
  if (typeof subject !== "string" || !/^[\x21-\x7e]{1,255}$/.test(subject)) {
    throw new Error("Missing Google identity");
  }
  return createHmac("sha256", env.TREATS_PLAY_SESSION_SECRET)
    .update("treats/play-quota/google/v1\0").update(subject).digest("hex");
}

export function validPlayQuotaKey(value) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

export class PlayLimitError extends Error {
  constructor(seconds, retryAfter) {
    super("Play request limit reached");
    this.period = { 60: "minute", 3600: "hour", 86400: "day" }[seconds] ?? "busy";
    this.retryAfter = retryAfter;
  }
}
