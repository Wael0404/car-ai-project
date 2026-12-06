export type BodyType =
  | "sedan"
  | "hatchback"
  | "suv"
  | "pickup"
  | "coupe"
  | "convertible"
  | "wagon"
  | "van"
  | "minivan"
  | "other";

export interface VehicleProfile {
  make: string | null;
  model: string | null;
  trim: string | null;
  generation: string | null;
  bodyVariant?: string;
  modelYear: number | null;
  bodyType: BodyType;
  doors: number | null;
  seats: number | null;
  engine: {
    description: string | null;
    displacementL: number | null;
    cylinders: number | null;
    powerHp: number | null;
    fuelType: string | null;
  };
  transmission: string | null;
  drivetrain: string | null;
  manufacturer: string | null;
  plantCountry: string | null;
  summary: string;
  ownerDataCheck?: {
    status: "match" | "conflict" | "not_provided" | "unverifiable";
    explanation: string | null;
  };
  confidence: "high" | "medium" | "low";
  sources: string[];
}

export interface ModelCredit {
  title: string;
  author: string;
  license: string;
  url: string;
}

export type Model3D =
  | { kind: "glb"; url: string; credit: ModelCredit | null; generated?: boolean }
  | {
      kind: "sketchfab";
      uid: string;
      credit: ModelCredit;
      bodyType: BodyType;
      thumbnailUrl: string | null;
      /** false: closest model of the same generation, another version. */
      exact: boolean;
    }
  | { kind: "photos"; bodyType: BodyType; photos: GalleryPhoto[] }
  | { kind: "procedural"; bodyType: BodyType; searching?: boolean };

/** Real photo of the exact version (shown when no artist 3D model exists). */
export interface GalleryPhoto {
  angle: string;
  url: string;
  pageUrl: string;
  author: string;
  license: string;
  title: string;
}

/** What the owner reads on the registration card (carte grise). */
/** A make and its commercial types, for the drop-down lists. */
export interface CatalogMake {
  name: string;
  models: string[];
}

export interface OwnerHints {
  make?: string | null; // Constructeur
  model?: string | null; // Type commercial
  variant?: string | null; // Type constructeur
  firstRegistration?: string | null; // Date de 1re mise en circulation
  fuel?: string | null; // Énergie (P.3) : Essence, Diesel...
  /** Added without the carte grise: picked in the app. */
  year?: number | null;
  engine?: string | null;
  gearbox?: Gearbox | null;
}

