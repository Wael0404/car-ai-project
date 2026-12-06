import * as SecureStore from "expo-secure-store";
import { t as tr } from "@/i18n";
import type {
  AdminPartner,
  AdminStats,
  CatalogMake,
  Credits,
  LeadKind,
  MyPartnerApplication,
  PartnerApplication,
  PartnerGarage,
  PartnerStatus,
  Garage,
  LockedPrices,
  Maintenance,
  MarketCard,
  MarketFacet,
  MarketFilters,
  MarketListing,
  MarketSort,
  MyListing,
  PhotoSlot,
  CarCondition,
  CheckinStatus,
  EquipmentKey,
  FuelLog,
  Gearbox,
  OilLog,
  OwnerHints,
  PartPrices,
  Report,
  Tokens,
  Vehicle,
  VehicleEvent,
} from "./types";

/** A service marked done: km and day it was done (default: now), price, note. */
export interface DoneInput {
  km?: number;
  costTnd?: number;
  /** YYYY-MM-DD, for a service entered afterwards (from the paper logbook...). */
  date?: string;
  note?: string;
}

/** Set EXPO_PUBLIC_API_URL in apps/mobile/.env (use your PC's LAN IP on a real phone). */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3100/v1";

const REFRESH_KEY = "carai.refreshToken";

export class ApiError extends Error {
  constructor(
    /** 0: the server was not reached (no network, or no answer in time). */
    public status: number,
    message: string,
    /** Machine-readable reason, e.g. "NO_CREDITS" (402), "DAILY_LIMIT" (429), "TIMEOUT" or "NETWORK" (status 0). */
    public code?: string,
  ) {
    super(message);
  }
}

/** The server was not reached: nothing was done there, or we cannot know (safe to retry idempotent calls). */
export const isNetworkError = (err: unknown): err is ApiError => err instanceof ApiError && err.status === 0;

/**
 * Longest wait for an answer. Without it a request lost on a bad mobile
 * connection waits forever (the phone's HTTP client has no time limit) and
 * the screen keeps loading.
 */
const TIMEOUT_MS = 30_000;

type RequestOptions = RequestInit & { timeoutMs?: number };

/** The action needs more tokens than the owner has: offer a rewarded ad. */
export const isNoCredits = (err: unknown): err is ApiError => err instanceof ApiError && err.status === 402;

// The access token lives in memory only; the refresh token in the secure
// keychain/keystore of the phone.
let accessToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;
let onSignedOut: () => void = () => {};

export function setSignedOutHandler(handler: () => void) {
  onSignedOut = handler;
}

export async function hasStoredSession(): Promise<boolean> {
  return (await SecureStore.getItemAsync(REFRESH_KEY)) !== null;
}

async function saveTokens(tokens: Tokens) {
  accessToken = tokens.accessToken;
  await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken);
}

