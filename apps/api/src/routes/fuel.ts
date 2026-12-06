import type { FastifyInstance, FastifyBaseLogger } from "fastify";
import { z } from "zod";
import { fuelNormFor, type NormCar } from "../agent/fuelNormAgent.js";
import type { VehicleProfile } from "../agent/schema.js";
import { checkinDate } from "../lib/checkinDate.js";
import { computeConsumption, estimateNorm, judge, PUMP_PRICE_TND, saneNorm, type Norm } from "../lib/consumption.js";
import { prisma } from "../lib/db.js";
import { vehicleFuel, type Fuel } from "../lib/fuel.js";
import { logEvent } from "../lib/history.js";
import { registeredSince, type PlanItem } from "../lib/maintenance.js";
import { buildOilLog, drivingRate, oilChangeDate } from "../lib/oilLog.js";
import { maintenanceKey } from "../maintenanceJobs.js";
import type { Prisma } from "../generated/prisma/client.js";

const IdParams = z.object({ id: z.uuid() });
const EntryParams = z.object({ id: z.uuid(), entryId: z.uuid() });

/** The same check-in sent again this soon is a double tap, not a second fill. */
const DOUBLE_TAP_MS = 10 * 60_000;

const CheckinBody = z
  .object({
    odometerKm: z.number().int().min(0).max(2_000_000),
    /** Fuel put in since the last check-in, in liters... */
    liters: z.number().min(0).max(400).optional(),
    /** ...or what it cost (TND), turned into liters with the price per liter. */
    amountTnd: z.number().min(0).max(5000).optional(),
    priceTnd: z.number().min(0.3).max(10).optional(),
    /**
     * When the owner typed it, if earlier than now: the phone's home-screen
     * widget keeps check-ins on the phone and the app sends them later.
     */
    recordedAt: z.iso.datetime().optional(),
  })
  .refine((b) => b.liters === undefined || b.amountTnd === undefined, { message: "Litres ou montant, pas les deux." });

/** A week of check-ins: the reminder shows again after 6 days. */
const DUE_AFTER_MS = 6 * 86_400_000;

const round2 = (n: number) => Math.round(n * 100) / 100;

type VehicleRow = Prisma.VehicleGetPayload<{ include: { spec: true } }>;
type PlanRow = Prisma.MaintenancePlanGetPayload<object>;

function profileOf(v: VehicleRow): VehicleProfile | null {
  return v.spec.status === "READY" ? (v.spec.data as unknown as VehicleProfile | null) : null;
}

function fuelOf(v: VehicleRow): Fuel | null {
  return vehicleFuel(v.declaredFuel, profileOf(v)?.engine?.fuelType);
}

/* ------------------------------ Normal consumption ------------------------------ */

const running = new Set<string>();

/** Asks the AI once per car version (in the background); the estimate is shown meanwhile. */
function startNorm(key: string, car: NormCar, log: FastifyBaseLogger) {
  if (running.has(key)) return;
  running.add(key);
  void (async () => {
    try {
      await prisma.fuelNorm.upsert({ where: { key }, update: { status: "PENDING", error: null, attempts: { increment: 1 } }, create: { key, attempts: 1 } });
      const ai = await fuelNormFor(car);
      const norm = { officialL100: ai.officialL100, lowL100: ai.lowL100, highL100: ai.highL100 };
      if (!saneNorm(norm)) throw new Error(`Implausible norm ${JSON.stringify(norm)}`);
      await prisma.fuelNorm.update({ where: { key }, data: { status: "READY", data: { ...norm, confidence: ai.confidence } } });
      log.info({ key, ...norm }, "Fuel norm ready");
    } catch (err) {
      log.warn({ key, err: (err as Error).message }, "Fuel norm failed");
      await prisma.fuelNorm.update({ where: { key }, data: { status: "FAILED", error: (err as Error).message.slice(0, 500) } }).catch(() => {});
    } finally {
      running.delete(key);
    }
  })();
}

