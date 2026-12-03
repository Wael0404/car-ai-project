import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ScrollViewInstance,
  type ViewStyle,
} from "react-native";
import { Gem } from "@/components/Gem";
import { GameBackground, Gradient, Shine } from "@/components/game";
import { t as tr, tp, isRTL } from "@/i18n";
import { useReduceMotion } from "@/lib/motion";
import { edge, gameFont, radius, space, type, useColorMode, useTheme, type Theme } from "@/lib/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

/* ----------------------------- Typography ----------------------------- */

type Variant = keyof typeof type;
type Tone = "default" | "muted" | "primary" | "danger" | "warning" | "success" | "inverse";

export function Txt({
  variant = "body",
  tone = "default",
  style,
  ...props
}: TextProps & { variant?: Variant; tone?: Tone; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  const dark = useColorMode() === "dark";
  const color = {
    default: t.text,
    muted: t.muted,
    primary: t.primary,
    danger: t.danger,
    warning: t.warning,
    success: t.success,
    inverse: t.primaryText,
  }[tone];
  // Big titles stand out like in a game: a light edge under the letters (dark mode: a shadow).
  const relief = variant === "display" || variant === "title" ? (dark ? RELIEF_DARK : RELIEF_LIGHT) : null;
  return <Text {...props} style={[type[variant], { color }, relief, style]} />;
}

const RELIEF_LIGHT: TextStyle = { textShadowColor: "rgba(255,255,255,0.9)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 1 };
const RELIEF_DARK: TextStyle = { textShadowColor: "rgba(0,0,0,0.5)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 };

/** Kept for older components. */
export function Title({ children }: { children: ReactNode }) {
  return <Txt variant="title">{children}</Txt>;
}
export function Body({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: StyleProp<TextStyle> }) {
  return (
    <Txt tone={muted ? "muted" : "default"} style={style}>
      {children}
    </Txt>
  );
}

/* ------------------------------- Layout ------------------------------- */

export function Screen({
  children,
  scroll = true,
  style,
}: {
  children: ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  if (!scroll) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <GameBackground />
        <View style={[{ flex: 1, padding: space.lg }, style]}>{children}</View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <GameBackground />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 }, style]} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

/** Panel colors by tone: face, outline, bottom edge. */
function panelColors(t: Theme, tone: PanelTone) {
  return {
    default: { bg: t.card, border: t.border, edge: t.edge },
    primary: { bg: t.primarySoft, border: t.primarySoftEdge, edge: t.primarySoftEdge },
    gold: { bg: t.warningSoft, border: t.warningSoftEdge, edge: t.warningSoftEdge },
    success: { bg: t.successSoft, border: t.successSoftEdge, edge: t.successSoftEdge },
    danger: { bg: t.dangerSoft, border: t.dangerSoftEdge, edge: t.dangerSoftEdge },
  }[tone];
}
export type PanelTone = "default" | "primary" | "gold" | "success" | "danger";

/** A game panel: thick outline and a solid bottom edge, like a tile you could press. */
export function Card({
  children,
  style,
  padded = true,
  tone = "default",
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  /** Tinted panel (Robi's tip, a reward, a warning...). */
  tone?: PanelTone;
}) {
  const t = useTheme();
  const c = panelColors(t, tone);
  return (
    <View style={[styles.card, { backgroundColor: c.bg, borderColor: c.border, borderBottomColor: c.edge, padding: padded ? space.lg : 0 }, style]}>
      {children}
    </View>
  );
}

/** Style of a pressed panel: it sinks onto its edge (same total height, nothing below moves). */
export const sunk = (pressed: boolean): ViewStyle | undefined => (pressed ? { borderBottomWidth: 2, marginTop: edge.panel - 2 } : undefined);

/** Section header: a small colored marker and the title in the game font. */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.sm, gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexShrink: 1, flexGrow: action ? 0 : 1 }}>
        <View style={{ width: 8, height: 20, borderRadius: 4, overflow: "hidden" }}>
          <Gradient from={t.primaryTop} to={t.accent} />
        </View>
        <Txt variant="label" style={{ flexShrink: 1 }}>
          {children}
        </Txt>
        {action ? null : <View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: t.border, marginStart: space.xs }} />}
      </View>
      {action}
    </View>
  );
}

/* ------------------------------- Actions ------------------------------ */

