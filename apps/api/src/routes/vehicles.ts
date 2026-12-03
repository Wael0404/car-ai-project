import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { config } from "../config.js";
import { z } from "zod";
import { prisma } from "../lib/db.js";
import { assetUrl, modelKey, resolveModel3D, type CatalogRow } from "../lib/model3d.js";
import { conflictsWithFuel, FUELS, normalizeFuel, planItemFitsFuel, vehicleFuel, withDeclaredFuel } from "../lib/fuel.js";
import { ensureSignupBonus, isPriceUnlockValid, keyTag, NotEnoughCredits, spendCredits } from "../lib/credits.js";
import { indicativeFile } from "../lib/indicativePhotos.js";
import { brandFromTitle, guessPart } from "../lib/parts.js";
import { enqueueVinResearch } from "../lib/queue.js";
import { normalizeCode } from "../lib/specReuse.js";
import { buildReport, logEvent } from "../lib/history.js";
import { buildOilLog } from "../lib/oilLog.js";
import { computeDue, parseRegistrationDate, parseServiceDate, type PlanItem } from "../lib/maintenance.js";
import { ensureMaintenancePlan, maintenanceKey } from "../maintenanceJobs.js";
import { getOrQueuePrices, type StoredOffer } from "../priceJobs.js";
import { deleteListingPhotos } from "../saleJobs.js";
import type { VehicleProfile } from "../agent/schema.js";
import { isManualKey, newManualKey, validateVin } from "../lib/vin.js";
import type { Prisma } from "../generated/prisma/client.js";

const MAX_VEHICLES_PER_USER = 10;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((s) => (s ? s : undefined));

/** What the owner reads on the registration card (all optional). */
const OwnerHintsBody = z.object({
  make: optionalText(40),
  model: optionalText(60),
  variant: optionalText(80),
  firstRegistration: optionalText(10),
  /** Box P.3 of the card (ES, GO, Essence, Diesel...). */
  fuel: optionalText(20),
  /** Added without the carte grise: the year, engine and gearbox picked in the app. */
  year: z
    .number()
    .int()
    .min(1950)
    .max(new Date().getFullYear() + 1)
    .optional(),
  engine: optionalText(60),
  gearbox: z.enum(["manual", "automatic"]).optional(),
});

const AddVehicleBody = OwnerHintsBody.extend({
  /** Absent when the car is added without its carte grise ("manual"). */
  vin: z.string().min(11).max(25).optional(),
  manual: z.boolean().optional(),
  nickname: z.string().trim().min(1).max(60).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});
