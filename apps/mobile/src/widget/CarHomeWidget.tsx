"use no memo";
import { FlexWidget, SvgWidget, TextWidget, type ColorProp } from "react-native-android-widget";
import { isRTL, t, type TKey } from "@/i18n";
import { monthName } from "@/lib/format";
import { ClockText } from "./ClockText";
import { ROBI_SVG } from "./robi";
import { currentCar, isDue, type WidgetCar, type WidgetSnapshot } from "./snapshot";
import { DEFAULT_LOOK, type WidgetLook, type WidgetPalette } from "./styles";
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
 * Touching a box opens the app's check-in on that box, with the phone's
 * own keyboard (Android widgets cannot hold text fields, and the owner
 * does not want a keypad drawn in the widget).
 *
 * Its colors (and how much it shows) come from the look the owner chose in
 * the app's settings (see ./styles).
 *
 * Only primitives of the widget library here (no React Native views, no hooks).
 */

const SANS = "Inter_600SemiBold";
const SANS_XB = "Inter_800ExtraBold";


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
  // The car's screen opens on its maintenance or its history tab (see app/vehicle/[id].tsx).
  const uri = s === "checkin" ? `robicar://checkin?vehicleId=${id}` : `robicar://vehicle/${id}?tab=${s === "oil" ? "entretien" : "historique"}`;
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
function oilGauge(car: WidgetCar, p: WidgetPalette): { left: number; color: ColorProp; text: string } | null {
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
function StatusChip({ car, p }: { car: WidgetCar; p: WidgetPalette }) {
  const due = isDue(car) && !car.pending;
  return (
    <FlexWidget style={{ backgroundColor: due ? p.todoBg : p.doneBg, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
      <TextWidget
        text={car.pending ? t("fuel.phone.saved") : due ? `⛽ ${t("fuel.phone.todo")}` : t("fuel.phone.done")}
        style={{ fontFamily: SANS, fontSize: 12, color: due ? p.todoText : p.doneText }}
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
/** The room the time and the date take at this size. */
const clockH = (size: number) => size * 1.3 + 24;
/** The biggest time that fits this room (and the widget's width, shared with the weather unless it is centered alone). */
const timeFor = (room: number, w: number, centered = false) =>
  centered ? clamp(Math.floor((room - 24 - WEATHER_LINE_H) / 1.3), 34, Math.min(96, Math.floor(w / 3.6))) : clamp(Math.floor((room - 24) / 1.3), 34, Math.min(60, Math.floor(w / 6.2)));
/** "Épuré": the weather on one line under the date. */
const WEATHER_LINE_H = 20;
/** The width inside the card's border and padding. */
const innerOf = (w: number) => w - 30;

/* ------------------------------------ Shared parts ------------------------------------ */

/** The time in big and the date (live), the weather on the other side. */
function TopRow({ at, timeSize, weather, p, preview, centered }: { at: Date; timeSize: number; weather: Weather | null; p: WidgetPalette; preview: boolean; centered: boolean }) {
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
            <TextWidget key="t" text={` ${Math.round(weather.tempC)}°`} style={{ fontFamily: SANS_XB, fontSize: Math.round(timeSize * 0.55), color: p.ink }} />,
          ])}
        </FlexWidget>
        <TextWidget text={t(look.label)} maxLines={1} style={{ fontFamily: SANS, fontSize: 12, color: p.sub }} />
        <TextWidget
          text={[weather.place, weather.maxC !== null && weather.minC !== null ? `${Math.round(weather.maxC)}° / ${Math.round(weather.minC)}°` : null].filter(Boolean).join(" · ")}
          maxLines={1}
          style={{ fontFamily: SANS, fontSize: 11, color: p.faint }}
        />
      </FlexWidget>
    ) : (
      <FlexWidget key="weather" style={{ width: 1, height: 1 }} />
    );
  const textAlign = centered ? "center" : align();
  const timeStyle = { width: "match_parent", fontSize: timeSize, fontWeight: "600", color: p.ink, textAlign } as const;
  const dateStyle = { width: "match_parent", fontSize: 15, fontWeight: "500", color: p.sub, textAlign } as const;
  // The app's preview cannot show the live clock (Android draws it on the home screen only): plain text there.
  const clock = (
    <FlexWidget key="clock" style={{ ...(centered ? { width: "match_parent" } : { flex: 1 }), flexDirection: "column", alignItems: centered ? "center" : start() }}>
      {preview ? (
        <TextWidget text={time} allowFontScaling={false} maxLines={1} style={{ ...timeStyle, fontFamily: SANS }} />
      ) : (
        <ClockText text={time} format24="HH:mm" format12="h:mm" allowFontScaling={false} maxLines={1} style={timeStyle} />
      )}
      {preview ? (
        <TextWidget text={date} allowFontScaling={false} maxLines={1} style={{ ...dateStyle, fontFamily: SANS }} />
      ) : (
        <ClockText text={date} format24="EEEE d MMMM" format12="EEEE d MMMM" allowFontScaling={false} maxLines={1} style={dateStyle} />
      )}
    </FlexWidget>
  );
  if (centered) {
    // "Épuré": the clock alone in big, the weather on one line under the date.
    const line = weather && look ? [`${look.icon} ${Math.round(weather.tempC)}°`, t(look.label), weather.place].filter(Boolean).join(" · ") : null;
    return (
      <FlexWidget style={{ width: "match_parent", flexDirection: "column", alignItems: "center" }}>
        {clock}
        {line ? <TextWidget text={line} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 13, color: p.faint, marginTop: 2 }} /> : null}
      </FlexWidget>
    );
  }
  return <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center" }}>{ordered([clock, weatherBlock])}</FlexWidget>;
}

