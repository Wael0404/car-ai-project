"use no memo";
import type React from "react";
import { FlexWidget, SvgWidget, TextWidget, type ColorProp } from "react-native-android-widget";
import { isRTL, t, type TKey } from "@/i18n";
import { monthName, tnd } from "@/lib/format";
import { litersOf, nextIsFuel, shownEntry, type EntryError, type EntryField, type EntryMode, type WidgetEntry } from "./entry";
import { iconSvg, type WidgetIcon } from "./icons";
import { FORM_CHROME, FORM_FUEL_Q, FORM_HEADER, FORM_HELPER, FORM_HINT, FORM_LABEL, FORM_OIL, FORM_PRICE_LINE, formLayout, type FormLayout } from "./layout";
import { currentCar, isDue, type WidgetCar, type WidgetSnapshot } from "./snapshot";

/**
 * The phone's home-screen widget "Point de la semaine", game style. It
 * opens on the app's check-in form, typed right here: the mileage, the
 * fuel put in, the price per liter, with the next oil change and whether
 * this week's check-in is done. A compact form when the widget is small.
 * Android widgets cannot hold text fields: the widget shows its own keypad.
 * Once saved, the car's summary (mileage, consumption, oil change) shows
 * until the app opens and sends the check-in (see ./entry).
 *
 * Only primitives of the widget library here (no React Native views, no hooks).
 */

const FONT = "BalooBhaijaan2_700Bold";
const FONT_XB = "BalooBhaijaan2_800ExtraBold";

type Palette = Record<
  | "bg"
  | "border"
  | "text"
  | "muted"
  | "primary"
  | "primaryEdge"
  | "onPrimary"
  | "chip"
  | "todoBg"
  | "todoText"
  | "doneBg"
  | "doneText"
  | "key"
  | "keyEdge"
  | "danger"
  | "field"
  | "fieldBorder"
  | "seg"
  | "segBorder",
  ColorProp
>;

const PALETTE: Record<"light" | "dark", Palette> = {
  light: {
    bg: "#FFFFFF",
    border: "#9FD9D1",
    text: "#13203A",
    muted: "#56637A",
    primary: "#06756E",
    primaryEdge: "#034A45",
    onPrimary: "#FFFFFF",
    chip: "#D7F3EF",
    todoBg: "#FFF1D6",
    todoText: "#8F5400",
    doneBg: "#E1F5EA",
    doneText: "#16733F",
    key: "#EEF6F5",
    keyEdge: "#C5E3DF",
    danger: "#C42F2F",
    field: "#FFFFFF",
    fieldBorder: "#7D8899",
    seg: "#E3EDF4",
    segBorder: "#D0DEE8",
  },
  dark: {
    bg: "#152234",
    border: "#1C5A54",
    text: "#EEF3F9",
    muted: "#9AA8BA",
    primary: "#2CC8B9",
    primaryEdge: "#13796F",
    onPrimary: "#04211F",
    chip: "#103A37",
    todoBg: "#3A2A10",
    todoText: "#F5B04A",
    doneBg: "#113221",
    doneText: "#4CCB86",
    key: "#22344C",
    keyEdge: "#0E1826",
    danger: "#FF6B6B",
    field: "#0F1A29",
    fieldBorder: "#5B6B82",
    seg: "#0F1A29",
    segBorder: "#22344C",
  },
};

const VERDICT_COLOR: Record<"light" | "dark", Record<"economical" | "normal" | "slightly_high" | "high" | "check_entries", ColorProp>> = {
  light: { economical: "#06756E", normal: "#16733F", slightly_high: "#8F5400", high: "#C42F2F", check_entries: "#56637A" },
  dark: { economical: "#2CC8B9", normal: "#4CCB86", slightly_high: "#F5B04A", high: "#FF6B6B", check_entries: "#9AA8BA" },
};

const num = (n: number, digits = 0) => n.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Children of a row, in reading order: right to left in Arabic (widgets do not flip by themselves). */
const ordered = <T,>(items: T[]) => (isRTL() ? [...items].reverse() : items);

type Action = { clickAction: string; clickActionData?: Record<string, unknown> };

