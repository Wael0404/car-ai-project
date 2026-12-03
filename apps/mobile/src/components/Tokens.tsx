import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, usePathname } from "expo-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { Gem } from "@/components/Gem";
import { Gradient, Shine } from "@/components/game";
import { useRobi } from "@/components/RobiToast";
import { RobiFace, Robot, type RobotMood } from "@/components/Robot";
import { Card, Txt, type IconName } from "@/components/ui";
import { t as tr, tp } from "@/i18n";
import { cheapestAction, robiEnergy, useBalanceChange, useCredits, useEarnToken, type EarnOutcome, type RobiEnergy } from "@/lib/credits";
import { useReduceMotion } from "@/lib/motion";
import { gameFont, radius, space, type, useColorMode, useTheme } from "@/lib/theme";
import type { Credits } from "@/lib/types";

/** "6 jetons" / "6 نقاط". */
export const tokens = (n: number) => tp("credits.count", n);

/** LRM: the sign stays on the left in Arabic too. */
const signed = (n: number) => (n > 0 ? `‎+${n}` : `‎−${-n}`);

/**
 * How Robi feels about an action that costs `cost` tokens (default: its
 * cheapest one): asleep without tokens, tired when short, celebrating for a
 * few seconds when tokens arrive, otherwise `base`.
 */
export function useRobiMood(cost?: number, base: RobotMood = "happy") {
  const { data } = useCredits();
  const change = useBalanceChange(data?.balance);
  const price = cost ?? (data ? cheapestAction(data) : 0);
  const energy: RobiEnergy = data ? robiEnergy(data.balance, price) : "ready";
  const gained = change !== null && change.delta > 0;
  const mood: RobotMood = gained ? "celebrate" : energy === "sleeping" ? "sleeping" : energy === "tired" ? "tired" : base;
  return { mood, energy, change, balance: data?.balance, cost: price };
}

/* ------------------------------ Top-bar counter ------------------------------ */

/** Game-style counter colors (gold), readable in both themes. */
const HUD = {
  light: { bg: "#FFF4E0", top: "#FFFAEC", bottom: "#FFDF95", border: "#E9B451", text: "#5C3600" },
  dark: { bg: "#2E2210", top: "#4A3612", bottom: "#271A07", border: "#8A6220", text: "#FFD38A" },
};
/** White text on these (contrast >= 4.5:1). */
const GAIN = "#178045";
const SPEND = "#C42F2F";

/** "+1" / "−2" popping next to the counter when the balance changes. */
function DeltaChip({ delta }: { delta: number }) {
  const reduceMotion = useReduceMotion();
  const [pop] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  useEffect(() => {
    if (reduceMotion) return;
    Animated.spring(pop, { toValue: 1, speed: 16, bounciness: 12, useNativeDriver: true }).start();
  }, [pop, reduceMotion]);
  return (
    <Animated.View
      style={{
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: radius.pill,
        backgroundColor: delta > 0 ? GAIN : SPEND,
        opacity: pop,
        transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
      }}
    >
      <Text style={{ color: "#FFFFFF", fontFamily: gameFont.extrabold, fontSize: 12, lineHeight: 17, fontVariant: ["tabular-nums"] }}>{signed(delta)}</Text>
    </Animated.View>
  );
}

/**
 * The token balance, always in view (garage header and the top bar of every
 * screen), like a game's currency counter: Robi's face shows how it feels
 * (asleep at 0), the number jumps and "+1" / "−2" pops when it changes.
 * Opens "Mes jetons" (except on that screen).
 */
