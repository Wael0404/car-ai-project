"use no memo";
import type React from "react";
import { FlexWidget, SvgWidget, TextWidget, type ColorProp } from "react-native-android-widget";
import { isRTL, t, type TKey } from "@/i18n";
import { monthName, tnd } from "@/lib/format";
import { CheckinHomeWidget, errorText, priceText } from "./CheckinHomeWidget";
import { ClockText } from "./ClockText";
import { litersOf, nextIsFuel, type EntryField, type EntryMode, type WidgetEntry } from "./entry";
import { ROBI_SVG } from "./robi";
import { currentCar, isDue, type WidgetCar, type WidgetSnapshot } from "./snapshot";
import { weatherLook, type Weather } from "./weather";

/**
 * The phone's home-screen widget "Ma voiture", bright and easy to read:
 * the time in big and the date (live, see ClockText), the weather of the
 * owner's town, the car (drawn in its color) with its mileage, its week's
 * check-in and its next oil change, two boxes to type the mileage and the
 * fuel, a word from Robi that changes with the time of day and the car's
 * news, and shortcuts. What does not fit the height is left out, least
 * useful first.
 *
 * Touching a box types the check-in on this same page: the time, the
 * weather and the car stay, the boxes show what is typed, and a keypad
 * takes the place of the shortcuts (Android widgets cannot hold text
 * fields). Too small for that, the widget shows the check-in form of
 * ./CheckinHomeWidget instead.
 *
 * Only primitives of the widget library here (no React Native views, no hooks).
 */

const SANS = "Inter_600SemiBold";
const SANS_XB = "Inter_800ExtraBold";

/** Always bright, even when the phone is in dark mode: the owner wants it clear. */
const c = {
  card: "#FFFFFF",
  border: "#E2E8F0",
  ink: "#0F172A",
  text: "#1E293B",
  sub: "#64748B",
  faint: "#94A3B8",
  line: "#EEF2F6",
  track: "#E7EBF0",
  good: "#16A34A",
  soon: "#D97706",
  late: "#DC2626",
  lateBg: "#FEE2E2",
  btn: "#F1F5F9",
  btnLine: "#E2E8F0",
  icon: "#334155",
  field: "#F8FAFC",
  fieldBorder: "#CBD5E1",
  accent: "#0E7C74",
  onAccent: "#FFFFFF",
  todoBg: "#FEF3C7",
  todoText: "#92400E",
  doneBg: "#DCFCE7",
  doneText: "#166534",
  robiBg: "#E6F6F4",
  dot: "#F59E0B",
} satisfies Record<string, ColorProp>;
type CarPalette = typeof c;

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
const start = () => (isRTL() ? "flex-end" : "flex-start");
const align = () => (isRTL() ? "right" : "left");

/** Oil left before the next oil change (1: just done, 0: due), its color and its words. */
function oilGauge(car: WidgetCar, p: CarPalette): { left: number; color: ColorProp; text: string } | null {
  const oil = car.oil;
  if (!oil) return null;
  const late = oil.status === "overdue" || (oil.kmLeft !== null && oil.kmLeft <= 0);
  const left = late ? 0 : oil.used != null ? clamp(1 - oil.used, 0, 1) : oil.status === "soon" ? 0.15 : 0.6;
  const color = late || left < 0.1 ? p.late : left < 0.3 ? p.soon : p.good;
  const text = late
    ? t("fuel.car.oilLate")
    : oil.kmLeft !== null
      ? t("fuel.car.oilIn", { km: t("unit.km", { n: num(oil.kmLeft) }) })
      : oil.date
        ? t("fuel.car.oilOn", { date: `${new Date(`${oil.date}T12:00:00`).getDate()} ${monthName(new Date(`${oil.date}T12:00:00`).getMonth())}` })
        : t("fuel.car.oil");
  return { left, color, text };
}