export function Button({
  label,
  onPress,
  loading,
  disabled,
  icon,
  variant = "primary",
  size = "lg",
  cost,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "lg" | "md";
  /** Tokens this action costs: a price tag (gem + number) on the button, like in a game. */
  cost?: number;
}) {
  const t = useTheme();
  const inactive = !!(disabled || loading);
  const palette = {
    primary: { face: t.primary, fg: t.primaryText, border: t.primaryBottom, edge: t.primaryEdge, shine: true, gradient: [t.primaryTop, t.primaryBottom] as const },
    secondary: { face: t.primarySoft, fg: t.primary, border: t.primarySoftEdge, edge: t.primarySoftEdge, shine: false, gradient: [t.card, t.primarySoft] as const },
    ghost: { face: t.card, fg: t.primary, border: t.border, edge: t.edge, shine: false, gradient: null },
    danger: { face: t.card, fg: t.danger, border: t.dangerSoftEdge, edge: t.dangerSoftEdge, shine: false, gradient: null },
  }[variant];
  const lg = size === "lg";
  const depth = lg ? edge.button : 4;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={cost ? `${label}, ${tp("credits.count", cost)}` : label}
      accessibilityState={{ disabled: inactive, busy: !!loading }}
      disabled={inactive}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={{ opacity: inactive ? 0.5 : 1 }}
    >
      {({ pressed }) => (
        // The solid edge under the face makes the button look 3D; it sinks when pressed.
        <View style={{ borderRadius: radius.lg, backgroundColor: palette.edge, paddingBottom: pressed ? 1 : depth, marginTop: pressed ? depth - 1 : 0 }}>
          <View
            style={[
              styles.buttonFace,
              { minHeight: lg ? 52 : 42, backgroundColor: palette.face, borderColor: palette.border, paddingHorizontal: lg ? space.lg : space.md },
            ]}
          >
            {palette.gradient ? <Gradient from={palette.gradient[0]} to={palette.gradient[1]} /> : null}
            {palette.shine ? <View pointerEvents="none" style={styles.shine} /> : null}
            {palette.shine && lg && !inactive ? <Shine /> : null}
            {loading ? (
              <ActivityIndicator color={palette.fg} />
            ) : (
              <>
                {icon ? <Ionicons name={icon} size={lg ? 22 : 19} color={palette.fg} /> : null}
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[{ fontFamily: gameFont.bold, color: palette.fg, fontSize: lg ? 18 : 16, lineHeight: lg ? 26 : 23, flexShrink: 1 }, variant === "primary" && palette.fg === "#FFFFFF" ? LABEL_SHADOW : null]}
                >
                  {label}
                </Text>
                {cost ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 3,
                      paddingStart: 6,
                      paddingEnd: 8,
                      borderRadius: radius.pill,
                      backgroundColor: variant === "primary" ? "rgba(0,0,0,0.22)" : t.warningSoft,
                      borderWidth: variant === "primary" ? 0 : 1.5,
                      borderColor: t.warningSoftEdge,
                    }}
                  >
                    <Gem size={15} />
                    <Text style={{ fontFamily: gameFont.extrabold, fontSize: 15, lineHeight: 22, color: variant === "primary" ? palette.fg : t.warning, fontVariant: ["tabular-nums"] }}>
                      {cost}
                    </Text>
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

/** White label on a shiny button: a slight shadow so it reads on every part of the gradient. */
const LABEL_SHADOW: TextStyle = { textShadowColor: "rgba(0,0,0,0.28)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 };

/** A round game button with an icon (settings, close...): sinks when pressed. */
export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress}>
      {({ pressed }) => (
        <View style={{ borderRadius: radius.pill, backgroundColor: t.edge, paddingBottom: pressed ? 1 : edge.small + 1, marginTop: pressed ? edge.small : 0 }}>
          <View style={[styles.iconButton, { backgroundColor: t.card, borderColor: t.border }]}>
            <Ionicons name={icon} size={21} color={t.text} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

/**
 * Back button of the top bar, game style: a small round raised button. The
 * arrow points left in both languages, like the system one it replaces (the
 * top bar keeps it on the left).
 */
export function BackButton() {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr("ui.back")}
      hitSlop={10}
      onPress={() => {
        if (router.canGoBack()) router.back();
      }}
      style={{ marginEnd: space.sm }}
    >
      {({ pressed }) => (
        <View style={{ borderRadius: radius.pill, backgroundColor: t.edge, paddingBottom: pressed ? 1 : edge.small, marginTop: pressed ? edge.small - 1 : 0 }}>
          <View style={{ width: 38, height: 38, borderRadius: radius.pill, borderWidth: 2, borderColor: t.border, backgroundColor: t.card, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="arrow-back" size={21} color={t.text} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** Tile colors: soft face, edge, icon color. */
function tileColors(t: Theme, tone: TileTone) {
  return {
    primary: { bg: t.primarySoft, edge: t.primarySoftEdge, fg: t.primary },
    gold: { bg: t.warningSoft, edge: t.warningSoftEdge, fg: t.warning },
    success: { bg: t.successSoft, edge: t.successSoftEdge, fg: t.success },
    danger: { bg: t.dangerSoft, edge: t.dangerSoftEdge, fg: t.danger },
    neutral: { bg: t.surface2, edge: t.border, fg: t.muted },
    card: { bg: t.card, edge: t.border, fg: t.primary },
  }[tone];
}
export type TileTone = "primary" | "gold" | "success" | "danger" | "neutral" | "card";

/** An icon on a small raised tile, like a game item slot (decorative: hidden from screen readers). */
export function IconTile({ icon, tone = "primary", size = 44 }: { icon: IconName; tone?: TileTone; size?: number }) {
  const t = useTheme();
  const c = tileColors(t, tone);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        backgroundColor: c.bg,
        borderWidth: 2,
        borderColor: c.edge,
        borderBottomWidth: edge.small + 1,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View pointerEvents="none" style={{ position: "absolute", top: 3, left: "22%", right: "22%", height: Math.max(2, Math.round(size * 0.07)), borderRadius: 2, backgroundColor: "rgba(255,255,255,0.55)" }} />
      <Ionicons name={icon} size={Math.round(size * 0.48)} color={c.fg} />
    </View>
  );
}

/* -------------------------------- Inputs ------------------------------ */

export function Field({
  label,
  error,
  helper,
  icon,
  ...props
}: TextInputProps & { label: string; error?: string | null; helper?: string; icon?: IconName }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? t.danger : focused ? t.primary : t.inputBorder;
  return (
    <View style={{ gap: 6 }}>
      <Txt style={{ fontFamily: gameFont.semibold, fontSize: 15, lineHeight: 22 }}>{label}</Txt>
      <View style={[styles.input, { borderColor, backgroundColor: t.card, borderBottomWidth: focused || error ? 4 : 3 }]}>
        {icon ? <Ionicons name={icon} size={20} color={focused ? t.primary : t.muted} /> : null}
        <TextInput
          placeholderTextColor={t.muted}
          accessibilityLabel={label}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[type.body, { flex: 1, color: t.text, paddingVertical: 14, fontSize: 16 }, props.style]}
        />
      </View>
      {error ? (
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Ionicons name="alert-circle" size={16} color={t.danger} />
          <Txt variant="caption" tone="danger" style={{ flex: 1 }}>
            {error}
          </Txt>
        </View>
      ) : helper ? (
        <Txt variant="caption" tone="muted">
          {helper}
        </Txt>
      ) : null}
    </View>
  );
}

/* ------------------------------- Display ------------------------------ */

export function Pill({ label, tone = "neutral", icon }: { label: string; tone?: "neutral" | "primary" | "success" | "warning" | "danger"; icon?: IconName }) {
  const t = useTheme();
  const c = {
    neutral: { bg: t.surface2, fg: t.muted, border: t.border },
    primary: { bg: t.primarySoft, fg: t.primary, border: t.primarySoftEdge },
    success: { bg: t.successSoft, fg: t.success, border: t.successSoftEdge },
    warning: { bg: t.warningSoft, fg: t.warning, border: t.warningSoftEdge },
    danger: { bg: t.dangerSoft, fg: t.danger, border: t.dangerSoftEdge },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: c.bg, borderColor: c.border }]}>
      {icon ? <Ionicons name={icon} size={14} color={c.fg} /> : null}
      <Text style={{ color: c.fg, fontFamily: gameFont.bold, fontSize: 13, lineHeight: 19 }}>{label}</Text>
    </View>
  );
}

/** A choice among several (filters, fuel...): raised when off, shiny and pressed in when on. */
export function Chip({ label, active, onPress, icon, count }: { label: string; active: boolean; onPress: () => void; icon?: IconName; count?: number }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 40,
        paddingHorizontal: space.md,
        borderRadius: radius.pill,
        borderWidth: 2,
        borderBottomWidth: pressed ? 2 : edge.small,
        marginTop: pressed ? edge.small - 2 : 0,
        backgroundColor: active ? t.primary : t.card,
        borderColor: active ? t.primaryEdge : t.border,
        borderBottomColor: active ? t.primaryEdge : t.edge,
        overflow: "hidden",
      })}
    >
      {active ? <Gradient from={t.primaryTop} to={t.primaryBottom} /> : null}
      {icon ? <Ionicons name={icon} size={16} color={active ? t.primaryText : t.muted} /> : null}
      <Text style={{ color: active ? t.primaryText : t.text, fontFamily: gameFont.bold, fontSize: 14, lineHeight: 20 }}>{label}</Text>
      {count !== undefined ? (
        <Text style={{ color: active ? t.primaryText : t.muted, fontFamily: gameFont.semibold, fontSize: 12, lineHeight: 18, opacity: 0.85 }}>{count}</Text>
      ) : null}
    </Pressable>
  );
}