export function CheckinHomeWidget({
  snap,
  entry = null,
  theme,
  height = 0,
  width = 0,
}: {
  /** The cars, with the check-ins waiting on the phone (see withPending). */
  snap: WidgetSnapshot | null;
  /** The check-in being typed on the keypad, if any. */
  entry?: WidgetEntry | null;
  theme: "light" | "dark";
  /** Height of the widget on the home screen (dp): the whole form or the compact keypad. */
  height?: number;
  /** Width of the widget (dp), to give the two boxes the same width. */
  width?: number;
}) {
  const c = PALETTE[theme];
  const align = isRTL() ? "right" : "left";
  const many = (snap?.cars.length ?? 0) > 1;
  // The form: the check-in being typed, or an empty one.
  const shown = shownEntry(snap, entry);
  const typing = shown ? snap?.cars.find((x) => x.id === shown.carId) : undefined;
  if (shown && typing) {
    // ✕ only once something was typed (or the form was opened from the summary).
    const head = { many, cancel: entry !== null };
    const fit = formFit(shown, typing, height);
    return fit ? (
      <Form entry={shown} car={typing} c={c} width={width} L={fit} head={head} />
    ) : (
      <Compact entry={shown} car={typing} c={c} height={height} width={width} head={head} />
    );
  }

  const car = currentCar(snap);

  const title = (
    <TextWidget key="title" text={`⛽ ${t("fuel.home.title")}`} style={{ fontFamily: FONT, fontSize: 15, color: c.primary, textAlign: align }} />
  );
  const switcher = many ? (
    <FlexWidget
      key="switch"
      clickAction="NEXT_CAR"
      style={{ backgroundColor: c.chip, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 3 }}
    >
      <TextWidget text={`⇄ ${t("fuel.phone.next")}`} style={{ fontFamily: FONT, fontSize: 12, color: c.primary }} />
    </FlexWidget>
  ) : (
    <FlexWidget key="switch" style={{ width: 1, height: 1 }} />
  );

  if (!car) {
    return (
      <FlexWidget
        clickAction="OPEN_APP"
        style={{ height: "match_parent", width: "match_parent", backgroundColor: c.bg, borderRadius: 24, borderWidth: 2, borderColor: c.border, padding: 14, flexDirection: "column", justifyContent: "space-between" }}
      >
        {title}
        <TextWidget text={t("fuel.phone.empty")} style={{ fontFamily: FONT, fontSize: 14, color: c.muted, textAlign: align }} />
        <Button text={t("fuel.phone.open")} c={c} action={{ clickAction: "OPEN_APP" }} />
      </FlexWidget>
    );
  }

  const stats = [car.mileageKm !== null ? t("unit.km", { n: num(car.mileageKm) }) : null, car.avgL100 !== null ? t("fuel.unit.l100", { n: num(car.avgL100, 1) }) : null]
    .filter(Boolean)
    .join("  ·  ");

  return (
    <FlexWidget
      style={{ height: "match_parent", width: "match_parent", backgroundColor: c.bg, borderRadius: 24, borderWidth: 2, borderColor: c.border, padding: 12, flexDirection: "column", justifyContent: "space-between" }}
    >
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>{ordered([title, switcher])}</FlexWidget>

      <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {ordered([
          <FlexWidget key="car" style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
            {ordered([
              <FlexWidget key="dot" style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: carColor(car), borderWidth: 1, borderColor: c.border, marginHorizontal: 6 }} />,
              <TextWidget key="name" text={car.name} maxLines={1} truncate="END" style={{ fontFamily: FONT_XB, fontSize: 17, color: c.text, textAlign: align }} />,
            ])}
          </FlexWidget>,
          <StatusChip key="status" car={car} c={c} />,
        ])}
      </FlexWidget>

      <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center" }}>
        {ordered([
          <TextWidget key="stats" text={stats || t("fuel.phone.noData")} style={{ fontFamily: FONT, fontSize: 13, color: c.muted }} />,
          car.verdict ? (
            <TextWidget
              key="verdict"
              text={`  ${t(`fuel.verdict.${car.verdict}` as TKey)}`}
              style={{ fontFamily: FONT, fontSize: 13, color: VERDICT_COLOR[theme][car.verdict] }}
            />
          ) : (
            <FlexWidget key="verdict" style={{ width: 1, height: 1 }} />
          ),
        ])}
      </FlexWidget>

      <OilLine car={car} c={c} />

      {car.pending ? (
        // Typed here, waiting for the app: opening it sends the check-in.
        <FlexWidget clickAction="OPEN_APP" style={{ width: "match_parent", flexDirection: "row" }}>
          <TextWidget
            text={car.pending > 1 ? t("fuel.phone.pendingMany", { n: car.pending }) : t("fuel.phone.pendingOne")}
            maxLines={1}
            truncate="END"
            style={{ fontFamily: FONT, fontSize: 12, color: c.primary, textAlign: align }}
          />
        </FlexWidget>
      ) : null}

      <Button text={`✏️ ${t("fuel.phone.enter")}`} c={c} action={{ clickAction: "ENTRY_START", clickActionData: { carId: car.id } }} />
    </FlexWidget>
  );
}