/** Robi's word: hello for the time of day, then the car's most useful news. */
function robiSays(car: WidgetCar | null, now: Date): { hello: string; text: string } {
  const h = now.getHours();
  const hello = t(h >= 5 && h < 12 ? "fuel.motiv.morning" : h >= 12 && h < 18 ? "fuel.motiv.afternoon" : "fuel.motiv.evening");
  if (!car) return { hello, text: t("fuel.phone.empty") };
  const late = car.oil && (car.oil.status === "overdue" || (car.oil.kmLeft !== null && car.oil.kmLeft <= 0));
  const l100 = car.avgL100 !== null ? t("fuel.unit.l100", { n: car.avgL100.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) }) : "";
  const text = car.pending
    ? t("fuel.motiv.pending")
    : late
      ? t("fuel.motiv.oilLate")
      : isDue(car)
        ? t("fuel.motiv.due")
        : car.oil?.status === "soon"
          ? t("fuel.motiv.oilSoon")
          : car.verdict === "economical" || car.verdict === "normal"
            ? t("fuel.motiv.eco", { l100 })
            : car.verdict === "slightly_high" || car.verdict === "high"
              ? t("fuel.motiv.high", { l100 })
              : t("fuel.motiv.done");
  return { hello, text };
}

/** "À faire", "Fait ✓" or "Enregistré ✓": this week's check-in. */
function StatusChip({ car }: { car: WidgetCar }) {
  const due = isDue(car) && !car.pending;
  return (
    <FlexWidget style={{ backgroundColor: due ? c.todoBg : c.doneBg, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
      <TextWidget
        text={car.pending ? t("fuel.phone.saved") : due ? `⛽ ${t("fuel.phone.todo")}` : t("fuel.phone.done")}
        style={{ fontFamily: SANS, fontSize: 12, color: due ? c.todoText : c.doneText }}
      />
    </FlexWidget>
  );
}


/* ------------------------------------ Sizes (dp) ------------------------------------ */

// Padding, plus a margin: fonts and the home screen are not exact to the dp.
const PAD = 28 + 12;
const GAP = 8;
const INPUT_H = 58;
const CAR_H = 42;
const ROBI_H = 38;
const OIL_H = 18;
const SHORT_H = 40;
const MODE_H = 32;
const ACT_H = 46;
/** The room the time and the date take at this size. */
const clockH = (size: number) => size * 1.3 + 24;
/** The biggest time that fits this room (and the widget's width). */
const timeFor = (room: number, w: number) => clamp(Math.floor((room - 24) / 1.3), 34, Math.min(60, Math.floor(w / 6.2)));
/** The width inside the card's border and padding. */
const innerOf = (w: number) => w - 30;

/* ------------------------------------ Shared parts ------------------------------------ */

/** The time in big and the date (live), the weather on the other side. */
function TopRow({ at, timeSize, weather }: { at: Date; timeSize: number; weather: Weather | null }) {
  // Shown only where Android cannot draw the live clock (see ClockText).
  const time = `${two(at.getHours())}:${two(at.getMinutes())}`;
  const date = `${t(`fuel.day.${at.getDay() + 1}` as TKey)} ${at.getDate()} ${monthName(at.getMonth())}`;
  const look = weather ? weatherLook(weather) : null;
  const weatherBlock =
    weather && look ? (
      <FlexWidget key="weather" style={{ flexDirection: "column", alignItems: isRTL() ? "flex-start" : "flex-end" }}>
        <FlexWidget style={{ flexDirection: "row", alignItems: "center" }}>
          {ordered([
            <TextWidget key="i" text={look.icon} style={{ fontSize: Math.round(timeSize * 0.55) }} />,
            <TextWidget key="t" text={` ${Math.round(weather.tempC)}°`} style={{ fontFamily: SANS_XB, fontSize: Math.round(timeSize * 0.55), color: c.ink }} />,
          ])}
        </FlexWidget>
        <TextWidget text={t(look.label)} maxLines={1} style={{ fontFamily: SANS, fontSize: 12, color: c.sub }} />
        <TextWidget
          text={[weather.place, weather.maxC !== null && weather.minC !== null ? `${Math.round(weather.maxC)}° / ${Math.round(weather.minC)}°` : null].filter(Boolean).join(" · ")}
          maxLines={1}
          style={{ fontFamily: SANS, fontSize: 11, color: c.faint }}
        />
      </FlexWidget>
    ) : (
      <FlexWidget key="weather" style={{ width: 1, height: 1 }} />
    );
  const clock = (
    <FlexWidget key="clock" style={{ flex: 1, flexDirection: "column", alignItems: start() }}>
      <ClockText text={time} format24="HH:mm" format12="h:mm" allowFontScaling={false} maxLines={1} style={{ width: "match_parent", fontSize: timeSize, fontWeight: "600", color: c.ink, textAlign: align() }} />
      <ClockText text={date} format24="EEEE d MMMM" format12="EEEE d MMMM" allowFontScaling={false} maxLines={1} style={{ width: "match_parent", fontSize: 15, fontWeight: "500", color: c.sub, textAlign: align() }} />
    </FlexWidget>
  );
  return <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center" }}>{ordered([clock, weatherBlock])}</FlexWidget>;
}

/** The car drawn in its color, its name and mileage, this week's check-in, and the oil gauge under it. */
function CarRow({ car, gauge, open }: { car: WidgetCar; gauge: ReturnType<typeof oilGauge>; open: boolean }) {
  return (
    <FlexWidget
      {...(open ? { clickAction: "OPEN_URI", clickActionData: { uri: `robicar://vehicle/${encodeURIComponent(car.id)}` } } : {})}
      style={{ width: "match_parent", marginTop: GAP, flexDirection: "column" }}
    >
      <FlexWidget style={{ width: "match_parent", height: CAR_H, flexDirection: "row", alignItems: "center" }}>
        {ordered([
          <SvgWidget key="pic" svg={carSvg(car.color, false)} style={{ width: 96, height: 37 }} />,
          <FlexWidget key="words" style={{ flex: 1, flexDirection: "column", alignItems: start(), marginHorizontal: 10 }}>
            <TextWidget text={car.name} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 13, color: c.sub, textAlign: align() }} />
            <TextWidget
              text={car.mileageKm !== null ? t("unit.km", { n: num(car.mileageKm) }) : "—"}
              maxLines={1}
              allowFontScaling={false}
              style={{ fontFamily: SANS_XB, fontSize: 19, color: c.ink, textAlign: align() }}
            />
          </FlexWidget>,
          <StatusChip key="chip" car={car} />,
        ])}
      </FlexWidget>
      {gauge ? (
        <FlexWidget style={{ width: "match_parent", height: OIL_H, flexDirection: "row", alignItems: "center" }}>
          {ordered([
            <FlexWidget key="bar" style={{ width: 96, height: 6, borderRadius: 3, backgroundColor: c.track, flexDirection: "row", justifyContent: start() }}>
              <FlexWidget style={{ width: Math.max(6, Math.round(96 * gauge.left)), height: 6, borderRadius: 3, backgroundColor: gauge.color }} />
            </FlexWidget>,
            <FlexWidget key="txt" style={{ flex: 1, flexDirection: "row", justifyContent: start(), marginHorizontal: 10 }}>
              <TextWidget text={gauge.text} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 12, color: gauge.color }} />
            </FlexWidget>,
          ])}
        </FlexWidget>
      ) : null}
    </FlexWidget>
  );
}

