import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { checkCarPhoto, PHOTO_SLOTS, type Estimate } from "../agent/saleAgent.js";
import { config, isProd } from "../config.js";
import type { Prisma } from "../generated/prisma/client.js";
import { ensureSignupBonus, NotEnoughCredits, spendCredits } from "../lib/credits.js";
import { prisma } from "../lib/db.js";
import { assetUrl } from "../lib/model3d.js";
import { normalizePhone } from "../lib/phone.js";
import { EQUIPMENT_KEYS } from "../lib/equipment.js";
import { FUELS, type Fuel } from "../lib/fuel.js";
import { mergeFacets } from "../lib/marketFilters.js";
import { enqueueListingJob } from "../lib/queue.js";
import {
  deleteListingPhoto,
  deleteListingPhotos,
  encodeListingPhoto,
  marketSnapshot,
  MAX_PHOTOS,
  saleCarOf,
  storeListingPhoto,
} from "../saleJobs.js";

/**
 * Selling a car: the owner's listing (estimate, real photos, ad written by
 * Robi, phone, publishing) and "Voitures à vendre", the listings every user
 * of the app can browse and call.
 */

const CONDITIONS = ["excellent", "good", "fair", "needs_work"] as const;
/** Photos needed to publish (the front one included): buyers want to see the car. */
export const MIN_PUBLISH_PHOTOS = 4;
/**
 * Development only (same switch as the test rewards): photos become optional
 * and the app offers test shortcuts, so the whole selling flow can be tried
 * without the car at hand.
 */
const testMode = () => config.ALLOW_DEV_REWARDS && !isProd;

const IdParams = z.object({ id: z.uuid() });
const PhotoParams = IdParams.extend({ photoId: z.uuid() });
const LangBody = z.object({ lang: z.enum(["fr", "ar"]).default("fr") });

const DetailsBody = z.object({
  mileageKm: z.number().int().min(0).max(2_000_000).optional(),
  condition: z.enum(CONDITIONS).optional(),
  city: z.string().trim().max(40).optional(),
  extras: z.string().trim().max(300).optional(),
  gearbox: z.enum(["manual", "automatic"]).nullable().optional(),
  equipment: z
    .array(z.enum(EQUIPMENT_KEYS))
    .max(EQUIPMENT_KEYS.length)
    .transform((keys) => [...new Set(keys)])
    .optional(),
});
const ListingBody = DetailsBody.extend({
  title: z.string().trim().max(100).optional(),
  description: z.string().trim().max(4000).optional(),
  priceTnd: z.number().int().min(500).max(5_000_000).nullable().optional(),
  phone: z.string().trim().max(25).optional(),
});
const EstimateBody = DetailsBody.extend({
  mileageKm: z.number().int().min(0).max(2_000_000),
  condition: z.enum(CONDITIONS),
  lang: z.enum(["fr", "ar"]).default("fr"),
});
const PhotoBody = z.object({
  slot: z.enum(PHOTO_SLOTS),
  /** JPEG/PNG/HEIC as base64 (a "data:" prefix is accepted). */
  image: z.string().min(100).max(11_000_000),
  lang: z.enum(["fr", "ar"]).default("fr"),
});
/** What buyers can filter "Voitures à vendre" on. */
const MarketFilters = z.object({
  q: z.string().trim().max(40).optional(),
  make: z.string().trim().max(60).optional(),
  city: z.string().trim().max(40).optional(),
  fuel: z.enum(FUELS as [Fuel, ...Fuel[]]).optional(),
  gearbox: z.enum(["manual", "automatic"]).optional(),
  priceMin: z.coerce.number().int().min(0).max(5_000_000).optional(),
  priceMax: z.coerce.number().int().min(0).max(5_000_000).optional(),
  yearMin: z.coerce.number().int().min(1950).max(2100).optional(),
  kmMax: z.coerce.number().int().min(0).max(2_000_000).optional(),
});
type MarketFilters = z.infer<typeof MarketFilters>;
const SORTS = ["recent", "price_asc", "price_desc", "km_asc", "year_desc"] as const;
const MarketQuery = MarketFilters.extend({
  sort: z.enum(SORTS).default("recent"),
  /** How many cards the app already shows (an older app sent a date: start over). */
  cursor: z.coerce.number().int().min(0).max(10_000).optional().catch(undefined),
});
const MARKET_PAGE = 20;
/** The id comes last so that cars with the same price or year keep their order between pages. */
const MARKET_ORDER: Record<(typeof SORTS)[number], Prisma.CarListingOrderByWithRelationInput[]> = {
  recent: [{ publishedAt: "desc" }, { id: "desc" }],
  price_asc: [{ priceTnd: "asc" }, { id: "asc" }],
  price_desc: [{ priceTnd: "desc" }, { id: "desc" }],
  km_asc: [{ mileageKm: { sort: "asc", nulls: "last" } }, { id: "asc" }],
  year_desc: [{ carYear: { sort: "desc", nulls: "last" } }, { id: "desc" }],
};