async function normFor(v: VehicleRow, fuel: Fuel | null, log: FastifyBaseLogger): Promise<{ norm: Norm | null; pending: boolean }> {
  const p = profileOf(v);
  const estimate = estimateNorm(
    {
      displacementL: p?.engine?.displacementL ?? null,
      powerHp: p?.engine?.powerHp ?? null,
      bodyType: p?.bodyType ?? null,
      modelYear: p?.modelYear ?? null,
      transmission: p?.transmission ?? null,
    },
    fuel,
  );
  if (!estimate || !p || !fuel) return { norm: estimate, pending: false };
  const base = maintenanceKey(p);
  if (!base || !p.make || !p.model) return { norm: estimate, pending: false };
  const key = `${base}|${fuel.toLowerCase()}`.slice(0, 270);

  const row = await prisma.fuelNorm.findUnique({ where: { key } });
  if (row?.status === "READY" && row.data) {
    const d = row.data as { officialL100: number | null; lowL100: number; highL100: number };
    return { norm: { officialL100: d.officialL100, lowL100: d.lowL100, highL100: d.highL100, source: "ai" }, pending: false };
  }
  const age = row ? Date.now() - row.updatedAt.getTime() : Infinity;
  const stuck = row?.status === "PENDING" && age > 5 * 60_000;
  const retry = row?.status === "FAILED" && row.attempts < 3 && age > 10 * 60_000;
  if (!row || stuck || retry) {
    startNorm(
      key,
      {
        make: p.make,
        model: p.model,
        generation: p.generation,
        modelYear: p.modelYear,
        engine: p.engine?.description ?? null,
        displacementL: p.engine?.displacementL ?? null,
        powerHp: p.engine?.powerHp ?? null,
        fuel,
        transmission: p.transmission,
        bodyType: p.bodyType,
      },
      log,
    );
  }
  return { norm: estimate, pending: !row || row.status === "PENDING" || stuck || retry };
}

/**
 * The next oil change of a car (phone widget): when it is due (by time, or
 * at the car's usual pace), at what mileage, and how far it is.
 */
function nextOilChange(
  v: VehicleRow & { maintenanceRecords: Prisma.MaintenanceRecordGetPayload<object>[]; fuelEntries: { createdAt: Date; odometerKm: number }[] },
  plan: PlanRow | undefined,
  fuel: Fuel | null,
  now = new Date(),
) {
  if (!plan || !Array.isArray(plan.items) || v.mileageKm === null || fuel === "Électrique") return null;
  const since = registeredSince(v);
  const log = buildOilLog(plan.items as unknown as PlanItem[], v.maintenanceRecords, v.mileageKm, since, now);
  if (!log.next) return null;
  const pace = drivingRate(v.fuelEntries.map((e) => ({ date: e.createdAt, odometerKm: e.odometerKm })), v.mileageKm, since, now);
  // Share of the interval used, for the widget's gauge: from the last oil change, else from the plan's interval.
  const interval = log.item?.intervalKm;
  const used = log.next.used ?? (interval && log.next.kmLeft !== null ? Math.max(0, Math.round((1 - log.next.kmLeft / interval) * 100) / 100) : null);
  return { status: log.next.status, dueKm: log.next.nextDueKm, kmLeft: log.next.kmLeft, date: oilChangeDate(log.next, pace, now), used };
}

/* ------------------------------------ Routes ------------------------------------ */

/**
 * Weekly check-in (odometer + fuel put in) and the consumption it gives:
 * average L/100 km, cost per 100 km, and whether it is normal for the car.
 */