/** A box that looks like a text field: touching it types the check-in on this page, in that box. */
function InputBox({ car, field, label, hint, width, height }: { car: WidgetCar; field: "km" | "fuel"; label: string; hint: string; width: number; height: number }) {
  return (
    <FlexWidget
      clickAction="ENTRY_START"
      clickActionData={{ carId: car.id, field }}
      accessibilityLabel={label}
      style={{
        width,
        height,
        backgroundColor: c.field,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: c.fieldBorder,
        paddingHorizontal: 12,
        flexDirection: "column",
        justifyContent: "center",
        alignItems: start(),
        marginHorizontal: 4,
      }}
    >
      <TextWidget text={label} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 12, color: c.sub, textAlign: align() }} />
      <TextWidget text={hint} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 15, color: c.accent, textAlign: align() }} />
    </FlexWidget>
  );
}

/** Equal widths for `n` boxes side by side ("flex" would size them by their text). */
const boxWidth = (w: number, n: number) => Math.floor(innerOf(w) / n) - 8;

/* ------------------------------ Typing the check-in on this page ------------------------------ */

interface TypingFit {
  /** The car's row (name, mileage, this week's check-in). */
  car: boolean;
  /** Robi says what to type, or what is wrong. */
  robi: boolean;
  /** 4: the phone's keypad (3 keys a row); 2: two rows of 6. */
  rows: 2 | 4;
  keyH: number;
  timeSize: number;
}

