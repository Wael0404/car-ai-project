import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { nativeAdsAvailable, showRewardedAd, usingTestAds } from "./ads";
import { api, ApiError } from "./api";
import type { Credits } from "./types";

/** Balance, prices, ads watched today and last movements. */
export function useCredits() {
  return useQuery({ queryKey: ["credits"], queryFn: api.getCredits, staleTime: 10_000 });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * After a real video, Google calls our server (a few seconds): wait for the
 * new token to show up. Null if it has not arrived after ~20 s.
 */
async function waitForReward(before: Credits): Promise<Credits | null> {
  for (let i = 0; i < 14; i++) {
    await sleep(1500);
    const now = await api.getCredits().catch(() => null);
    if (now && (now.adsToday > before.adsToday || now.balance > before.balance)) return now;
  }
  return null;
}

export type EarnOutcome =
  | { kind: "earned"; credits: Credits }
  | { kind: "late" }
  | { kind: "dismissed" }
  | { kind: "unavailable" }
  | { kind: "needApp" }
  | { kind: "limit" }
  | { kind: "error" };

/**
 * "Regarder une vidéo": shows a rewarded video and waits for the token.
 *  - installed app: a real AdMob video; the server credits it when Google
 *    confirms (or, on a development server with Google's test videos, the
 *    development reward);
 *  - Expo Go + development server: a simulated video (`simulating` is true:
 *    the screen shows it, then calls `finishSimulation`).
 */
export function useEarnToken() {
  const qc = useQueryClient();
  const credits = useCredits();
  const [busy, setBusy] = useState<false | "video" | "crediting">(false);
  const [simulation, setSimulation] = useState<((watched: boolean) => void) | null>(null);

  const devReward = async (): Promise<EarnOutcome> => {
    try {
      const c = await api.devReward();
      qc.setQueryData(["credits"], c);
      return { kind: "earned", credits: c };
    } catch (err) {
      if (err instanceof ApiError && err.code === "DAILY_LIMIT") return { kind: "limit" };
      return { kind: "error" };
    }
  };

  async function earn(): Promise<EarnOutcome> {
    const before = credits.data ?? (await credits.refetch()).data;
    if (!before) return { kind: "error" };
    if (before.adsToday >= before.prices.maxAdsPerDay) return { kind: "limit" };
    try {
      if (nativeAdsAvailable) {
        setBusy("video");
        const outcome = await showRewardedAd(before.userId);
        if (outcome === "dismissed") return { kind: "dismissed" };
        if (outcome === "unavailable") return { kind: "unavailable" };
        setBusy("crediting");
        // Google does not report test videos to our server: the development server grants them.
        if (before.devRewards && usingTestAds) return await devReward();
        const after = await waitForReward(before);
        if (!after) {
          void qc.invalidateQueries({ queryKey: ["credits"] });
          return { kind: "late" };
        }
        qc.setQueryData(["credits"], after);
        return { kind: "earned", credits: after };
      }
      if (!before.devRewards) return { kind: "needApp" };
      // Expo Go: the screen plays a simulated video, then resolves this.
      setBusy("video");
      const watched = await new Promise<boolean>((resolve) => setSimulation(() => resolve));
      setSimulation(null);
      if (!watched) return { kind: "dismissed" };
      setBusy("crediting");
      return await devReward();
    } finally {
      setBusy(false);
    }
  }

  return {
    credits,
    earn,
    busy,
    /** A simulated video is waiting to be shown. */
    simulating: simulation !== null,
    finishSimulation: (watched: boolean) => simulation?.(watched),
  };
}
