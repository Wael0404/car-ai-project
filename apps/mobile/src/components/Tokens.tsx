import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { useRobi } from "@/components/RobiToast";
import { Robot } from "@/components/Robot";
import { Button, Card, Txt } from "@/components/ui";
import { t as tr, tp } from "@/i18n";
import { useCredits, useEarnToken, type EarnOutcome } from "@/lib/credits";
import { radius, space, useTheme } from "@/lib/theme";
import type { Credits } from "@/lib/types";

/** "6 jetons" / "6 نقاط". */
export const tokens = (n: number) => tp("credits.count", n);

/**
 * The token balance, always in view: garage header and the top bar of every
 * screen. Opens "Mes jetons" (except on that screen).
 */
export function TokenBadge({ compact = false }: { compact?: boolean }) {
  const t = useTheme();
  const pathname = usePathname();
  const { data } = useCredits();
  if (!data) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr("credits.badgeA11y", { count: data.balance })}
      hitSlop={6}
      onPress={() => {
        if (pathname !== "/credits") router.push("/credits");
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: compact ? 32 : 44,
        paddingHorizontal: compact ? 10 : 14,
        borderRadius: radius.pill,
        backgroundColor: t.warningSoft,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name="diamond" size={16} color={t.warning} />
      <Txt variant="bodyStrong" style={{ color: t.warning, fontVariant: ["tabular-nums"] }}>
        {data.balance}
      </Txt>
    </Pressable>
  );
}

const SIM_SECONDS = 5;

/** Development only (Expo Go): stands in for the real video. Mounted only while shown. */
function SimulatedAd({ onDone }: { onDone: (watched: boolean) => void }) {
  const [left, setLeft] = useState(SIM_SECONDS);
  useEffect(() => {
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, []);
  const done = SIM_SECONDS - left;
  return (
    <Modal visible animationType="fade" onRequestClose={() => onDone(false)} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "#0B1F2A", padding: space.xl, justifyContent: "center", alignItems: "center", gap: space.lg }}>
        <Robot size={120} mood={left === 0 ? "celebrate" : "thinking"} />
        <Txt variant="title" style={{ color: "#FFFFFF", textAlign: "center" }}>
          {tr("credits.sim.title")}
        </Txt>
        <Txt style={{ color: "#C9D6DF", textAlign: "center" }}>{tr("credits.sim.text")}</Txt>
        <View style={{ alignSelf: "stretch", height: 6, borderRadius: 3, backgroundColor: "#22394A", overflow: "hidden" }}>
          <View style={{ width: `${(done / SIM_SECONDS) * 100}%`, height: "100%", backgroundColor: "#7CF5E8" }} />
        </View>
        <View style={{ alignSelf: "stretch", minHeight: 54, justifyContent: "center" }}>
          {left > 0 ? (
            <Txt variant="bodyStrong" style={{ color: "#FFFFFF", textAlign: "center" }} accessibilityLiveRegion="polite">
              {tr("credits.sim.countdown", { s: left })}
            </Txt>
          ) : (
            <Button label={tr("credits.sim.claim")} icon="diamond" onPress={() => onDone(true)} />
          )}
        </View>
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => onDone(false)}>
          <Txt style={{ color: "#C9D6DF", textDecorationLine: "underline" }}>{tr("credits.sim.close")}</Txt>
        </Pressable>
      </View>
    </Modal>
  );
}

/**
 * "Regarder une vidéo (+1 jeton)", with today's count. Robi tells the
 * outcome; `onEarned` runs once the token is on the account.
 */
export function EarnTokenButton({ onEarned, variant = "primary" }: { onEarned?: (c: Credits) => void; variant?: "primary" | "secondary" }) {
  const robi = useRobi();
  const { credits, earn, busy, simulating, finishSimulation } = useEarnToken();
  const c = credits.data;
  const reward = c?.prices.adReward ?? 1;
  const limitReached = c ? c.adsToday >= c.prices.maxAdsPerDay : false;

  function report(r: EarnOutcome) {
    switch (r.kind) {
      case "earned":
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        robi.say(tp("credits.earned.text", reward, { balance: tokens(r.credits.balance) }), { title: tr("credits.earned.title"), mood: "celebrate" });
        onEarned?.(r.credits);
        return;
      case "late":
        return robi.say(tr("credits.ad.late"), { mood: "thinking" });
      case "dismissed":
        return robi.say(tr("credits.ad.dismissed"), { mood: "alert" });
      case "unavailable":
        return robi.say(tr("credits.ad.unavailable"), { mood: "alert" });
      case "needApp":
        return robi.say(tr("credits.ad.needApp"), { mood: "alert" });
      case "limit":
        return robi.say(tr("credits.earn.limit"), { mood: "wave" });
      case "error":
        return robi.say(tr("credits.ad.error"), { mood: "alert" });
    }
  }

  return (
    <View style={{ gap: space.sm }}>
      <Button
        label={tp("credits.earn.button", reward)}
        icon="play-circle-outline"
        variant={variant}
        loading={busy !== false}
        disabled={!c || limitReached}
        onPress={() => void earn().then(report, () => report({ kind: "error" }))}
      />
      {c ? (
        <Txt variant="caption" tone="muted" style={{ textAlign: "center" }} accessibilityLiveRegion="polite">
          {busy === "crediting"
            ? tr("credits.earn.waiting")
            : limitReached
              ? tr("credits.earn.limit")
              : tr("credits.earn.today", { done: c.adsToday, max: c.prices.maxAdsPerDay })}
        </Txt>
      ) : null}
      {simulating ? <SimulatedAd onDone={finishSimulation} /> : null}
    </View>
  );
}

/** Shown when an action needs more tokens than the owner has (`needed`: its cost). */
export function NoCreditsCard({ needed, onEarned }: { needed: number; onEarned?: (c: Credits) => void }) {
  const t = useTheme();
  const { data } = useCredits();
  return (
    <Card style={{ gap: space.md, borderColor: t.warning }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Ionicons name="diamond-outline" size={20} color={t.warning} />
        <Txt variant="heading" style={{ flex: 1 }}>
          {tr("credits.missing.title")}
        </Txt>
      </View>
      <Txt tone="muted">
        {tr("credits.missing.text", {
          needed: tokens(needed),
          balance: tokens(data?.balance ?? 0),
          reward: tokens(data?.prices.adReward ?? 1),
        })}
      </Txt>
      <EarnTokenButton onEarned={onEarned} />
    </Card>
  );
}