/**
 * The boxes, the keypad and "Enregistrer" under the time: their sizes in
 * this widget, or null when they do not fit (the check-in form instead).
 */
function typingFit(h: number, w: number, fuelCar: boolean): TypingFit | null {
  const clockMin = clockH(34);
  let room = h - PAD - (GAP + INPUT_H) - (fuelCar ? GAP + MODE_H : 0) - GAP - (GAP + ACT_H);
  const keysH = (k: { rows: number; keyH: number }) => k.rows * k.keyH + (k.rows - 1) * 4;
  let keys: { rows: 2 | 4; keyH: number } = { rows: 2, keyH: 30 };
  room -= keysH(keys);
  if (room < clockMin) return null;
  const fits = (need: number) => room - need >= clockMin;
  let robi = false;
  let car = false;
  // Most useful first: Robi's help, keys easy to touch, the car.
  if (fits(GAP + ROBI_H)) {
    robi = true;
    room -= GAP + ROBI_H;
  }
  if (fits(2 * 8)) {
    keys = { rows: 2, keyH: 38 };
    room -= 2 * 8;
  }
  if (fits(GAP + CAR_H)) {
    car = true;
    room -= GAP + CAR_H;
  }
  // The phone's keypad when it fits.
  const grid = { rows: 4 as const, keyH: 42 };
  if (room + keysH(keys) - keysH(grid) >= clockMin) {
    room += keysH(keys) - keysH(grid);
    keys = grid;
  }
  // Bigger keys with what is left, keeping a big time.
  const spare = room - clockH(48);
  if (spare > 0) {
    const add = Math.min((keys.rows === 4 ? 52 : 46) - keys.keyH, Math.floor(spare / keys.rows));
    keys = { ...keys, keyH: keys.keyH + add };
    room -= add * keys.rows;
  }
  return { car, robi, rows: keys.rows, keyH: keys.keyH, timeSize: timeFor(room, w) };
}

/** A box of the check-in: its label (or what is wrong), the number typed or a hint, the cursor when it is the one typed in. */
function TypingBox({
  field,
  label,
  value,
  placeholder,
  active,
  error,
  width,
  small,
}: {
  field: EntryField;
  label: string;
  value: string | null;
  placeholder: string;
  active: boolean;
  /** What is wrong with it: red, and said in its label when Robi has no room. */
  error: { show: boolean; text: string | null };
  width: number;
  small: boolean;
}) {
  const cursor = active ? <TextWidget key="cur" text="|" style={{ fontFamily: SANS, fontSize: small ? 16 : 19, color: error.show ? c.late : c.accent }} /> : null;
  const text = (
    <TextWidget
      key="v"
      text={value ?? placeholder}
      maxLines={1}
      truncate="END"
      allowFontScaling={false}
      style={{ fontFamily: value ? SANS_XB : SANS, fontSize: value ? (small ? 16 : 19) : 14, color: value ? c.ink : c.faint }}
    />
  );
  return (
    <FlexWidget
      clickAction="ENTRY_FIELD"
      clickActionData={{ field }}
      accessibilityLabel={label}
      style={{
        width,
        height: INPUT_H,
        marginHorizontal: 4,
        backgroundColor: active ? c.card : c.field,
        borderRadius: 14,
        borderWidth: active || error.show ? 3 : 2,
        borderColor: error.show ? c.late : active ? c.accent : c.fieldBorder,
        paddingHorizontal: 11,
        flexDirection: "column",
        justifyContent: "center",
        alignItems: start(),
      }}
    >
      <TextWidget
        text={error.show && error.text ? error.text : label}
        maxLines={1}
        truncate="END"
        style={{ fontFamily: SANS, fontSize: 12, color: error.show ? c.late : active ? c.accent : c.sub, textAlign: align() }}
      />
      <FlexWidget style={{ flexDirection: "row", alignItems: "center" }}>
        {ordered((value ? [text, cursor] : [cursor, text]).filter((x): x is React.JSX.Element => !!x))}
      </FlexWidget>
    </FlexWidget>
  );
}