/** Published listings matching the buyer's search and filters. */
function marketWhere(f: MarketFilters): Prisma.CarListingWhereInput {
  const and: Prisma.CarListingWhereInput[] = [{ status: "PUBLISHED" }];
  if (f.make) and.push({ carMake: { equals: f.make, mode: "insensitive" } });
  if (f.city) and.push({ city: { equals: f.city, mode: "insensitive" } });
  if (f.fuel) and.push({ carFuel: f.fuel });
  if (f.gearbox) and.push({ carGearbox: f.gearbox });
  if (f.priceMin !== undefined) and.push({ priceTnd: { gte: f.priceMin } });
  if (f.priceMax !== undefined) and.push({ priceTnd: { lte: f.priceMax } });
  if (f.yearMin !== undefined) and.push({ carYear: { gte: f.yearMin } });
  if (f.kmMax !== undefined) and.push({ mileageKm: { lte: f.kmMax } });
  if (f.q) {
    and.push({
      OR: [
        { title: { contains: f.q, mode: "insensitive" } },
        { city: { contains: f.q, mode: "insensitive" } },
        { carMake: { contains: f.q, mode: "insensitive" } },
        { carModel: { contains: f.q, mode: "insensitive" } },
        { vehicle: { spec: { make: { contains: f.q, mode: "insensitive" } } } },
        { vehicle: { spec: { model: { contains: f.q, mode: "insensitive" } } } },
      ],
    });
  }
  return { AND: and };
}

let snapshotsChecked = false;
/** Listings published before the market filters existed get their car's details, once per server start. */
async function fillMarketSnapshots() {
  if (snapshotsChecked) return;
  snapshotsChecked = true;
  try {
    const rows = await prisma.carListing.findMany({
      where: { status: "PUBLISHED", carMake: null, carModel: null, carYear: null, carFuel: null },
      include: { vehicle: { include: { spec: true } } },
      take: 1000,
    });
    for (const r of rows) await prisma.carListing.update({ where: { id: r.id }, data: marketSnapshot(r.vehicle, r) });
  } catch (err) {
    snapshotsChecked = false;
    throw err;
  }
}

const noCredits = (err: NotEnoughCredits) => ({ error: "Pas assez de jetons.", code: "NO_CREDITS", needed: err.needed, balance: err.balance });

type ListingFull = Prisma.CarListingGetPayload<{ include: { photos: true } }>;

const photoDto = (p: ListingFull["photos"][number]) => ({ id: p.id, slot: p.slot, url: assetUrl(p.file), width: p.width, height: p.height });
const SLOT_ORDER = ["front", "side", "back", "interior", "dashboard", "engine", "other"];
const byTour = <P extends { slot: string; createdAt: Date }>(photos: P[]) =>
  [...photos].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot) || a.createdAt.getTime() - b.createdAt.getTime());
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : []);

/** Where the asking price sits compared with Robi's estimate. */
function priceTag(price: number | null, estimate: unknown): "good" | "fair" | "high" | null {
  const e = estimate as Estimate | null;
  if (!price || !e?.typicalTnd) return null;
  if (price <= e.typicalTnd) return "good";
  return price <= e.highTnd ? "fair" : "high";
}

