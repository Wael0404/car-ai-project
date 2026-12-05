import * as SecureStore from "expo-secure-store";
import type { TKey } from "@/i18n";

/**
 * The weather shown on the "Ma voiture" widget, for the owner's town: the
 * app saves where the phone is (rounded to about 10 km, with the town's
 * name) when the owner allows it, else Tunis. The widget asks Open-Meteo
 * (free, no key) at most every 30 minutes, even with the app closed, and
 * keeps the answer on the phone.
 */

const PLACE_KEY = "carai.phoneWidget.place.v1";
const WEATHER_KEY = "carai.phoneWidget.weather.v1";
const FRESH_MS = 30 * 60_000;
/** Older than this, the weather is not shown any more. */
const STALE_MS = 6 * 3_600_000;

export interface WeatherPlace {
  lat: number;
  lon: number;
  /** "Sousse"; null: not known. */
  name: string | null;
  /** True for the Tunis fallback (no position given). */
  fallback?: boolean;
}

export interface Weather {
  tempC: number;
  maxC: number | null;
  minC: number | null;
  /** WMO weather code (Open-Meteo). */
  code: number;
  isDay: boolean;
  place: string | null;
  /** When it was fetched (ms). */
  at: number;
}

const TUNIS: WeatherPlace = { lat: 36.8, lon: 10.18, name: "Tunis", fallback: true };

/** About 10 km: enough for the weather, and the exact place stays on the phone. */
export const roundCoord = (n: number) => Math.round(n * 10) / 10;

export async function loadPlace(): Promise<WeatherPlace | null> {
  try {
    const raw = await SecureStore.getItemAsync(PLACE_KEY);
    return raw ? (JSON.parse(raw) as WeatherPlace) : null;
  } catch {
    return null;
  }
}

export async function savePlace(p: WeatherPlace): Promise<void> {
  try {
    await SecureStore.setItemAsync(PLACE_KEY, JSON.stringify({ ...p, lat: roundCoord(p.lat), lon: roundCoord(p.lon) }));
  } catch {
    // Not kept: the last place (or Tunis) is used.
  }
}

/** The weather kept on the phone, if recent enough to show. */
export async function loadWeather(now = Date.now()): Promise<Weather | null> {
  try {
    const raw = await SecureStore.getItemAsync(WEATHER_KEY);
    const w = raw ? (JSON.parse(raw) as Weather) : null;
    return w && now - w.at < STALE_MS ? w : null;
  } catch {
    return null;
  }
}

/**
 * Asks for the weather again when the one kept is older than 30 minutes
 * (or always with `force`). Never throws: no network keeps the last one.
 */
export async function refreshWeather(force = false, now = Date.now()): Promise<Weather | null> {
  let kept: Weather | null = null;
  try {
    const raw = await SecureStore.getItemAsync(WEATHER_KEY);
    kept = raw ? (JSON.parse(raw) as Weather) : null;
  } catch {
    kept = null;
  }
  const place = (await loadPlace()) ?? TUNIS;
  if (!force && kept && now - kept.at < FRESH_MS && kept.place === place.name) return kept;

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${roundCoord(place.lat)}&longitude=${roundCoord(place.lon)}` +
    "&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return kept && now - kept.at < STALE_MS ? kept : null;
    const j = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; is_day?: number };
      daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] };
    };
    if (typeof j.current?.temperature_2m !== "number") return kept;
    const w: Weather = {
      tempC: j.current.temperature_2m,
      maxC: j.daily?.temperature_2m_max?.[0] ?? null,
      minC: j.daily?.temperature_2m_min?.[0] ?? null,
      code: j.current.weather_code ?? 0,
      isDay: j.current.is_day !== 0,
      place: place.name,
      at: now,
    };
    await SecureStore.setItemAsync(WEATHER_KEY, JSON.stringify(w)).catch(() => {});
    return w;
  } catch {
    return kept && now - kept.at < STALE_MS ? kept : null;
  } finally {
    clearTimeout(timer);
  }
}

/** The weather as an emoji and a word ("Ensoleillé"), from the WMO code. */
export function weatherLook(w: Weather): { icon: string; label: TKey } {
  const c = w.code;
  if (c === 0) return { icon: w.isDay ? "☀️" : "🌙", label: "fuel.weather.clear" };
  if (c <= 2) return { icon: w.isDay ? "🌤️" : "☁️", label: "fuel.weather.partly" };
  if (c === 3) return { icon: "☁️", label: "fuel.weather.cloudy" };
  if (c === 45 || c === 48) return { icon: "🌫️", label: "fuel.weather.fog" };
  if (c >= 51 && c <= 57) return { icon: "🌦️", label: "fuel.weather.drizzle" };
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return { icon: "🌧️", label: "fuel.weather.rain" };
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { icon: "🌨️", label: "fuel.weather.snow" };
  if (c >= 95) return { icon: "⛈️", label: "fuel.weather.storm" };
  return { icon: "🌡️", label: "fuel.weather.cloudy" };
}