export function TokenBadge({ compact = false }: { compact?: boolean }) {
  const mode = useColorMode();
  const pathname = usePathname();
  const reduceMotion = useReduceMotion();
  const { data } = useCredits();
  const { mood, energy, change } = useRobiMood();
  const [bump] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!change || reduceMotion) return;
    bump.setValue(1);
    Animated.sequence([
      Animated.timing(bump, { toValue: 1.4, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(bump, { toValue: 1, speed: 14, bounciness: 12, useNativeDriver: true }),
    ]).start();
  }, [change, bump, reduceMotion]);

  if (!data) return null;
  const c = HUD[mode];
  const feeling = energy === "sleeping" ? tr("credits.robi.a11y.sleeping") : energy === "tired" ? tr("credits.robi.a11y.tired") : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[tr("credits.badgeA11y", { count: data.balance }), feeling].filter(Boolean).join(". ")}
      hitSlop={6}
      onPress={() => {
        if (pathname !== "/credits") router.push("/credits");
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: compact ? 5 : 6,
        height: compact ? 34 : 44,
        paddingStart: compact ? 4 : 6,
        paddingEnd: compact ? 10 : 14,
        borderRadius: radius.pill,
        backgroundColor: c.bg,
        borderWidth: 2,
        borderBottomWidth: 4,
        borderColor: c.border,
        overflow: "hidden",
        opacity: pressed ? 0.8 : 1,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      })}
    >
      {/* Shiny gold counter, like a game's currency. */}
      <Gradient from={c.top} to={c.bottom} />
      <RobiFace size={compact ? 26 : 32} mood={mood} />
      <Gem size={compact ? 16 : 18} />
      <Animated.View style={{ transform: [{ scale: bump }] }}>
        <Text style={{ color: c.text, fontFamily: gameFont.extrabold, fontSize: compact ? 17 : 19, lineHeight: compact ? 24 : 27, fontVariant: ["tabular-nums"] }}>
          {data.balance}
        </Text>
      </Animated.View>
      {change ? <DeltaChip key={change.id} delta={change.delta} /> : null}
    </Pressable>
  );
}

/* --------------------------------- Game parts --------------------------------- */

const GAME = {
  green: { face: "#178045", top: "#25A55A", bottom: "#0F6B37", edge: "#0A4524", fg: "#FFFFFF", chip: "rgba(0,0,0,0.22)" },
  gold: { face: "#FFB547", top: "#FFD978", bottom: "#FFA928", edge: "#C47A12", fg: "#3D2600", chip: "rgba(255,255,255,0.5)" },
};

/** A chunky game button: 3D edge that sinks when pressed, optional "+1 💎" reward tag. */
export function GameButton({
  label,
  onPress,
  loading,
  disabled,
  icon,
  color = "green",
  reward,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  color?: keyof typeof GAME;
  /** Tokens it brings: shown as "+1 💎" on the button. */
  reward?: number;
  accessibilityLabel?: string;
}) {
  const c = GAME[color];
  const inactive = !!(disabled || loading);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: !!loading }}
      disabled={inactive}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onPress();
      }}
      style={{ opacity: inactive ? 0.5 : 1 }}
    >
      {({ pressed }) => (
        <View style={{ borderRadius: radius.pill, backgroundColor: c.edge, paddingBottom: pressed ? 1 : 5, marginTop: pressed ? 4 : 0 }}>
          <View
            style={{
              minHeight: 54,
              borderRadius: radius.pill,
              backgroundColor: c.face,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: space.sm,
              paddingHorizontal: space.lg,
              overflow: "hidden",
            }}
          >
            <Gradient from={c.top} to={c.bottom} />
            {/* shine */}
            <View pointerEvents="none" style={{ position: "absolute", top: 5, start: 22, end: 22, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.25)" }} />
            {!inactive ? <Shine every={3200} /> : null}
            {loading ? (
              <ActivityIndicator color={c.fg} />
            ) : (
              <>
                {icon ? <Ionicons name={icon} size={22} color={c.fg} /> : null}
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: c.fg, fontSize: 18, lineHeight: 26, fontFamily: gameFont.bold, flexShrink: 1 }}>
                  {label}
                </Text>
                {reward ? (
                  <View
                    style={{ flexDirection: "row", alignItems: "center", gap: 3, paddingStart: 8, paddingEnd: 6, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: c.chip }}
                  >
                    <Text style={{ color: c.fg, fontSize: 15, lineHeight: 22, fontFamily: gameFont.extrabold }}>{signed(reward)}</Text>
                    <Gem size={15} />
                  </View>
                ) : null}
              </>
            )}
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** Today's mission: one slot per video, a gem in each one watched, the next one highlighted. */
function QuestSlots({ done, max }: { done: number; max: number }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={tr("credits.quest.a11y", { done, max })} style={{ gap: space.xs }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 5 }}>
        {Array.from({ length: max }, (_, i) => {
          const got = i < done;
          const next = i === done;
          return (
            <View
              key={i}
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: got ? t.warningSoft : t.surface2,
                borderWidth: next ? 2 : 1,
                borderColor: got ? t.warning : next ? GAIN : t.border,
              }}
            >
              {got ? <Gem size={15} /> : <View style={{ opacity: 0.45 }}><Gem size={13} empty /></View>}
            </View>
          );
        })}
      </View>
      <Txt variant="caption" tone="muted" style={{ textAlign: "center" }}>
        {tr("credits.earn.today", { done, max })}
      </Txt>
    </View>
  );
}