/** En dinars / En litres / Pas de plein. */
function ModeChips({ mode, inner }: { mode: EntryMode; inner: number }) {
  const optW = Math.floor((inner - 4) / 3);
  const option = (m: EntryMode, label: string) => {
    const on = mode === m;
    return (
      <FlexWidget
        key={m}
        clickAction="ENTRY_MODE"
        clickActionData={{ mode: m }}
        accessibilityLabel={label}
        style={{ width: optW, height: MODE_H - 4, backgroundColor: on ? c.accent : c.btn, borderRadius: 12, alignItems: "center", justifyContent: "center" }}
      >
        <TextWidget text={label} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 13, color: on ? c.onAccent : c.sub }} />
      </FlexWidget>
    );
  };
  return (
    <FlexWidget style={{ width: "match_parent", height: MODE_H, marginTop: GAP, backgroundColor: c.btn, borderRadius: 14, padding: 2, flexDirection: "row", alignItems: "center" }}>
      {ordered([option("dt", t("fuel.checkin.inDinars")), option("l", t("fuel.checkin.inLiters")), option("none", t("fuel.checkin.none"))])}
    </FlexWidget>
  );
}

/** The keypad: like a phone's (1 2 3 at the top) when there is room, else two rows. */
function Keypad({ rows, keyH, inner, onKm }: { rows: 2 | 4; keyH: number; inner: number; onKm: boolean }) {
  const layout =
    rows === 4
      ? [
          ["1", "2", "3"],
          ["4", "5", "6"],
          ["7", "8", "9"],
          [",", "0", "del"],
        ]
      : [
          ["1", "2", "3", "4", "5", "6"],
          ["7", "8", "9", "0", ",", "del"],
        ];
  const keyW = Math.floor(inner / layout[0]!.length) - 6;
  const font = keyH >= 40 ? 22 : 18;
  return (
    <FlexWidget style={{ width: "match_parent", marginTop: GAP, flexDirection: "column" }}>
      {layout.map((row, i) => (
        // Digits keep their order in Arabic too, like a phone's keypad.
        <FlexWidget key={`row${i}`} style={{ width: "match_parent", marginTop: i > 0 ? 4 : 0, flexDirection: "row", justifyContent: "center" }}>
          {row.map((k) => (
            <FlexWidget
              key={k}
              clickAction="KEY"
              clickActionData={{ k }}
              accessibilityLabel={k === "del" ? t("fuel.phone.delA11y") : k}
              style={{ width: keyW, height: keyH, marginHorizontal: 3, backgroundColor: c.btn, borderRadius: 12, borderWidth: 1, borderColor: c.btnLine, alignItems: "center", justifyContent: "center" }}
            >
              <TextWidget text={k === "del" ? "⌫" : k} maxLines={1} allowFontScaling={false} style={{ fontFamily: SANS_XB, fontSize: font, color: k === "," && onKm ? c.faint : c.ink }} />
            </FlexWidget>
          ))}
        </FlexWidget>
      ))}
    </FlexWidget>
  );
}