/** "12 janvier" (with the year when it is not this year). */
function shortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${d.getDate()} ${monthName(d.getMonth())}${year}`;
}

/** The next oil change, as one line: its day and the kilometers left, or late. Null when not known. */
function oilText(car: WidgetCar): { text: string; late: boolean; soon: boolean } | null {
  const oil = car.oil;
  if (!oil) return null;
  const late = oil.status === "overdue" || (oil.kmLeft !== null && oil.kmLeft <= 0);
  const kmLeft = oil.kmLeft !== null ? t("unit.km", { n: num(Math.abs(oil.kmLeft)) }) : null;
  const text = late
    ? [t("fuel.phone.oilLate"), oil.kmLeft !== null && oil.kmLeft < 0 ? t("fuel.phone.oilOver", { km: kmLeft! }) : null].filter(Boolean).join(" · ")
    : oil.date
      ? [t("fuel.phone.oilDate", { date: shortDate(oil.date) }), kmLeft ? t("fuel.phone.oilIn", { km: kmLeft }) : null].filter(Boolean).join(" · ")
      : kmLeft
        ? t("fuel.phone.oilOnlyKm", { km: kmLeft })
        : null;
  return text ? { text, late, soon: oil.status === "soon" } : null;
}

/** The next oil change line. Opens the car in the app. */
function OilLine({ car, c, height, size = 13 }: { car: WidgetCar; c: Palette; height?: number; size?: number }) {
  const oil = oilText(car);
  if (!oil) return null;
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: `robicar://vehicle/${encodeURIComponent(car.id)}` }}
      style={{ width: "match_parent", ...(height ? { height } : {}), flexDirection: "row", alignItems: "center" }}
    >
      <TextWidget
        text={oil.text}
        maxLines={1}
        truncate="END"
        style={{ fontFamily: FONT, fontSize: size, color: oil.late ? c.danger : oil.soon ? c.todoText : c.text, textAlign: isRTL() ? "right" : "left" }}
      />
    </FlexWidget>
  );
}

/** "À faire", "Fait ✓" or "Enregistré ✓": this week's check-in. */
function StatusChip({ car, c }: { car: WidgetCar; c: Palette }) {
  const due = isDue(car) && !car.pending;
  return (
    <FlexWidget style={{ backgroundColor: due ? c.todoBg : c.doneBg, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2, marginHorizontal: 2 }}>
      <TextWidget
        text={car.pending ? t("fuel.phone.saved") : due ? t("fuel.phone.todo") : t("fuel.phone.done")}
        style={{ fontFamily: FONT, fontSize: 12, color: due ? c.todoText : c.doneText }}
      />
    </FlexWidget>
  );
}

