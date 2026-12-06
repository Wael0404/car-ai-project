import { createHmac } from "node:crypto";
import { config } from "../config.js";
import { distanceKm } from "./garages.js";

/**
 * Partner garages ("garages conventionnés RobiCar"): helpers shared by the
 * owners' routes and the admin's. See PartnerGarage in the schema.
 */

export const PARTNER_SERVICES = ["oil", "mechanics", "body", "tyres", "electric", "diagnosis", "aircon", "wash"] as const;
export type PartnerService = (typeof PARTNER_SERVICES)[number];

export const PARTNER_STATUSES = ["pending", "approved", "rejected", "paused"] as const;
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];

export const LEAD_KINDS = ["call", "whatsapp", "route", "coupon"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

/** Today in Tunis, "YYYY-MM-DD": one lead of a kind per owner, garage and day. */
export function tunisDay(at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I: easy to read aloud

/**
 * The owner's coupon at this garage, "ROBI-7K3Q9P": the same every time,
 * different for each owner and garage, and impossible to guess without the
 * server's secret. The garage notes it; the admin can check it later.
 */
export function couponCode(userId: string, garageId: string): string {
  const mac = createHmac("sha256", config.JWT_SECRET).update(`coupon|${userId}|${garageId}`).digest();
  let code = "";
  for (let i = 0; i < 6; i++) code += B32[mac[i]! % B32.length];
  return `ROBI-${code}`;
}

/** Normalizes what a garage typed: "robi 7k3q9p" -> "ROBI-7K3Q9P". */
export function normalizeCoupon(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.startsWith("ROBI") ? `ROBI-${s.slice(4)}` : `ROBI-${s}`;
}

interface Located {
  name: string;
  lat: number | null;
  lon: number | null;
}

/** Nearest first when both positions are known; the others after, by name. */
export function byDistance<T extends Located>(items: T[], lat?: number, lon?: number): (T & { distanceKm: number | null })[] {
  const withKm = items.map((g) => ({
    ...g,
    distanceKm: lat !== undefined && lon !== undefined && g.lat !== null && g.lon !== null ? Math.round(distanceKm(lat, lon, g.lat, g.lon) * 10) / 10 : null,
  }));
  return withKm.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
    if (a.distanceKm !== null) return -1;
    if (b.distanceKm !== null) return 1;
    return a.name.localeCompare(b.name, "fr");
  });
}
