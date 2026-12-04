/** Oldest typing date kept for a check-in sent late (older: dated when received). */
const LATE_MAX_MS = 30 * 86_400_000;

/**
 * The date of a check-in: when it was typed (sent late by the app), if
 * plausible: not in the future, not older than a month, not before the
 * previous check-in. Otherwise now.
 */
export function checkinDate(recordedAt: string | undefined, previous: Date | null, now = new Date()): Date {
  if (!recordedAt) return now;
  const at = Date.parse(recordedAt);
  if (!Number.isFinite(at) || at > now.getTime() + 5 * 60_000 || at < now.getTime() - LATE_MAX_MS) return now;
  if (previous && at < previous.getTime()) return now;
  return new Date(Math.min(at, now.getTime()));
}
