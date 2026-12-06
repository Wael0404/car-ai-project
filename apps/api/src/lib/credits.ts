import { createHash } from "node:crypto";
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
  | "fuel_update"
  | "car_estimate"
  | "car_ad"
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

/**
 * Short stable tag of a long cache key (price or maintenance plan key), put
 * in ledger refIds as "<userId>|<tag>|<click id>" to find the charges of a
 * search when it fails.
 */
export const keyTag = (key: string) => createHash("sha1").update(key).digest("hex").slice(0, 16);

/** What each AI action costs, and what a rewarded ad gives (from config). */
export function creditPrices() {
  return {
    vehicleAnalysis: config.CREDIT_COST_VEHICLE,
    priceUnlock: config.CREDIT_COST_PRICES,
    carEstimate: config.CREDIT_COST_ESTIMATE,
    carAd: config.CREDIT_COST_AD,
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
export async function spendCredits(
  userId: string,
  amount: number,
  reason: CreditReason,
  refId: string,
): Promise<{ charged: boolean; balance: number; entryId: string | null }> {
  if (amount <= 0) {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { credits: true } });
    return { charged: false, balance: u.credits, entryId: null };
  }
  const already = await prisma.creditEntry.findUnique({ where: { reason_refId: { reason, refId } } });
  if (already) return { charged: false, balance: already.balance, entryId: already.id };
  try {
    return await prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({ where: { id: userId, credits: { gte: amount } }, data: { credits: { decrement: amount } } });
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { credits: true } });
      if (count === 0) throw new NotEnoughCredits(amount, user.credits);
      const entry = await tx.creditEntry.create({ data: { userId, delta: -amount, reason, refId, balance: user.credits } });
      return { charged: true, balance: user.credits, entryId: entry.id };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      // The same action was charged at the same moment by another request.
      const [u, entry] = await Promise.all([
        prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { credits: true } }),
        prisma.creditEntry.findUnique({ where: { reason_refId: { reason, refId } }, select: { id: true } }),
      ]);
      return { charged: false, balance: u.credits, entryId: entry?.id ?? null };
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

/** Refunds the charges of one search (by its key tag) made since it was queued. */
async function refundSearch(reason: CreditReason, key: string, since: Date): Promise<number> {
  const charges = await prisma.creditEntry.findMany({
    where: { reason, refId: { contains: `|${keyTag(key)}|` }, createdAt: { gte: since } },
    select: { id: true },
  });
  let n = 0;
  for (const c of charges) if (await refundCharge(c.id)) n++;
  return n;
}

/**
 * A sale step (estimate or ad) failed for good: the clicks that paid for it
 * since it was queued are refunded. Their refIds are "<userId>|<listingId>|<click id>".
 */
export async function refundListingCharges(reason: "car_estimate" | "car_ad", listingId: string, since: Date): Promise<number> {
  const charges = await prisma.creditEntry.findMany({
    where: { reason, refId: { contains: `|${listingId}|` }, createdAt: { gte: since } },
    select: { id: true },
  });
  let n = 0;
  for (const c of charges) if (await refundCharge(c.id)) n++;
  return n;
}

/** The price search failed for good: every click that paid for it since it was queued is refunded. */
export const refundPriceUnlocks = (key: string, since: Date) => refundSearch("price_unlock", key, since);

/** The maintenance plan for a fuel answer failed for good: those answers are refunded. */
export const refundPlanCharges = (planKey: string, since: Date) => refundSearch("fuel_update", planKey, since);

/**
 * Each "Voir les prix" click pays for one search. Its prices stay readable
 * this long with the click's id (search in progress, photos being added);
 * coming back later is a new click.
 */
const UNLOCK_TTL_MS = 30 * 60 * 1000;

export async function isPriceUnlockValid(userId: string, key: string, unlockId: string | undefined): Promise<boolean> {
  if (!unlockId) return false;
  const entry = await prisma.creditEntry.findFirst({
    where: {
      id: unlockId,
      userId,
      reason: "price_unlock",
      refId: { contains: `|${keyTag(key)}|` },
      createdAt: { gte: new Date(Date.now() - UNLOCK_TTL_MS) },
    },
    select: { id: true },
  });
  return entry !== null;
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
  try {
    return await prisma.$transaction(
      async (tx) => {
        // One reward at a time per owner: without it, videos finished together
        // (or Google's callbacks arriving together) all passed the daily count.
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`reward:${userId}`}))`;
        const today = await tx.creditEntry.count({ where: { userId, reason: { in: ["ad_reward", "dev_reward"] }, createdAt: { gte: startOfToday() } } });
        if (today >= config.MAX_ADS_PER_DAY) return { granted: false, reason: "daily_limit" as const };
        const user = await tx.user.update({ where: { id: userId }, data: { credits: { increment: config.AD_REWARD_CREDITS } }, select: { credits: true } });
        await tx.creditEntry.create({ data: { userId, delta: config.AD_REWARD_CREDITS, reason, refId, balance: user.credits } });
        return { granted: true };
      },
      { timeout: 15_000 },
    );
  } catch (err) {
    if (isUniqueViolation(err)) return { granted: false, reason: "already" }; // this video was already credited
    throw err;
  }
}