async function clearTokens() {
  accessToken = null;
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

async function rawRequest(path: string, { timeoutMs = TIMEOUT_MS, ...init }: RequestOptions = {}): Promise<Response> {
  // Only announce JSON when there is a body: the API rejects an empty JSON body
  // (DELETE requests would fail with 400).
  const headers: Record<string, string> = init.body !== undefined ? { "content-type": "application/json" } : {};
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;
  const abort = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    abort.abort();
  }, timeoutMs);
  try {
    return await fetch(`${API_URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as object) }, signal: abort.signal });
  } catch {
    throw timedOut ? new ApiError(0, tr("ui.api.timeout"), "TIMEOUT") : new ApiError(0, tr("ui.api.networkError"), "NETWORK");
  } finally {
    clearTimeout(timer);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok) {
    // 502-504: the tunnel or proxy in front of the API did not reach it.
    const fallback = res.status >= 502 && res.status <= 504 ? tr("ui.api.networkError") : tr("ui.api.serverError");
    throw new ApiError(res.status, body.error ?? fallback, body.code);
  }
  return body as T;
}

/** Refreshes the session once, even if many requests fail at the same time. */
async function refreshSession(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!refreshToken) return false;
    const res = await rawRequest("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      await clearTokens();
      return false;
    }
    await saveTokens((await res.json()) as Tokens);
    return true;
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** Authenticated request: refreshes the access token on 401 and retries once. */
async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
  if (!accessToken) await refreshSession();
  let res = await rawRequest(path, init);
  if (res.status === 401 && (await refreshSession())) {
    res = await rawRequest(path, init);
  }
  if (res.status === 401) {
    await clearTokens();
    onSignedOut();
  }
  return parse<T>(res);
}

/** The search and the filters in use, as query parameters. */
function marketParams(q: string, filters: MarketFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return params;
}

export const api = {
  async requestCode(email: string) {
    await parse(await rawRequest("/auth/code", { method: "POST", body: JSON.stringify({ email }) }));
  },
  async verifyCode(email: string, code: string) {
    const tokens = await parse<Tokens>(
      await rawRequest("/auth/verify", { method: "POST", body: JSON.stringify({ email, code }) }),
    );
    await saveTokens(tokens);
  },
  async restoreSession() {
    return refreshSession();
  },
  async logout() {
    const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
    if (refreshToken) {
      await rawRequest("/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) }).catch(() => {});
    }
    await clearTokens();
  },

  listVehicles: () => request<Vehicle[]>("/vehicles"),
  getVehicle: (id: string) => request<Vehicle>(`/vehicles/${id}`),
  /** With the VIN, or `manual: true` with the make, model, year and fuel picked in lists. */
  addVehicle: (input: { vin?: string; manual?: boolean; nickname?: string; color?: string } & OwnerHints) =>
    request<Vehicle>("/vehicles", { method: "POST", body: JSON.stringify(input) }),
  getMaintenance: (id: string) => request<Maintenance>(`/vehicles/${id}/maintenance`),
  /** Locked until a "Voir les prix" click; then readable with that click's id. */
  getPartPrices: (id: string, itemId: string, unlockId: string | null) =>
    request<PartPrices | LockedPrices>(
      `/vehicles/${id}/maintenance/${encodeURIComponent(itemId)}/prices${unlockId ? `?unlock=${unlockId}` : ""}`,
    ),
  /** "Voir les prix": spends the tokens (every click); the search starts or the known prices come back. */
  unlockPrices: (id: string, itemId: string) =>
    request<PartPrices & { unlockId: string | null }>(`/vehicles/${id}/maintenance/${encodeURIComponent(itemId)}/prices/unlock`, {
      method: "POST",
    }),
  getCredits: () => request<Credits>("/credits"),
  /**
   * Development server only: a simulated rewarded ad. `id` names this video:
   * sent again after a lost answer, it does not grant a second token.
   */
  devReward: (id: string) => request<Credits>("/rewards/dev", { method: "POST", body: JSON.stringify({ id }), timeoutMs: 15_000 }),
  /** Partner garages, nearest first when the position is given. */
  getPartners: (coords: { lat: number; lon: number } | null) =>
    request<{ garages: PartnerGarage[] }>(`/partners${coords ? `?lat=${coords.lat.toFixed(3)}&lon=${coords.lon.toFixed(3)}` : ""}`),
  getPartner: (id: string) => request<{ garage: PartnerGarage }>(`/partners/${id}`),
  /** The owner called, wrote, asked the way or showed the coupon (counted for the garage). */
  partnerLead: (id: string, kind: LeadKind) => request<{ ok: true }>(`/partners/${id}/leads`, { method: "POST", body: JSON.stringify({ kind }) }),
  applyPartner: (input: PartnerApplication) =>
    request<{ application: { id: string; status: PartnerStatus } }>("/partners/apply", { method: "POST", body: JSON.stringify(input) }),
  myPartnerApplications: () => request<{ applications: MyPartnerApplication[] }>("/partners/mine"),
  /** Admin pages: whether this account sees them. */
  adminMe: () => request<{ isAdmin: boolean }>("/admin/me"),
  adminStats: (days: number) => request<AdminStats>(`/admin/stats?days=${days}`),
  adminPartners: (status: PartnerStatus) => request<{ garages: AdminPartner[] }>(`/admin/partners?status=${status}`),
  adminUpdatePartner: (id: string, input: { status?: PartnerStatus; adminNote?: string | null }) =>
    request<{ garage: AdminPartner }>(`/admin/partners/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  adminCheckCoupon: (id: string, code: string) =>
    request<{ code: string; valid: boolean; firstShown: string | null }>(`/admin/partners/${id}/coupons/${encodeURIComponent(code)}`),
  getGarages: (lat: number, lon: number) =>
    request<{ garages: Garage[] }>(`/garages?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`),
  getOilLog: (id: string) => request<OilLog>(`/vehicles/${id}/oil-log`),
  setFuel: (id: string, fuel: string) => request<Vehicle>(`/vehicles/${id}/fuel`, { method: "POST", body: JSON.stringify({ fuel }) }),
  getCatalog: () => request<{ makes: CatalogMake[] }>("/catalog/makes"),
  markMaintenanceDone: (id: string, itemId: string, input: DoneInput) =>
    request<{ ok: true; recordId: string }>(`/vehicles/${id}/maintenance/${encodeURIComponent(itemId)}/done`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  undoMaintenance: (id: string, recordId: string) =>
    request<void>(`/vehicles/${id}/maintenance/records/${recordId}`, { method: "DELETE" }),
  getHistory: (id: string) => request<{ events: VehicleEvent[] }>(`/vehicles/${id}/history`),
  getReport: (id: string) => request<Report>(`/vehicles/${id}/report`),
  updateVehicle: (id: string, input: { nickname?: string; color?: string; mileageKm?: number }) =>
    request<Vehicle>(`/vehicles/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  researchAgain: (id: string, hints: OwnerHints) =>
    request<void>(`/vehicles/${id}/research`, { method: "POST", body: JSON.stringify(hints) }),
  deleteVehicle: (id: string) => request<void>(`/vehicles/${id}`, { method: "DELETE" }),

  // Selling a car (the owner's listing), then "Voitures à vendre".
  getListing: (id: string) => request<MyListing | null>(`/vehicles/${id}/listing`),
  saveListing: (id: string, input: ListingInput) =>
    request<MyListing>(`/vehicles/${id}/listing`, { method: "PUT", body: JSON.stringify(input) }),
  estimateListing: (id: string, input: EstimateInput) =>
    request<MyListing>(`/vehicles/${id}/listing/estimate`, { method: "POST", body: JSON.stringify(input) }),
  uploadListingPhoto: (id: string, input: { slot: PhotoSlot; image: string; lang: "fr" | "ar" }) =>
    // A full photo, then the check that it is a real photo of the car: more time.
    request<MyListing>(`/vehicles/${id}/listing/photos`, { method: "POST", body: JSON.stringify(input), timeoutMs: 120_000 }),
  deleteListingPhoto: (id: string, photoId: string) =>
    request<MyListing>(`/vehicles/${id}/listing/photos/${photoId}`, { method: "DELETE" }),
  writeListingAd: (id: string, lang: "fr" | "ar") =>
    request<MyListing>(`/vehicles/${id}/listing/ad`, { method: "POST", body: JSON.stringify({ lang }) }),
  publishListing: (id: string) => request<MyListing>(`/vehicles/${id}/listing/publish`, { method: "POST", body: "{}" }),
  unpublishListing: (id: string) => request<MyListing>(`/vehicles/${id}/listing/unpublish`, { method: "POST", body: "{}" }),
  markListingSold: (id: string) => request<MyListing>(`/vehicles/${id}/listing/sold`, { method: "POST", body: "{}" }),
  deleteListing: (id: string) => request<void>(`/vehicles/${id}/listing`, { method: "DELETE" }),
  getMarket: (cursor: string | null, q: string, filters: MarketFilters, sort: MarketSort) => {
    const params = marketParams(q, filters);
    if (sort !== "recent") params.set("sort", sort);
    if (cursor) params.set("cursor", cursor);
    const qs = params.toString();
    return request<{ items: MarketCard[]; nextCursor: string | null; total: number | null }>(`/market${qs ? `?${qs}` : ""}`);
  },
  getMarketCount: (q: string, filters: MarketFilters) => {
    const qs = marketParams(q, filters).toString();
    return request<{ total: number }>(`/market/count${qs ? `?${qs}` : ""}`);
  },
  getMarketFacets: () => request<{ makes: MarketFacet[]; cities: MarketFacet[] }>("/market/facets"),
  getMarketListing: (id: string) => request<MarketListing>(`/market/${id}`),

  // Weekly check-in (odometer + fuel) and consumption.
  getCheckins: () => request<{ items: CheckinStatus[] }>("/checkins"),
  getFuelLog: (id: string) => request<FuelLog>(`/vehicles/${id}/fuel-log`),
  addCheckin: (id: string, input: CheckinInput) => request<FuelLog>(`/vehicles/${id}/fuel-log`, { method: "POST", body: JSON.stringify(input) }),
  deleteCheckin: (id: string, entryId: string) => request<FuelLog>(`/vehicles/${id}/fuel-log/${entryId}`, { method: "DELETE" }),
};

/** This week's check-in: the odometer, and the fuel put in since the last one (liters or dinars). */
export interface CheckinInput {
  odometerKm: number;
  liters?: number;
  amountTnd?: number;
  priceTnd?: number;
  /** When it was typed (ISO), for a check-in sent later (phone widget). */
  recordedAt?: string;
}

/** What the owner types on their listing (all optional; "" clears the phone). */
export interface ListingInput {
  mileageKm?: number;
  condition?: CarCondition;
  city?: string;
  extras?: string;
  gearbox?: Gearbox | null;
  equipment?: EquipmentKey[];
  title?: string;
  description?: string;
  priceTnd?: number | null;
  phone?: string;
}

export interface EstimateInput {
  mileageKm: number;
  condition: CarCondition;
  city?: string;
  extras?: string;
  gearbox?: Gearbox | null;
  equipment?: EquipmentKey[];
  lang: "fr" | "ar";
}