/** What is still missing before the listing can be published. */
function missingToPublish(l: ListingFull): string[] {
  const missing: string[] = [];
  if (!testMode() && (l.photos.length < MIN_PUBLISH_PHOTOS || !l.photos.some((p) => p.slot === "front"))) missing.push("photos");
  if (!l.title || l.title.length < 5 || !l.description || l.description.length < 30) missing.push("ad");
  if (!l.priceTnd) missing.push("price");
  if (!l.phone || !normalizePhone(l.phone)) missing.push("phone");
  return missing;
}

function ownerDto(l: ListingFull) {
  return {
    id: l.id,
    status: l.status,
    mileageKm: l.mileageKm,
    condition: l.condition,
    city: l.city,
    extras: l.extras,
    gearbox: l.gearbox,
    equipment: strings(l.equipment),
    estimateStatus: l.estimateStatus,
    estimate: l.estimate,
    estimatedAt: l.estimatedAt,
    adStatus: l.adStatus,
    title: l.title,
    description: l.description,
    highlights: strings(l.highlights),
    photoTips: strings(l.photoTips),
    priceTnd: l.priceTnd,
    priceTag: priceTag(l.priceTnd, l.estimate),
    phone: l.phone,
    views: l.views,
    publishedAt: l.publishedAt,
    soldAt: l.soldAt,
    photos: l.photos.map(photoDto),
    minPhotos: MIN_PUBLISH_PHOTOS,
    testMode: testMode(),
    missing: missingToPublish(l),
  };
}

