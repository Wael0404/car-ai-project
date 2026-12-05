"use no memo";
import { FlexWidget, SvgWidget, TextWidget, type ColorProp } from "react-native-android-widget";
import { isRTL, t, type TKey } from "@/i18n";
import { monthName } from "@/lib/format";
import { ClockText } from "./ClockText";
import { currentCar, isDue, type WidgetCar, type WidgetSnapshot } from "./snapshot";

/**
 * The phone's home-screen widget "Ma voiture", like a carmaker's app
 * widget: on a clean card, the car's name, its mileage in big, the date
 * and the time (live, see ClockText), the car drawn in its color, a gauge
 * of the oil left before the next oil change, and shortcuts (the week's
 * check-in, the maintenance, the car, the next car). Square when narrow.
 * What does not fit the height is left out: the shortcuts first, then the gauge.
 *
 * Only primitives of the widget library here (no React Native views, no hooks).
 */

const SANS = "Inter_600SemiBold";
const SANS_XB = "Inter_800ExtraBold";

type CarPalette = Record<"card" | "border" | "name" | "text" | "sub" | "track" | "good" | "soon" | "late" | "btn" | "btnLine" | "icon" | "dot", ColorProp>;

const PALETTE: Record<"light" | "dark", CarPalette> = {
  light: {
    card: "#FFFFFF",
    border: "#E6EAF0",
    name: "#6B7486",
    text: "#111827",
    sub: "#6B7280",
    track: "#E7EBF0",
    good: "#22C55E",
    soon: "#F59E0B",
    late: "#EF4444",
    btn: "#F2F4F7",
    btnLine: "#E1E5EB",
    icon: "#2B3442",
    dot: "#F59E0B",
  },
  dark: {
    card: "#18202C",
    border: "#26303E",
    name: "#9AA6B8",
    text: "#F3F6FA",
    sub: "#9AA6B8",
    track: "#2B3646",
    good: "#34D399",
    soon: "#FBBF24",
    late: "#F87171",
    btn: "#222C3A",
    btnLine: "#2E3949",
    icon: "#E6EDF5",
    dot: "#FBBF24",
  },
};

/* ------------------------------ The car, drawn in its color ------------------------------ */