/** "1 / 2": the gems Robi has for this action, and the ones still missing. */
function ChargeMeter({ balance, needed }: { balance: number; needed: number }) {
  const t = useTheme();
  const slots = Math.min(Math.max(needed, 1), 10);
  return (
    <View
      accessible
      accessibilityLabel={tr("credits.charge.a11y", { balance: Math.min(balance, needed), needed })}
      style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm }}
    >
      {Array.from({ length: slots }, (_, i) => (
        <View
          key={i}
          style={{
            width: 36,
            height: 36,
            borderRadius: radius.sm,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: i < balance ? t.warningSoft : t.surface2,
            borderWidth: 1.5,
            borderColor: i < balance ? t.warning : t.border,
            borderStyle: i < balance ? "solid" : "dashed",
          }}
        >
          {i < balance ? <Gem size={22} /> : <View style={{ opacity: 0.4 }}><Gem size={18} empty /></View>}
        </View>
      ))}
      <Txt variant="bodyStrong" tone="warning" style={{ fontVariant: ["tabular-nums"], marginStart: space.xs }}>
        {`${Math.min(balance, needed)} / ${needed}`}
      </Txt>
    </View>
  );
}

/* ------------------------------ Rewarded videos ------------------------------ */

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
        <View style={{ alignSelf: "stretch", minHeight: 59, justifyContent: "center" }}>
          {left > 0 ? (
            <Txt variant="bodyStrong" style={{ color: "#FFFFFF", textAlign: "center" }} accessibilityLiveRegion="polite">
              {tr("credits.sim.countdown", { s: left })}
            </Txt>
          ) : (
            <GameButton label={tr("credits.sim.claim")} color="gold" onPress={() => onDone(true)} />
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
 * "Regarder une vidéo  +1 💎", a game button. `slots`: today's mission as a
 * row of slots (Mes jetons) instead of a line of text. Once the token is on
 * the account, the reward screen shows Robi happy; `onEarned` runs.
 */
export function EarnTokenButton({ onEarned, slots = false }: { onEarned?: (c: Credits) => void; slots?: boolean }) {
  const robi = useRobi();
  const { credits, earn, busy, simulating, finishSimulation } = useEarnToken();
  const c = credits.data;
  const reward = c?.prices.adReward ?? 1;
  const limitReached = c ? c.adsToday >= c.prices.maxAdsPerDay : false;

  function report(r: EarnOutcome) {
    switch (r.kind) {
      case "earned": {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        const after = r.credits;
        // Lets the video (or the simulated one) close before the reward shows.
        setTimeout(() => showTokenReward(reward, after.balance, cheapestAction(after)), 350);
        onEarned?.(after);
        return;
      }
      case "late":
        return robi.say(tr("credits.ad.late"), { mood: "thinking" });
      case "dismissed":
        return robi.say(tr("credits.ad.dismissed"), { mood: "tired" });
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

  const status =
    busy === "crediting" ? tr("credits.earn.waiting") : limitReached ? tr("credits.earn.limit") : slots ? null : c ? tr("credits.earn.today", { done: c.adsToday, max: c.prices.maxAdsPerDay }) : null;
  return (
    <View style={{ gap: space.md }}>
      {slots && c ? <QuestSlots done={c.adsToday} max={c.prices.maxAdsPerDay} /> : null}
      <GameButton
        label={tr("credits.earn.watch")}
        accessibilityLabel={tp("credits.earn.button", reward)}
        icon="play"
        reward={reward}
        loading={busy !== false}
        disabled={!c || limitReached}
        onPress={() => void earn().then(report, () => report({ kind: "error" }))}
      />
      {status ? (
        <Txt variant="caption" tone="muted" style={{ textAlign: "center" }} accessibilityLiveRegion="polite">
          {status}
        </Txt>
      ) : null}
      {simulating ? <SimulatedAd onDone={finishSimulation} /> : null}
    </View>
  );
}

/**
 * Shown when an action needs more tokens than the owner has (`needed`: its
 * cost): Robi asleep or tired, the gems it has for this action, and a video
 * to recharge it. `robot={false}` when a Robi is already shown just above.
 */
export function NoCreditsCard({ needed, onEarned, robot = true }: { needed: number; onEarned?: (c: Credits) => void; robot?: boolean }) {
  const { data } = useCredits();
  const { mood } = useRobiMood(needed);
  const balance = data?.balance ?? 0;
  const title = !robot ? tr("credits.missing.title") : balance <= 0 ? tr("credits.robi.sleeping.title") : tr("credits.robi.tired.title");
  return (
    <Card tone="gold" style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        {robot ? <Robot size={64} mood={mood} energy={needed > 0 ? Math.min(1, balance / needed) : 1} /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="heading">{title}</Txt>
          <Txt variant="caption" tone="muted">
            {tr("credits.missing.text", {
              needed: tokens(needed),
              balance: tokens(balance),
              reward: tokens(data?.prices.adReward ?? 1),
            })}
          </Txt>
        </View>
      </View>
      <ChargeMeter balance={balance} needed={needed} />
      <EarnTokenButton onEarned={onEarned} />
    </Card>
  );
}

/* -------------------------------- Reward screen -------------------------------- */

interface Reward {
  id: number;
  gain: number;
  balance: number;
  /** 0..1: Robi's battery after the reward. */
  energy: number;
}

// One reward screen for the whole app (it must outlive the card whose button earned it).
let shownReward: Reward | null = null;
let rewardSeq = 0;
const rewardListeners = new Set<() => void>();
const setShownReward = (r: Reward | null) => {
  shownReward = r;
  rewardListeners.forEach((l) => l());
};
const subscribeReward = (l: () => void) => {
  rewardListeners.add(l);
  return () => {
    rewardListeners.delete(l);
  };
};
const closeReward = () => setShownReward(null);

/** "+1 💎, Robi est rechargé !": Robi jumps with joy in a burst of light. */
export function showTokenReward(gain: number, balance: number, cost: number) {
  setShownReward({ id: ++rewardSeq, gain, balance, energy: cost > 0 ? Math.min(1, balance / cost) : 1 });
}

/** Mounted once, in the root layout. */
export function TokenRewardHost() {
  const reward = useSyncExternalStore(subscribeReward, () => shownReward);
  return reward ? <RewardPopup key={reward.id} reward={reward} /> : null;
}

/** Rays of light turning behind Robi. */
function Sunburst({ size }: { size: number }) {
  const rays = 14;
  const at = (a: number) => `${(50 + 48 * Math.cos(a)).toFixed(2)} ${(50 + 48 * Math.sin(a)).toFixed(2)}`;
  const d = Array.from({ length: rays }, (_, i) => {
    const a = (i / rays) * Math.PI * 2;
    return `M50 50L${at(a)}L${at(a + Math.PI / rays)}Z`;
  }).join("");
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id="rewardGlow" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#FFD27F" stopOpacity={0.75} />
          <Stop offset="0.55" stopColor="#FFB547" stopOpacity={0.18} />
          <Stop offset="1" stopColor="#FFB547" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Path d={d} fill="#FFD27F" opacity={0.2} />
      <Circle cx={50} cy={50} r={50} fill="url(#rewardGlow)" />
    </Svg>
  );
}

function RewardPopup({ reward }: { reward: Reward }) {
  const reduceMotion = useReduceMotion();
  const [a] = useState(() => ({ show: new Animated.Value(0), pop: new Animated.Value(0), spin: new Animated.Value(0) }));

  useEffect(() => {
    if (reduceMotion) {
      a.show.setValue(1);
      a.pop.setValue(1);
      return;
    }
    Animated.timing(a.show, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    Animated.sequence([Animated.delay(100), Animated.spring(a.pop, { toValue: 1, speed: 12, bounciness: 14, useNativeDriver: true })]).start();
    const spin = Animated.loop(Animated.timing(a.spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    spin.start();
    return () => spin.stop();
  }, [a, reduceMotion]);

  // Closes by itself, after as long as the owner's accessibility setting asks.
  useEffect(() => {
    const text = [tr("credits.reward.title"), tp("credits.earned.text", reward.gain, { balance: tokens(reward.balance) })].join(". ");
    AccessibilityInfo.announceForAccessibility(text);
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    AccessibilityInfo.getRecommendedTimeoutMillis(4500)
      .catch(() => 4500)
      .then((ms) => {
        if (alive) timer = setTimeout(closeReward, ms);
      });
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [reward]);

  return (
    <Modal visible transparent animationType="none" onRequestClose={closeReward} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(4,10,18,0.82)", opacity: a.show }]}>
        {/* A tap anywhere closes it (screen readers use the button). */}
        <Pressable accessible={false} importantForAccessibility="no" onPress={closeReward} style={StyleSheet.absoluteFill} />
        <View pointerEvents="box-none" style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl }}>
          <Animated.View
            style={{
              alignItems: "center",
              gap: space.md,
              opacity: a.pop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
              transform: [{ scale: a.pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
            }}
          >
            <View style={{ width: 240, height: 240, alignItems: "center", justifyContent: "center" }}>
              <Animated.View
                style={[StyleSheet.absoluteFill, { transform: [{ rotate: a.spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }]}
              >
                <Sunburst size={240} />
              </Animated.View>
              <Robot size={140} mood="celebrate" energy={reward.energy} />
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space.sm,
                paddingHorizontal: space.lg,
                paddingVertical: space.xs,
                borderRadius: radius.pill,
                backgroundColor: "rgba(255,181,71,0.16)",
                borderWidth: 1.5,
                borderColor: "#FFB547",
              }}
            >
              <Text style={[type.display, { color: "#FFD38A", fontVariant: ["tabular-nums"] }]}>{signed(reward.gain)}</Text>
              <Gem size={34} />
            </View>
            <Text style={[type.title, { color: "#FFFFFF", textAlign: "center" }]}>{tr("credits.reward.title")}</Text>
            <Text style={[type.body, { color: "#C9D6DF", textAlign: "center" }]}>{tr("credits.reward.balance", { balance: tokens(reward.balance) })}</Text>
            <View style={{ alignSelf: "stretch", minWidth: 220, marginTop: space.sm }}>
              <GameButton label={tr("credits.reward.ok")} color="gold" onPress={closeReward} />
            </View>
          </Animated.View>
        </View>
      </Animated.View>
    </Modal>
  );
}
