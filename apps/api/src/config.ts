import "dotenv/config";
import { z } from "zod";

/**
 * All configuration is read from the environment once, validated, and typed.
 * The process refuses to start with a missing or invalid setting.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  /**
   * VIN research (web search). Haiku: measured ~$0.03 per new car version
   * (vs ~$0.07 with Sonnet for the same result). Raise only if quality suffers.
   */
  CLAUDE_MODEL: z.string().default("claude-haiku-5-5"),
  /** Simple tasks (filling the spec sheet, checking images): cheapest model. */
  CLAUDE_FAST_MODEL: z.string().default("claude-haiku-5-5"),
  /** Tunisian shop domains the price agent searches (comma-separated; empty = whole web). */
  PRICE_DOMAINS: z
    .string()
    .optional()
    // Tunisian shops checked on 2026-11-25 (TND prices on product pages).
    .default("karhabtk.tn,vidange.tn,autopart.tn,tomobile.store,piecesauto-express.com,ivpiecesauto.com,automat.tn,bestoil.tn,autocare-raboudi.tn,dhtuning.tn,geantdrive.tn,primini.tn,lepneumatique.tn,cspddammak.com,spacenet.tn,it-tunisie.tn,safebatterie.com,sosbatterie.tn"),
  /**
   * Tunisian used-car sites the sale agent compares with (comma-separated).
   * automobile.tn shows asking prices, year and km in its listings (checked 2026-12-02).
   */
  MARKET_DOMAINS: z
    .string()
    .optional()
    .default("automobile.tn,tayara.tn,baniola.tn,9annas.tn,vente-voiture-tunisie.com"),
  /** Hugging Face token: enables 3D generation from photos (TRELLIS). */
  HF_TOKEN: z.string().optional(),
  AGENT_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(4),
  SMTP_URL: z.string().optional().default(""),
  MAIL_FROM: z.string().default("RobiCar <no-reply@example.com>"),
  /** The server's public address (https://…), for links in emails (the admin website). Never taken from a request's Host. */
  PUBLIC_URL: z
    .string()
    .url()
    .optional()
    .transform((v) => v?.replace(/\/+$/, "")),
  CORS_ORIGINS: z.string().optional().default(""),
  /**
   * Proxies in front of the API that add X-Forwarded-For (ngrok's agent, a
   * Cloudflare tunnel, a load balancer). Only that many hops are trusted:
   * "true" would trust an address the client typed, and let it dodge the
   * per-address limits.
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),

  /* Tokens (jetons) to use the AI agent. Tune with the real AdMob revenue. */
  /**
   * Given once to every new account: 7 = add a car (3) and see the prices
   * of two maintenance items (2 + 2) before any ad. Raising it later does not
   * change existing accounts (scripts/topup-signup-bonus.ts does, on purpose).
   */
  SIGNUP_CREDITS: z.coerce.number().int().min(0).max(100).default(7),
  /**
   * Adding a car or analysing it again: AI analysis of the VIN (+ maintenance
   * plan, photos). The dearest action (up to 6 paid web searches): 3 tokens.
   * The prices below follow what each action costs in Claude (see the admin's
   * "rentabilité" page) against what a rewarded ad earns.
   */
  CREDIT_COST_VEHICLE: z.coerce.number().int().min(0).max(100).default(3),
  /** Unlocking the shop prices of one maintenance item (AI price search). */
  CREDIT_COST_PRICES: z.coerce.number().int().min(0).max(100).default(2),
  /** Selling a car: price estimate from similar listings (web search). */
  CREDIT_COST_ESTIMATE: z.coerce.number().int().min(0).max(100).default(3),
  /** Selling a car: the ad written by Robi from the car, its photos and its service book. */
  CREDIT_COST_AD: z.coerce.number().int().min(0).max(100).default(2),
  /** Tokens earned per rewarded ad watched to the end. */
  AD_REWARD_CREDITS: z.coerce.number().int().min(1).max(10).default(1),
  /** Rewarded ads per user and per day (limits abuse and ad fatigue). */
  MAX_ADS_PER_DAY: z.coerce.number().int().min(0).max(100).default(15),
  /**
   * What AdMob pays per 1,000 rewarded ads watched (USD), to estimate the
   * earnings on the admin's page: set it to the real figure from AdMob.
   */
  ADMOB_ECPM_USD: z.coerce.number().min(0).max(100).default(2),
  /** Accounts (emails, comma-separated) that see the admin pages: profitability, partner garages to approve. */
  ADMIN_EMAILS: z
    .string()
    .optional()
    .default("")
    .transform((v) =>
      v
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  /** Development only: lets the app grant itself a reward without a real ad (Expo Go). */
  ALLOW_DEV_REWARDS: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  /** Google's public keys that sign AdMob server-side verification callbacks. */
  ADMOB_SSV_KEYS_URL: z.string().url().default("https://gstatic.com/admob/reward/verifier-keys.json"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = parsed.data;
export const isProd = config.NODE_ENV === "production";

if (isProd && !config.SMTP_URL) {
  console.error("SMTP_URL is required in production to send login codes.");
  process.exit(1);
}