const hex = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#9AA0A6");
/** The color mixed with white (amount > 0) or black (amount < 0). */
function mix(c: string, amount: number): string {
  const n = parseInt(hex(c).slice(1), 16);
  const to = amount > 0 ? 255 : 0;
  const a = Math.abs(amount);
  const ch = (v: number) => Math.round(v + (to - v) * a).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

/** A modern hatchback seen from the side, in the owner's paint color. */
function carSvg(color: string, dark: boolean): string {
  const body = hex(color);
  const top = mix(body, 0.28);
  const low = mix(body, -0.22);
  const edge = mix(body, -0.38);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="216" height="84" viewBox="14 22 216 84">
<defs>
<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="0.55" stop-color="${body}"/><stop offset="1" stop-color="${low}"/></linearGradient>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3A4756"/><stop offset="1" stop-color="#151C24"/></linearGradient>
<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4E9EE"/><stop offset="1" stop-color="#8C97A3"/></linearGradient>
</defs>
<ellipse cx="122" cy="100" rx="104" ry="5.5" fill="#000000" opacity="${dark ? 0.45 : 0.16}"/>
<path d="M22 78 C20 66 26 60 40 58 L62 54 C76 38 92 30 112 29 L150 29 C166 29 178 36 190 50 L204 56 C218 58 224 64 224 74 L224 80 C224 85 221 87 216 87 L30 87 C25 87 22 84 22 80 Z" fill="url(#b)" stroke="${edge}" stroke-width="1"/>
<path d="M72 54 C84 41 96 35 112 34.5 L132 34.5 L132 54 Z" fill="url(#g)"/>
<path d="M137 34.5 L150 34.5 C162 34.5 172 40 182 52 L183 54 L137 54 Z" fill="url(#g)"/>
<path d="M98 37 L112 36 L104 52 L90 52 Z" fill="#FFFFFF" opacity="0.12"/>
<path d="M40 61 L212 61" stroke="#FFFFFF" stroke-width="1.6" opacity="0.28"/>
<path d="M134 56 L134 84" stroke="${edge}" stroke-width="1" opacity="0.7"/>
<rect x="114" y="63" width="12" height="3" rx="1.5" fill="${edge}" opacity="0.8"/>
<rect x="150" y="63" width="12" height="3" rx="1.5" fill="${edge}" opacity="0.8"/>
<path d="M181 50 L190 49 L191 55 L183 56 Z" fill="${low}"/>
<path d="M205 60 L221 62.5 L219 67 L203 64.5 Z" fill="#EAF6FF"/>
<path d="M24 62 L38 60 L38 65.5 L24 67.5 Z" fill="#E5484D"/>
<rect x="40" y="80" width="168" height="6" rx="3" fill="${edge}" opacity="0.55"/>
<circle cx="66" cy="86" r="18" fill="#0E1318"/>
<circle cx="180" cy="86" r="18" fill="#0E1318"/>
<circle cx="66" cy="86" r="14.5" fill="#1D242C"/>
<circle cx="180" cy="86" r="14.5" fill="#1D242C"/>
<circle cx="66" cy="86" r="9.5" fill="url(#r)"/>
<circle cx="180" cy="86" r="9.5" fill="url(#r)"/>
<circle cx="66" cy="86" r="3" fill="#59636E"/>
<circle cx="180" cy="86" r="3" fill="#59636E"/>
</svg>`;
}

/* ------------------------------------ Shortcuts ------------------------------------ */

type Shortcut = "checkin" | "oil" | "car" | "next";
const ICON_PATH: Record<Shortcut, string> = {
  // Fuel pump.
  checkin: '<rect x="4" y="3" width="10" height="18" rx="2"/><path d="M4 10h10"/><path d="M14 8h2.5a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
  // Wrench.
  oil: '<path d="M14.5 6.5a4.5 4.5 0 0 0-5.8 5.8L3.6 17.4a2 2 0 0 0 2.9 2.9l5.1-5.1a4.5 4.5 0 0 0 5.8-5.8l-2.7 2.7-2.4-.5-.5-2.4z"/>',
  // Chart.
  car: '<path d="M3 21h18"/><path d="M6 17v-5"/><path d="M11 17V7"/><path d="M16 17v-8"/><path d="M20 17V4"/>',
  // Two arrows.
  next: '<path d="M4 8h15"/><path d="M15 4l4 4-4 4"/><path d="M20 16H5"/><path d="M9 12l-4 4 4 4"/>',
};
const iconSvg = (s: Shortcut, color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON_PATH[s]}</svg>`;

const A11Y: Record<Shortcut, TKey> = {
  checkin: "fuel.home.title",
  oil: "fuel.car.oil",
  car: "fuel.car.history",
  next: "fuel.phone.next",
};

function shortcutAction(s: Shortcut, car: WidgetCar) {
  const id = encodeURIComponent(car.id);
  if (s === "next") return { clickAction: "NEXT_CAR" };
  const uri = s === "checkin" ? `robicar://checkin?vehicleId=${id}` : s === "oil" ? `robicar://maintenance/${id}` : `robicar://vehicle/${id}`;
  return { clickAction: "OPEN_URI", clickActionData: { uri } };
}

/* ------------------------------------ The widget ------------------------------------ */

const num = (n: number) => n.toLocaleString("fr-FR");
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
/** Children of a row, in reading order: right to left in Arabic (widgets do not flip by themselves). */
const ordered = <T,>(items: T[]) => (isRTL() ? [...items].reverse() : items);
const two = (n: number) => String(n).padStart(2, "0");

/** Oil left before the next oil change (1: just done, 0: due), its color and its words. */
function oilGauge(car: WidgetCar, c: CarPalette): { left: number; color: ColorProp; text: string } | null {
  const oil = car.oil;
  if (!oil) return null;
  const late = oil.status === "overdue" || (oil.kmLeft !== null && oil.kmLeft <= 0);
  const left = late ? 0 : oil.used != null ? clamp(1 - oil.used, 0, 1) : oil.status === "soon" ? 0.15 : 0.6;
  const color = late || left < 0.1 ? c.late : left < 0.3 ? c.soon : c.good;
  const text = late
    ? t("fuel.car.oilLate")
    : oil.kmLeft !== null
      ? t("fuel.car.oilIn", { km: t("unit.km", { n: num(oil.kmLeft) }) })
      : oil.date
        ? t("fuel.car.oilOn", { date: `${new Date(`${oil.date}T12:00:00`).getDate()} ${monthName(new Date(`${oil.date}T12:00:00`).getMonth())}` })
        : t("fuel.car.oil");
  return { left, color, text };
}

export function CarHomeWidget({
  snap,
  theme,
  height = 0,
  width = 0,
}: {
  /** The cars, with the check-ins waiting on the phone (see withPending). */
  snap: WidgetSnapshot | null;
  theme: "light" | "dark";
  /** Size of the widget on the home screen (dp). */
  height?: number;
  width?: number;
}) {
  const c = PALETTE[theme];
  const align = isRTL() ? "right" : "left";
  const car = currentCar(snap);
  const w = width || 330;
  const h = height || 180;
  const card = {
    height: "match_parent" as const,
    width: "match_parent" as const,
    backgroundColor: c.card,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: c.border,
    padding: 14,
  };

  // Shown only where Android cannot draw the live clock (see ClockText).
  const now = new Date();
  const shortDay = `${t(`fuel.dayShort.${now.getDay() + 1}` as TKey)} ${now.getDate()} ${monthName(now.getMonth())}`;
  const when = `${shortDay} · ${two(now.getHours())}:${two(now.getMinutes())}`;
  const clock = (
    <ClockText
      key="clock"
      text={when}
      format24="EEE d MMM · HH:mm"
      format12="EEE d MMM · h:mm a"
      allowFontScaling={false}
      maxLines={1}
      style={{ width: "match_parent", fontSize: 12, fontWeight: "500", color: c.sub, textAlign: align }}
    />
  );

  if (!car) {
    return (
      <FlexWidget clickAction="OPEN_APP" style={{ ...card, flexDirection: "column", justifyContent: "space-between" }}>
        <TextWidget text="RobiCar" style={{ fontFamily: SANS, fontSize: 13, color: c.name, textAlign: align }} />
        {clock}
        <TextWidget text={t("fuel.phone.open")} style={{ fontFamily: SANS_XB, fontSize: 18, color: c.text, textAlign: align }} />
      </FlexWidget>
    );
  }

  const gauge = oilGauge(car, c);
  const small = w < 250;
  const kmSize = small ? 24 : clamp(Math.round(w / 11), 26, 34);
  // Name 18, mileage, date 18, gauge 8+14, shortcuts 10+40, padding 28.
  const base = 28 + 18 + Math.round(kmSize * 1.25) + 18;
  const showGauge = !!gauge && h >= base + 22;
  const showShortcuts = !small && h >= base + (gauge ? 22 : 0) + 50;
  const many = (snap?.cars.length ?? 0) > 1;
  const shortcuts: Shortcut[] = ["checkin", "oil", "car", ...(many ? (["next"] as const) : [])];
  const due = isDue(car) && !car.pending;

  const name = (
    <TextWidget key="name" text={car.name} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 13, color: c.name, textAlign: align }} />
  );
  const km = (
    <FlexWidget key="km" style={{ flexDirection: "row", alignItems: "flex-end" }}>
      {ordered([
        <TextWidget key="n" text={car.mileageKm !== null ? num(car.mileageKm) : "—"} allowFontScaling={false} style={{ fontFamily: SANS_XB, fontSize: kmSize, color: c.text }} />,
        <TextWidget key="u" text=" km" allowFontScaling={false} style={{ fontFamily: SANS, fontSize: Math.round(kmSize * 0.5), color: c.text, marginBottom: Math.round(kmSize * 0.16) }} />,
      ])}
    </FlexWidget>
  );
  const carW = small ? Math.round((w - 28) * 0.86) : clamp(Math.round(w * 0.5), 120, 210);
  const picture = (
    <SvgWidget key="pic" svg={carSvg(car.color, theme === "dark")} style={{ width: carW, height: Math.round(carW * 0.39) }} />
  );
  const gaugeRow = gauge ? (
    <FlexWidget
      key="gauge"
      clickAction="OPEN_URI"
      clickActionData={{ uri: `robicar://maintenance/${encodeURIComponent(car.id)}` }}
      style={{ width: "match_parent", flexDirection: "row", alignItems: "center", marginTop: 8 }}
    >
      {ordered([
        <FlexWidget key="bar" style={{ width: small ? Math.round((w - 28) * 0.42) : Math.round((w - 28) * 0.38), height: 7, borderRadius: 4, backgroundColor: c.track, flexDirection: "row", justifyContent: isRTL() ? "flex-end" : "flex-start" }}>
          <FlexWidget style={{ width: Math.max(6, Math.round((small ? (w - 28) * 0.42 : (w - 28) * 0.38) * gauge.left)), height: 7, borderRadius: 4, backgroundColor: gauge.color }} />
        </FlexWidget>,
        <FlexWidget key="txt" style={{ flex: 1, flexDirection: "row", justifyContent: isRTL() ? "flex-end" : "flex-start", marginHorizontal: 8 }}>
          <TextWidget text={small ? `🛢️ ${Math.round(gauge.left * 100)} %` : gauge.text} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 11, color: gauge.color === c.good ? c.sub : gauge.color }} />
        </FlexWidget>,
      ])}
    </FlexWidget>
  ) : null;

  const shortcutRow = showShortcuts ? (
    <FlexWidget key="shortcuts" style={{ width: "match_parent", height: 40, marginTop: 10, backgroundColor: c.btn, borderRadius: 14, flexDirection: "row", alignItems: "center" }}>
      {ordered(
        shortcuts.flatMap((s, i) => [
          ...(i > 0 ? [<FlexWidget key={`line-${s}`} style={{ width: 1, height: 18, backgroundColor: c.btnLine }} />] : []),
          <FlexWidget
            key={s}
            {...shortcutAction(s, car)}
            accessibilityLabel={t(A11Y[s])}
            style={{ flex: 1, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 14 }}
          >
            <FlexWidget style={{ flexDirection: "row", alignItems: "flex-start" }}>
              <SvgWidget svg={iconSvg(s, String(c.icon))} style={{ width: 20, height: 20 }} />
              {/* The week's check-in is waiting: a dot on its pump. */}
              {s === "checkin" && due ? <FlexWidget style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.dot }} /> : null}
            </FlexWidget>
          </FlexWidget>,
        ]),
      )}
    </FlexWidget>
  ) : null;

  if (small) {
    // Square: the words on top, the car underneath, the gauge at the bottom.
    return (
      <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: `robicar://vehicle/${encodeURIComponent(car.id)}` }} style={{ ...card, flexDirection: "column", justifyContent: "space-between" }}>
        <FlexWidget style={{ width: "match_parent", flexDirection: "column", alignItems: isRTL() ? "flex-end" : "flex-start" }}>
          {name}
          {km}
          {clock}
        </FlexWidget>
        <FlexWidget style={{ width: "match_parent", flexDirection: "row", justifyContent: isRTL() ? "flex-start" : "flex-end" }}>{picture}</FlexWidget>
        {showGauge ? gaugeRow : null}
      </FlexWidget>
    );
  }

  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: `robicar://vehicle/${encodeURIComponent(car.id)}` }} style={{ ...card, flexDirection: "column", justifyContent: "space-between" }}>
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center" }}>
        {ordered([
          <FlexWidget key="words" style={{ flex: 1, flexDirection: "column", alignItems: isRTL() ? "flex-end" : "flex-start" }}>
            {name}
            {km}
            {clock}
          </FlexWidget>,
          picture,
        ])}
      </FlexWidget>
      {showGauge ? gaugeRow : null}
      {shortcutRow}
    </FlexWidget>
  );
}
