import { config } from "../config.js";
import { prisma } from "./db.js";

/**
 * Settings the admin changes on the admin website. For now: what AdMob pays
 * per 1,000 rewarded ads (USD), to estimate the earnings; ADMOB_ECPM_USD in
 * the .env until the admin sets the real figure from AdMob.
 */

const ECPM_KEY = "admobEcpmUsd";
let cached: { value: number; at: number } | null = null;

export async function getAdmobEcpm(): Promise<number> {
  if (cached && Date.now() - cached.at < 30_000) return cached.value;
  const row = await prisma.appSetting.findUnique({ where: { key: ECPM_KEY } }).catch(() => null);
  const n = row ? Number(row.value) : NaN;
  const value = Number.isFinite(n) && n >= 0 ? n : config.ADMOB_ECPM_USD;
  cached = { value, at: Date.now() };
  return value;
}

export async function setAdmobEcpm(value: number): Promise<void> {
  await prisma.appSetting.upsert({ where: { key: ECPM_KEY }, create: { key: ECPM_KEY, value: String(value) }, update: { value: String(value) } });
  cached = { value, at: Date.now() };
}

/** What one rewarded ad earns, from the eCPM. */
export const perAd = (ecpmUsd: number) => ecpmUsd / 1000;