/** The car drawn in its color, its name and mileage, this week's check-in, and the oil gauge under it. */
function CarRow({ car, gauge, open, look }: { car: WidgetCar; gauge: ReturnType<typeof oilGauge>; open: boolean; look: WidgetLook }) {
  const p = look.palette;
  return (
    <FlexWidget
      {...(open ? { clickAction: "OPEN_URI", clickActionData: { uri: `robicar://vehicle/${encodeURIComponent(car.id)}` } } : {})}
      style={{ width: "match_parent", marginTop: GAP, flexDirection: "column" }}
    >
      <FlexWidget style={{ width: "match_parent", height: CAR_H, flexDirection: "row", alignItems: "center" }}>
        {ordered([
          <SvgWidget key="pic" svg={carSvg(car.color, !!look.dark)} style={{ width: 96, height: 37 }} />,
          <FlexWidget key="words" style={{ flex: 1, flexDirection: "column", alignItems: start(), marginHorizontal: 10 }}>
            <TextWidget text={car.name} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 13, color: p.sub, textAlign: align() }} />
            <TextWidget
              text={car.mileageKm !== null ? t("unit.km", { n: num(car.mileageKm) }) : "—"}
              maxLines={1}
              allowFontScaling={false}
              style={{ fontFamily: SANS_XB, fontSize: 19, color: p.ink, textAlign: align() }}
            />
          </FlexWidget>,
          <StatusChip key="chip" car={car} p={p} />,
        ])}
      </FlexWidget>
      {gauge ? (
        <FlexWidget style={{ width: "match_parent", height: OIL_H, flexDirection: "row", alignItems: "center" }}>
          {ordered([
            <FlexWidget key="bar" style={{ width: 96, height: 6, borderRadius: 3, backgroundColor: p.track, flexDirection: "row", justifyContent: start() }}>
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

/** The app's check-in for this car, the phone's keyboard open on this box (see app/checkin.tsx). */
const checkinUri = (car: WidgetCar, field: "km" | "fuel") => `robicar://checkin?vehicleId=${encodeURIComponent(car.id)}&focus=${field}&from=widget`;

/** A box that looks like a text field: touching it opens the check-in on that box, with the phone's keyboard. */
function InputBox({ car, field, label, hint, width, height, p }: { car: WidgetCar; field: "km" | "fuel"; label: string; hint: string; width: number; height: number; p: WidgetPalette }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: checkinUri(car, field) }}
      accessibilityLabel={label}
      style={{
        width,
        height,
        backgroundColor: p.field,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: p.fieldBorder,
        paddingHorizontal: 12,
        flexDirection: "column",
        justifyContent: "center",
        alignItems: start(),
        marginHorizontal: 4,
      }}
    >
      <TextWidget text={label} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 12, color: p.sub, textAlign: align() }} />
      <TextWidget text={hint} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 15, color: p.accent, textAlign: align() }} />
    </FlexWidget>
  );
}

/** Equal widths for `n` boxes side by side ("flex" would size them by their text). */
const boxWidth = (w: number, n: number) => Math.floor(innerOf(w) / n) - 8;

/* ------------------------------------ The widget ------------------------------------ */