export interface Vehicle {
  id: string;
  /** Null for a car added without its carte grise. */
  vin: string | null;
  /** Added without the carte grise (make, model, year picked in lists). */
  manual?: boolean;
  nickname: string | null;
  color: string;
  mileageKm: number | null;
  declared: OwnerHints;
  /** Essence / Diesel...: the carte grise first, then the research. Null: ask the owner. */
  fuel: string | null;
  createdAt: string;
  status: "PENDING" | "READY" | "FAILED";
  profile: VehicleProfile | null;
  model3d: Model3D | null;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface MaintenanceItem {
  id: string;
  name: string;
  category: string;
  action: "remplacer" | "controler" | "vidanger" | "nettoyer";
  intervalKm: number | null;
  intervalMonths: number | null;
  note: string;
  status: "overdue" | "soon" | "ok";
  nextDueKm: number | null;
  nextDueDate: string | null;
  kmLeft: number | null;
  lastDoneKm: number | null;
  lastDoneAt: string | null;
  unknownHistory: boolean;
}

export interface Maintenance {
  status: "PENDING" | "READY" | "FAILED";
  mileageKm: number | null;
  notes?: string | null;
  confidence?: string | null;
  items: MaintenanceItem[];
}

export interface PartOffer {
  /** Which part this offer is for, e.g. "Filtre à huile". */
  part: string;
  shop: string;
  product: string;
  brand: string | null;
  /** Maker's part number, e.g. "L008". */
  reference: string | null;
  priceTnd: number | null;
  url: string;
  /** Photo of the part (copied to our server). */
  image: string | null;
  /** "exact": this product; "indicative": a typical photo of this kind of part. */
  imageKind: "exact" | "indicative" | null;
}

/** Prices not unlocked yet by this owner: costs `cost` tokens once. */
export interface LockedPrices {
  status: "LOCKED";
  cost: number;
  balance: number;
  item: Pick<MaintenanceItem, "id" | "name" | "category" | "action" | "note">;
  car: string;
}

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

/** Tokens (jetons): balance, what things cost, rewarded ads watched today, last movements. */
export interface Credits {
  userId: string;
  balance: number;
  prices: { vehicleAnalysis: number; priceUnlock: number; carEstimate: number; carAd: number; adReward: number; maxAdsPerDay: number; signupCredits: number };
  adsToday: number;
  /** Development server: ads are simulated (Expo Go has no ad SDK). */
  devRewards: boolean;
  history: { id: string; delta: number; reason: CreditReason; date: string }[];
}

export interface PartPrices {
  status: "PENDING" | "READY" | "FAILED";
  offers: PartOffer[];
  /** Original manufacturer (OE) part numbers for this car. */
  oemRefs: string[];
  /** Photos and references are being added: the app polls meanwhile. */
  enriching: boolean;
  labor: { minTnd: number | null; maxTnd: number | null; note: string } | null;
  note: string | null;
  updatedAt: string;
  item: Pick<MaintenanceItem, "id" | "name" | "category" | "action" | "note">;
  car: string;
}

export interface Garage {
  id: string;
  name: string;
  kind: "car_repair" | "car_parts" | "tyres";
  lat: number;
  lon: number;
  distanceKm: number;
  phone: string | null;
  address: string | null;
  openingHours: string | null;
}

export interface VehicleEvent {
  id: string;
  type:
    | "vehicle_added"
    | "analysis_ready"
    | "mileage_updated"
    | "maintenance_done"
    | "maintenance_undone"
    | "color_changed"
    | "nickname_changed"
    | "info_corrected";
  data: Record<string, unknown> | null;
  date: string;
}

/** "Carnet de vidange": every oil change and what is left before the next one. */
export interface OilLog {
  status: "READY" | "PENDING" | "FAILED";
  item: { id: string; name: string; intervalKm: number | null; intervalMonths: number | null } | null;
  mileageKm: number | null;
  next: {
    status: "overdue" | "soon" | "ok";
    nextDueKm: number | null;
    nextDueDate: string | null;
    kmLeft: number | null;
    daysLeft: number | null;
    /** Share of the oil's life already used (0..1+). */
    used: number | null;
    /** No oil change recorded yet: the due point is an estimate. */
    estimated: boolean;
  } | null;
  entries: {
    recordId: string;
    date: string;
    km: number;
    costTnd: number | null;
    note: string | null;
    alsoDone: string[];
    kmSincePrevious: number | null;
    monthsSincePrevious: number | null;
  }[];
}

export interface Report {
  totals: { spentTnd: number; servicesDone: number; avgKmPerMonth: number | null; lastMileageKm: number | null };
  mileage: { date: string; km: number }[];
  spendByMonth: { month: string; totalTnd: number }[];
  spendByCategory: { category: string; totalTnd: number; count: number }[];
  records: { id: string; itemId: string; itemName: string | null; category: string | null; km: number; costTnd: number | null; date: string }[];
}

/* ------------------------------ Selling a car ------------------------------ */

export type ListingStatus = "DRAFT" | "PUBLISHED" | "SOLD";
/** One AI step of a listing (price estimate, ad). */
export type AgentStep = "NONE" | "PENDING" | "READY" | "FAILED";
/* ------------------------- Weekly check-in, consumption ------------------------- */

export type ConsumptionVerdict = "economical" | "normal" | "slightly_high" | "high" | "check_entries";

/** A car's check-ins (odometer + fuel put in) and the consumption they give. */
export interface FuelLog {
  vehicleId: string;
  fuel: string | null;
  electric: boolean;
  /** Price per liter to suggest (last one typed, else the pump price), TND. */
  priceTnd: number | null;
  pumpPriceTnd: number | null;
  mileageKm: number | null;
  lastCheckinAt: string | null;
  /** No check-in for 6 days or more. */
  due: boolean;
  consumption: {
    /** Average L/100 km over the last check-ins (null until there is enough data). */
    avgL100: number | null;
    km: number;
    liters: number;
    days: number;
    periods: { from: string; to: string; km: number; liters: number; l100: number | null }[];
    missing: "no_entries" | "need_second" | "too_few_km" | "no_fuel" | null;
  };
  costPer100Tnd: number | null;
  /** Normal range for this car (AI, else an estimate). */
  norm: { lowL100: number; highL100: number; officialL100: number | null; source: "ai" | "estimate" } | null;
  normPending: boolean;
  verdict: ConsumptionVerdict | null;
  entries: { id: string; date: string; odometerKm: number; liters: number; amountTnd: number | null; priceTnd: number | null }[];
}

/** For the garage reminder: which cars need this week's check-in. */
export interface CheckinStatus {
  vehicleId: string;
  fuel: string | null;
  mileageKm: number | null;
  lastCheckinAt: string | null;
  due: boolean;
  avgL100: number | null;
  verdict: ConsumptionVerdict | null;
  /** The next oil change (phone widget); null when unknown. */
  oil?: NextOil | null;
  /** Price per liter to suggest (phone widget); null when unknown. */
  priceTnd?: number | null;
}

/** When the next oil change is due: the day (by time or at the usual pace) and the mileage. */
export interface NextOil {
  status: "overdue" | "soon" | "ok";
  dueKm: number | null;
  kmLeft: number | null;
  /** YYYY-MM-DD */
  date: string | null;
  /** Share of the interval used (0: just done, 1: due), for the widget gauge; null: unknown. */
  used?: number | null;
}

export type CarCondition = "excellent" | "good" | "fair" | "needs_work";
export type PhotoSlot = "front" | "back" | "side" | "interior" | "dashboard" | "engine" | "other";
export type Gearbox = "manual" | "automatic";
/** Equipment and options the owner ticks (same keys as the server). */
export type EquipmentKey =
  | "ac"
  | "auto_ac"
  | "power_windows"
  | "power_mirrors"
  | "power_steering"
  | "central_locking"
  | "cruise"
  | "keyless"
  | "leather"
  | "heated_seats"
  | "sunroof"
  | "bluetooth"
  | "touchscreen"
  | "gps"
  | "carplay"
  | "usb"
  | "abs"
  | "airbags"
  | "esp"
  | "rear_sensors"
  | "rear_camera"
  | "auto_lights"
  | "rain_sensor"
  | "alloy_wheels"
  | "fog_lights"
  | "led_lights"
  | "tinted_windows"
  | "roof_rails"
  | "tow_bar"
  | "awd"
  | "charge_cable"
  | "fast_charge"
  | "first_hand"
  | "no_accident"
  | "service_book"
  | "inspection"
  | "new_tires"
  | "gpl";
/** Asking price compared with the estimate. */
export type PriceTag = "good" | "fair" | "high";

/** A similar car for sale on a Tunisian site, found by Robi. */
export interface Comparable {
  title: string;
  priceTnd: number | null;
  year: number | null;
  mileageKm: number | null;
  fuel: string | null;
  gearbox: string | null;
  city: string | null;
  source: string;
  url: string;
}

export interface Estimate {
  lowTnd: number;
  quickSaleTnd: number;
  typicalTnd: number;
  highTnd: number;
  confidence: "high" | "medium" | "low";
  comparables: Comparable[];
  factors: { label: string; effect: "up" | "down" | "neutral"; detail: string }[];
  summary: string;
  newPriceTnd: number | null;
  market: { count: number; medianPriceTnd: number | null; medianKm: number | null; medianYear: number | null };
}

export interface ListingPhoto {
  id: string;
  slot: PhotoSlot;
  url: string | null;
  width: number;
  height: number;
}

/** The owner's listing of one car (draft, on sale or sold). */
export interface MyListing {
  id: string;
  status: ListingStatus;
  mileageKm: number | null;
  condition: CarCondition | null;
  city: string | null;
  extras: string | null;
  gearbox: Gearbox | null;
  equipment: EquipmentKey[];
  estimateStatus: AgentStep;
  estimate: Estimate | null;
  estimatedAt: string | null;
  adStatus: AgentStep;
  title: string | null;
  description: string | null;
  highlights: string[];
  photoTips: string[];
  priceTnd: number | null;
  priceTag: PriceTag | null;
  phone: string | null;
  views: number;
  publishedAt: string | null;
  soldAt: string | null;
  photos: ListingPhoto[];
  minPhotos: number;
  /** What is still missing to publish. */
  missing: ("photos" | "ad" | "price" | "phone")[];
}

/** Order of the cars in "Voitures à vendre". */
export type MarketSort = "recent" | "price_asc" | "price_desc" | "km_asc" | "year_desc";

/** What buyers filter "Voitures à vendre" on (none set = every car). */
export interface MarketFilters {
  make?: string;
  city?: string;
  /** Essence | Diesel | Hybride | Électrique | GPL */
  fuel?: string;
  gearbox?: Gearbox;
  priceMax?: number;
  yearMin?: number;
  kmMax?: number;
}

/** A make or a city on sale right now, and how many cars. */
export interface MarketFacet {
  value: string;
  count: number;
}

/** A car for sale in "Voitures à vendre". */
export interface MarketCard {
  id: string;
  title: string | null;
  priceTnd: number | null;
  priceTag: PriceTag | null;
  make: string;
  model: string;
  year: number | null;
  mileageKm: number | null;
  fuel: string | null;
  gearbox: string | null;
  city: string | null;
  coverUrl: string | null;
  photoCount: number;
  publishedAt: string | null;
  mine: boolean;
  /** Only on the owner's own listing. */
  vehicleId: string | null;
}

export interface MarketListing extends MarketCard {
  status: ListingStatus;
  description: string | null;
  highlights: string[];
  equipment: EquipmentKey[];
  condition: CarCondition | null;
  phone: string | null;
  views: number;
  photos: ListingPhoto[];
  sellerSince: string;
  /** The service book kept in the app: a trust signal for buyers. */
  service: { count: number; last: { name: string; date: string; km: number | null }[] };
}

/* ------------------------- Partner garages (garages conventionnés) ------------------------- */

export const PARTNER_SERVICES = ["oil", "mechanics", "body", "tyres", "electric", "diagnosis", "aircon", "wash"] as const;
export type PartnerService = (typeof PARTNER_SERVICES)[number];
export type PartnerStatus = "pending" | "approved" | "rejected" | "paused";
export type LeadKind = "call" | "whatsapp" | "route" | "coupon";

/** A partner garage as owners see it. */
export interface PartnerGarage {
  id: string;
  name: string;
  phone: string;
  whatsapp: string | null;
  city: string;
  address: string;
  lat: number | null;
  lon: number | null;
  services: PartnerService[];
  /** The advantage for RobiCar users, in the garage's words. */
  offer: string;
  hours: string | null;
  description: string | null;
  /** Null when the owner's or the garage's position is unknown. */
  distanceKm?: number | null;
  /** The owner's coupon at this garage (detail only), "ROBI-7K3Q9P". */
  coupon?: string;
}

/** "Devenir partenaire": what a garage sends. */
export interface PartnerApplication {
  name: string;
  contactName?: string;
  phone: string;
  whatsapp?: string;
  city: string;
  address: string;
  lat?: number;
  lon?: number;
  services: PartnerService[];
  offer: string;
  hours?: string;
  description?: string;
}

export interface MyPartnerApplication {
  id: string;
  name: string;
  city: string;
  status: PartnerStatus;
  createdAt: string;
}

/** A partner garage on the admin's page: everything, with its contacts. */
export interface AdminPartner extends PartnerGarage {
  status: PartnerStatus;
  contactName: string | null;
  adminNote: string | null;
  createdAt: string;
  approvedAt: string | null;
  leadsTotal: number;
  leads30d: Partial<Record<LeadKind, number>>;
}

/** The admin's profitability page (GET /admin/stats). */
export interface AdminStats {
  days: number;
  ecpmUsd: number;
  totals: {
    aiCostUsd: number;
    aiRuns: number;
    searches: number;
    adsReal: number;
    adsTest: number;
    adRevenueUsd: number;
    adRevenueIfRealUsd: number;
    marginUsd: number;
  };
  tasks: { task: string; runs: number; costUsd: number; avgCostUsd: number; searches: number }[];
  tokens: { reason: CreditReason; count: number; total: number }[];
  daily: { day: string; costUsd: number; adsReal: number; adsTest: number }[];
  users: { total: number; new: number; active: number };
  partners: { pending: number; approved: number; leads: number };
}
