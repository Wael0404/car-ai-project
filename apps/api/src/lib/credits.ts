import { config } from "../config.js";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "./db.js";

/**
 * Tokens (jetons): each account starts with SIGNUP_CREDITS, spends them on
 * AI work (analysing a car, searching part prices) and earns more by
 * watching rewarded ads. Every movement is an entry in CreditEntry, and the
 * balance on User is updated in the same transaction, so both always agree.
 */

export type CreditReason =
  | "signup_bonus"
  | "ad_reward"
  | "dev_reward"
  | "vehicle_analysis"
  | "price_unlock"
  | "refund"
  | "admin";

export class NotEnoughCredits extends Error {
  constructor(
    public needed: number,
    public balance: number,
  ) {
    super("Pas assez de jetons.");
  }
}

const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

/** What each AI action costs, and what a rewarded ad gives (from config). */
export function creditPrices() {
  return {
    vehicleAnalysis: config.CREDIT_COST_VEHICLE,
    priceUnlock: config.CREDIT_COST_PRICES,
    adReward: config.AD_REWARD_CREDITS,
    maxAdsPerDay: config.MAX_ADS_PER_DAY,
    signupCredits: config.SIGNUP_CREDITS,
  };
}

/**
 * Adds tokens. Idempotent: the same (reason, refId) is applied only once
 * (an AdMob callback retried by Google, a double tap...). Returns false if
 * it was already applied.
 */
export async function grantCredits(userId: string, amount: number, reason: CreditReason, refId: string | null): Promise<boolean> {
  if (amount <= 0) return false;
  try {
    await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id: userId }, data: { credits: { increment: amount } }, select: { credits: true } });
      await tx.creditEntry.create({ data: { userId, delta: amount, reason, refId, balance: user.credits } });
    });
    return true;
  } catch (err) {
    if (isUniqueViolation(err)) return false; // already granted: the transaction was rolled back
    throw err;
  }
}

/**
 * Spends tokens, or throws NotEnoughCredits. Idempotent on (reason, refId):
 * the same action is never charged twice. The balance can never go below 0
 * (conditional update in the same transaction as the ledger entry).
 */
export async function spendCredits(userId: string, amount: number, reason: CreditReason, refId: string): Promise<{ charged: boolean; balance: number }> {
  if (amount <= 0) {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { credits: true } });
    return { charged: false, balance: u.credits };
  }
  const already = await prisma.creditEntry.findUnique({ where: { reason_refId: { reason, refId } } });
  if (already) return { charged: false, balance: already.balance };
  try {
    return await prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({ where: { id: userId, credits: { gte: amount } }, data: { credits: { decrement: amount } } });
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { credits: true } });
      if (count === 0) throw new NotEnoughCredits(amount, user.credits);
      await tx.creditEntry.create({ data: { userId, delta: -amount, reason, refId, balance: user.credits } });
      return { charged: true, balance: user.credits };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      // The same action was charged at the same moment by another request.
      const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { credits: true } });
      return { charged: false, balance: u.credits };
    }
    throw err;
  }
}

/** Gives back the tokens of a charge whose AI work failed (once per charge). */
export async function refundCharge(entryId: string): Promise<boolean> {
  const entry = await prisma.creditEntry.findUnique({ where: { id: entryId } });
  if (!entry || entry.delta >= 0) return false;
  return grantCredits(entry.userId, -entry.delta, "refund", entry.id);
}

/**
 * The car analysis failed for good: every owner charged for this VIN since
 * the analysis was queued gets the tokens back (an earlier analysis that
 * worked stays paid).
 */
export async function refundVehicleAnalyses(vin: string, since: Date): Promise<number> {
  const charges = await prisma.creditEntry.findMany({
    where: { reason: "vehicle_analysis", refId: { endsWith: `|${vin}` }, createdAt: { gte: since } },
    select: { id: true },
  });
  let n = 0;
  for (const c of charges) if (await refundCharge(c.id)) n++;
  return n;
}

/**
 * The price search failed for good: owners who unlocked it since it was
 * queued get their tokens back, and the prices are locked again for them
 * (unlocking again later is free: the charge is not repeated).
 */
export async function refundPriceUnlocks(key: string, since: Date): Promise<number> {
  const unlocks = await prisma.priceUnlock.findMany({ where: { key, createdAt: { gte: since } } });
  let n = 0;
  for (const u of unlocks) {
    const entry = await prisma.creditEntry.findUnique({ where: { reason_refId: { reason: "price_unlock", refId: `${u.userId}|${key}` } } });
    if (entry && (await refundCharge(entry.id))) n++;
    await prisma.priceUnlock.delete({ where: { userId_key: { userId: u.userId, key } } }).catch(() => {});
  }
  return n;
}

/** Sign-up bonus, given once per account (also to accounts created before tokens existed). */
export async function ensureSignupBonus(userId: string): Promise<void> {
  await grantCredits(userId, config.SIGNUP_CREDITS, "signup_bonus", userId);
}

/** Start of today in the server's time zone (Africa/Tunis in production). */
const startOfToday = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

/** Rewarded ads already credited today to this user. */
export async function adsToday(userId: string): Promise<number> {
  return prisma.creditEntry.count({
    where: { userId, reason: { in: ["ad_reward", "dev_reward"] }, createdAt: { gte: startOfToday() } },
  });
}

/** Credits one rewarded ad, within the daily limit. */
export async function rewardAd(
  userId: string,
  reason: "ad_reward" | "dev_reward",
  refId: string,
): Promise<{ granted: boolean; reason?: "daily_limit" | "already" }> {
  if ((await adsToday(userId)) >= config.MAX_ADS_PER_DAY) return { granted: false, reason: "daily_limit" };
  const granted = await grantCredits(userId, config.AD_REWARD_CREDITS, reason, refId);
  return granted ? { granted } : { granted, reason: "already" };
}