/** "Ma voiture" while the check-in is typed: the time, the weather and the car stay; the boxes, Robi's help, the keypad, ✕ and "Enregistrer". */
function Typing({ entry, car, weather, at, w, fit }: { entry: WidgetEntry; car: WidgetCar; weather: Weather | null; at: Date; w: number; fit: TypingFit }) {
  const inner = innerOf(w);
  const error = errorText(entry, car);
  const fuelCar = !car.electric;
  const dt = fuelCar && entry.mode === "dt";
  const known = typeof car.priceTnd === "number";
  const priceBox = dt && (entry.price !== undefined || !known);
  // The price per liter in a third box when wide enough; else in the fuel box while it is typed.
  const three = priceBox && boxWidth(w, 3) >= 92;
  const boxW = boxWidth(w, !fuelCar ? 1 : three ? 3 : 2);
  const errorOf = (f: EntryField) => ({ show: entry.step === f && !!error, text: fit.robi ? null : error });
  const unit = entry.mode === "l" ? t("fuel.phone.l") : t("fuel.phone.dt");

  const kmBox = (
    <TypingBox
      key="km"
      field="km"
      label={three ? t("fuel.car.short.km") : t("fuel.car.km")}
      value={entry.km ? (three ? num(Number(entry.km)) : t("unit.km", { n: num(Number(entry.km)) })) : null}
      placeholder={car.mileageKm ? num(car.mileageKm) : t("fuel.checkin.kmPlaceholder")}
      active={entry.step === "km"}
      error={errorOf("km")}
      width={boxW}
      small={three}
    />
  );
  const fuelBox = (
    <TypingBox
      key="fuel"
      field="fuel"
      label={entry.mode === "none" ? t("fuel.car.noFuel") : three ? t(dt ? "fuel.car.short.dt" : "fuel.car.short.l") : dt ? t("fuel.car.fuel") : t("fuel.car.fuelL")}
      value={entry.mode !== "none" && entry.fuel ? `${entry.fuel} ${unit}` : null}
      placeholder={entry.mode === "none" ? "—" : dt ? t("fuel.checkin.amountPlaceholder") : t("fuel.checkin.litersPlaceholder")}
      active={entry.step === "fuel"}
      error={errorOf("fuel")}
      width={boxW}
      small={three}
    />
  );
  const priceEl = (
    <TypingBox
      key="price"
      field="price"
      label={three ? t("fuel.car.short.price") : t("fuel.car.priceBox")}
      value={entry.price ? `${entry.price} ${t("fuel.phone.dt")}` : null}
      placeholder={known ? priceText(car.priceTnd as number) : "2,525"}
      active={entry.step === "price"}
      error={errorOf("price")}
      width={boxW}
      small={three}
    />
  );
  const boxes = !fuelCar ? [kmBox] : three ? [kmBox, fuelBox, priceEl] : [kmBox, entry.step === "price" ? priceEl : fuelBox];

  // What Robi says: what is wrong, else what to type (or that it is ready to save).
  const liters = litersOf(entry, car);
  const priceLine = dt && known && !entry.price ? t("fuel.checkin.price", { price: tnd(car.priceTnd as number) }) : null;
  const kmLine = car.mileageKm ? t("fuel.checkin.kmHelper", { km: t("unit.km", { n: num(car.mileageKm) }) }) : t("fuel.phone.kmHintNone");
  const help =
    entry.step === "price"
      ? { title: t("fuel.car.typePrice"), text: known ? t("fuel.checkin.price", { price: tnd(car.priceTnd as number) }) : t("fuel.phone.errPrice") }
      : entry.step === "fuel"
        ? dt
          ? {
              title: t("fuel.car.typeAmount"),
              text:
                liters !== null
                  ? [t("fuel.checkin.equals", { liters: t("fuel.unit.liters", { n: liters.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) }) }), priceLine].filter(Boolean).join(" · ")
                  : (priceLine ?? t("fuel.checkin.severalFills")),
            }
          : { title: t("fuel.car.typeLiters"), text: t("fuel.checkin.severalFills") }
        : { title: t("fuel.car.typeKm"), text: fuelCar && entry.mode === "none" ? t("fuel.car.typeNone") : kmLine };
  // Ready to save, unless a price per liter is being typed.
  const ready = !error && !!entry.km && (entry.step !== "price" || !!entry.price) && !nextIsFuel(entry, car) && (!fuelCar || entry.mode === "none" || !!entry.fuel) && (!dt || known || !!entry.price);
  const title = error ?? (ready ? t("fuel.car.ready") : help.title);
  const text = help.text;
  const canEditPrice = entry.step === "fuel" && dt && !priceBox;

  const robi = fit.robi ? (
    <FlexWidget
      style={{ width: "match_parent", height: ROBI_H, marginTop: GAP, backgroundColor: error ? c.lateBg : c.robiBg, borderRadius: 14, paddingHorizontal: 8, flexDirection: "row", alignItems: "center" }}
    >
      {ordered([
        <SvgWidget key="face" svg={ROBI_SVG} style={{ width: 28, height: 28 }} />,
        <FlexWidget key="txt" style={{ flex: 1, flexDirection: "column", alignItems: start(), marginHorizontal: 8 }}>
          <TextWidget text={title} maxLines={1} truncate="END" style={{ fontFamily: SANS_XB, fontSize: 12, color: error ? c.late : c.accent, textAlign: align() }} />
          <TextWidget text={text} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 12, color: c.text, textAlign: align() }} />
        </FlexWidget>,
        ...(canEditPrice
          ? [
              <FlexWidget key="edit" clickAction="ENTRY_FIELD" clickActionData={{ field: "price" }} style={{ backgroundColor: c.card, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
                <TextWidget text={t("fuel.checkin.priceEdit")} style={{ fontFamily: SANS, fontSize: 12, color: c.accent }} />
              </FlexWidget>,
            ]
          : []),
      ])}
    </FlexWidget>
  ) : null;

  const okText = nextIsFuel(entry, car) ? `${t("fuel.phone.nextStep")} ›` : `✓ ${t("fuel.checkin.save")}`;
  const actions = (
    <FlexWidget style={{ width: "match_parent", height: ACT_H, marginTop: GAP, flexDirection: "row" }}>
      {ordered([
        <FlexWidget
          key="x"
          clickAction="ENTRY_CANCEL"
          accessibilityLabel={t("common.cancel")}
          style={{ width: 64, height: ACT_H, marginHorizontal: 3, backgroundColor: c.btn, borderRadius: 14, borderWidth: 1, borderColor: c.btnLine, alignItems: "center", justifyContent: "center" }}
        >
          <TextWidget text="✕" style={{ fontFamily: SANS_XB, fontSize: 18, color: c.sub }} />
        </FlexWidget>,
        <FlexWidget
          key="ok"
          clickAction="ENTRY_OK"
          accessibilityLabel={okText}
          style={{ width: inner - 64 - 12, height: ACT_H, marginHorizontal: 3, backgroundColor: c.accent, borderRadius: 14, alignItems: "center", justifyContent: "center" }}
        >
          <TextWidget text={okText} maxLines={1} style={{ fontFamily: SANS_XB, fontSize: 16, color: c.onAccent }} />
        </FlexWidget>,
      ])}
    </FlexWidget>
  );

  return (
    <FlexWidget
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: c.card,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: c.border,
        padding: 14,
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <TopRow at={at} timeSize={fit.timeSize} weather={weather} />
      {fit.car ? <CarRow car={car} gauge={null} open={false} /> : null}
      <FlexWidget style={{ width: "match_parent", flexDirection: "column" }}>
        <FlexWidget style={{ width: "match_parent", marginTop: GAP, flexDirection: "row" }}>{ordered(boxes)}</FlexWidget>
        {fuelCar ? <ModeChips mode={entry.mode} inner={inner} /> : null}
        {robi}
        <Keypad rows={fit.rows} keyH={fit.keyH} inner={inner} onKm={entry.step === "km"} />
        {actions}
      </FlexWidget>
    </FlexWidget>
  );
}