export function CarHomeWidget({
  snap,
  weather = null,
  height = 0,
  width = 0,
  now,
  look = DEFAULT_LOOK,
  preview = false,
}: {
  /** When it is drawn (ms). */
  now: number;
  /** The owner's choice of colors and contents (see ./styles). */
  look?: WidgetLook;
  /** Drawn inside the app (the style chooser): no live clock there. */
  preview?: boolean;
  /** The cars, with the check-ins waiting on the phone (see withPending). */
  snap: WidgetSnapshot | null;
  weather?: Weather | null;
  /** Size of the widget on the home screen (dp). */
  height?: number;
  width?: number;
}) {
  const w = width || 330;
  const h = height || 300;
  const at = new Date(now);
  const car = currentCar(snap);
  const p = look.palette;
  const gauge = car ? oilGauge(car, p) : null;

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
    if (!look.simple) take("inputs", GAP + INPUT_H);
    take("car", GAP + CAR_H);
  }
  if (!look.simple) take("robi", GAP + ROBI_H);
  if (gauge && parts.car) take("oil", OIL_H);
  if (car) take("shortcuts", GAP + SHORT_H, clockH(52));
  const timeSize = timeFor(room, w, !!look.simple);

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
            p={p}
          />,
          ...(car.electric
            ? []
            : [<InputBox key="fuel" car={car} field="fuel" label={t("fuel.car.fuel")} hint={t("fuel.car.fuelHint")} width={boxWidth(w, 2)} height={INPUT_H} p={p} />]),
        ])}
      </FlexWidget>
    ) : null;

  const says = robiSays(car, at);
  const robi = parts.robi ? (
    <FlexWidget key="robi" clickAction="OPEN_APP" style={{ width: "match_parent", height: ROBI_H, marginTop: GAP, backgroundColor: p.robiBg, borderRadius: 14, paddingHorizontal: 8, flexDirection: "row", alignItems: "center" }}>
      {ordered([
        <SvgWidget key="face" svg={ROBI_SVG} style={{ width: 28, height: 28 }} />,
        <FlexWidget key="txt" style={{ flex: 1, flexDirection: "column", alignItems: start(), marginHorizontal: 8 }}>
          <TextWidget text={`${says.hello} 👋`} maxLines={1} style={{ fontFamily: SANS_XB, fontSize: 12, color: p.accent, textAlign: align() }} />
          <TextWidget text={says.text} maxLines={1} truncate="END" style={{ fontFamily: SANS, fontSize: 12, color: p.text, textAlign: align() }} />
        </FlexWidget>,
      ])}
    </FlexWidget>
  ) : null;

  const many = (snap?.cars.length ?? 0) > 1;
  const due = car ? isDue(car) && !car.pending : false;
  const shortcuts: Shortcut[] = ["checkin", "oil", "car", ...(many ? (["next"] as const) : [])];
  const shortcutRow =
    car && parts.shortcuts ? (
      <FlexWidget key="shortcuts" style={{ width: "match_parent", height: SHORT_H, marginTop: GAP, backgroundColor: p.btn, borderRadius: 14, flexDirection: "row", alignItems: "center" }}>
        {ordered(
          shortcuts.flatMap((s, i) => [
            ...(i > 0 ? [<FlexWidget key={`line-${s}`} style={{ width: 1, height: 18, backgroundColor: p.btnLine }} />] : []),
            <FlexWidget key={s} {...shortcutAction(s, car)} accessibilityLabel={t(A11Y[s])} style={{ flex: 1, height: SHORT_H, alignItems: "center", justifyContent: "center", borderRadius: 14 }}>
              <FlexWidget style={{ flexDirection: "row", alignItems: "flex-start" }}>
                <SvgWidget svg={iconSvg(s, p.icon)} style={{ width: 20, height: 20 }} />
                {/* The week's check-in is waiting: a dot on its pump. */}
                {s === "checkin" && due ? <FlexWidget style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: p.dot }} /> : null}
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
        backgroundColor: p.card,
        ...(look.gradient ? { backgroundGradient: look.gradient } : {}),
        borderRadius: 26,
        borderWidth: 1,
        borderColor: p.border,
        padding: 14,
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <TopRow at={at} timeSize={timeSize} weather={weather} p={p} preview={preview} centered={!!look.simple} />
      {car && parts.car ? <CarRow car={car} gauge={parts.oil ? gauge : null} open look={look} /> : null}
      {inputs}
      {robi}
      {shortcutRow}
    </FlexWidget>
  );
}