export async function listingRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  /** The owner's car, with its analysis; null if not theirs. */
  const ownedVehicle = (id: string, userId: string) => prisma.vehicle.findFirst({ where: { id, userId }, include: { spec: true } });
  const loadListing = (vehicleId: string) =>
    prisma.carListing.findUnique({ where: { vehicleId }, include: { photos: { orderBy: { createdAt: "asc" } } } });
  /** The listing of this car, created empty on first use. */
  const listingOf = async (vehicleId: string, userId: string, mileageKm: number | null) =>
    (await loadListing(vehicleId)) ??
    prisma.carListing.create({ data: { vehicleId, userId, mileageKm }, include: { photos: true } });

  async function charge(reply: FastifyReply, userId: string, cost: number, reason: "car_estimate" | "car_ad", listingId: string) {
    await ensureSignupBonus(userId);
    try {
      await spendCredits(userId, cost, reason, `${userId}|${listingId}|${randomUUID()}`);
      return true;
    } catch (err) {
      if (err instanceof NotEnoughCredits) {
        await reply.code(402).send(noCredits(err));
        return false;
      }
      throw err;
    }
  }

  app.get("/vehicles/:id/listing", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    if (!(await ownedVehicle(id, req.user.sub))) return reply.code(404).send({ error: "Véhicule introuvable." });
    const listing = await loadListing(id);
    return listing ? ownerDto(listing) : null;
  });

  /** Saves what the owner typed (details, ad text, price, phone). */
  app.put("/vehicles/:id/listing", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const body = ListingBody.parse(req.body);
    const vehicle = await ownedVehicle(id, req.user.sub);
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    let phone: string | undefined;
    if (body.phone !== undefined && body.phone !== "") {
      const normalized = normalizePhone(body.phone);
      if (!normalized) return reply.code(400).send({ error: "Numéro de téléphone tunisien invalide (8 chiffres).", code: "BAD_PHONE" });
      phone = normalized;
    }
    const listing = await listingOf(id, req.user.sub, vehicle.mileageKm);
    const { phone: _ignored, ...rest } = body;
    const updated = await prisma.carListing.update({
      where: { id: listing.id },
      data: { ...rest, ...(phone ? { phone } : body.phone === "" ? { phone: null } : {}) },
      include: { photos: { orderBy: { createdAt: "asc" } } },
    });
    if (updated.status === "PUBLISHED") await prisma.carListing.update({ where: { id: updated.id }, data: marketSnapshot(vehicle, updated) });
    return ownerDto(updated);
  });

  /** "Estimer le prix": Robi compares with similar listings (costs tokens at each click). */
  app.post("/vehicles/:id/listing/estimate", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const body = EstimateBody.parse(req.body);
    const vehicle = await ownedVehicle(id, req.user.sub);
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    if (vehicle.spec.status !== "READY") return reply.code(409).send({ error: "Robi analyse encore cette voiture. Réessayez dans un moment." });
    const listing = await listingOf(id, req.user.sub, vehicle.mileageKm);
    if (listing.estimateStatus === "PENDING") return reply.code(409).send({ error: "L'estimation est déjà en cours.", code: "IN_PROGRESS" });

    if (!(await charge(reply, req.user.sub, config.CREDIT_COST_ESTIMATE, "car_estimate", listing.id))) return;
    const { lang, ...details } = body;
    const updated = await prisma.carListing.update({
      where: { id: listing.id },
      data: { ...details, estimateStatus: "PENDING", estimateError: null },
      include: { photos: { orderBy: { createdAt: "asc" } } },
    });
    await enqueueListingJob({ listingId: listing.id, task: "estimate", lang });
    return reply.code(202).send(ownerDto(updated));
  });

  /** A real photo of the car: re-encoded, checked by Robi (free), stored. */
  app.post(
    "/vehicles/:id/listing/photos",
    { bodyLimit: 12 * 1024 * 1024, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const { id } = IdParams.parse(req.params);
      const body = PhotoBody.parse(req.body);
      const vehicle = await ownedVehicle(id, req.user.sub);
      if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
      const listing = await listingOf(id, req.user.sub, vehicle.mileageKm);
      const replaced = body.slot === "other" ? undefined : listing.photos.find((p) => p.slot === body.slot);
      if (!replaced && listing.photos.length >= MAX_PHOTOS) {
        return reply.code(400).send({ error: `Au plus ${MAX_PHOTOS} photos par annonce.`, code: "TOO_MANY_PHOTOS" });
      }

      const encoded = await encodeListingPhoto(Buffer.from(body.image.replace(/^data:[^,]*,/, ""), "base64"));
      if (!encoded) return reply.code(400).send({ error: "Image illisible ou trop petite.", code: "BAD_IMAGE" });

      // Buyers must see the real car: no screenshot, web picture or other car.
      // If the check itself fails (AI unavailable), the photo is accepted.
      try {
        const check = await checkCarPhoto(saleCarOf(vehicle, listing), body.slot, encoded.jpeg, body.lang);
        if (check.verdict !== "ok") {
          return reply.code(422).send({ error: check.message || "Cette photo ne convient pas.", code: "PHOTO_REJECTED", verdict: check.verdict });
        }
      } catch (err) {
        req.log.warn({ err: (err as Error).message }, "Photo check unavailable: photo accepted");
      }

      const photoId = randomUUID();
      const file = await storeListingPhoto(listing.id, photoId, encoded.jpeg);
      await prisma.$transaction([
        ...(replaced ? [prisma.listingPhoto.delete({ where: { id: replaced.id } })] : []),
        prisma.listingPhoto.create({ data: { id: photoId, listingId: listing.id, slot: body.slot, file, width: encoded.width, height: encoded.height } }),
      ]);
      if (replaced) await deleteListingPhoto(replaced.file);
      return reply.code(201).send(ownerDto((await loadListing(id))!));
    },
  );

  app.delete("/vehicles/:id/listing/photos/:photoId", async (req, reply) => {
    const { id, photoId } = PhotoParams.parse(req.params);
    if (!(await ownedVehicle(id, req.user.sub))) return reply.code(404).send({ error: "Véhicule introuvable." });
    const photo = await prisma.listingPhoto.findFirst({ where: { id: photoId, listing: { vehicleId: id } } });
    if (!photo) return reply.code(404).send({ error: "Photo introuvable." });
    await prisma.listingPhoto.delete({ where: { id: photo.id } });
    await deleteListingPhoto(photo.file);
    return ownerDto((await loadListing(id))!);
  });

  /** "Rédiger l'annonce avec Robi" (costs tokens at each click). */
  app.post("/vehicles/:id/listing/ad", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const { lang } = LangBody.parse(req.body ?? {});
    const vehicle = await ownedVehicle(id, req.user.sub);
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    const listing = await loadListing(id);
    if (!listing || listing.photos.length === 0) {
      return reply.code(400).send({ error: "Ajoutez d'abord des photos : Robi les regarde pour écrire l'annonce.", code: "NEED_PHOTOS" });
    }
    if (listing.adStatus === "PENDING") return reply.code(409).send({ error: "Robi écrit déjà l'annonce.", code: "IN_PROGRESS" });

    if (!(await charge(reply, req.user.sub, config.CREDIT_COST_AD, "car_ad", listing.id))) return;
    const updated = await prisma.carListing.update({
      where: { id: listing.id },
      data: { adStatus: "PENDING", adError: null },
      include: { photos: { orderBy: { createdAt: "asc" } } },
    });
    await enqueueListingJob({ listingId: listing.id, task: "ad", lang });
    return reply.code(202).send(ownerDto(updated));
  });

  /** Puts the car on sale: every user of the app can see it and call. */
  app.post("/vehicles/:id/listing/publish", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const vehicle = await ownedVehicle(id, req.user.sub);
    if (!vehicle) return reply.code(404).send({ error: "Véhicule introuvable." });
    const listing = await loadListing(id);
    if (!listing) return reply.code(404).send({ error: "Annonce introuvable." });
    const missing = missingToPublish(listing);
    if (missing.length > 0) return reply.code(400).send({ error: "L'annonce n'est pas complète.", code: "INCOMPLETE", missing });
    const updated = await prisma.carListing.update({
      where: { id: listing.id },
      data: {
        status: "PUBLISHED",
        publishedAt: listing.status === "PUBLISHED" ? listing.publishedAt : new Date(),
        soldAt: null,
        ...marketSnapshot(vehicle, listing),
      },
      include: { photos: { orderBy: { createdAt: "asc" } } },
    });
    return ownerDto(updated);
  });

  app.post("/vehicles/:id/listing/unpublish", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    if (!(await ownedVehicle(id, req.user.sub))) return reply.code(404).send({ error: "Véhicule introuvable." });
    const listing = await loadListing(id);
    if (!listing) return reply.code(404).send({ error: "Annonce introuvable." });
    const updated = await prisma.carListing.update({
      where: { id: listing.id },
      data: { status: "DRAFT" },
      include: { photos: { orderBy: { createdAt: "asc" } } },
    });
    return ownerDto(updated);
  });

  app.post("/vehicles/:id/listing/sold", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    if (!(await ownedVehicle(id, req.user.sub))) return reply.code(404).send({ error: "Véhicule introuvable." });
    const listing = await loadListing(id);
    if (!listing) return reply.code(404).send({ error: "Annonce introuvable." });
    const updated = await prisma.carListing.update({
      where: { id: listing.id },
      data: { status: "SOLD", soldAt: new Date() },
      include: { photos: { orderBy: { createdAt: "asc" } } },
    });
    return ownerDto(updated);
  });

  app.delete("/vehicles/:id/listing", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    if (!(await ownedVehicle(id, req.user.sub))) return reply.code(404).send({ error: "Véhicule introuvable." });
    const listing = await prisma.carListing.findUnique({ where: { vehicleId: id }, select: { id: true } });
    if (listing) {
      await prisma.carListing.delete({ where: { id: listing.id } });
      await deleteListingPhotos(listing.id);
    }
    return reply.code(204).send();
  });

  /* ------------------------------ Voitures à vendre ------------------------------ */

  const marketInclude = {
    photos: { orderBy: { createdAt: "asc" } },
    vehicle: { include: { spec: true } },
  } satisfies Prisma.CarListingInclude;
  type MarketRow = Prisma.CarListingGetPayload<{ include: typeof marketInclude }>;

  function cardDto(l: MarketRow, me: string) {
    const car = saleCarOf(l.vehicle, l);
    const cover = l.photos.find((p) => p.slot === "front") ?? l.photos[0];
    return {
      id: l.id,
      title: l.title,
      priceTnd: l.priceTnd,
      priceTag: priceTag(l.priceTnd, l.estimate),
      make: car.make,
      model: car.model,
      year: car.year,
      mileageKm: car.mileageKm,
      fuel: car.fuel,
      // "manual" / "automatic" when the owner said it (the app translates), else the research's text.
      gearbox: l.gearbox ?? car.gearbox,
      city: l.city,
      coverUrl: cover ? assetUrl(cover.file) : null,
      photoCount: l.photos.length,
      publishedAt: l.publishedAt,
      mine: l.userId === me,
      /** Only for the owner: to open "Vendre ma voiture" from the listing. */
      vehicleId: l.userId === me ? l.vehicleId : null,
    };
  }

  /**
   * Published listings matching the search and the filters, 20 per page
   * (cursor = how many cards the app already shows). The first page also
   * says how many cars match.
   */
  app.get("/market", async (req) => {
    await fillMarketSnapshots();
    const { cursor = 0, sort, ...filters } = MarketQuery.parse(req.query);
    const where = marketWhere(filters);
    const [rows, total] = await Promise.all([
      prisma.carListing.findMany({ where, include: marketInclude, orderBy: MARKET_ORDER[sort], skip: cursor, take: MARKET_PAGE }),
      cursor === 0 ? prisma.carListing.count({ where }) : Promise.resolve(null),
    ]);
    const items = rows.map((r) => cardDto(r, req.user.sub));
    return { items, nextCursor: rows.length === MARKET_PAGE ? String(cursor + MARKET_PAGE) : null, total };
  });

  /** How many cars match, for "Voir 12 voitures" while the buyer picks filters. */
  app.get("/market/count", async (req) => {
    await fillMarketSnapshots();
    return { total: await prisma.carListing.count({ where: marketWhere(MarketFilters.parse(req.query)) }) };
  });

  /** The makes and cities on sale right now, to pick from in the filters. */
  app.get("/market/facets", async () => {
    await fillMarketSnapshots();
    const [makes, cities] = await Promise.all([
      prisma.carListing.groupBy({ by: ["carMake"], where: { status: "PUBLISHED", carMake: { not: null } }, _count: { _all: true } }),
      prisma.carListing.groupBy({ by: ["city"], where: { status: "PUBLISHED", city: { not: null } }, _count: { _all: true } }),
    ]);
    return {
      makes: mergeFacets(makes.map((m) => ({ value: m.carMake, count: m._count._all }))),
      cities: mergeFacets(cities.map((c) => ({ value: c.city, count: c._count._all }))),
    };
  });

  /** One listing as buyers see it: photos, ad, phone, and the service book kept in the app. */
  app.get("/market/:id", async (req, reply) => {
    const { id } = IdParams.parse(req.params);
    const l = await prisma.carListing.findFirst({
      where: { id, OR: [{ status: "PUBLISHED" }, { userId: req.user.sub }] },
      include: { ...marketInclude, user: { select: { createdAt: true } } },
    });
    if (!l) return reply.code(404).send({ error: "Annonce introuvable ou retirée." });
    const mine = l.userId === req.user.sub;
    if (!mine) await prisma.carListing.update({ where: { id }, data: { views: { increment: 1 } } });

    const records = await prisma.maintenanceRecord.findMany({
      where: { vehicleId: l.vehicleId },
      orderBy: { doneAt: "desc" },
      select: { itemName: true, itemId: true, doneAt: true, doneAtKm: true },
    });
    return {
      ...cardDto(l, req.user.sub),
      status: l.status,
      description: l.description,
      highlights: strings(l.highlights),
      equipment: strings(l.equipment),
      condition: l.condition,
      phone: l.phone,
      views: l.views + (mine ? 0 : 1),
      photos: byTour(l.photos).map(photoDto),
      sellerSince: l.user.createdAt,
      service: {
        count: records.length,
        last: records.slice(0, 5).map((r) => ({ name: r.itemName ?? r.itemId, date: r.doneAt.toISOString(), km: r.doneAtKm })),
      },
    };
  });
}
