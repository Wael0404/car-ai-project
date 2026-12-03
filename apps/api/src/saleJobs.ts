import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Logger } from "pino";
import sharp from "sharp";
import { estimatePrice, writeListingAd, type Estimate, type Lang, type SaleCar } from "./agent/saleAgent.js";
import type { VehicleProfile } from "./agent/schema.js";
import type { Prisma } from "./generated/prisma/client.js";
import { refundListingCharges } from "./lib/credits.js";
import { prisma } from "./lib/db.js";
import { equipmentLabels, GEARBOXES, type Gearbox } from "./lib/equipment.js";
import { vehicleFuel } from "./lib/fuel.js";
import { parseRegistrationDate } from "./lib/maintenance.js";
import { gearboxKind, makeName } from "./lib/marketFilters.js";
import { MODELS_DIR } from "./lib/model3d.js";
import type { ListingJobData } from "./lib/queue.js";

/** Paint colors the app offers (hex -> name), for the ad and the photo check. */
const PAINT: Record<string, string> = {
  "#f2f2f2": "blanc",
  "#1b1b1d": "noir",
  "#8a9099": "gris",
  "#c4c8cc": "argent",
  "#1f4e9c": "bleu",
  "#b3202a": "rouge",
  "#2f6b3f": "vert",
  "#cdb994": "beige",
  "#5a3d2b": "marron",
  "#e7b923": "jaune",
  "#d9661f": "orange",
};

export type VehicleForSale = Prisma.VehicleGetPayload<{ include: { spec: true } }>;

/** What Robi knows about the car, from its analysis, the registration card and the owner. */
export function saleCarOf(
  v: VehicleForSale,
  listing: { mileageKm: number | null; condition: string | null; city: string | null; extras: string | null; gearbox?: string | null; equipment?: unknown },
): SaleCar {
  const p = (v.spec.status === "READY" ? v.spec.data : null) as VehicleProfile | null;
  const registered = parseRegistrationDate(v.firstRegistration);
  return {
    make: p?.make ?? v.declaredMake ?? "Voiture",
    model: p?.model ?? v.declaredModel ?? "",
    generation: p?.generation ?? null,
    version: p?.trim ?? v.declaredVariant ?? null,
    year: registered?.getFullYear() ?? v.declaredYear ?? p?.modelYear ?? null,
    firstRegistration: v.firstRegistration,
    engine: p?.engine?.description ?? null,
    fuel: vehicleFuel(v.declaredFuel, p?.engine?.fuelType),
    // The owner knows the gearbox better than the VIN research.
    gearbox: listing.gearbox && listing.gearbox in GEARBOXES ? GEARBOXES[listing.gearbox as Gearbox] : (p?.transmission ?? null),
    powerHp: p?.engine?.powerHp ?? null,
    bodyType: p?.bodyType ?? null,
    color: PAINT[v.color.toLowerCase()] ?? null,
    mileageKm: listing.mileageKm ?? v.mileageKm,
    condition: listing.condition,
    city: listing.city,
    extras: listing.extras,
    equipment: equipmentLabels(listing.equipment),
  };
}

/** What the market filters on, saved with the listing when it is published or edited. */
export function marketSnapshot(v: VehicleForSale, listing: Parameters<typeof saleCarOf>[1]) {
  const p = (v.spec.status === "READY" ? v.spec.data : null) as VehicleProfile | null;
  const car = saleCarOf(v, listing);
  const make = p?.make ?? v.declaredMake;
  return {
    carMake: make ? makeName(make).slice(0, 60) : null,
    carModel: car.model.trim().slice(0, 80) || null,
    carYear: car.year,
    carFuel: car.fuel,
    carGearbox: gearboxKind(listing.gearbox, p?.transmission),
  };
}

/* ---------------------------------- Photos ---------------------------------- */

export const MAX_PHOTOS = 10;
const MIN_SIDE = 480;

/**
 * Re-encodes an uploaded photo: turned upright, at most 1600 px, JPEG.
 * Everything else in the file (GPS position, phone model...) is dropped.
 * Null when it is not a usable image.
 */
export async function encodeListingPhoto(input: Buffer): Promise<{ jpeg: Buffer; width: number; height: number } | null> {
  try {
    const { data, info } = await sharp(input, { limitInputPixels: 60_000_000, failOn: "error" })
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    if (Math.min(info.width, info.height) < MIN_SIDE) return null;
    return { jpeg: data, width: info.width, height: info.height };
  } catch {
    return null;
  }
}

