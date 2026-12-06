import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { adminEmail, requireAdmin } from "../lib/admin.js";
import { prisma } from "../lib/db.js";
import { notifyPartnerDecision } from "../lib/mailer.js";
import { getAdmobEcpm } from "../lib/settings.js";
import { couponCode, normalizeCoupon, PARTNER_SERVICES, PARTNER_STATUSES } from "../lib/partners.js";

const Days = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });
const Id = z.object({ id: z.uuid() });
const StatusQuery = z.object({ status: z.enum([...PARTNER_STATUSES, "all"]).default("pending") });
const Coupon = z.object({ id: z.uuid(), code: z.string().min(4).max(20) });

const Update = z
  .object({
    status: z.enum(PARTNER_STATUSES),
    adminNote: z.string().trim().max(300).nullable(),
    name: z.string().trim().min(2).max(80),
    offer: z.string().trim().min(3).max(120),
    city: z.string().trim().min(2).max(60),
    address: z.string().trim().min(3).max(160),
    hours: z.string().trim().max(120).nullable(),
    services: z.array(z.enum(PARTNER_SERVICES)).min(1),
    lat: z.number().min(30).max(38).nullable(),
    lon: z.number().min(7).max(12).nullable(),
  })
  .partial();

const DAY_MS = 86_400_000;
const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

/**
 * The app owner's pages (accounts in ADMIN_EMAILS): profitability (what
 * Claude cost against what the ads earn) and the partner garages to approve.
 * Everyone else gets 404.
 */
