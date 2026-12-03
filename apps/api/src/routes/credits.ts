import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config, isProd } from "../config.js";
import { verifySsv } from "../lib/admobSsv.js";
import { adsToday, creditPrices, ensureSignupBonus, rewardAd } from "../lib/credits.js";
import { prisma } from "../lib/db.js";

const uuid = z.uuid();
/** Names one simulated video: sent again after a lost answer, it grants nothing more. */
const DevRewardBody = z.object({ id: z.string().regex(/^[A-Za-z0-9-]{8,64}$/).optional() }).optional();
const devRewardsOn = () => config.ALLOW_DEV_REWARDS && !isProd;

/**
 * Tokens: balance and history, and the two ways to earn one by watching a
 * rewarded ad: Google's signed callback (production) and, in development
 * only, a simulated ad so the flow can be tried in Expo Go.
 */
export async function creditRoutes(app: FastifyInstance) {
  async function summary(userId: string) {
    await ensureSignupBonus(userId);
    const [user, today, history] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { credits: true } }),
      adsToday(userId),
      prisma.creditEntry.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: { id: true, delta: true, reason: true, createdAt: true },
      }),
    ]);
    return {
      userId,
      balance: user.credits,
      prices: creditPrices(),
      adsToday: today,
      /** Simulated ads (Expo Go, development): no real ad, no SDK. */
      devRewards: devRewardsOn(),
      history: history.map((h) => ({ id: h.id, delta: h.delta, reason: h.reason, date: h.createdAt.toISOString() })),
    };
  }

  /** Balance, prices, ads watched today, last movements. */
  app.get("/credits", { onRequest: app.authenticate }, async (req) => summary(req.user.sub));

  /** Development only: a simulated rewarded ad (the real one is verified by Google, below). */
  app.post(
    "/rewards/dev",
    { onRequest: app.authenticate, config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
      if (!devRewardsOn()) return reply.code(404).send({ error: "Introuvable." });
      const body = DevRewardBody.safeParse(req.body);
      if (!body.success) return reply.code(400).send({ error: "Requête invalide." });
      const id = body.data?.id;
      const refId = id ? `${req.user.sub}|${id}` : randomUUID();
      // The same video again (its answer was lost): already granted, just the balance.
      if (id && (await prisma.creditEntry.findUnique({ where: { reason_refId: { reason: "dev_reward", refId } }, select: { id: true } }))) {
        return summary(req.user.sub);
      }
      const r = await rewardAd(req.user.sub, "dev_reward", refId);
      if (!r.granted && r.reason === "daily_limit") {
        return reply.code(429).send({ error: "Limite de vidéos atteinte pour aujourd'hui.", code: "DAILY_LIMIT" });
      }
      return summary(req.user.sub);
    },
  );

  /**
   * AdMob server-side verification callback (set this URL on the rewarded ad
   * unit in AdMob). Google calls it after a user watched an ad to the end;
   * the reward is granted only if Google's signature is valid. Answers 200 to
   * valid callbacks even when nothing is granted (limit reached, already
   * granted), so Google does not retry them.
   */
  app.get("/rewards/admob", { config: { rateLimit: { max: 600, timeWindow: "1 minute" } } }, async (req, reply) => {
    const rawQuery = req.url.split("?")[1] ?? "";
    const reward = await verifySsv(rawQuery).catch((err: Error) => {
      req.log.warn({ err: err.message }, "AdMob SSV keys unavailable");
      return undefined;
    });
    if (reward === undefined) return reply.code(503).send({ error: "Clés indisponibles." }); // Google retries
    if (reward === null) {
      req.log.warn({ query: rawQuery.slice(0, 300) }, "AdMob SSV: invalid signature");
      return reply.code(400).send({ error: "Signature invalide." });
    }
    if (!uuid.safeParse(reward.userId).success || !(await prisma.user.findUnique({ where: { id: reward.userId }, select: { id: true } }))) {
      req.log.warn({ userId: reward.userId }, "AdMob SSV: unknown user");
      return reply.code(200).send({ ok: false });
    }
    const r = await rewardAd(reward.userId, "ad_reward", reward.transactionId);
    req.log.info({ userId: reward.userId, transactionId: reward.transactionId, ...r }, "AdMob reward");
    return { ok: r.granted };
  });
}