/** Saves a photo of a listing; returns its path in the models folder. */
export async function storeListingPhoto(listingId: string, photoId: string, jpeg: Buffer): Promise<string> {
  const rel = `listings/${listingId}/${photoId}.jpg`;
  const file = path.join(MODELS_DIR, rel);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(tmp, jpeg);
    await rename(tmp, file);
  } catch (err) {
    await unlink(tmp).catch(() => {});
    throw err;
  }
  return rel;
}

export const readListingPhoto = (rel: string) => readFile(path.join(MODELS_DIR, rel));
export const deleteListingPhoto = (rel: string) => unlink(path.join(MODELS_DIR, rel)).catch(() => {});
/** All photos of a listing (listing or car deleted). */
export const deleteListingPhotos = (listingId: string) =>
  rm(path.join(MODELS_DIR, "listings", listingId), { recursive: true, force: true }).catch(() => {});

/* ----------------------------------- Jobs ----------------------------------- */

/**
 * Runs one AI step of a listing. On the last failed attempt the step is
 * marked FAILED and the clicks that paid for it are refunded.
 */
export async function runListingJob(data: ListingJobData, finalAttempt: boolean, log: Logger, queuedAt: Date = new Date()): Promise<void> {
  const listing = await prisma.carListing.findUnique({
    where: { id: data.listingId },
    include: {
      vehicle: { include: { spec: true, maintenanceRecords: { orderBy: { doneAt: "desc" }, take: 30 } } },
      photos: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!listing) return; // deleted meanwhile
  const car = saleCarOf(listing.vehicle, listing);
  const lang: Lang = data.lang === "ar" ? "ar" : "fr";

  try {
    if (data.task === "estimate") {
      const estimate: Estimate = await estimatePrice(car, lang);
      await prisma.carListing.update({
        where: { id: listing.id },
        data: { estimateStatus: "READY", estimate: estimate as unknown as Prisma.InputJsonValue, estimateError: null, estimatedAt: new Date() },
      });
      log.info({ listingId: listing.id, comparables: estimate.comparables.length, typical: estimate.typicalTnd }, "Price estimate ready");
      return;
    }

    const photos: Array<{ slot: string; jpeg: Buffer | null }> = await Promise.all(
      listing.photos.map(async (p) => ({ slot: p.slot, jpeg: await readListingPhoto(p.file).catch(() => null) })),
    );
    const estimate = listing.estimate as unknown as Estimate | null;
    const ad = await writeListingAd(
      car,
      {
        history: listing.vehicle.maintenanceRecords.map((r) => ({
          name: r.itemName ?? r.itemId,
          date: r.doneAt.toISOString().slice(0, 10),
          km: r.doneAtKm,
        })),
        estimate: estimate ? { lowTnd: estimate.lowTnd, typicalTnd: estimate.typicalTnd, highTnd: estimate.highTnd } : null,
        photos: photos.filter((p): p is { slot: string; jpeg: Buffer } => p.jpeg !== null),
      },
      lang,
    );
    await prisma.carListing.update({
      where: { id: listing.id },
      data: {
        adStatus: "READY",
        adError: null,
        title: ad.title,
        description: ad.description,
        highlights: ad.highlights,
        photoTips: ad.photoTips,
        // First ad: suggest the realistic price (the owner changes it freely).
        priceTnd: listing.priceTnd ?? estimate?.typicalTnd ?? null,
      },
    });
    log.info({ listingId: listing.id, photos: photos.length }, "Listing ad written");
  } catch (err) {
    if (finalAttempt) {
      const message = (err as Error).message.slice(0, 500);
      await prisma.carListing.update({
        where: { id: listing.id },
        data: data.task === "estimate" ? { estimateStatus: "FAILED", estimateError: message } : { adStatus: "FAILED", adError: message },
      });
      const reason = data.task === "estimate" ? "car_estimate" : "car_ad";
      const refunded = await refundListingCharges(reason, listing.id, new Date(queuedAt.getTime() - 60_000));
      if (refunded) log.info({ listingId: listing.id, task: data.task, refunded }, "Tokens refunded (sale step failed)");
    }
    throw err;
  }
}
