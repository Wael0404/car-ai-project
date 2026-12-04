import { createPublicKey, verify, type KeyObject } from "node:crypto";
import { config } from "../config.js";

/**
 * AdMob rewarded ads, server-side verification (SSV). When a user has
 * watched a rewarded ad to the end, Google calls our callback URL with the
 * reward details, signed with its private key. We grant tokens only after
 * checking that signature: the app itself can never grant a reward.
 *
 * - Signed message: the query string exactly as received, before "&signature=".
 * - Signature: ECDSA P-256 with SHA-256, DER, base64url (query parameter "signature").
 * - Key: the one whose keyId equals the "key_id" parameter, from Google's
 *   verifier keys (cached at most 24 h, as Google asks).
 */

export interface SsvReward {
  /** Empty for the test call AdMob sends when the callback URL is verified (no viewer). */
  userId: string;
  transactionId: string;
  adUnit: string;
  rewardAmount: number;
  customData: string | null;
}

type KeyLoader = () => Promise<Map<string, KeyObject>>;

let cache: { at: number; keys: Map<string, KeyObject> } | null = null;
const KEYS_TTL_MS = 12 * 3600 * 1000;

/** Google's public keys by keyId (refreshed every 12 h, or when an unknown keyId shows up). */
export const loadGoogleKeys: KeyLoader = async () => {
  if (cache && Date.now() - cache.at < KEYS_TTL_MS) return cache.keys;
  const res = await fetch(config.ADMOB_SSV_KEYS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`AdMob keys: HTTP ${res.status}`);
  const json = (await res.json()) as { keys?: Array<{ keyId: number | string; base64?: string; pem?: string }> };
  const keys = new Map<string, KeyObject>();
  for (const k of json.keys ?? []) {
    try {
      const key = k.base64
        ? createPublicKey({ key: Buffer.from(k.base64, "base64"), format: "der", type: "spki" })
        : createPublicKey(String(k.pem));
      keys.set(String(k.keyId), key);
    } catch {
      // skip a key we cannot read
    }
  }
  cache = { at: Date.now(), keys };
  return keys;
};

const base64UrlDecode = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

/**
 * Checks one SSV callback. `rawQuery` is the query string exactly as
 * received (without the leading "?"). Returns the reward, or null when the
 * signature is missing or wrong.
 */
export async function verifySsv(rawQuery: string, loadKeys: KeyLoader = loadGoogleKeys): Promise<SsvReward | null> {
  const at = rawQuery.indexOf("&signature=");
  if (at <= 0) return null;
  const message = rawQuery.slice(0, at);
  const params = new URLSearchParams(rawQuery);
  const signature = params.get("signature");
  const keyId = params.get("key_id");
  if (!signature || !keyId) return null;

  let keys = await loadKeys();
  if (!keys.has(keyId) && loadKeys === loadGoogleKeys) {
    cache = null; // Google rotated its keys: fetch them again once
    keys = await loadKeys();
  }
  const key = keys.get(keyId);
  if (!key) return null;

  const ok = verify("sha256", Buffer.from(message, "utf8"), { key, dsaEncoding: "der" }, base64UrlDecode(signature));
  if (!ok) return null;

  const transactionId = params.get("transaction_id");
  if (!transactionId) return null;
  return {
    userId: params.get("user_id") ?? "",
    transactionId,
    adUnit: params.get("ad_unit") ?? "",
    rewardAmount: Number(params.get("reward_amount") ?? 0),
    customData: params.get("custom_data"),
  };
}
