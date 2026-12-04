"use no memo";
import { FlexWidget, TextWidget, type ColorProp } from "react-native-android-widget";
import { isRTL, t, type TKey } from "@/i18n";
import type { EntryError, WidgetEntry } from "./entry";
import { currentCar, isDue, type WidgetCar, type WidgetSnapshot } from "./snapshot";

/**
 * The phone's home-screen widget "Point de la semaine", game style: the
 * car (switchable), its mileage and consumption, whether this week's
 * check-in is done, and a big button to type the check-in right here.
 * Android widgets cannot hold text fields: the widget shows its own
 * keypad (mileage, then fuel). The check-in waits on the phone until the
 * app opens and sends it (see ./entry).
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
  | "danger",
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
}: {
  /** The cars, with the check-ins waiting on the phone (see withPending). */
  snap: WidgetSnapshot | null;
  /** The check-in being typed on the keypad, if any. */
  entry?: WidgetEntry | null;
  theme: "light" | "dark";
  /** Height of the widget on the home screen (dp), to size the keypad. */
  height?: number;
}) {
  const c = PALETTE[theme];
  const align = isRTL() ? "right" : "left";
  const typing = entry ? snap?.cars.find((x) => x.id === entry.carId) : undefined;
  if (entry && typing) return <Keypad entry={entry} car={typing} c={c} height={height} />;

  const car = currentCar(snap);
  const many = (snap?.cars.length ?? 0) > 1;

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

  const due = isDue(car) && !car.pending;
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
          <FlexWidget key="status" style={{ backgroundColor: due ? c.todoBg : c.doneBg, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 }}>
            <TextWidget
              text={car.pending ? t("fuel.phone.saved") : due ? t("fuel.phone.todo") : t("fuel.phone.done")}
              style={{ fontFamily: FONT, fontSize: 12, color: due ? c.todoText : c.doneText }}
            />
          </FlexWidget>,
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

/* ------------------------------------ Keypad ------------------------------------ */

const ERROR_TEXT: Record<EntryError, TKey> = {
  km: "fuel.phone.errKm",
  kmLower: "fuel.phone.errKmLower",
  tooHigh: "fuel.phone.errTooHigh",
  full: "fuel.phone.errFull",
};

function fuelLabel(fuel: string | null | undefined): string {
  return fuel === "Diesel" ? t("vehicle.fuel.diesel") : fuel === "Essence" ? t("vehicle.fuel.essence") : t("fuel.home.fuelDefault");
}

/**
 * Typing the check-in: the step (mileage, then fuel in dinars or liters),
 * the number typed, and a keypad. Sized to the widget's height.
 */
function Keypad({ entry, car, c, height }: { entry: WidgetEntry; car: WidgetCar; c: Palette; height: number }) {
  const align = isRTL() ? "right" : "left";
  const km = entry.step === "km";
  const last = !km || car.electric;

  // Header 22, number 30-34, two rows of keys, paddings and gaps.
  const h = height > 0 ? height : 180;
  const displayH = h >= 150 ? 34 : 28;
  const keyH = Math.max(22, Math.min(46, Math.floor((h - 20 - 22 - displayH - 18) / 2)));
  const keyFont = keyH >= 34 ? 19 : 15;

  const value = km
    ? entry.km
      ? t("unit.km", { n: num(Number(entry.km)) })
      : null
    : entry.fuel
      ? `${entry.fuel} ${entry.mode === "dt" ? t("fuel.phone.dt") : t("fuel.phone.l")}`
      : null;
  const hint = km
    ? car.mileageKm
      ? t("fuel.phone.kmHint", { km: t("unit.km", { n: num(car.mileageKm) }) })
      : t("fuel.phone.kmHintNone")
    : t("fuel.phone.fuelHint");
  const error = entry.error
    ? t(ERROR_TEXT[entry.error], { km: t("unit.km", { n: num(car.mileageKm ?? 0) }) })
    : null;

  const title = km ? `🚗 ${t("fuel.home.km")} · ${car.name}` : `⛽ ${fuelLabel(car.fuel)} · ${car.name}`;

  const chip = (key: string, text: string, action: Action, selected: boolean, a11y?: string) => (
    <FlexWidget
      key={key}
      {...action}
      accessibilityLabel={a11y}
      style={{ backgroundColor: selected ? c.primary : c.chip, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 2, marginHorizontal: 2 }}
    >
      <TextWidget text={text} style={{ fontFamily: FONT, fontSize: 13, color: selected ? c.onPrimary : c.primary }} />
    </FlexWidget>
  );

  const key = (k: string, label: string, opts: { flex?: number; primary?: boolean; a11y?: string; action?: Action } = {}) => (
    <FlexWidget
      key={k}
      {...(opts.action ?? { clickAction: "KEY", clickActionData: { k } })}
      accessibilityLabel={opts.a11y ?? label}
      style={{ flex: opts.flex ?? 1, height: keyH, marginHorizontal: 2, backgroundColor: opts.primary ? c.primaryEdge : c.keyEdge, borderRadius: 12, paddingBottom: 3 }}
    >
      <FlexWidget
        style={{ width: "match_parent", height: "match_parent", backgroundColor: opts.primary ? c.primary : c.key, borderRadius: 12, alignItems: "center", justifyContent: "center" }}
      >
        <TextWidget
          text={label}
          maxLines={1}
          style={{ fontFamily: FONT, fontSize: opts.primary ? Math.min(keyFont, 15) : keyFont, color: opts.primary ? c.onPrimary : c.text }}
        />
      </FlexWidget>
    </FlexWidget>
  );

  const submit = key("ok", last ? `✓ ${t("fuel.phone.save")}` : `${t("fuel.phone.nextStep")} ›`, {
    flex: km ? 3 : 2,
    primary: true,
    action: { clickAction: "ENTRY_OK" },
  });

  return (
    <FlexWidget
      style={{ height: "match_parent", width: "match_parent", backgroundColor: c.bg, borderRadius: 24, borderWidth: 2, borderColor: c.border, padding: 10, flexDirection: "column", justifyContent: "space-between" }}
    >
      <FlexWidget style={{ width: "match_parent", height: 22, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {ordered([
          <FlexWidget key="title" style={{ flex: 1 }}>
            <TextWidget text={title} maxLines={1} truncate="END" style={{ fontFamily: FONT, fontSize: 14, color: c.primary, textAlign: align }} />
          </FlexWidget>,
          <FlexWidget key="tools" style={{ flexDirection: "row", alignItems: "center" }}>
            {ordered([
              ...(km
                ? []
                : [
                    chip("dt", t("fuel.phone.dt"), { clickAction: "ENTRY_MODE", clickActionData: { mode: "dt" } }, entry.mode === "dt"),
                    chip("l", t("fuel.phone.l"), { clickAction: "ENTRY_MODE", clickActionData: { mode: "l" } }, entry.mode === "l"),
                  ]),
              chip("x", "✕", { clickAction: "ENTRY_CANCEL" }, false, t("common.cancel")),
            ])}
          </FlexWidget>,
        ])}
      </FlexWidget>

      <FlexWidget
        style={{ width: "match_parent", height: displayH, backgroundColor: c.chip, borderRadius: 12, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
      >
        {ordered([
          <TextWidget
            key="value"
            text={value ?? (error ? "" : hint)}
            maxLines={1}
            style={{ fontFamily: value ? FONT_XB : FONT, fontSize: value ? 20 : 13, color: value ? c.text : c.muted, textAlign: align }}
          />,
          <TextWidget key="error" text={error ?? ""} maxLines={1} truncate="END" style={{ fontFamily: FONT, fontSize: 12, color: c.danger }} />,
        ])}
      </FlexWidget>

      <FlexWidget style={{ width: "match_parent", flexDirection: "row" }}>
        {["1", "2", "3", "4", "5", "6"].map((d) => key(d, d))}
        {key("del", "⌫", { a11y: t("fuel.phone.delA11y") })}
      </FlexWidget>
      <FlexWidget style={{ width: "match_parent", flexDirection: "row" }}>
        {["7", "8", "9", "0"].map((d) => key(d, d))}
        {km ? null : key(",", ",")}
        {submit}
      </FlexWidget>
    </FlexWidget>
  );
}