const carColor = (car: WidgetCar) => (/^#[0-9a-f]{6}$/i.test(car.color) ? car.color : "#9AA0A6") as ColorProp;

/** Big 3D game button: darker edge under the face. Starts typing the check-in (or opens the app). */
function Button({ text, c, action }: { text: string; c: Palette; action: Action }) {
  return (
    <FlexWidget {...action} style={{ width: "match_parent", backgroundColor: c.primaryEdge, borderRadius: 16, paddingBottom: 4 }}>
      <FlexWidget style={{ width: "match_parent", backgroundColor: c.primary, borderRadius: 16, paddingVertical: 7, alignItems: "center", justifyContent: "center" }}>
        <TextWidget text={text} style={{ fontFamily: FONT, fontSize: 15, color: c.onPrimary }} />
      </FlexWidget>
    </FlexWidget>
  );
}

/* ------------------------------ Typing the check-in ------------------------------ */

const ERROR_TEXT: Record<EntryError, TKey> = {
  km: "fuel.phone.errKm",
  kmLower: "fuel.phone.errKmLower",
  tooHigh: "fuel.phone.errTooHigh",
  fuel: "fuel.phone.errFuel",
  price: "fuel.phone.errPrice",
  full: "fuel.phone.errFull",
};

export const errorText = (e: WidgetEntry, car: WidgetCar) => (e.error ? t(ERROR_TEXT[e.error], { km: t("unit.km", { n: num(car.mileageKm ?? 0) }) }) : null);

function fuelLabel(fuel: string | null | undefined): string {
  return fuel === "Diesel" ? t("vehicle.fuel.diesel") : fuel === "Essence" ? t("vehicle.fuel.essence") : t("fuel.home.fuelDefault");
}

/** "2,525": a price per liter as typed. */
export const priceText = (p: number) => num(p, 3);

type FormFit = FormLayout & { canEditPrice: boolean };

/**
 * The app's check-in form fits in the widget (it was made tall enough):
 * its sizes. Null: the compact keypad instead.
 */
function formFit(entry: WidgetEntry, car: WidgetCar, height: number): FormFit | null {
  const electric = !!car.electric;
  const known = typeof car.priceTnd === "number";
  const dt = !electric && entry.mode === "dt";
  const priceBox = dt && (entry.price !== undefined || car.priceTnd === null);
  const oil = oilText(car) !== null;
  // Sized for the fullest choice ("En dinars"): the keys keep their size when the choice changes.
  const ref = formLayout(height, { electric, mode: "dt", priceBox: false, priceLine: known, oil });
  const L = ref && formLayout(height, { electric, mode: entry.mode, priceBox, priceLine: dt && !priceBox && known, oil });
  if (!ref || !L) return null;
  const canEditPrice = formLayout(height, { electric, mode: "dt", priceBox: true, priceLine: false, oil }) !== null;
  return { ...L, keyH: Math.min(L.keyH, ref.keyH), canEditPrice };
}

/** One key of the keypad, 3D like the app's buttons. */
function Key({ k, label, c, height, font, muted, a11y }: { k: string; label: string; c: Palette; height: number; font: number; muted?: boolean; a11y?: string }) {
  return (
    <FlexWidget
      clickAction="KEY"
      clickActionData={{ k }}
      accessibilityLabel={a11y ?? label}
      style={{ flex: 1, height, marginHorizontal: 2, backgroundColor: c.keyEdge, borderRadius: 12, paddingBottom: 3 }}
    >
      <FlexWidget style={{ width: "match_parent", height: "match_parent", backgroundColor: c.key, borderRadius: 12, alignItems: "center", justifyContent: "center" }}>
        <TextWidget text={label} maxLines={1} style={{ fontFamily: FONT, fontSize: font, color: muted ? c.muted : c.text }} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** The form's header: more than one car, and ✕ to clear what was typed. */
type Head = { many: boolean; cancel: boolean };

/** Car color dot and name, then the extra chips, ⇄ (next car) and ✕ (clear what was typed). */
function FormHeader({ car, c, height, head, extra = [] }: { car: WidgetCar; c: Palette; height: number; head: Head; extra?: React.ReactElement[] }) {
  const align = isRTL() ? "right" : "left";
  const tool = (key: string, text: string, action: string, a11y: string) => (
    <FlexWidget
      key={key}
      clickAction={action}
      accessibilityLabel={a11y}
      style={{ backgroundColor: c.chip, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 2, marginHorizontal: 2 }}
    >
      <TextWidget text={text} style={{ fontFamily: FONT, fontSize: 13, color: c.primary }} />
    </FlexWidget>
  );
  return (
    <FlexWidget style={{ width: "match_parent", height, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      {ordered([
        <FlexWidget key="title" style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
          {ordered([
            <FlexWidget key="dot" style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: carColor(car), borderWidth: 1, borderColor: c.border, marginHorizontal: 5 }} />,
            <TextWidget key="name" text={car.name} maxLines={1} truncate="END" style={{ fontFamily: FONT, fontSize: 14, color: c.primary, textAlign: align }} />,
          ])}
        </FlexWidget>,
        <FlexWidget key="tools" style={{ flexDirection: "row", alignItems: "center" }}>
          {ordered([
            ...extra,
            ...(head.many ? [tool("next", "⇄", "NEXT_CAR", t("fuel.phone.next"))] : []),
            ...(head.cancel ? [tool("x", "✕", "ENTRY_CANCEL", t("common.cancel"))] : []),
          ])}
        </FlexWidget>,
      ])}
    </FlexWidget>
  );
}

/**
 * En dinars / En litres / Pas de plein, like the app's segmented control.
 * `inner`: the width inside the widget's border and padding (dp).
 */
function Segmented({ entry, c, inner, height }: { entry: WidgetEntry; c: Palette; inner: number; height: number }) {
  // Three equal options ("flex" would size them by their text); width unknown: flex.
  const optW = inner > 8 ? Math.floor((inner - 8) / 3) : null;
  const withIcons = (optW ?? 0) >= 104;
  const option = (mode: EntryMode, label: string, icon: WidgetIcon) => {
    const on = entry.mode === mode;
    return (
      <FlexWidget
        key={mode}
        clickAction="ENTRY_MODE"
        clickActionData={{ mode }}
        accessibilityLabel={label}
        style={{
          ...(optW ? { width: optW } : { flex: 1 }),
          height: "match_parent",
          backgroundColor: on ? c.field : c.seg,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: on ? c.primary : c.seg,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {ordered([
          ...(withIcons ? [<SvgWidget key="i" svg={iconSvg(icon, on ? (c.primary as string) : (c.muted as string))} style={{ width: 16, height: 16, marginHorizontal: 3 }} />] : []),
          <TextWidget key="t" text={label} maxLines={1} truncate="END" style={{ fontFamily: FONT, fontSize: 12, color: on ? c.primary : c.muted }} />,
        ])}
      </FlexWidget>
    );
  };
  return (
    <FlexWidget
      style={{
        width: "match_parent",
        height,
        backgroundColor: c.seg,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: c.segBorder,
        padding: 2,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      {ordered([
        option("dt", t("fuel.checkin.inDinars"), "cash"),
        option("l", t("fuel.checkin.inLiters"), "water"),
        option("none", t("fuel.checkin.none"), "close"),
      ])}
    </FlexWidget>
  );
}

/**
 * The app's "Point de la semaine" form, in the widget: the mileage, the
 * fuel put in (en dinars, en litres, pas de plein), the price per liter,
 * and "Enregistrer". The box touched is typed in with the keypad below.
 */
function Form({ entry, car, c, width, L, head }: { entry: WidgetEntry; car: WidgetCar; c: Palette; width: number; L: FormFit; head: Head }) {
  const align = isRTL() ? "right" : "left";
  const error = errorText(entry, car);
  const dt = entry.mode === "dt";
  const priceBox = !car.electric && dt && (entry.price !== undefined || car.priceTnd === null);
  const liters = litersOf(entry, car);

  /** A labelled box like the app's fields: icon, number typed (or a hint), cursor when active. */
  const field = (f: EntryField, label: string, icon: WidgetIcon, value: string | null, placeholder: string, helper: string | null) => {
    const active = entry.step === f;
    const err = active ? error : null;
    const cursor = active ? <TextWidget key="cursor" text="|" style={{ fontSize: 18, color: c.primary }} /> : null;
    const text = <TextWidget key="v" text={value ?? placeholder} maxLines={1} truncate="END" style={{ fontSize: 17, color: value ? c.text : c.muted, textAlign: align }} />;
    return (
      <FlexWidget key={f} style={{ width: "match_parent", flexDirection: "column" }}>
        <FlexWidget style={{ width: "match_parent", height: FORM_LABEL, flexDirection: "row", alignItems: "center" }}>
          <TextWidget
            text={helper === null && err ? err : label}
            maxLines={1}
            truncate="END"
            style={{ fontFamily: FONT, fontSize: 13, color: helper === null && err ? c.danger : c.text, textAlign: align }}
          />
        </FlexWidget>
        <FlexWidget
          clickAction="ENTRY_FIELD"
          clickActionData={{ field: f }}
          accessibilityLabel={label}
          style={{
            width: "match_parent",
            height: L.boxH,
            marginTop: 2,
            backgroundColor: c.field,
            borderRadius: 14,
            borderWidth: 2,
            borderColor: err ? c.danger : active ? c.primary : c.fieldBorder,
            paddingHorizontal: 12,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          {ordered([
            <SvgWidget key="icon" svg={iconSvg(icon, active ? (c.primary as string) : (c.muted as string))} style={{ width: 20, height: 20, marginHorizontal: 4 }} />,
            <FlexWidget key="gap" style={{ width: 6, height: 1 }} />,
            ...(value ? [text, cursor] : [cursor, text]).filter((x): x is React.ReactElement => !!x),
          ])}
        </FlexWidget>
        {helper !== null ? (
          <FlexWidget style={{ width: "match_parent", height: FORM_HELPER, marginTop: 2, flexDirection: "row", alignItems: "center" }}>
            <TextWidget text={err ?? helper} maxLines={1} truncate="END" style={{ fontSize: 12, color: err ? c.danger : c.muted, textAlign: align }} />
          </FlexWidget>
        ) : null}
      </FlexWidget>
    );
  };

  const kmField = field(
    "km",
    t("fuel.checkin.km"),
    "speedometer",
    entry.km ? entry.km : null,
    car.mileageKm ? String(car.mileageKm) : t("fuel.checkin.kmPlaceholder"),
    L.kmHelper ? (car.mileageKm ? t("fuel.checkin.kmHelper", { km: t("unit.km", { n: num(car.mileageKm) }) }) : t("fuel.phone.kmHintNone")) : null,
  );

  /** A short text block (electric car, no fuel put in). */
  const hint = (key: string, text: string) => (
    <FlexWidget key={key} style={{ width: "match_parent", height: FORM_HINT, flexDirection: "row", alignItems: "center" }}>
      <TextWidget text={text} maxLines={2} truncate="END" style={{ fontSize: 12, color: c.muted, textAlign: align }} />
    </FlexWidget>
  );

  const fuelBlock = car.electric
    ? [hint("electric", t("fuel.checkin.electric"))]
    : [
        <FlexWidget key="fuelChoice" style={{ width: "match_parent", flexDirection: "column" }}>
          {L.fuelQ ? (
            <FlexWidget style={{ width: "match_parent", height: FORM_FUEL_Q, marginBottom: 4, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              {ordered([
                <FlexWidget key="q" style={{ flex: 1, flexDirection: "row" }}>
                  <TextWidget text={t("fuel.checkin.fuelQ")} maxLines={1} truncate="END" style={{ fontFamily: FONT, fontSize: 13, color: c.text, textAlign: align }} />
                </FlexWidget>,
                <FlexWidget
                  key="pill"
                  style={{ backgroundColor: c.chip, borderRadius: 11, borderWidth: 1, borderColor: c.border, paddingHorizontal: 7, paddingVertical: 1, marginHorizontal: 4, flexDirection: "row", alignItems: "center" }}
                >
                  {ordered([
                    <SvgWidget key="i" svg={iconSvg("waterFill", c.primary as string)} style={{ width: 12, height: 12, marginHorizontal: 2 }} />,
                    <TextWidget key="t" text={fuelLabel(car.fuel)} style={{ fontFamily: FONT, fontSize: 11, color: c.primary }} />,
                  ])}
                </FlexWidget>,
              ])}
            </FlexWidget>
          ) : null}
          <Segmented entry={entry} c={c} inner={Math.max(0, width - FORM_CHROME)} height={L.segH} />
        </FlexWidget>,
        entry.mode === "none"
          ? hint("none", t("fuel.checkin.noneHint"))
          : field(
              "fuel",
              dt ? t("fuel.checkin.amount") : t("fuel.checkin.liters"),
              dt ? "cash" : "water",
              entry.fuel ? entry.fuel : null,
              dt ? t("fuel.checkin.amountPlaceholder") : t("fuel.checkin.litersPlaceholder"),
              L.amountHelper ? (liters !== null ? t("fuel.checkin.equals", { liters: t("fuel.unit.liters", { n: num(liters, 1) }) }) : t("fuel.checkin.severalFills")) : null,
            ),
        ...(priceBox
          ? [
              field(
                "price",
                t("fuel.checkin.priceLabel"),
                "tag",
                entry.price ? entry.price : null,
                typeof car.priceTnd === "number" ? priceText(car.priceTnd) : "2,525",
                null,
              ),
            ]
          : L.priceLine && dt && typeof car.priceTnd === "number"
            ? [
                <FlexWidget key="price" style={{ width: "match_parent", height: FORM_PRICE_LINE, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  {ordered([
                    <FlexWidget key="p" style={{ flex: 1, flexDirection: "row" }}>
                      <TextWidget text={t("fuel.checkin.price", { price: tnd(car.priceTnd) })} maxLines={1} style={{ fontSize: 12, color: c.muted, textAlign: align }} />
                    </FlexWidget>,
                    L.canEditPrice ? (
                      <FlexWidget key="edit" clickAction="ENTRY_FIELD" clickActionData={{ field: "price" }} style={{ paddingHorizontal: 6, paddingVertical: 1 }}>
                        <TextWidget text={t("fuel.checkin.priceEdit")} style={{ fontFamily: FONT, fontSize: 12, color: c.primary }} />
                      </FlexWidget>
                    ) : (
                      <FlexWidget key="edit" style={{ width: 1, height: 1 }} />
                    ),
                  ])}
                </FlexWidget>,
              ]
            : []),
      ];

  const keyFont = L.keyH >= 36 ? 19 : 16;
  const onKm = entry.step === "km";
  const save = nextIsFuel(entry, car);

  return (
    <FlexWidget
      style={{ height: "match_parent", width: "match_parent", backgroundColor: c.bg, borderRadius: 24, borderWidth: 2, borderColor: c.border, padding: 12, flexDirection: "column", justifyContent: "space-between" }}
    >
      <FormHeader car={car} c={c} height={FORM_HEADER} head={head} extra={[<StatusChip key="status" car={car} c={c} />]} />
      {L.oil ? <OilLine car={car} c={c} height={FORM_OIL} size={12} /> : null}
      {kmField}
      {fuelBlock}
      <FlexWidget style={{ width: "match_parent", flexDirection: "column" }}>
        <FlexWidget style={{ width: "match_parent", flexDirection: "row", marginBottom: 4 }}>
          {["1", "2", "3", "4", "5", "6"].map((d) => (
            <Key key={d} k={d} label={d} c={c} height={L.keyH} font={keyFont} />
          ))}
        </FlexWidget>
        <FlexWidget style={{ width: "match_parent", flexDirection: "row" }}>
          {["7", "8", "9", "0"].map((d) => (
            <Key key={d} k={d} label={d} c={c} height={L.keyH} font={keyFont} />
          ))}
          <Key k="," label="," c={c} height={L.keyH} font={keyFont} muted={onKm} />
          <Key k="del" label="⌫" c={c} height={L.keyH} font={keyFont} a11y={t("fuel.phone.delA11y")} />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget clickAction="ENTRY_OK" style={{ width: "match_parent", height: L.saveH, backgroundColor: c.primaryEdge, borderRadius: 18, paddingBottom: 4 }}>
        <FlexWidget
          style={{ width: "match_parent", height: "match_parent", backgroundColor: c.primary, borderRadius: 18, flexDirection: "row", alignItems: "center", justifyContent: "center" }}
        >
          {save
            ? [<TextWidget key="t" text={`${t("fuel.phone.nextStep")} ›`} style={{ fontFamily: FONT, fontSize: 16, color: c.onPrimary }} />]
            : ordered([
                <SvgWidget key="i" svg={iconSvg("check", c.onPrimary as string, c.primary as string)} style={{ width: 20, height: 20, marginHorizontal: 6 }} />,
                <TextWidget key="t" text={t("fuel.checkin.save")} style={{ fontFamily: FONT, fontSize: 16, color: c.onPrimary }} />,
              ])}
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

/**
 * The same check-in on a small widget: the mileage box and the fuel box
 * (or the price per liter) side by side, the one touched is typed in with
 * the keypad below. Sized to the widget's height: the three choices (en
 * dinars...) as in the app when there is room, else as chips in the header.
 */
function Compact({ entry, car, c, height, width, head }: { entry: WidgetEntry; car: WidgetCar; c: Palette; height: number; width: number; head: Head }) {
  const align = isRTL() ? "right" : "left";
  const onKm = entry.step === "km";

  // Header 22, the two boxes, two rows of keys, paddings and gaps.
  const h = height > 0 ? height : 180;
  // Two equal boxes ("flex" would size them by their text): the width inside
  // the border and padding, less their margins.
  const boxW = width > 0 ? Math.floor((width - 24 - 8) / (car.electric ? 1 : 2)) : null;
  const boxH = h >= 150 ? 42 : 34;
  const SEG_H = 30;
  // The segmented choice only when the keys stay big enough.
  const seg = !car.electric && h - (20 + 22 + boxH + 18 + 6 + SEG_H) >= 2 * 36;
  const keyH = Math.max(22, Math.min(46, Math.floor((h - 20 - 22 - boxH - 18 - (seg ? 6 + SEG_H : 0)) / 2)));
  const keyFont = keyH >= 34 ? 19 : 15;
  const unit = entry.mode === "l" ? t("fuel.phone.l") : t("fuel.phone.dt");
  const error = errorText(entry, car);

  const chip = (key: string, text: string, mode: EntryMode) => {
    const selected = entry.mode === mode;
    return (
      <FlexWidget
        key={key}
        clickAction="ENTRY_MODE"
        clickActionData={{ mode }}
        style={{ backgroundColor: selected ? c.primary : c.chip, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2, marginHorizontal: 2 }}
      >
        <TextWidget text={text} style={{ fontFamily: FONT, fontSize: 13, color: selected ? c.onPrimary : c.primary }} />
      </FlexWidget>
    );
  };

  /** One of the two boxes: its label (or the error), and the number typed (or a hint). */
  const box = (field: EntryField, label: string, value: string | null, hint: string) => {
    const active = entry.step === field;
    const err = active ? error : null;
    return (
      <FlexWidget
        key={field}
        clickAction="ENTRY_FIELD"
        clickActionData={{ field }}
        accessibilityLabel={label}
        style={{
          ...(boxW ? { width: boxW } : { flex: 1 }),
          height: boxH,
          marginHorizontal: 2,
          backgroundColor: c.chip,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: err ? c.danger : active ? c.primary : c.chip,
          paddingHorizontal: 8,
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        <TextWidget text={err ?? label} maxLines={1} truncate="END" style={{ fontFamily: FONT, fontSize: 10, color: err ? c.danger : c.muted, textAlign: align }} />
        <TextWidget
          text={value ?? hint}
          maxLines={1}
          truncate="END"
          style={{ fontFamily: value ? FONT_XB : FONT, fontSize: value ? 16 : 11, color: value ? c.text : c.muted, textAlign: align }}
        />
      </FlexWidget>
    );
  };

  const kmBox = box(
    "km",
    t("fuel.home.km"),
    entry.km ? t("unit.km", { n: num(Number(entry.km)) }) : null,
    car.mileageKm ? t("fuel.phone.kmHint", { km: num(car.mileageKm) }) : t("fuel.phone.kmHintNone"),
  );
  const fuelBox = car.electric
    ? null
    : entry.step === "price"
      ? box("price", t("fuel.checkin.priceLabel"), entry.price ? `${entry.price} ${t("fuel.phone.dt")}` : null, typeof car.priceTnd === "number" ? priceText(car.priceTnd) : "2,525")
      : entry.mode === "none"
        ? box("fuel", fuelLabel(car.fuel), null, t("fuel.checkin.none"))
        : box(
            "fuel",
            `${fuelLabel(car.fuel)} (${unit})`,
            entry.fuel ? `${entry.fuel} ${unit}` : null,
            entry.mode === "l" ? t("fuel.checkin.litersPlaceholder") : t("fuel.checkin.amountPlaceholder"),
          );

  const okLabel = nextIsFuel(entry, car) ? `${t("fuel.phone.nextStep")} ›` : `✓ ${t("fuel.phone.save")}`;

  return (
    <FlexWidget
      style={{ height: "match_parent", width: "match_parent", backgroundColor: c.bg, borderRadius: 24, borderWidth: 2, borderColor: c.border, padding: 10, flexDirection: "column", justifyContent: "space-between" }}
    >
      <FormHeader
        car={car}
        c={c}
        height={22}
        head={head}
        extra={
          car.electric || seg
            ? [<StatusChip key="status" car={car} c={c} />]
            : [chip("dt", t("fuel.phone.dt"), "dt"), chip("l", t("fuel.phone.l"), "l"), chip("none", t("fuel.phone.none"), "none")]
        }
      />

      <FlexWidget style={{ width: "match_parent", flexDirection: "row" }}>{ordered(fuelBox ? [kmBox, fuelBox] : [kmBox])}</FlexWidget>

      {seg ? <Segmented entry={entry} c={c} inner={Math.max(0, width - 24)} height={SEG_H} /> : null}

      <FlexWidget style={{ width: "match_parent", flexDirection: "row" }}>
        {["1", "2", "3", "4", "5", "6"].map((d) => (
          <Key key={d} k={d} label={d} c={c} height={keyH} font={keyFont} />
        ))}
        <Key k="del" label="⌫" c={c} height={keyH} font={keyFont} a11y={t("fuel.phone.delA11y")} />
      </FlexWidget>
      <FlexWidget style={{ width: "match_parent", flexDirection: "row" }}>
        {["7", "8", "9", "0"].map((d) => (
          <Key key={d} k={d} label={d} c={c} height={keyH} font={keyFont} />
        ))}
        <Key k="," label="," c={c} height={keyH} font={keyFont} muted={onKm} />
        <FlexWidget clickAction="ENTRY_OK" accessibilityLabel={okLabel} style={{ flex: 2, height: keyH, marginHorizontal: 2, backgroundColor: c.primaryEdge, borderRadius: 12, paddingBottom: 3 }}>
          <FlexWidget style={{ width: "match_parent", height: "match_parent", backgroundColor: c.primary, borderRadius: 12, alignItems: "center", justifyContent: "center" }}>
            <TextWidget text={okLabel} maxLines={1} style={{ fontFamily: FONT, fontSize: Math.min(keyFont, 15), color: c.onPrimary }} />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