/* ------------------------------------ The widget ------------------------------------ */

export function CarHomeWidget({
  snap,
  entry = null,
  weather = null,
  height = 0,
  width = 0,
  now,
}: {
  /** When it is drawn (ms). */
  now: number;
  /** The cars, with the check-ins waiting on the phone (see withPending). */
  snap: WidgetSnapshot | null;
  /** The check-in being typed: typed on this page (see Typing). */
  entry?: WidgetEntry | null;
  weather?: Weather | null;
  /** Size of the widget on the home screen (dp). */
  height?: number;
  width?: number;
}) {
  const w = width || 330;
  const h = height || 300;
  const at = new Date(now);

  // Typing the check-in. Left alone 10 minutes, the widget goes back to its home view (the check-in widget keeps it longer).
  const typingCar = entry && now - entry.updatedAt < 10 * 60_000 ? snap?.cars.find((x) => x.id === entry.carId) : undefined;
  if (entry && typingCar) {
    const fit = typingFit(h, w, !typingCar.electric);
    return fit ? (
      <Typing entry={entry} car={typingCar} weather={weather} at={at} w={w} fit={fit} />
    ) : (
      <CheckinHomeWidget snap={snap} entry={entry} theme="light" height={height} width={width} />
    );
  }

  const car = currentCar(snap);
  const gauge = car ? oilGauge(car, c) : null;

  // What fits, most useful first: the clock, the boxes, the car, Robi, the oil line, the shortcuts.
  let room = h - PAD;
  const parts = { inputs: false, car: false, robi: false, oil: false, shortcuts: false };
  const take = (k: keyof typeof parts, need: number, keepForClock = clockH(36)) => {
    if (room - need >= keepForClock) {
      parts[k] = true;
      room -= need;
    }
  };
  if (car) {
    take("inputs", GAP + INPUT_H);
    take("car", GAP + CAR_H);
  }
  take("robi", GAP + ROBI_H);
  if (gauge && parts.car) take("oil", OIL_H);
  if (car) take("shortcuts", GAP + SHORT_H, clockH(52));
  const timeSize = timeFor(room, w);

  const inputs =
    car && parts.inputs ? (
      <FlexWidget key="inputs" style={{ width: "match_parent", marginTop: GAP, flexDirection: "row" }}>
        {ordered([
          <InputBox
            key="km"
            car={car}
            field="km"
            label={t("fuel.car.km")}
            hint={car.mileageKm ? t("fuel.car.kmLast", { km: num(car.mileageKm) }) : t("fuel.car.tap")}
            width={boxWidth(w, car.electric ? 1 : 2)}
            height={INPUT_H}
          />,
          ...(car.electric
            ? []
            : [<InputBox key="fuel" car={car} field="fuel" label={t("fuel.car.fuel")} hint={t("fuel.car.fuelHint")} width={boxWidth(w, 2)} height={INPUT_H} />]),
        ])}
      </FlexWidget>
    ) : null;

  const says = robiSays(car, at);
  const robi = parts.robi ? (
    <FlexWidget key="robi" clickAction="OPEN_APP" style={{ width: "match_parent", height: ROBI_H, marginTop: GAP, backgroundColor: c.robiBg, borderRadius: 14, paddingHorizontal: 8, flexDirection: "row", alignItems: "center" }}>
      {ordered([
        <SvgWidget key="face" svg={ROBI_SVG} style={{ width: 28, height: 28 }} />,
        <FlexWidget key="txt" style={{ flex: 1, flexDirection: "column", alignItems: start(), marginHorizontal: 8 }}>
          <TextWidget text={`${says.hello} 👋`} maxLines={1} style={{ fontFamily: SANS_XB, fontSize: 12, color: c.accent, textAlign: align() }} />
          <TextWidget text={says.text} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 12, color: c.text, textAlign: align() }} />
        </FlexWidget>,
      ])}
    </FlexWidget>
  ) : null;

  const many = (snap?.cars.length ?? 0) > 1;
  const due = car ? isDue(car) && !car.pending : false;
  const shortcuts: Shortcut[] = ["checkin", "oil", "car", ...(many ? (["next"] as const) : [])];
  const shortcutRow =
    car && parts.shortcuts ? (
      <FlexWidget key="shortcuts" style={{ width: "match_parent", height: SHORT_H, marginTop: GAP, backgroundColor: c.btn, borderRadius: 14, flexDirection: "row", alignItems: "center" }}>
        {ordered(
          shortcuts.flatMap((s, i) => [
            ...(i > 0 ? [<FlexWidget key={`line-${s}`} style={{ width: 1, height: 18, backgroundColor: c.btnLine }} />] : []),
            <FlexWidget key={s} {...shortcutAction(s, car)} accessibilityLabel={t(A11Y[s])} style={{ flex: 1, height: SHORT_H, alignItems: "center", justifyContent: "center", borderRadius: 14 }}>
              <FlexWidget style={{ flexDirection: "row", alignItems: "flex-start" }}>
                <SvgWidget svg={iconSvg(s, c.icon)} style={{ width: 20, height: 20 }} />
                {/* The week's check-in is waiting: a dot on its pump. */}
                {s === "checkin" && due ? <FlexWidget style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.dot }} /> : null}
              </FlexWidget>
            </FlexWidget>,
          ]),
        )}
      </FlexWidget>
    ) : null;

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: c.card,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: c.border,
        padding: 14,
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <TopRow at={at} timeSize={timeSize} weather={weather} />
      {car && parts.car ? <CarRow car={car} gauge={parts.oil ? gauge : null} open /> : null}
      {inputs}
      {robi}
      {shortcutRow}
    </FlexWidget>
  );
}