export function Row({ label, value }: { label: string; value: string | number | null | undefined }) {
  const t = useTheme();
  if (value === null || value === undefined || value === "") return null;
  return (
    <View style={[styles.row, { borderBottomColor: t.border }]}>
      <Txt variant="caption" tone="muted" style={{ flex: 1 }}>
        {label}
      </Txt>
      <Txt variant="caption" style={{ flex: 1.4, textAlign: isRTL() ? "left" : "right", fontFamily: type.bodyStrong.fontFamily }}>
        {String(value)}
      </Txt>
    </View>
  );
}

/** Two to four tabs; keeps long screens short and focused. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string; icon?: IconName }>;
  onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: t.surface2, borderColor: t.border }]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onChange(o.value);
            }}
            style={[styles.segment, active && { backgroundColor: t.card, borderColor: t.primary, borderBottomColor: t.primaryEdge, ...styles.segmentActive }]}
          >
            {o.icon ? <Ionicons name={o.icon} size={17} color={active ? t.primary : t.muted} /> : null}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{ color: active ? t.primary : t.muted, fontFamily: gameFont.bold, fontSize: 15, lineHeight: 22 }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Tabs that scroll sideways, for 5 tabs or more: every label stays readable,
 * the next tab peeks out at the edge, and the active one is kept in view.
 */
