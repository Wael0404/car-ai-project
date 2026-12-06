import { redis } from "./redis.js";

/**
 * Searches Tunisian parts shops directly (their own search page), for the
 * price agent: free, where Claude's web search costs $0.01 per search. Only
 * shops whose search page lists the products in plain HTML (PrestaShop,
 * WooCommerce) work here; the others are left to web search. Results are
 * cached a day per query, shared by every owner.
 */

export interface ShopOffer {
  shop: string;
  title: string;
  priceTnd: number | null;
  url: string;
}

interface Shop {
  name: string;
  search: (q: string) => string;
}

/** Checked in December 2026: their search page lists products, links and prices. */
export const SHOPS: Shop[] = [
  { name: "karhabtk.tn", search: (q) => `https://www.karhabtk.tn/recherche?controller=search&s=${encodeURIComponent(q)}` },
  { name: "bestoil.tn", search: (q) => `https://www.bestoil.tn/recherche?controller=search&s=${encodeURIComponent(q)}` },
];

const PER_SHOP = 8;
const CACHE_S = 24 * 3600;

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&rsquo;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&eacute;/g, "é")
    .replace(/&egrave;/g, "è")
    .replace(/&agrave;/g, "à")
    .replace(/\s+/g, " ")
    .trim();

/**
 * "12,500 DT", "35,000 TND", "1.250,000 DT", "12,00 TND" -> dinars. The last
 * dot or comma followed by 1 to 3 digits starts the decimals (Tunisian shops
 * write millimes: "12,500" is 12,5 DT); the other separators group thousands.
 */
export function parseTnd(raw: string): number | null {
  const s = raw.replace(/[\s\u202f]/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const m = s.match(/^(.*?)[.,](\d{1,3})$/);
  const whole = (m ? m[1]! : s).replace(/[.,]/g, "");
  const n = Number(m ? `${whole}.${m[2]}` : whole);
  return Number.isFinite(n) && n > 0 && n < 100_000 ? n : null;
}

/** The products of a shop's search page: title, price, product link. */
export function extractOffers(html: string, shop: string): ShopOffer[] {
  const blocks = html.split(/<article\b[^>]*product-miniature|<li\b[^>]*class="[^"]*\bproduct\b[^"]*"/i).slice(1);
  const out: ShopOffer[] = [];
  for (const b of blocks) {
    const t = b.match(/<h[1-4][^>]*class="[^"]*(?:product-title|product__title|product-name|woocommerce-loop-product__title)[^"]*"[^>]*>([\s\S]{0,600}?)<\/h[1-4]>/i);
    if (!t) continue;
    const link = t[1]!.match(/href="(https?:\/\/[^"]+)"/i) ?? b.match(/<a[^>]+href="(https?:\/\/[^"]+)"/i);
    if (!link) continue;
    const price = decode(b).match(/(\d{1,3}(?:[ .,\u202f]\d{3})*(?:[.,]\d{1,3})?)\s?(?:TND|DT|د\.ت)/i);
    // The full name is often in the link's title when the theme cuts the text ("FILTRE A HUILE CLIO...").
    const full = t[1]!.match(/title="([^"]{3,200})"/i);
    out.push({ shop, title: decode(full?.[1] ?? t[1]!).slice(0, 160), priceTnd: price ? parseTnd(price[1]!) : null, url: link[1]! });
    if (out.length >= PER_SHOP) break;
  }
  return out;
}

async function searchShop(shop: Shop, query: string): Promise<ShopOffer[]> {
  try {
    const res = await fetch(shop.search(query), {
      headers: { "user-agent": "Mozilla/5.0 (Linux; Android 14) RobiCar/1.0 (price check)", "accept-language": "fr" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return [];
    return extractOffers(await res.text(), shop.name);
  } catch {
    return [];
  }
}

/** Every shop, in parallel; the same query again within a day comes from the cache. */
export async function searchShops(query: string): Promise<ShopOffer[]> {
  const q = query.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 80);
  if (!q) return [];
  const key = `shops:v1:${q}`;
  const cached = await redis.get(key).catch(() => null);
  if (cached) return JSON.parse(cached) as ShopOffer[];
  const offers = (await Promise.all(SHOPS.map((s) => searchShop(s, q)))).flat();
  await redis.set(key, JSON.stringify(offers), "EX", CACHE_S).catch(() => {});
  return offers;
}

/** What the agent reads: one line per product. */
export function offersText(offers: ShopOffer[]): string {
  if (offers.length === 0) return "Aucun produit trouvé dans ces boutiques pour cette recherche.";
  return offers
    .map((o) => `- [${o.shop}] ${o.title} — ${o.priceTnd !== null ? `${o.priceTnd.toLocaleString("fr-FR", { maximumFractionDigits: 3 })} DT` : "prix non affiché"} — ${o.url}`)
    .join("\n");
}
