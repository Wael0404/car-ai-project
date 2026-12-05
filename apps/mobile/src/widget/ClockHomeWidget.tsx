"use no memo";
import { FlexWidget, SvgWidget, TextWidget, type ColorProp } from "react-native-android-widget";
import { isRTL, t, type TKey } from "@/i18n";
import { monthName } from "@/lib/format";
import { oilText } from "./CheckinHomeWidget";
import { ClockText } from "./ClockText";
import { currentCar, isDue, type WidgetCar, type WidgetSnapshot } from "./snapshot";

/**
 * The phone's home-screen widget "Horloge RobiCar": the time in big, the
 * date, Robi, and under them the car's week (check-in to do or done, next
 * oil change). The time and the date are live (see ClockText). The widget
 * fits its height: the card's second line goes first, then the card.
 *
 * Only primitives of the widget library here (no React Native views, no hooks).
 */

const FONT = "BalooBhaijaan2_700Bold";
const FONT_XB = "BalooBhaijaan2_800ExtraBold";

type ClockPalette = Record<
  "from" | "to" | "time" | "date" | "halo" | "glass" | "glassBorder" | "text" | "sub" | "todoBg" | "todoText" | "doneBg" | "doneText" | "soon" | "late",
  ColorProp
>;

const PALETTE: Record<"light" | "dark", ClockPalette> = {
  light: {
    from: "#19C2B2",
    to: "#04625B",
    time: "#FFFFFF",
    date: "#D9FFFA",
    halo: "#FFFFFF26",
    glass: "#FFFFFF2B",
    glassBorder: "#FFFFFF40",
    text: "#FFFFFF",
    sub: "#E3FFFB",
    todoBg: "#FFB547",
    todoText: "#3A2300",
    doneBg: "#FFFFFF33",
    doneText: "#FFFFFF",
    soon: "#FFE0A3",
    late: "#FFC2C2",
  },
  dark: {
    from: "#11414B",
    to: "#08131F",
    time: "#FFFFFF",
    date: "#7CF5E8",
    halo: "#7CF5E81F",
    glass: "#FFFFFF12",
    glassBorder: "#7CF5E833",
    text: "#EEF3F9",
    sub: "#B8C6D6",
    todoBg: "#FFB547",
    todoText: "#2A1A00",
    doneBg: "#7CF5E826",
    doneText: "#7CF5E8",
    soon: "#F5B04A",
    late: "#FF8A8A",
  },
};