export async function fuelRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  async function summary(v: VehicleRow, log: FastifyBaseLogger) {
    const fuel = fuelOf(v);
    const rows = await prisma.fuelEntry.findMany({ where: { vehicleId: v.id }, orderBy: [{ odometerKm: "desc" }, { createdAt: "desc" }], take: 60 });
    const consumption = computeConsumption(rows.map((r) => ({ date: r.createdAt, odometerKm: r.odometerKm, liters: r.liters })));
    const { norm, pending } = await normFor(v, fuel, log);
    const lastPrice = rows.find((r) => r.priceTnd !== null)?.priceTnd ?? null;
    const price = lastPrice ?? (fuel ? (PUMP_PRICE_TND[fuel] ?? null) : null);
    const last = rows[0] ?? null;
    return {
      vehicleId: v.id,
      fuel,
      electric: fuel === "Électrique",
      /** Price per liter to suggest: the last one typed, else the pump price. */
      priceTnd: price,
      pumpPriceTnd: fuel ? (PUMP_PRICE_TND[fuel] ?? null) : null,
      mileageKm: v.mileageKm,
      lastCheckinAt: last?.createdAt.toISOString() ?? null,
      due: !last || Date.now() - last.createdAt.getTime() > DUE_AFTER_MS,
      consumption: { ...consumption, periods: consumption.periods.slice(-8) },
      costPer100Tnd: consumption.avgL100 !== null && price !== null ? round2((consumption.avgL100 * price)) : null,
      norm,
      normPending: pending,
      verdict: consumption.avgL100 !== null && norm ? judge(consumption.avgL100, norm) : null,
      entries: rows.slice(0, 20).map((r) => ({
        id: r.id,
        date: r.createdAt.toISOString(),
        odometerKm: r.odometerKm,
        liters: r.liters,
        amountTnd: r.amountTnd,
        priceTnd: r.priceTnd,
      })),
    };
  }

  async function ownVehicle(id: string, userId: string) {
    return prisma.vehicle.findFirst({ where: { id, userId }, include: { spec: true } });
  }

  /**
   * The weekly check-in of every car: which ones are due, and their
   * consumption (garage reminder, home widgets of the app and the phone).
   */
  app.get("/checkins", async (req) => {
    const vehicles = await prisma.vehicle.findMany({
      where: { userId: req.user.sub },
      include: {
        spec: true,
        maintenanceRecords: true,
        fuelEntries: { orderBy: [{ odometerKm: "desc" }, { createdAt: "desc" }], take: 12, select: { createdAt: true, odometerKm: true, liters: true, priceTnd: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    const planKey = (v: VehicleRow) => {
      const p = profileOf(v);
      return p ? maintenanceKey(p) : null;
    };
    const keys = [...new Set(vehicles.map(planKey).filter((k): k is string => !!k))];
    const plans = new Map((await prisma.maintenancePlan.findMany({ where: { key: { in: keys }, status: "READY" } })).map((p) => [p.key, p]));
    const items = await Promise.all(
      vehicles.map(async (v) => {
        const fuel = fuelOf(v);
        const last = v.fuelEntries.reduce<Date | null>((d, e) => (!d || e.createdAt > d ? e.createdAt : d), null);
        const consumption = computeConsumption(v.fuelEntries.map((e) => ({ date: e.createdAt, odometerKm: e.odometerKm, liters: e.liters })));
        const norm = consumption.avgL100 !== null ? (await normFor(v, fuel, req.log)).norm : null;
        return {
          vehicleId: v.id,
          fuel,
          mileageKm: v.mileageKm,
          lastCheckinAt: last?.toISOString() ?? null,
          due: !last || Date.now() - last.getTime() > DUE_AFTER_MS,
          avgL100: consumption.avgL100,
          verdict: consumption.avgL100 !== null && norm ? judge(consumption.avgL100, norm) : null,
          oil: nextOilChange(v, plans.get(planKey(v) ?? ""), fuel),
          /** Price per liter to suggest (phone widget): the last one typed, else the pump price. */
          priceTnd: v.fuelEntries.find((e) => e.priceTnd !== null)?.priceTnd ?? (fuel ? (PUMP_PRICE_TND[fuel] ?? null) : null),
        };
      }),
    );
    return { items };
  });

  app.get("/vehicles/:id/fuel-log", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const v = await ownVehicle(id, req.user.sub);
    if (!v) return reply.code(404).send({ error: "Véhicule introuvable." });
    return summary(v, req.log);
  });

  app.post("/vehicles/:id/fuel-log", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const parsed = CheckinBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Valeurs invalides." });
    const body = parsed.data;
    const v = await ownVehicle(id, req.user.sub);
    if (!v) return reply.code(404).send({ error: "Véhicule introuvable." });
    const fuel = fuelOf(v);

    // One check-in at a time per car: a double tap (or a retry racing the
    // first send) must not save it twice.
    type Outcome = { saved: boolean } | { status: number; body: Record<string, unknown> };
    const outcome: Outcome = await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`checkin:${id}`}))`;

        // Sent again after a lost answer (same reading, same typing date): already saved.
        if (body.recordedAt) {
          const same = await tx.fuelEntry.findFirst({ where: { vehicleId: id, odometerKm: body.odometerKm, createdAt: new Date(body.recordedAt) } });
          if (same) return { saved: false };
        }

        const last = await tx.fuelEntry.findFirst({ where: { vehicleId: id }, orderBy: [{ odometerKm: "desc" }, { createdAt: "desc" }] });
        // The same reading and fuel again within minutes: a double tap, already saved.
        if (
          last &&
          !body.recordedAt &&
          last.odometerKm === body.odometerKm &&
          Date.now() - last.createdAt.getTime() < DOUBLE_TAP_MS &&
          (last.amountTnd ?? 0) === (body.amountTnd ?? 0) &&
          (body.amountTnd ? true : Math.abs(last.liters - (body.liters ?? 0)) < 0.01)
        ) {
          return { saved: false };
        }
        const at = checkinDate(body.recordedAt, last?.createdAt ?? null);
        const floor = Math.max(last?.odometerKm ?? 0, v.mileageKm ?? 0);
        if (body.odometerKm < floor) {
          return { status: 400, body: { error: `Le kilométrage ne peut pas baisser : le dernier relevé est ${floor.toLocaleString("fr-FR")} km.`, code: "KM_LOWER", lastKm: floor } };
        }
        if (last) {
          const days = Math.max(1, (at.getTime() - last.createdAt.getTime()) / 86_400_000);
          if (body.odometerKm - last.odometerKm > Math.max(3000, days * 1500)) {
            return { status: 400, body: { error: "Ce kilométrage paraît trop élevé depuis le dernier relevé. Vérifiez le compteur.", code: "KM_JUMP" } };
          }
        }

        let liters = body.liters ?? 0;
        let priceTnd: number | null = null;
        if (body.amountTnd !== undefined && body.amountTnd > 0) {
          // Not typed (phone widget): the last price typed, else the pump price.
          const lastPrice = body.priceTnd ? null : await tx.fuelEntry.findFirst({ where: { vehicleId: id, priceTnd: { not: null } }, orderBy: { createdAt: "desc" } });
          priceTnd = body.priceTnd ?? lastPrice?.priceTnd ?? (fuel ? (PUMP_PRICE_TND[fuel] ?? null) : null);
          if (priceTnd === null) return { status: 400, body: { error: "Indiquez le prix du litre.", code: "NEED_PRICE" } };
          liters = body.amountTnd / priceTnd;
        } else if (body.priceTnd !== undefined) {
          priceTnd = body.priceTnd;
        }

        await tx.fuelEntry.create({
          data: {
            vehicleId: id,
            odometerKm: body.odometerKm,
            liters: round2(liters),
            amountTnd: body.amountTnd !== undefined && body.amountTnd > 0 ? body.amountTnd : null,
            priceTnd,
            fuel: fuel ?? "Inconnu",
            createdAt: at,
          },
        });
        return { saved: true };
      },
      { timeout: 15_000 },
    );
    if ("status" in outcome) return reply.code(outcome.status).send(outcome.body);
    if (!outcome.saved) return reply.code(200).send(await summary(v, req.log));
    if (v.mileageKm === null || body.odometerKm > v.mileageKm) {
      await prisma.vehicle.update({ where: { id }, data: { mileageKm: body.odometerKm, mileageUpdatedAt: new Date() } });
      await logEvent(id, "mileage_updated", { fromKm: v.mileageKm, toKm: body.odometerKm });
    }
    const fresh = await ownVehicle(id, req.user.sub);
    return reply.code(201).send(await summary(fresh!, req.log));
  });

  /** Removes a mistaken check-in (the car's mileage is kept). */
  app.delete("/vehicles/:id/fuel-log/:entryId", async (req, reply) => {
    const { id, entryId } = EntryParams.parse(req.params);
    const v = await ownVehicle(id, req.user.sub);
    if (!v) return reply.code(404).send({ error: "Véhicule introuvable." });
    const { count } = await prisma.fuelEntry.deleteMany({ where: { id: entryId, vehicleId: id } });
    if (count === 0) return reply.code(404).send({ error: "Relevé introuvable." });
    return summary(v, req.log);
  });
}
