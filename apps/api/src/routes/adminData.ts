import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { requireAdmin } from "../lib/admin.js";
import { creditPrices, grantCredits } from "../lib/credits.js";
import { getAdmobEcpm, perAd, setAdmobEcpm } from "../lib/settings.js";
import { prisma } from "../lib/db.js";
import { listingQueue, maintenanceQueue, model3dQueue, priceEnrichQueue, priceQueue, vinQueue } from "../lib/queue.js";

/**
 * Everything the admin website shows (apps/api/admin-web, served at /admin/):
 * the overview, users, cars, sale listings, the token ledger and the system's
 * health. Admin accounts only (ADMIN_EMAILS); 404 for everyone else.
 */

const DAY_MS = 86_400_000;
const Days = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });
const Page = z.object({
  q: z.string().trim().max(80).optional(),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
const Id = z.object({ id: z.uuid() });
const Gift = z.object({ amount: z.coerce.number().int().min(1).max(100) });
const SPEC_STATUS = ["PENDING", "READY", "FAILED"] as const;
const LISTING_STATUS = ["DRAFT", "PUBLISHED", "SOLD"] as const;

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

/** Days from `since` to today (Tunis time), "YYYY-MM-DD", for charts with no gaps. */
function dayList(days: number): string[] {
  const out: string[] = [];
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" });
  for (let i = days - 1; i >= 0; i--) out.push(fmt.format(new Date(Date.now() - i * DAY_MS)));
  return out;
}

/** "YYYY-MM-DD" of a timestamp column in Tunis time, for GROUP BY. */
const DAY_SQL = (col: string) => `to_char((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'Africa/Tunis', 'YYYY-MM-DD')`;

/** Every account with its totals, one row each (a sub-select per figure: fine at this scale). */
const USER_STATS_SQL = `SELECT u.id, u.email, u."createdAt" AS created_at, u.credits,
  (SELECT COUNT(*) FROM "Vehicle" v WHERE v."userId" = u.id)::int AS vehicles,
  (SELECT COUNT(*) FROM "FuelEntry" f JOIN "Vehicle" v ON v.id = f."vehicleId" WHERE v."userId" = u.id)::int AS checkins,
  (SELECT COUNT(*) FROM "CarListing" l WHERE l."userId" = u.id)::int AS listings,
  (SELECT COUNT(*) FROM "GarageLead" g WHERE g."userId" = u.id)::int AS garage_contacts,
  COALESCE((SELECT SUM(a."costUsd") FROM "AiUsage" a WHERE a."userId" = u.id), 0)::float8 AS ai_cost,
  (SELECT COUNT(*) FROM "AiUsage" a WHERE a."userId" = u.id)::int AS ai_calls,
  COALESCE((SELECT SUM(a.searches) FROM "AiUsage" a WHERE a."userId" = u.id), 0)::int AS ai_searches,
  (SELECT COUNT(*) FROM "CreditEntry" c WHERE c."userId" = u.id AND c.reason = 'ad_reward')::int AS ads_real,
  (SELECT COUNT(*) FROM "CreditEntry" c WHERE c."userId" = u.id AND c.reason = 'dev_reward')::int AS ads_test,
  COALESCE((SELECT SUM(c.delta) FROM "CreditEntry" c WHERE c."userId" = u.id AND c.delta > 0), 0)::int AS tokens_earned,
  COALESCE((SELECT -SUM(c.delta) FROM "CreditEntry" c WHERE c."userId" = u.id AND c.delta < 0), 0)::int AS tokens_spent,
  (SELECT MAX(r."createdAt") FROM "RefreshToken" r WHERE r."userId" = u.id) AS last_seen
FROM "User" u`;

interface UserRow {
  id: string;
  email: string;
  created_at: Date;
  credits: number;
  vehicles: number;
  checkins: number;
  listings: number;
  garage_contacts: number;
  ai_cost: number;
  ai_calls: number;
  ai_searches: number;
  ads_real: number;
  ads_test: number;
  tokens_earned: number;
  tokens_spent: number;
  last_seen: Date | null;
}

/** ORDER BY of the users list, by key (only these strings reach the SQL). */
function userSort(ecpm: number): Record<string, string> {
  const ad = (Number.isFinite(ecpm) && ecpm >= 0 ? ecpm : 0) / 1000;
  return {
    recent: "s.created_at DESC",
    seen: "s.last_seen DESC NULLS LAST",
    cost: "s.ai_cost DESC, s.created_at DESC",
    ads: "(s.ads_real + s.ads_test) DESC, s.created_at DESC",
    // Who costs more than they bring first.
    margin: `(s.ads_real * ${ad} - s.ai_cost) ASC, s.created_at DESC`,
    tokens: "s.tokens_spent DESC, s.created_at DESC",
  };
}

/** One account's figures, with its AdMob earnings and result at this eCPM. */
function userStats(r: UserRow, ecpm: number) {
  const ad = perAd(ecpm);
  const revenue = r.ads_real * ad;
  return {
    id: r.id,
    email: r.email,
    createdAt: r.created_at.toISOString(),
    lastSeen: iso(r.last_seen),
    credits: r.credits,
    vehicles: r.vehicles,
    checkins: r.checkins,
    listings: r.listings,
    garageContacts: r.garage_contacts,
    aiCostUsd: round(r.ai_cost),
    aiCalls: r.ai_calls,
    aiSearches: r.ai_searches,
    adsReal: r.ads_real,
    adsTest: r.ads_test,
    adRevenueUsd: round(revenue),
    /** What the test ads would have earned had they been real. */
    adRevenueIfRealUsd: round((r.ads_real + r.ads_test) * ad),
    marginUsd: round(revenue - r.ai_cost),
    tokensEarned: r.tokens_earned,
    tokensSpent: r.tokens_spent,
  };
}

export async function adminDataRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("preHandler", requireAdmin);

  /** The dashboard's first page: counts, money, and day-by-day series. */
  app.get("/admin/overview", async (req) => {
    const { days } = Days.parse(req.query);
    const since = new Date(Date.now() - days * DAY_MS);
    const week = new Date(Date.now() - 7 * DAY_MS);
    const today = new Date(new Date().setHours(0, 0, 0, 0));
    const ecpm = await getAdmobEcpm();
    const sorts = userSort(ecpm);
    const [topCost, topAds] = await Promise.all([
      prisma.$queryRawUnsafe<UserRow[]>(`SELECT * FROM (${USER_STATS_SQL}) s WHERE s.ai_cost > 0 ORDER BY ${sorts.cost} LIMIT 5`),
      prisma.$queryRawUnsafe<UserRow[]>(`SELECT * FROM (${USER_STATS_SQL}) s WHERE s.ads_real + s.ads_test > 0 ORDER BY ${sorts.ads} LIMIT 5`),
    ]);

    const [
      usersTotal,
      usersNew,
      active7,
      activeN,
      specs,
      vehiclesTotal,
      topMakes,
      checkinsTotal,
      checkinsN,
      records,
      listings,
      views,
      partners,
      leadsN,
      balance,
      tokensN,
      aiN,
      aiToday,
      ads,
      recent,
      series,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { createdAt: { gte: since } } }),
      // Active: opened the app (a session refreshed) in the period.
      prisma.refreshToken.findMany({ where: { createdAt: { gte: week } }, distinct: ["userId"], select: { userId: true } }).then((r) => r.length),
      prisma.refreshToken.findMany({ where: { createdAt: { gte: since } }, distinct: ["userId"], select: { userId: true } }).then((r) => r.length),
      prisma.vehicleSpec.groupBy({ by: ["status"], where: { vehicles: { some: {} } }, _count: { _all: true } }),
      prisma.vehicle.count(),
      prisma.$queryRawUnsafe<{ make: string; n: number }[]>(
        `SELECT COALESCE(s."make", v."declaredMake", '?') AS make, COUNT(*)::int AS n FROM "Vehicle" v JOIN "VehicleSpec" s ON s.vin = v.vin GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
      ),
      prisma.fuelEntry.count(),
      prisma.fuelEntry.count({ where: { createdAt: { gte: since } } }),
      prisma.maintenanceRecord.count(),
      prisma.carListing.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.carListing.aggregate({ _sum: { views: true } }),
      prisma.partnerGarage.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.garageLead.count({ where: { createdAt: { gte: since } } }),
      prisma.user.aggregate({ _sum: { credits: true } }),
      prisma.creditEntry.groupBy({ by: ["reason"], where: { createdAt: { gte: since } }, _sum: { delta: true }, _count: { _all: true } }),
      prisma.aiUsage.aggregate({ where: { createdAt: { gte: since } }, _sum: { costUsd: true }, _count: { _all: true } }),
      prisma.aiUsage.aggregate({ where: { createdAt: { gte: today } }, _sum: { costUsd: true } }),
      prisma.creditEntry.groupBy({ by: ["reason"], where: { reason: { in: ["ad_reward", "dev_reward"] }, createdAt: { gte: since } }, _count: { _all: true } }),
      prisma.creditEntry.findMany({
        orderBy: { createdAt: "desc" },
        take: 15,
        select: { id: true, delta: true, reason: true, createdAt: true, user: { select: { id: true, email: true } } },
      }),
      Promise.all([
        prisma.$queryRawUnsafe<{ day: string; n: number }[]>(`SELECT ${DAY_SQL('"createdAt"')} AS day, COUNT(*)::int AS n FROM "User" WHERE "createdAt" >= $1 GROUP BY 1`, since),
        prisma.$queryRawUnsafe<{ day: string; n: number }[]>(`SELECT ${DAY_SQL('"createdAt"')} AS day, COUNT(*)::int AS n FROM "FuelEntry" WHERE "createdAt" >= $1 GROUP BY 1`, since),
        prisma.$queryRawUnsafe<{ day: string; n: number }[]>(`SELECT ${DAY_SQL('"createdAt"')} AS day, SUM("costUsd")::float8 AS n FROM "AiUsage" WHERE "createdAt" >= $1 GROUP BY 1`, since),
        prisma.$queryRawUnsafe<{ day: string; real: number; test: number; spent: number }[]>(
          `SELECT ${DAY_SQL('"createdAt"')} AS day,
                  COUNT(*) FILTER (WHERE reason = 'ad_reward')::int AS real,
                  COUNT(*) FILTER (WHERE reason = 'dev_reward')::int AS test,
                  COALESCE(-SUM(delta) FILTER (WHERE delta < 0 AND reason <> 'admin'), 0)::int AS spent
           FROM "CreditEntry" WHERE "createdAt" >= $1 GROUP BY 1`,
          since,
        ),
      ]),
    ]);

    const [newUsersByDay, checkinsByDay, costByDay, creditsByDay] = series;
    const pick = <T extends { day: string }>(rows: T[], day: string) => rows.find((r) => r.day === day);
    const countOf = <T extends { status: string; _count: { _all: number } }>(rows: T[], s: string) => rows.find((r) => r.status === s)?._count._all ?? 0;
    const adsReal = ads.find((a) => a.reason === "ad_reward")?._count._all ?? 0;
    const adsTest = ads.find((a) => a.reason === "dev_reward")?._count._all ?? 0;
    const aiCost = aiN._sum.costUsd ?? 0;
    const adRevenue = adsReal * perAd(ecpm);

    return {
      generatedAt: new Date().toISOString(),
      days,
      config: {
        nodeEnv: config.NODE_ENV,
        devRewards: config.ALLOW_DEV_REWARDS && config.NODE_ENV !== "production",
        ecpmUsd: ecpm,
        prices: creditPrices(),
      },
      users: { total: usersTotal, new: usersNew, active7, active: activeN },
      vehicles: {
        total: vehiclesTotal,
        ready: specs.find((s) => s.status === "READY")?._count._all ?? 0,
        pending: specs.find((s) => s.status === "PENDING")?._count._all ?? 0,
        failed: specs.find((s) => s.status === "FAILED")?._count._all ?? 0,
        topMakes,
      },
      checkins: { total: checkinsTotal, period: checkinsN },
      maintenanceRecords: records,
      listings: { draft: countOf(listings, "DRAFT"), published: countOf(listings, "PUBLISHED"), sold: countOf(listings, "SOLD"), views: views._sum.views ?? 0 },
      partners: {
        pending: countOf(partners, "pending"),
        approved: countOf(partners, "approved"),
        paused: countOf(partners, "paused"),
        rejected: countOf(partners, "rejected"),
        leads: leadsN,
      },
      tokens: {
        balance: balance._sum.credits ?? 0,
        earned: tokensN.filter((t) => (t._sum.delta ?? 0) > 0).reduce((s, t) => s + (t._sum.delta ?? 0), 0),
        spent: -tokensN.filter((t) => (t._sum.delta ?? 0) < 0).reduce((s, t) => s + (t._sum.delta ?? 0), 0),
        byReason: tokensN.map((t) => ({ reason: t.reason, count: t._count._all, total: t._sum.delta ?? 0 })).sort((a, b) => a.total - b.total),
      },
      ai: { costUsd: round(aiCost), runs: aiN._count._all, todayUsd: round(aiToday._sum.costUsd ?? 0) },
      ads: { real: adsReal, test: adsTest, revenueUsd: round(adRevenue), marginUsd: round(adRevenue - aiCost) },
      series: dayList(days).map((day) => {
        const c = pick(creditsByDay, day);
        return {
          day,
          newUsers: pick(newUsersByDay, day)?.n ?? 0,
          checkins: pick(checkinsByDay, day)?.n ?? 0,
          aiCostUsd: round(pick(costByDay, day)?.n ?? 0),
          adsReal: c?.real ?? 0,
          adsTest: c?.test ?? 0,
          tokensSpent: c?.spent ?? 0,
        };
      }),
      topCost: topCost.map((r) => userStats(r, ecpm)),
      topAds: topAds.map((r) => userStats(r, ecpm)),
      recent: recent.map((r) => ({ id: r.id, delta: r.delta, reason: r.reason, date: r.createdAt.toISOString(), userId: r.user.id, email: r.user.email })),
    };
  });

  /**
   * Accounts with what each one has, did and cost: Claude (the work its
   * actions started), ads watched (real and test), the AdMob earnings they
   * bring (estimate), tokens, cars, check-ins, listings, garage contacts.
   * Sorted by any of them.
   */
  app.get("/admin/users", async (req) => {
    const { q, offset, limit } = Page.parse(req.query);
    const ecpm = await getAdmobEcpm();
    const sorts = userSort(ecpm);
    const sort = sorts[(req.query as { sort?: string }).sort ?? ""] ?? sorts.recent!;
    const like = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const [total, rows] = await Promise.all([
      prisma.user.count({ where: q ? { email: { contains: q, mode: "insensitive" } } : {} }),
      prisma.$queryRawUnsafe<UserRow[]>(
        `SELECT * FROM (${USER_STATS_SQL}) s WHERE ($1::text IS NULL OR s.email ILIKE $1) ORDER BY ${sort} LIMIT $2 OFFSET $3`,
        like,
        limit,
        offset,
      ),
    ]);
    return { total, ecpmUsd: ecpm, users: rows.map((r) => userStats(r, ecpm)) };
  });

  /** One account: everything about it, with its Claude cost by task and its ads day by day. */
  app.get("/admin/users/:id", async (req, reply) => {
    const { id } = Id.parse(req.params);
    const ecpm = await getAdmobEcpm();
    const [stats] = await prisma.$queryRawUnsafe<UserRow[]>(`SELECT * FROM (${USER_STATS_SQL}) s WHERE s.id = $1::uuid`, id);
    if (!stats) return reply.code(404).send({ error: "Compte introuvable." });
    const since = new Date(Date.now() - 30 * DAY_MS);
    const [user, aiByTask, adsByDay, aiByDay, applications, leads] = await Promise.all([
      prisma.user.findUniqueOrThrow({
        where: { id },
        select: {
          vehicles: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              vin: true,
              nickname: true,
              color: true,
              mileageKm: true,
              createdAt: true,
              declaredMake: true,
              declaredModel: true,
              spec: { select: { status: true, make: true, model: true, modelYear: true } },
              _count: { select: { fuelEntries: true, maintenanceRecords: true } },
            },
          },
          listings: { orderBy: { createdAt: "desc" }, select: { id: true, status: true, priceTnd: true, carMake: true, carModel: true, carYear: true, views: true, createdAt: true } },
          creditEntries: { orderBy: { createdAt: "desc" }, take: 100, select: { id: true, delta: true, reason: true, balance: true, createdAt: true } },
        },
      }),
      prisma.aiUsage.groupBy({ by: ["task"], where: { userId: id }, _sum: { costUsd: true, searches: true }, _count: { _all: true } }),
      prisma.$queryRawUnsafe<{ day: string; real: number; test: number }[]>(
        `SELECT ${DAY_SQL('"createdAt"')} AS day, COUNT(*) FILTER (WHERE reason = 'ad_reward')::int AS real, COUNT(*) FILTER (WHERE reason = 'dev_reward')::int AS test
         FROM "CreditEntry" WHERE "userId" = $1::uuid AND reason IN ('ad_reward', 'dev_reward') AND "createdAt" >= $2 GROUP BY 1`,
        id,
        since,
      ),
      prisma.$queryRawUnsafe<{ day: string; cost: number }[]>(
        `SELECT ${DAY_SQL('"createdAt"')} AS day, SUM("costUsd")::float8 AS cost FROM "AiUsage" WHERE "userId" = $1::uuid AND "createdAt" >= $2 GROUP BY 1`,
        id,
        since,
      ),
      prisma.partnerGarage.findMany({ where: { applicantId: id }, select: { id: true, name: true, city: true, status: true, createdAt: true } }),
      prisma.garageLead.groupBy({ by: ["garageId"], where: { userId: id }, _count: { _all: true } }),
    ]);
    const garages = await prisma.partnerGarage.findMany({ where: { id: { in: leads.map((l) => l.garageId) } }, select: { id: true, name: true } });
    return {
      user: userStats(stats, ecpm),
      ecpmUsd: ecpm,
      aiByTask: aiByTask
        .map((t) => ({ task: t.task, runs: t._count._all, costUsd: round(t._sum.costUsd ?? 0), searches: t._sum.searches ?? 0 }))
        .sort((a, b) => b.costUsd - a.costUsd),
      daily: dayList(30).map((day) => {
        const a = adsByDay.find((r) => r.day === day);
        return { day, adsReal: a?.real ?? 0, adsTest: a?.test ?? 0, aiCostUsd: round(aiByDay.find((r) => r.day === day)?.cost ?? 0) };
      }),
      vehicles: user.vehicles.map((v) => ({
        id: v.id,
        vin: v.vin,
        name: v.nickname ?? [v.spec.make ?? v.declaredMake, v.spec.model ?? v.declaredModel, v.spec.modelYear].filter(Boolean).join(" "),
        color: v.color,
        status: v.spec.status,
        mileageKm: v.mileageKm,
        checkins: v._count.fuelEntries,
        services: v._count.maintenanceRecords,
        createdAt: v.createdAt.toISOString(),
      })),
      listings: user.listings.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
      credits: user.creditEntries.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
      applications: applications.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
      garageContacts: leads.map((l) => ({ garageId: l.garageId, name: garages.find((g) => g.id === l.garageId)?.name ?? "?", count: l._count._all })),
    };
  });

  /** A gift of tokens from the admin (a support gesture, a test): recorded as "admin" in the ledger. */
  app.post("/admin/users/:id/credits", async (req, reply) => {
    const { id } = Id.parse(req.params);
    const parsed = Gift.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Entre 1 et 100 jetons." });
    if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) return reply.code(404).send({ error: "Compte introuvable." });
    await grantCredits(id, parsed.data.amount, "admin", `${id}|admin|${randomUUID()}`);
    req.log.info({ userId: id, amount: parsed.data.amount, by: req.user.sub }, "Admin token gift");
    const u = await prisma.user.findUniqueOrThrow({ where: { id }, select: { credits: true } });
    return { credits: u.credits };
  });

  /** Cars, newest first: what the AI found, the owner, the mileage. */
  app.get("/admin/vehicles", async (req) => {
    const { q, offset, limit } = Page.parse(req.query);
    const status = z.enum(SPEC_STATUS).optional().parse((req.query as { status?: string }).status || undefined);
    const where = {
      ...(status ? { spec: { status } } : {}),
      ...(q
        ? {
            OR: [
              { vin: { contains: q.toUpperCase() } },
              { nickname: { contains: q, mode: "insensitive" as const } },
              { declaredMake: { contains: q, mode: "insensitive" as const } },
              { declaredModel: { contains: q, mode: "insensitive" as const } },
              { spec: { make: { contains: q, mode: "insensitive" as const } } },
              { spec: { model: { contains: q, mode: "insensitive" as const } } },
              { user: { email: { contains: q, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };
    const [total, vehicles] = await Promise.all([
      prisma.vehicle.count({ where }),
      prisma.vehicle.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limit,
        select: {
          id: true,
          vin: true,
          nickname: true,
          color: true,
          mileageKm: true,
          createdAt: true,
          declaredMake: true,
          declaredModel: true,
          declaredFuel: true,
          user: { select: { id: true, email: true } },
          spec: { select: { status: true, make: true, model: true, modelYear: true, error: true, attempts: true } },
          _count: { select: { fuelEntries: true, maintenanceRecords: true } },
        },
      }),
    ]);
    return {
      total,
      vehicles: vehicles.map((v) => ({
        id: v.id,
        vin: v.vin,
        make: v.spec.make ?? v.declaredMake,
        model: v.spec.model ?? v.declaredModel,
        year: v.spec.modelYear,
        nickname: v.nickname,
        fuel: v.declaredFuel,
        color: v.color,
        status: v.spec.status,
        error: v.spec.error,
        attempts: v.spec.attempts,
        mileageKm: v.mileageKm,
        checkins: v._count.fuelEntries,
        services: v._count.maintenanceRecords,
        ownerId: v.user.id,
        ownerEmail: v.user.email,
        createdAt: v.createdAt.toISOString(),
      })),
    };
  });

  /** Sale listings by status. */
  app.get("/admin/listings", async (req) => {
    const { offset, limit } = Page.parse(req.query);
    const status = z.enum(LISTING_STATUS).optional().parse((req.query as { status?: string }).status || undefined);
    const where = status ? { status } : {};
    const [total, listings] = await Promise.all([
      prisma.carListing.count({ where }),
      prisma.carListing.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip: offset,
        take: limit,
        select: {
          id: true,
          status: true,
          title: true,
          priceTnd: true,
          city: true,
          views: true,
          carMake: true,
          carModel: true,
          carYear: true,
          mileageKm: true,
          estimateStatus: true,
          adStatus: true,
          publishedAt: true,
          soldAt: true,
          createdAt: true,
          user: { select: { id: true, email: true } },
          _count: { select: { photos: true } },
        },
      }),
    ]);
    return {
      total,
      listings: listings.map(({ user, _count, ...l }) => ({
        ...l,
        ownerId: user.id,
        ownerEmail: user.email,
        photos: _count.photos,
        publishedAt: iso(l.publishedAt),
        soldAt: iso(l.soldAt),
        createdAt: l.createdAt.toISOString(),
      })),
    };
  });

  /** The token ledger, newest first, optionally one reason. */
  app.get("/admin/ledger", async (req) => {
    const { offset, limit } = Page.parse(req.query);
    const reason = z.string().max(30).optional().parse((req.query as { reason?: string }).reason || undefined);
    const where = reason ? { reason } : {};
    const [total, entries] = await Promise.all([
      prisma.creditEntry.count({ where }),
      prisma.creditEntry.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limit,
        select: { id: true, delta: true, reason: true, balance: true, createdAt: true, user: { select: { id: true, email: true } } },
      }),
    ]);
    return { total, entries: entries.map((e) => ({ id: e.id, delta: e.delta, reason: e.reason, balance: e.balance, date: e.createdAt.toISOString(), userId: e.user.id, email: e.user.email })) };
  });

  /** The admin sets what AdMob really pays per 1,000 ads (from the AdMob dashboard): every estimate follows. */
  app.put("/admin/settings", async (req, reply) => {
    const parsed = z.object({ admobEcpmUsd: z.coerce.number().min(0).max(100) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Entre 0 et 100 $ pour 1 000 pubs." });
    await setAdmobEcpm(parsed.data.admobEcpmUsd);
    req.log.info({ admobEcpmUsd: parsed.data.admobEcpmUsd, by: req.user.sub }, "Admin setting changed");
    return { admobEcpmUsd: parsed.data.admobEcpmUsd };
  });

  /** Health: the AI job queues, and the analyses and searches that failed. */
  app.get("/admin/system", async () => {
    const queues = await Promise.all(
      [vinQueue, maintenanceQueue, priceQueue, priceEnrichQueue, listingQueue, model3dQueue].map(async (q) => {
        const c = await q.getJobCounts("waiting", "active", "delayed", "failed", "completed").catch(() => null);
        return { name: q.name, ...(c ?? {}), unavailable: c === null };
      }),
    );
    const failed = { status: "FAILED" as const };
    const [specs, plans, prices, counts] = await Promise.all([
      prisma.vehicleSpec.findMany({ where: failed, orderBy: { updatedAt: "desc" }, take: 20, select: { vin: true, make: true, model: true, error: true, attempts: true, updatedAt: true } }),
      prisma.maintenancePlan.findMany({ where: failed, orderBy: { updatedAt: "desc" }, take: 20, select: { key: true, error: true, attempts: true, updatedAt: true } }),
      prisma.partPrices.findMany({ where: failed, orderBy: { updatedAt: "desc" }, take: 20, select: { key: true, error: true, attempts: true, updatedAt: true } }),
      Promise.all([prisma.vehicleSpec.count(), prisma.maintenancePlan.count(), prisma.partPrices.count(), prisma.carModel3D.count(), prisma.aiUsage.count()]),
    ]);
    const dates = <T extends { updatedAt: Date }>(rows: T[]) => rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
    return {
      config: {
        nodeEnv: config.NODE_ENV,
        devRewards: config.ALLOW_DEV_REWARDS && config.NODE_ENV !== "production",
        claudeModel: config.CLAUDE_MODEL,
        claudeFastModel: config.CLAUDE_FAST_MODEL,
        ecpmUsd: await getAdmobEcpm(),
        prices: creditPrices(),
      },
      queues,
      cache: { specs: counts[0], plans: counts[1], prices: counts[2], models3d: counts[3], aiCalls: counts[4] },
      failures: { specs: dates(specs), plans: dates(plans), prices: dates(prices) },
    };
  });
}