export function ScrollTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string; icon?: IconName }>;
  onChange: (v: T) => void;
}) {
  const t = useTheme();
  const scroller = useRef<ScrollViewInstance>(null);
  const positions = useRef(new Map<T, { x: number; width: number }>());
  const [viewWidth, setViewWidth] = useState(0);

  // Bring the active tab into view (also when it was chosen by code, e.g. Robi's button).
  useEffect(() => {
    const p = positions.current.get(value);
    if (p && viewWidth > 0) scroller.current?.scrollTo({ x: Math.max(0, p.x - (viewWidth - p.width) / 2), animated: true });
  }, [value, viewWidth]);

  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(e) => setViewWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      style={{ marginHorizontal: -space.lg, flexGrow: 0 }}
      contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm, alignItems: "flex-start", paddingVertical: 2 }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onLayout={(e) => positions.current.set(o.value, { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width })}
            onPress={() => {
              void Haptics.selectionAsync().catch(() => {});
              onChange(o.value);
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              minHeight: 46,
              paddingHorizontal: space.lg,
              borderRadius: radius.pill,
              borderWidth: 2,
              borderBottomWidth: pressed ? 2 : edge.small + 1,
              marginTop: pressed ? edge.small - 1 : 0,
              backgroundColor: active ? t.primary : t.card,
              borderColor: active ? t.primaryEdge : t.border,
              borderBottomColor: active ? t.primaryEdge : t.edge,
              overflow: "hidden",
            })}
          >
            {active ? <Gradient from={t.primaryTop} to={t.primaryBottom} /> : null}
            {o.icon ? <Ionicons name={o.icon} size={18} color={active ? t.primaryText : t.muted} /> : null}
            <Text style={{ color: active ? t.primaryText : t.text, fontFamily: gameFont.bold, fontSize: 15, lineHeight: 22 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Placeholder block while content loads (better than a lone spinner). */
export function Skeleton({ height = 16, width = "100%", style }: { height?: number; width?: ViewStyle["width"]; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(0.7));
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduceMotion]);
  return <Animated.View style={[{ height, width, borderRadius: radius.sm, backgroundColor: t.surface2, opacity }, style]} />;
}

