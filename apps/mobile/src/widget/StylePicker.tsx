import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useId, useState } from "react";
import { Pressable, View } from "react-native";
import { WidgetPreview } from "react-native-android-widget";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { Txt } from "@/components/ui";
import { t as tr } from "@/i18n";
import { radius, space, useTheme } from "@/lib/theme";
import { CarHomeWidget } from "./CarHomeWidget";
import { setPhoneWidgetStyle } from "./native";
import type { WidgetSnapshot } from "./snapshot";
import { loadWidgetStyle, WIDGET_LOOKS, WIDGET_STYLE_IDS, type WidgetLook, type WidgetStyleId } from "./styles";
import { loadWidgetState, type WidgetState } from "./views";

/**
 * Settings: the looks of the phone widget "Ma voiture", with the chosen one
 * drawn by the widget library itself (so it is exactly the home screen's),
 * with the owner's car, or an example car before there is one. Touching a
 * look saves it and redraws the widget on the home screen at once.
 *
 * Loaded only in the installed app (the widget library is not in Expo Go):
 * see app/settings.tsx.
 */

/** Example car, before the app has saved the owner's cars for the widget. */
function demoSnapshot(): WidgetSnapshot {
  return {
    carId: "demo",
    cars: [
      {
        id: "demo",
        name: tr("fuel.home.previewCar"),
        color: "#C0392B",
        mileageKm: 125400,
        lastCheckinAt: null,
        avgL100: 6.4,
        verdict: "normal",
        oil: { status: "ok", dueKm: 130000, kmLeft: 4600, date: null, used: 0.55 },
      },
    ],
  };
}

/** Taller than wide, so the preview shows every part of the widget (clock, car, boxes, Robi, shortcuts). */
const PREVIEW_RATIO = 1.2;

/** A small sample of the look's background: its color or gradient. */
function Swatch({ look }: { look: WidgetLook }) {
  const id = useId().replace(/:/g, "");
  const g = look.gradient;
  return (
    <Svg width={26} height={26}>
      {g ? (
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2={g.orientation === "TL_BR" ? "1" : "0"} y2="1">
            <Stop offset="0" stopColor={g.from} />
            <Stop offset="1" stopColor={g.to} />
          </LinearGradient>
        </Defs>
      ) : null}
      {/* "Verre" is see-through: drawn over a darker sample of a wallpaper. */}
      {look.id === "glass" ? <Rect x={1} y={1} width={24} height={24} rx={8} fill="#5B7A99" /> : null}
      <Rect x={1} y={1} width={24} height={24} rx={8} fill={g ? `url(#${id})` : look.palette.card} stroke={look.palette.border} strokeWidth={1.5} />
      {look.simple ? <Rect x={7} y={10} width={12} height={6} rx={2} fill={look.palette.ink} /> : null}
    </Svg>
  );
}

export function WidgetStylePicker() {
  const t = useTheme();
  const [style, setStyle] = useState<WidgetStyleId | null>(null);
  const [state, setState] = useState<WidgetState | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    let live = true;
    void Promise.all([loadWidgetStyle(), loadWidgetState()]).then(([s, st]) => {
      if (!live) return;
      setStyle(s);
      setState(st);
    });
    return () => {
      live = false;
    };
  }, []);

  const look = WIDGET_LOOKS[style ?? "light"];
  const snap = state?.snap && state.snap.cars.length > 0 ? state.snap : null;
  const renderWidget = useCallback(
    ({ width: w, height: h }: { width: number; height: number }) => (
      <CarHomeWidget snap={snap ?? demoSnapshot()} weather={state?.weather ?? null} look={look} width={w} height={h} now={Date.now()} preview />
    ),
    [snap, state?.weather, look],
  );

  const pick = (id: WidgetStyleId) => {
    if (id === style) return;
    setStyle(id);
    void Haptics.selectionAsync().catch(() => {});
    void setPhoneWidgetStyle(id).catch(() => {});
  };

  const previewH = Math.round(width * PREVIEW_RATIO);
  return (
    <View style={{ gap: space.sm }}>
      <Txt variant="bodyStrong">{tr("fuel.phone.style")}</Txt>
      <Txt variant="caption" tone="muted">
        {tr("fuel.phone.styleHint")}
      </Txt>
      <View
        onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: "100%", minHeight: previewH, borderRadius: radius.lg, overflow: "hidden" }}
      >
        {width > 0 && style && state ? <WidgetPreview renderWidget={renderWidget} width={width} height={previewH} /> : null}
      </View>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {WIDGET_STYLE_IDS.map((id) => {
          const l = WIDGET_LOOKS[id];
          const on = id === (style ?? "light");
          const name = tr(l.label);
          return (
            <Pressable
              key={id}
              onPress={() => pick(id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={tr("fuel.phone.styleA11y", { name })}
              style={({ pressed }) => ({
                flexBasis: "30%",
                flexGrow: 1,
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: space.sm,
                paddingHorizontal: space.sm,
                borderRadius: radius.md,
                borderWidth: 2,
                borderColor: on ? t.primary : t.border,
                backgroundColor: on ? t.primarySoft : t.card,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Swatch look={l} />
              <Txt variant="caption" numberOfLines={1} style={{ flex: 1, fontWeight: on ? "700" : "500", color: on ? t.primary : t.text }}>
                {name}
              </Txt>
              {on ? <Ionicons name="checkmark-circle" size={16} color={t.primary} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