/** Robi, the app's mascot: the logo without its background. */
const ROBI_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 0 92 92">
<ellipse cx="50" cy="86" rx="34" ry="3.2" fill="#03403B" opacity="0.35"/>
<rect x="17" y="68" width="17" height="17" rx="6" fill="#0B1F2A"/>
<rect x="66" y="68" width="17" height="17" rx="6" fill="#0B1F2A"/>
<rect x="48.2" y="9" width="3.6" height="14" rx="1.8" fill="#FFFFFF"/>
<circle cx="50" cy="9" r="8" fill="#7CF5E8" opacity="0.25"/>
<circle cx="50" cy="9" r="5" fill="#7CF5E8"/>
<rect x="10.5" y="40" width="10" height="8" rx="4" fill="#FFFFFF"/>
<rect x="79.5" y="40" width="10" height="8" rx="4" fill="#FFFFFF"/>
<path d="M35 21 H65 Q72.5 21 75 28.5 L81 50 H19 L25 28.5 Q27.5 21 35 21 Z" fill="#FFFFFF"/>
<rect x="11" y="46" width="78" height="28" rx="12" fill="#FFFFFF"/>
<rect x="11" y="66" width="78" height="8" rx="4" fill="#D5F5F0"/>
<path d="M38 26.5 H62 Q66.8 26.5 68.4 31 L73 46.5 H27 L31.6 31 Q33.2 26.5 38 26.5 Z" fill="#0B1F2A"/>
<rect x="37.5" y="32.5" width="9" height="8.5" rx="3.6" fill="#7CF5E8"/>
<rect x="53.5" y="32.5" width="9" height="8.5" rx="3.6" fill="#7CF5E8"/>
<path d="M43.5 42.6 Q50 47.2 56.5 42.6" stroke="#7CF5E8" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<circle cx="24" cy="58" r="6" fill="#FFB547"/>
<circle cx="76" cy="58" r="6" fill="#FFB547"/>
<rect x="37" y="54" width="26" height="9" rx="4.5" fill="#0B1F2A"/>
<rect x="41" y="57.6" width="18" height="1.8" rx="0.9" fill="#7CF5E8" opacity="0.8"/>
</svg>`;

const PAD = 16;
const DATE_SIZE = 15;
const DATE_H = 22;
const GAP = 10;
const CARD_H = [0, 42, 64] as const;
/** Height of a line of text, per point of font size. */
const LINE = 1.18;

const num = (n: number, digits = 0) => n.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
/** Children of a row, in reading order: right to left in Arabic (widgets do not flip by themselves). */
const ordered = <T,>(items: T[]) => (isRTL() ? [...items].reverse() : items);
const carColor = (car: WidgetCar) => (/^#[0-9a-f]{6}$/i.test(car.color) ? car.color : "#9AA0A6") as ColorProp;
const two = (n: number) => String(n).padStart(2, "0");

/** The card's second line: the next oil change, else the mileage and the consumption. */
function secondLine(car: WidgetCar, c: ClockPalette): { text: string; color: ColorProp } | null {
  const oil = oilText(car);
  if (oil) return { text: oil.text, color: oil.late ? c.late : oil.soon ? c.soon : c.sub };
  const stats = [car.mileageKm !== null ? t("unit.km", { n: num(car.mileageKm) }) : null, car.avgL100 !== null ? t("fuel.unit.l100", { n: num(car.avgL100, 1) }) : null]
    .filter(Boolean)
    .join("  ·  ");
  return stats ? { text: stats, color: c.sub } : null;
}

export function ClockHomeWidget({
  snap,
  theme,
  height = 0,
  width = 0,
}: {
  /** The cars, with the check-ins waiting on the phone (see withPending). */
  snap: WidgetSnapshot | null;
  theme: "light" | "dark";
  /** Size of the widget on the home screen (dp): the time grows with it. */
  height?: number;
  width?: number;
}) {
  const c = PALETTE[theme];
  const align = isRTL() ? "right" : "left";
  const car = currentCar(snap);
  const second = car ? secondLine(car, c) : null;

  // What fits: the time as big as the room left by the date and the card.
  const inner = (height || 170) - 2 * PAD;
  const fit = (lines: 0 | 1 | 2) => Math.floor((inner - DATE_H - (lines ? GAP + CARD_H[lines] : 0)) / LINE);
  let lines: 0 | 1 | 2 = second ? 2 : 1;
  if (lines === 2 && fit(2) < 50) lines = 1;
  if (lines === 1 && fit(1) < 38) lines = 0;
  const robi = clamp(Math.round(fit(lines) * 1.1), 48, 88);
  // "88:88" is about 2.7 times as wide as the font size.
  const timeSize = clamp(Math.min(fit(lines), Math.floor(((width || 320) - 2 * PAD - robi - 12) / 2.7)), 34, 84);

  // Shown only where Android cannot draw the live clock (see ClockText).
  const now = new Date();
  const time = `${two(now.getHours())}:${two(now.getMinutes())}`;
  const date = `${t(`fuel.day.${now.getDay() + 1}` as TKey)} ${now.getDate()} ${monthName(now.getMonth())}`;

  const clock = (
    <FlexWidget key="clock" style={{ flex: 1, flexDirection: "column", alignItems: isRTL() ? "flex-end" : "flex-start" }}>
      <ClockText text={time} format24="HH:mm" format12="h:mm" allowFontScaling={false} maxLines={1} style={{ width: "match_parent", fontSize: timeSize, fontWeight: "300", color: c.time, textAlign: align }} />
      <ClockText
        text={date}
        format24="EEEE d MMMM"
        format12="EEEE d MMMM"
        allowFontScaling={false}
        maxLines={1}
        style={{ width: "match_parent", fontSize: DATE_SIZE, fontWeight: "500", color: c.date, textAlign: align }}
      />
    </FlexWidget>
  );
  const mascot = (
    <FlexWidget key="robi" style={{ width: robi, height: robi, borderRadius: robi / 2, backgroundColor: c.halo, alignItems: "center", justifyContent: "center" }}>
      <SvgWidget svg={ROBI_SVG} style={{ width: Math.round(robi * 0.78), height: Math.round(robi * 0.78) }} />
    </FlexWidget>
  );

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel="RobiCar"
      style={{
        height: "match_parent",
        width: "match_parent",
        borderRadius: 28,
        backgroundGradient: { from: c.from, to: c.to, orientation: "TL_BR" },
        padding: PAD,
        flexDirection: "column",
        justifyContent: lines ? "space-between" : "center",
      }}
    >
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center" }}>{ordered([clock, mascot])}</FlexWidget>
      {lines === 0 ? null : car ? (
        <CarCard car={car} c={c} second={lines === 2 ? second : null} height={CARD_H[lines]} />
      ) : (
        <FlexWidget
          clickAction="OPEN_APP"
          style={{ width: "match_parent", height: CARD_H[1], backgroundColor: c.glass, borderRadius: 18, borderWidth: 1, borderColor: c.glassBorder, alignItems: "center", justifyContent: "center" }}
        >
          <TextWidget text={`🚗  ${t("fuel.phone.open")}`} style={{ fontFamily: FONT, fontSize: 15, color: c.text }} />
        </FlexWidget>
      )}
    </FlexWidget>
  );
}

/** The car's week, on frosted glass. Opens the car in the app; "À faire" opens its check-in. */
function CarCard({ car, c, second, height }: { car: WidgetCar; c: ClockPalette; second: { text: string; color: ColorProp } | null; height: number }) {
  const align = isRTL() ? "right" : "left";
  const due = isDue(car) && !car.pending;
  const chip = (
    <FlexWidget
      key="chip"
      {...(due ? { clickAction: "OPEN_URI", clickActionData: { uri: `robicar://checkin?vehicleId=${encodeURIComponent(car.id)}` } } : {})}
      style={{ backgroundColor: due ? c.todoBg : c.doneBg, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 }}
    >
      <TextWidget
        text={car.pending ? t("fuel.phone.saved") : due ? `⛽ ${t("fuel.phone.todo")}` : t("fuel.phone.done")}
        style={{ fontFamily: FONT, fontSize: 12, color: due ? c.todoText : c.doneText }}
      />
    </FlexWidget>
  );
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: `robicar://vehicle/${encodeURIComponent(car.id)}` }}
      style={{
        width: "match_parent",
        height,
        backgroundColor: c.glass,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: c.glassBorder,
        paddingHorizontal: 12,
        flexDirection: "column",
        justifyContent: "center",
      }}
    >
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center" }}>
        {ordered([
          <FlexWidget key="dot" style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: carColor(car), borderWidth: 1, borderColor: "#FFFFFF99", marginHorizontal: 4 }} />,
          <FlexWidget key="name" style={{ flex: 1, flexDirection: "row", justifyContent: isRTL() ? "flex-end" : "flex-start", marginHorizontal: 4 }}>
            <TextWidget text={car.name} maxLines={1} truncate="END" style={{ fontFamily: FONT_XB, fontSize: 15, color: c.text, textAlign: align }} />
          </FlexWidget>,
          chip,
        ])}
      </FlexWidget>
      {second ? (
        <TextWidget
          text={second.text}
          maxLines={1}
          truncate="END"
          style={{ width: "match_parent", fontFamily: FONT, fontSize: 13, color: second.color, textAlign: align, marginTop: 2 }}
        />
      ) : null}
    </FlexWidget>
  );
}