export async function adminRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  /** Whether this account sees the admin pages (asked by the app's settings and the admin website). */
  app.get("/admin/me", async (req) => {
    const email = await adminEmail(req.user.sub);
    return email ? { isAdmin: true, email } : { isAdmin: false };
  });

  /** Profitability over the last `days`: Claude's cost by task and by day, ads watched, tokens spent, users. */
  app.get("/admin/stats", { preHandler: requireAdmin }, async (req) => {
    const { days } = Days.parse(req.query);
    const since = new Date(Date.now() - days * DAY_MS);
    const [byTask, byReason, dailyCost, dailyAds, usersTotal, usersNew, usersActive, partnersPending, partnersApproved, leads] = await Promise.all([
      prisma.aiUsage.groupBy({ by: ["task"], where: { createdAt: { gte: since } }, _sum: { costUsd: true, searches: true }, _count: { _all: true } }),
      prisma.creditEntry.groupBy({ by: ["reason"], where: { createdAt: { gte: since } }, _sum: { delta: true }, _count: { _all: true } }),
      prisma.$queryRaw<{ day: string; cost: number }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Tunis', 'YYYY-MM-DD') AS day, SUM("costUsd")::float8 AS cost
        FROM "AiUsage" WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`,
      prisma.$queryRaw<{ day: string; real: number; test: number }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Tunis', 'YYYY-MM-DD') AS day,
               COUNT(*) FILTER (WHERE reason = 'ad_reward')::int AS real, COUNT(*) FILTER (WHERE reason = 'dev_reward')::int AS test
        FROM "CreditEntry" WHERE reason IN ('ad_reward', 'dev_reward') AND "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`,
      prisma.user.count(),
      prisma.user.count({ where: { createdAt: { gte: since } } }),
      prisma.creditEntry.findMany({ where: { createdAt: { gte: since } }, distinct: ["userId"], select: { userId: true } }).then((r) => r.length),
      prisma.partnerGarage.count({ where: { status: "pending" } }),
      prisma.partnerGarage.count({ where: { status: "approved" } }),
      prisma.garageLead.count({ where: { createdAt: { gte: since } } }),
    ]);

    const ecpm = await getAdmobEcpm();
    const perAd = ecpm / 1000;
    const count = (reason: string) => byReason.find((r) => r.reason === reason)?._count._all ?? 0;
    const adsReal = count("ad_reward");
    const adsTest = count("dev_reward");
    const aiCostUsd = byTask.reduce((s, t) => s + (t._sum.costUsd ?? 0), 0);
    const adRevenueUsd = adsReal * perAd;
    const days_ = new Map<string, { day: string; costUsd: number; adsReal: number; adsTest: number }>();
    for (const d of dailyCost) days_.set(d.day, { day: d.day, costUsd: round(d.cost), adsReal: 0, adsTest: 0 });
    for (const d of dailyAds) days_.set(d.day, { ...(days_.get(d.day) ?? { day: d.day, costUsd: 0 }), adsReal: d.real, adsTest: d.test });

    return {
      days,
      ecpmUsd: ecpm,
      totals: {
        aiCostUsd: round(aiCostUsd),
        aiRuns: byTask.reduce((s, t) => s + t._count._all, 0),
        searches: byTask.reduce((s, t) => s + (t._sum.searches ?? 0), 0),
        adsReal,
        adsTest,
        adRevenueUsd: round(adRevenueUsd),
        /** What the test ads would have earned had they been real (the app is not in the Play Store yet). */
        adRevenueIfRealUsd: round((adsReal + adsTest) * perAd),
        marginUsd: round(adRevenueUsd - aiCostUsd),
      },
      tasks: byTask
        .map((t) => ({ task: t.task, runs: t._count._all, costUsd: round(t._sum.costUsd ?? 0), avgCostUsd: round((t._sum.costUsd ?? 0) / t._count._all), searches: t._sum.searches ?? 0 }))
        .sort((a, b) => b.costUsd - a.costUsd),
      tokens: byReason.map((r) => ({ reason: r.reason, count: r._count._all, total: r._sum.delta ?? 0 })).sort((a, b) => a.total - b.total),
      daily: [...days_.values()].sort((a, b) => a.day.localeCompare(b.day)),
      users: { total: usersTotal, new: usersNew, active: usersActive },
      partners: { pending: partnersPending, approved: partnersApproved, leads },
    };
  });

  /** Partner garages by status, with the contacts they got (last 30 days and in all). */
  app.get("/admin/partners", { preHandler: requireAdmin }, async (req) => {
    const { status } = StatusQuery.parse(req.query);
    const since = new Date(Date.now() - 30 * DAY_MS);
    const garages = await prisma.partnerGarage.findMany({
      where: status === "all" ? {} : { status },
      orderBy: { createdAt: "desc" },
    });
    const ids = garages.map((g) => g.id);
    const [all, recent] = await Promise.all([
      prisma.garageLead.groupBy({ by: ["garageId"], where: { garageId: { in: ids } }, _count: { _all: true } }),
      prisma.garageLead.groupBy({ by: ["garageId", "kind"], where: { garageId: { in: ids }, createdAt: { gte: since } }, _count: { _all: true } }),
    ]);
    return {
      garages: garages.map((g) => ({
        ...g,
        createdAt: g.createdAt.toISOString(),
        updatedAt: g.updatedAt.toISOString(),
        approvedAt: g.approvedAt?.toISOString() ?? null,
        leadsTotal: all.find((l) => l.garageId === g.id)?._count._all ?? 0,
        leads30d: Object.fromEntries(recent.filter((l) => l.garageId === g.id).map((l) => [l.kind, l._count._all])),
      })),
    };
  });

  /** Approve, refuse, pause, or correct a partner garage. */
  app.patch("/admin/partners/:id", { preHandler: requireAdmin }, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const parsed = Update.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Requête invalide.", details: parsed.error.issues });
    const current = await prisma.partnerGarage.findUnique({ where: { id }, select: { status: true, approvedAt: true, applicantId: true } });
    if (!current) return reply.code(404).send({ error: "Garage introuvable." });
    const data = parsed.data;
    const garage = await prisma.partnerGarage.update({
      where: { id },
      data: { ...data, ...(data.status === "approved" && !current.approvedAt ? { approvedAt: new Date() } : {}) },
    });
    req.log.info({ garageId: id, status: garage.status }, "Partner garage updated");
    // The garage hears the answer to its application (accepted, or refused with the reason).
    const decided = current.status === "pending" && (garage.status === "approved" || garage.status === "rejected");
    if (decided && current.applicantId) {
      const applicant = await prisma.user.findUnique({ where: { id: current.applicantId }, select: { email: true } });
      if (applicant)
        void notifyPartnerDecision(applicant.email, garage.name, garage.status === "approved", garage.adminNote).catch((err: Error) =>
          req.log.warn({ err: err.message }, "Partner decision email failed"),
        );
    }
    return { garage: { ...garage, createdAt: garage.createdAt.toISOString(), updatedAt: garage.updatedAt.toISOString(), approvedAt: garage.approvedAt?.toISOString() ?? null } };
  });

  /**
   * A garage reads out a coupon: is it a RobiCar owner who opened this
   * garage's page in the app? (Only coupons shown in the app count.)
   */
  app.get("/admin/partners/:id/coupons/:code", { preHandler: requireAdmin }, async (req) => {
    const { id, code } = Coupon.parse(req.params);
    const wanted = normalizeCoupon(code);
    const shown = await prisma.garageLead.findMany({ where: { garageId: id, kind: "coupon" }, orderBy: { createdAt: "asc" }, select: { userId: true, createdAt: true } });
    const match = shown.find((l) => couponCode(l.userId, id) === wanted);
    return { code: wanted, valid: !!match, firstShown: match?.createdAt.toISOString() ?? null };
  });
}