type StepState = "done" | "active" | "todo";

/** "…" that grows while the agent is working on a step. */
function WorkingDots() {
  const reduceMotion = useReduceMotion();
  const [n, setN] = useState(3);
  useEffect(() => {
    if (reduceMotion) return;
    const timer = setInterval(() => setN((x) => (x % 3) + 1), 420);
    return () => clearInterval(timer);
  }, [reduceMotion]);
  return <Text>{".".repeat(n) + " ".repeat(3 - n)}</Text>;
}

function StepRow({ label, state }: { label: string; state: StepState }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [pop] = useState(() => new Animated.Value(state === "done" ? 1 : 0));
  const [pulse] = useState(() => new Animated.Value(0));
  const wasDone = useRef(state === "done");

  // Check mark pops when a step gets done (not when it was already done).
  useEffect(() => {
    const done = state === "done";
    if (done && !wasDone.current && !reduceMotion) {
      pop.setValue(0.3);
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 14 }).start();
    } else {
      pop.setValue(done ? 1 : 0);
    }
    wasDone.current = done;
  }, [state, reduceMotion, pop]);

  // The step being worked on sends out a soft ring.
  useEffect(() => {
    if (state !== "active" || reduceMotion) return;
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [state, reduceMotion, pulse]);

  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: space.md }}
      accessible
      accessibilityLabel={tr(state === "done" ? "ui.steps.done" : state === "active" ? "ui.steps.active" : "ui.steps.todo", { label })}
    >
      <View style={{ width: 26, height: 26, alignItems: "center", justifyContent: "center" }}>
        {state === "active" ? (
          <Animated.View
            style={{
              position: "absolute",
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: t.primary,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
            }}
          />
        ) : null}
        <Animated.View
          style={[
            styles.stepDot,
            {
              backgroundColor: state === "done" ? t.success : state === "active" ? t.primarySoft : t.surface2,
              borderColor: state === "done" ? t.successEdge : state === "active" ? t.primary : t.border,
              borderBottomWidth: 3,
              transform: state === "done" ? [{ scale: pop }] : [],
            },
          ]}
        >
          {state === "done" ? (
            <Ionicons name="checkmark" size={15} color={t.onStatus} />
          ) : state === "active" ? (
            <ActivityIndicator size="small" color={t.primary} />
          ) : null}
        </Animated.View>
      </View>
      <Txt
        tone={state === "todo" ? "muted" : "default"}
        style={[{ flex: 1 }, state === "active" ? { fontFamily: type.bodyStrong.fontFamily } : undefined]}
      >
        {label}
        {state === "active" ? <WorkingDots /> : null}
      </Txt>
    </View>
  );
}

/** Steps of a job Robi is doing, e.g. the analysis of a new car: live, like an agent at work. */
export function Steps({ steps }: { steps: Array<{ label: string; state: StepState }> }) {
  return (
    <View style={{ gap: space.md }}>
      {steps.map((s) => (
        <StepRow key={s.label} label={s.label} state={s.state} />
      ))}
    </View>
  );
}

/**
 * Content that slides up gently when it first appears; `index` staggers a
 * list (cards come one after the other). Still when motion is reduced.
 */
export function Appear({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduceMotion = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) {
      v.setValue(1);
      return;
    }
    const a = Animated.timing(v, {
      toValue: 1,
      duration: 320,
      delay: Math.min(index, 8) * 60,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [v, index, reduceMotion]);
  return (
    <Animated.View
      style={[
        style,
        { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    borderWidth: 2,
    borderBottomWidth: edge.panel,
    gap: space.md,
    shadowColor: "#1B2440",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  buttonFace: {
    borderRadius: radius.lg,
    borderWidth: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    overflow: "hidden",
  },
  /** Light reflection at the top of a colored button. */
  shine: { position: "absolute", top: 4, start: 18, end: 18, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.22)" },
  iconButton: { width: 44, height: 44, borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  input: { flexDirection: "row", alignItems: "center", gap: space.sm, borderRadius: radius.lg, borderWidth: 2, paddingHorizontal: 14 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    paddingVertical: 1,
  },
  row: { flexDirection: "row", paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, gap: space.md },
  segmented: { flexDirection: "row", borderRadius: radius.lg, borderWidth: 2, padding: 4, gap: 4 },
  segment: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 2,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: "transparent",
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentActive: { borderBottomWidth: 4 },
  stepDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