const UpdateVehicleBody = z.object({
  nickname: z.string().trim().min(1).max(60).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  mileageKm: z.number().int().min(0).max(2_000_000).optional(),
});
const ItemParams = IdParamsShape().extend({ itemId: z.string().min(1).max(60) });
const DoneBody = z.object({
  km: z.number().int().min(0).max(2_000_000).optional(),
  costTnd: z.number().min(0).max(1_000_000).optional(),
  note: z.string().trim().max(300).optional(),
  /** Day the service was done (YYYY-MM-DD), for services entered afterwards. Default: today. */
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const RecordParams = IdParamsShape().extend({ recordId: z.uuid() });
const FuelBody = z.object({ fuel: z.string().trim().min(2).max(20) });

/** 402 body when the owner has not enough tokens: the app offers a rewarded ad. */
const noCredits = (err: NotEnoughCredits) => ({
  error: "Pas assez de jetons.",
  code: "NO_CREDITS",
  needed: err.needed,
  balance: err.balance,
});

/** Plan items for this car's fuel (no spark plugs on a diesel...). Unknown fuel: all. */
function fuelItems(items: PlanItem[], v: { declaredFuel: string | null; spec: { data: unknown } }): PlanItem[] {
  const fuel = vehicleFuel(v.declaredFuel, (v.spec.data as { engine?: { fuelType?: string | null } } | null)?.engine?.fuelType);
  return items.filter((i) => planItemFitsFuel(i, fuel));
}

function IdParamsShape() {
  return z.object({ id: z.uuid() });
}
const IdParams = z.object({ id: z.uuid() });

type VehicleWithSpec = Prisma.VehicleGetPayload<{ include: { spec: true } }>;

/** Public shape of a vehicle, as the mobile app receives it. */
/**
 * The worker queues the 3D search right after the profile is ready. Until its
 * row exists, report "searching" so the app keeps polling and shows the model
 * as soon as it is found or generated.
 */
const SEARCH_PENDING: CatalogRow = {
  status: "SEARCHING",
  sketchfabUid: null,
  exactMatch: false,
  source: "sketchfab",
  glbFile: null,
  photos: null,
  title: null,
  author: null,
  license: null,
  viewerUrl: null,
  thumbnailUrl: null,
};

type Profile = {
  make?: string | null;
  model?: string | null;
  generation?: string | null;
  bodyVariant?: string | null;
} | null;

function catalogKey(v: VehicleWithSpec): string | null {
  const p = v.spec.data as Profile;
  return p?.make && p.model ? modelKey(p.make, p.model, p.generation ?? null, p.bodyVariant ?? null) : null;
}

/** Loads the 3D catalog rows of these vehicles in one query. */
async function loadCatalog(vehicles: VehicleWithSpec[]): Promise<Map<string, CatalogRow>> {
  const keys = [...new Set(vehicles.map(catalogKey).filter((k): k is string => k !== null))];
  if (keys.length === 0) return new Map();
  const rows = await prisma.carModel3D.findMany({ where: { key: { in: keys } } });
  return new Map(rows.map((r) => [r.key, r]));
}

/** When the car was first registered: the carte grise, else the middle of the year picked by the owner. */
function registeredSince(v: { firstRegistration: string | null; declaredYear: number | null }): Date | null {
  return parseRegistrationDate(v.firstRegistration) ?? (v.declaredYear ? new Date(v.declaredYear, 6, 1) : null);
}

function toDto(v: VehicleWithSpec, catalog: Map<string, CatalogRow>) {
  const key = catalogKey(v);
  const spec = v.spec;
  const manual = isManualKey(v.vin);
  return {
    id: v.id,
    /** Null for a car added without its carte grise. */
    vin: manual ? null : v.vin,
    manual,
    nickname: v.nickname,
    color: v.color,
    mileageKm: v.mileageKm,
    declared: {
      make: v.declaredMake,
      model: v.declaredModel,
      variant: v.declaredVariant,
      firstRegistration: v.firstRegistration,
      fuel: v.declaredFuel,
      year: v.declaredYear,
      engine: v.declaredEngine,
      gearbox: v.declaredGearbox,
    },
    /** Essence / Diesel...: the owner's card first, then the research. Null = to ask. */
    fuel: vehicleFuel(v.declaredFuel, (spec?.status === "READY" ? (spec.data as { engine?: { fuelType?: string | null } } | null) : null)?.engine?.fuelType),
    createdAt: v.createdAt,
    status: spec?.status ?? "PENDING",
    profile: spec?.status === "READY" ? spec.data : null,
    model3d:
      spec?.status === "READY"
        ? resolveModel3D({
            make: spec.make,
            model: spec.model,
            modelYear: spec.modelYear,
            generation: (spec.data as Profile)?.generation ?? null,
            bodyType: spec.bodyType,
          }, key ? (catalog.get(key) ?? SEARCH_PENDING) : null)
        : null,
  };
}

export async function vehicleRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/vehicles", async (req) => {
    const vehicles = await prisma.vehicle.findMany({
      where: { userId: req.user.sub },
      include: { spec: true },
      orderBy: { createdAt: "asc" },
    });
    const catalog = await loadCatalog(vehicles);
    return vehicles.map((v) => toDto(v, catalog));
  });

  app.get("/vehicles/:id", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const vehicle = await prisma.vehicle.findFirst({
      where: { id, userId: req.user.sub },
      include: { spec: true },
    });
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    return toDto(vehicle, await loadCatalog([vehicle]));
  });

  /** Adds a car. The AI research runs in the background; poll GET /vehicles/:id. */
  app.post("/vehicles", async (req, reply) => {
    const body = AddVehicleBody.parse(req.body);
    let vin: string;
    if (body.manual) {
      // No carte grise: the owner picked the car in lists; it gets a key in place of the VIN.
      if (!body.make || !body.model || !body.year || !body.fuel) {
        return reply.code(400).send({ error: "Choisissez la marque, le modèle, l'année et le carburant." });
      }
      vin = newManualKey();
    } else {
      const check = validateVin(body.vin ?? "");
      if (!check.valid) return reply.code(400).send({ error: check.reason });
      vin = check.vin;
    }
    const userId = req.user.sub;
    // Codes normalised so identical registrations match (see lib/specReuse.ts).
    const hints = {
      make: normalizeCode(body.make),
      model: normalizeCode(body.model),
      variant: normalizeCode(body.variant),
      firstRegistration: body.firstRegistration,
      fuel: normalizeFuel(body.fuel) ?? undefined,
      year: body.year,
      engine: body.engine,
      gearbox: body.gearbox,
    };

    const count = await prisma.vehicle.count({ where: { userId } });
    if (count >= MAX_VEHICLES_PER_USER) {
      return reply.code(400).send({ error: `Maximum ${MAX_VEHICLES_PER_USER} véhicules par compte.` });
    }
    // Already in this account: say so before charging anything.
    if (await prisma.vehicle.findFirst({ where: { userId, vin }, select: { id: true } })) {
      return reply.code(409).send({ error: "Cette voiture est déjà dans votre compte." });
    }
    // Every add can run the AI analysis: it costs tokens each time, even for
    // a car already known. Refunded if the analysis fails.
    await ensureSignupBonus(userId);
    try {
      await spendCredits(userId, config.CREDIT_COST_VEHICLE, "vehicle_analysis", `${userId}|add-${randomUUID()}|${vin}`);
    } catch (err) {
      if (err instanceof NotEnoughCredits) return reply.code(402).send(noCredits(err));
      throw err;
    }

    // The spec is shared by VIN: create it once, research it once.
    const spec = await prisma.vehicleSpec.upsert({ where: { vin }, update: {}, create: { vin } });
    if (spec.status !== "READY") {
      if (spec.status === "FAILED") {
        await prisma.vehicleSpec.update({ where: { vin }, data: { status: "PENDING", error: null } });
      }
      await enqueueVinResearch(vin, hints);
    }

    try {
      const vehicle = await prisma.vehicle.create({
        data: {
          userId,
          vin,
          nickname: body.nickname ?? null,
          color: body.color ?? "#9aa0a6",
          declaredMake: hints.make ?? null,
          declaredModel: hints.model ?? null,
          declaredVariant: hints.variant ?? null,
          firstRegistration: hints.firstRegistration ?? null,
          declaredFuel: hints.fuel ?? null,
          declaredYear: hints.year ?? null,
          declaredEngine: hints.engine ?? null,
          declaredGearbox: hints.gearbox ?? null,
        },
        include: { spec: true },
      });
      await logEvent(
        vehicle.id,
        "vehicle_added",
        body.manual ? { manual: true, nickname: vehicle.nickname, color: vehicle.color } : { vin, nickname: vehicle.nickname, color: vehicle.color },
      );
      return reply.code(201).send(toDto(vehicle, await loadCatalog([vehicle])));
    } catch (err) {
      if ((err as { code?: string }).code === "P2002") {
        return reply.code(409).send({ error: "Cette voiture est déjà dans votre compte." });
      }
      throw err;
    }
  });

  app.patch("/vehicles/:id", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const body = UpdateVehicleBody.parse(req.body);
    const before = await prisma.vehicle.findFirst({ where: { id, userId: req.user.sub } });
    if (!before) return reply.code(404).send({ error: "Véhicule introuvable." });
    const data = body.mileageKm === undefined ? body : { ...body, mileageUpdatedAt: new Date() };
    await prisma.vehicle.update({ where: { id }, data });

    // History: one entry per real change.
    if (body.mileageKm !== undefined && body.mileageKm !== before.mileageKm) {
      await logEvent(id, "mileage_updated", { fromKm: before.mileageKm, toKm: body.mileageKm });
    }
    if (body.color !== undefined && body.color !== before.color) {
      await logEvent(id, "color_changed", { from: before.color, to: body.color });
    }
    if (body.nickname !== undefined && body.nickname !== before.nickname) {
      await logEvent(id, "nickname_changed", { from: before.nickname, to: body.nickname });
    }
    const vehicle = await prisma.vehicle.findUniqueOrThrow({ where: { id }, include: { spec: true } });
    return toDto(vehicle, await loadCatalog([vehicle]));
  });

  /**
   * Runs the agent again for this car, with the make/model/type the owner
   * read on the registration card (corrects a wrong identification).
   * A new AI analysis: costs the same tokens as adding a car (refunded if it fails).
   */
  app.post(
    "/vehicles/:id/research",
    { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } },
    async (req, reply) => {
      const { id } = IdParams.parse(req.params);
      const raw = OwnerHintsBody.parse(req.body ?? {});
      const hints = {
        ...raw,
        make: normalizeCode(raw.make),
        model: normalizeCode(raw.model),
        variant: normalizeCode(raw.variant),
        fuel: normalizeFuel(raw.fuel) ?? undefined,
      };
      const vehicle = await prisma.vehicle.findFirst({ where: { id, userId: req.user.sub }, include: { spec: true } });
      if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
      if (vehicle.spec.status === "PENDING") return reply.code(409).send({ error: "Recherche déjà en cours." });
      hints.year ??= vehicle.declaredYear ?? undefined;
      hints.engine ??= vehicle.declaredEngine ?? undefined;
      hints.gearbox ??= (vehicle.declaredGearbox as "manual" | "automatic" | null) ?? undefined;
      try {
        // Unique per run; ends with the VIN so a failed run is refunded like the others.
        await spendCredits(req.user.sub, config.CREDIT_COST_VEHICLE, "vehicle_analysis", `${req.user.sub}|research-${randomUUID()}|${vehicle.vin}`);
      } catch (err) {
        if (err instanceof NotEnoughCredits) return reply.code(402).send(noCredits(err));
        throw err;
      }

      await prisma.vehicle.update({
        where: { id },
        data: {
          declaredMake: hints.make ?? null,
          declaredModel: hints.model ?? null,
          declaredVariant: hints.variant ?? null,
          firstRegistration: hints.firstRegistration ?? null,
          declaredFuel: hints.fuel ?? null,
          declaredYear: hints.year ?? null,
          declaredEngine: hints.engine ?? null,
          declaredGearbox: hints.gearbox ?? null,
        },
      });
      await prisma.vehicleSpec.update({ where: { vin: vehicle.vin }, data: { status: "PENDING", error: null } });
      await enqueueVinResearch(vehicle.vin, hints);
      await logEvent(id, "info_corrected", { ...hints });
      return reply.code(202).send({ ok: true });
    },
  );

  /**
   * "Essence ou diesel ?": the owner answers from the card (box P.3). The
   * card wins over the research: the car's profile is corrected and its
   * maintenance plan made for this fuel (one cheap AI run if not known yet).
   */
  app.post("/vehicles/:id/fuel", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const { fuel: raw } = FuelBody.parse(req.body ?? {});
    const fuel = normalizeFuel(raw);
    if (!fuel) return reply.code(400).send({ error: `Carburant inconnu. Choisissez : ${FUELS.join(", ")}.` });
    const vehicle = await prisma.vehicle.findFirst({ where: { id, userId: req.user.sub }, include: { spec: true } });
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });

    // Each answer can run the AI (a maintenance plan for this fuel): it costs
    // tokens every time, refunded if that plan fails.
    const profile = vehicle.spec.status === "READY" ? (vehicle.spec.data as unknown as VehicleProfile | null) : null;
    const planKey = profile ? maintenanceKey(withDeclaredFuel(profile, fuel)) : null;
    try {
      await spendCredits(req.user.sub, config.CREDIT_COST_VEHICLE, "fuel_update", `${req.user.sub}|${keyTag(planKey ?? vehicle.vin)}|${randomUUID()}`);
    } catch (err) {
      if (err instanceof NotEnoughCredits) return reply.code(402).send(noCredits(err));
      throw err;
    }

    await prisma.vehicle.update({ where: { id }, data: { declaredFuel: fuel } });
    if (profile && normalizeFuel(profile.engine?.fuelType) !== fuel) {
      const fixed = withDeclaredFuel(profile, fuel);
      await prisma.vehicleSpec.update({ where: { vin: vehicle.vin }, data: { data: fixed as object } });
      await ensureMaintenancePlan(fixed, req.log as unknown as Parameters<typeof ensureMaintenancePlan>[1]);
    }
    if (normalizeFuel(vehicle.declaredFuel) !== fuel) await logEvent(id, "info_corrected", { fuel });
    const updated = await prisma.vehicle.findUniqueOrThrow({ where: { id }, include: { spec: true } });
    return toDto(updated, await loadCatalog([updated]));
  });

  /**
   * Maintenance: the shared plan of this car version + this owner's mileage
   * and "done" marks -> what to do now, soon, later. No AI call here.
   */
  app.get("/vehicles/:id/maintenance", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const vehicle = await prisma.vehicle.findFirst({
      where: { id, userId: req.user.sub },
      include: { spec: true, maintenanceRecords: true },
    });
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    if (vehicle.spec.status !== "READY" || !vehicle.spec.data) return { status: "PENDING", mileageKm: vehicle.mileageKm, items: [] };

    const key = maintenanceKey(vehicle.spec.data as unknown as VehicleProfile);
    const plan = key ? await prisma.maintenancePlan.findUnique({ where: { key } }) : null;
    if (!plan || plan.status !== "READY" || !Array.isArray(plan.items)) {
      return { status: plan?.status === "FAILED" ? "FAILED" : "PENDING", mileageKm: vehicle.mileageKm, items: [] };
    }
    const items =
      vehicle.mileageKm === null
        ? []
        : computeDue(
            fuelItems(plan.items as unknown as PlanItem[], vehicle),
            vehicle.mileageKm,
            vehicle.maintenanceRecords,
            registeredSince(vehicle),
          );
    return {
      status: "READY",
      mileageKm: vehicle.mileageKm,
      notes: plan.notes,
      confidence: plan.confidence,
      planSize: (plan.items as unknown[]).length,
      items,
    };
  });

  /**
   * "Carnet de vidange": each oil change (date, km, cost, done with it) and
   * what is left before the next one. No AI call.
   */
  app.get("/vehicles/:id/oil-log", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const vehicle = await prisma.vehicle.findFirst({
      where: { id, userId: req.user.sub },
      include: { spec: true, maintenanceRecords: true },
    });
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    const profile = vehicle.spec.status === "READY" ? (vehicle.spec.data as unknown as VehicleProfile | null) : null;
    const key = profile ? maintenanceKey(profile) : null;
    const plan = key ? await prisma.maintenancePlan.findUnique({ where: { key } }) : null;
    if (!plan || plan.status !== "READY" || !Array.isArray(plan.items)) {
      // FAILED stops the app from polling (car not identified, or no plan).
      const failed = vehicle.spec.status === "FAILED" || plan?.status === "FAILED";
      return {
        status: failed ? "FAILED" : "PENDING",
        item: null,
        mileageKm: vehicle.mileageKm,
        next: null,
        entries: [],
      };
    }
    const log = buildOilLog(
      plan.items as unknown as PlanItem[],
      vehicle.maintenanceRecords,
      vehicle.mileageKm,
      registeredSince(vehicle),
    );
    return { status: "READY", ...log };
  });

  /** The car, its profile, plan key and the maintenance item of a prices request (or null: 404 sent). */
  async function itemContext(req: FastifyRequest, reply: FastifyReply) {
    const { id, itemId } = ItemParams.parse(req.params);
    const vehicle = await prisma.vehicle.findFirst({ where: { id, userId: req.user.sub }, include: { spec: true } });
    if (!vehicle) {
      await reply.code(404).send({ error: "Véhicule introuvable." });
      return null;
    }
    const profile = vehicle.spec.data as unknown as VehicleProfile | null;
    const planKey = profile ? maintenanceKey(profile) : null;
    const plan = planKey ? await prisma.maintenancePlan.findUnique({ where: { key: planKey } }) : null;
    const item = Array.isArray(plan?.items) ? (plan!.items as unknown as PlanItem[]).find((i) => i.id === itemId) : undefined;
    if (!profile || !planKey || !item) {
      await reply.code(404).send({ error: "Élément d'entretien introuvable." });
      return null;
    }
    return { vehicle, profile, item, key: `${planKey}|${itemId}` };
  }

  /** Prices + labour for one item, once unlocked (shared cache: looked up by the AI only when missing). */
  async function pricesPayload(ctx: NonNullable<Awaited<ReturnType<typeof itemContext>>>) {
    const { vehicle, profile, item, key } = ctx;
    const { row, enriching } = await getOrQueuePrices(key, profile, item);
    const fuel = vehicleFuel(vehicle.declaredFuel, profile.engine?.fuelType);
    const offers = (Array.isArray(row.offers) ? (row.offers as unknown as StoredOffer[]) : []).filter(
      (o) => !conflictsWithFuel(`${o.product} ${o.part ?? ""}`, fuel),
    );
    return {
      status: row.status,
      fuel,
      offers: offers.map((o) => {
        const part = o.part || guessPart(o.product);
        // Its own photo when found, else a typical photo of this part ("Photo indicative").
        const own = o.imageFile ? assetUrl(o.imageFile) : null;
        const typical = own ? null : indicativeFile(part);
        return {
          part,
          shop: o.shop,
          product: o.product,
          brand: o.brand ?? brandFromTitle(o.product, o.reference),
          reference: o.reference ?? null,
          priceTnd: o.priceTnd,
          url: o.url,
          image: own ?? (typical ? assetUrl(typical) : null),
          imageKind: own ? "exact" : typical ? "indicative" : null,
        };
      }),
      oemRefs: row.oemRefs ?? [],
      /** Photos/references are being added: poll again in a few seconds. */
      enriching,
      labor: row.labor ?? null,
      note: row.note,
      updatedAt: row.updatedAt,
      item,
      car: [profile.make, profile.model].filter(Boolean).join(" "),
    };
  }

  /**
   * Prices of the parts for one maintenance item on Tunisian shops + labour
   * estimate. "LOCKED" until the owner clicks "Voir les prix" (tokens, each
   * click); then readable with that click's id (?unlock=) while the search
   * runs. Poll while PENDING.
   */
  app.get("/vehicles/:id/maintenance/:itemId/prices", async (req, reply) => {
    const ctx = await itemContext(req, reply);
    if (!ctx) return;
    const unlock = z.uuid().safeParse((req.query as { unlock?: string } | undefined)?.unlock).data;
    const unlocked = config.CREDIT_COST_PRICES === 0 || (await isPriceUnlockValid(req.user.sub, ctx.key, unlock));
    if (!unlocked) {
      await ensureSignupBonus(req.user.sub);
      const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user.sub }, select: { credits: true } });
      return {
        status: "LOCKED",
        cost: config.CREDIT_COST_PRICES,
        balance: user.credits,
        item: ctx.item,
        car: [ctx.profile.make, ctx.profile.model].filter(Boolean).join(" "),
      };
    }
    return pricesPayload(ctx);
  });

  /**
   * "Voir les prix": every click costs tokens, even when the prices are
   * already known (refunded if the search fails). Returns the prices and the
   * click's id, which the app sends back while it polls.
   */
  app.post("/vehicles/:id/maintenance/:itemId/prices/unlock", async (req, reply) => {
    const ctx = await itemContext(req, reply);
    if (!ctx) return;
    const userId = req.user.sub;
    await ensureSignupBonus(userId);
    let unlockId: string | null = null;
    try {
      ({ entryId: unlockId } = await spendCredits(
        userId,
        config.CREDIT_COST_PRICES,
        "price_unlock",
        `${userId}|${keyTag(ctx.key)}|${randomUUID()}`,
      ));
    } catch (err) {
      if (err instanceof NotEnoughCredits) return reply.code(402).send(noCredits(err));
      throw err;
    }
    return { ...(await pricesPayload(ctx)), unlockId };
  });

  /** Marks a maintenance item as done (at the given km, default: current mileage). */
  app.post("/vehicles/:id/maintenance/:itemId/done", async (req, reply) => {
    const { id, itemId } = ItemParams.parse(req.params);
    const { km, costTnd, note, date } = DoneBody.parse(req.body ?? {});
    const vehicle = await prisma.vehicle.findFirst({ where: { id, userId: req.user.sub }, include: { spec: true } });
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    const doneAt = date ? parseServiceDate(date) : new Date();
    if (!doneAt) return reply.code(400).send({ error: "Date invalide : elle ne peut pas être dans le futur." });
    // A service entered afterwards needs its own km (today's odometer would be wrong).
    if (date && km === undefined) return reply.code(400).send({ error: "Indiquez le kilométrage de ce jour-là." });
    const doneAtKm = km ?? vehicle.mileageKm;
    if (doneAtKm === null || doneAtKm === undefined) {
      return reply.code(400).send({ error: "Indiquez d'abord le kilométrage de la voiture." });
    }
    // Keep the item name in the record so the history stays readable.
    const profile = vehicle.spec.data as unknown as VehicleProfile | null;
    const planKey = profile ? maintenanceKey(profile) : null;
    const plan = planKey ? await prisma.maintenancePlan.findUnique({ where: { key: planKey } }) : null;
    const item = Array.isArray(plan?.items) ? (plan!.items as unknown as PlanItem[]).find((i) => i.id === itemId) : undefined;

    const record = await prisma.maintenanceRecord.create({
      data: {
        vehicleId: id,
        itemId,
        itemName: item?.name ?? null,
        category: item?.category ?? null,
        doneAtKm,
        doneAt,
        costTnd: costTnd ?? null,
        note: note || null,
      },
    });
    await logEvent(id, "maintenance_done", {
      recordId: record.id,
      itemId,
      itemName: item?.name ?? itemId,
      category: item?.category ?? null,
      km: doneAtKm,
      costTnd: costTnd ?? null,
      date: date ?? null,
    });
    // A service done today at a higher km also tells us the current mileage.
    // Not one entered afterwards: its km is an old reading, not today's odometer.
    if (!date && (vehicle.mileageKm === null || doneAtKm > vehicle.mileageKm)) {
      await prisma.vehicle.update({ where: { id }, data: { mileageKm: doneAtKm, mileageUpdatedAt: new Date() } });
      await logEvent(id, "mileage_updated", { fromKm: vehicle.mileageKm, toKm: doneAtKm });
    }
    return reply.code(201).send({ ok: true, recordId: record.id });
  });

  /** Undo a "done" mark (wrong item, wrong km...). Kept in the history. */
  app.delete("/vehicles/:id/maintenance/records/:recordId", async (req, reply) => {
    const { id, recordId } = RecordParams.parse(req.params);
    const record = await prisma.maintenanceRecord.findFirst({ where: { id: recordId, vehicle: { id, userId: req.user.sub } } });
    if (!record) return reply.code(404).send({ error: "Entretien introuvable." });
    await prisma.maintenanceRecord.delete({ where: { id: recordId } });
    await logEvent(id, "maintenance_undone", { recordId, itemId: record.itemId, itemName: record.itemName, km: record.doneAtKm });
    return reply.code(204).send();
  });

  /** Everything that happened to this car, newest first. */
  app.get("/vehicles/:id/history", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const vehicle = await prisma.vehicle.findFirst({ where: { id, userId: req.user.sub }, select: { id: true } });
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    const events = await prisma.vehicleEvent.findMany({ where: { vehicleId: id }, orderBy: { createdAt: "desc" }, take: 200 });
    return { events: events.map((e) => ({ id: e.id, type: e.type, data: e.data, date: e.createdAt.toISOString() })) };
  });

  /** Report for charts: mileage over time, spending per month and category, totals. */
  app.get("/vehicles/:id/report", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const vehicle = await prisma.vehicle.findFirst({ where: { id, userId: req.user.sub }, select: { id: true } });
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    const [records, mileageEvents] = await Promise.all([
      prisma.maintenanceRecord.findMany({ where: { vehicleId: id } }),
      prisma.vehicleEvent.findMany({ where: { vehicleId: id, type: "mileage_updated" }, select: { createdAt: true, data: true } }),
    ]);
    return buildReport(records, mileageEvents);
  });

  app.delete("/vehicles/:id", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const listing = await prisma.carListing.findFirst({ where: { vehicleId: id, userId: req.user.sub }, select: { id: true } });
    const { count } = await prisma.vehicle.deleteMany({ where: { id, userId: req.user.sub } });
    if (count === 0) return reply.code(404).send({ error: "Véhicule introuvable." });
    // Its sale listing went with it (cascade): remove the photo files too.
    if (listing) await deleteListingPhotos(listing.id);
    return reply.code(204).send();
  });
}
