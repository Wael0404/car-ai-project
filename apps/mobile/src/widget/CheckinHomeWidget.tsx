"use no memo";
import { FlexWidget, TextWidget, type ColorProp } from "react-native-android-widget";
import { isRTL, t, type TKey } from "@/i18n";
import { currentCar, isDue, type WidgetSnapshot } from "./snapshot";

/**
 * The phone's home-screen widget "Point de la semaine", game style: the
 * car (switchable), its mileage and consumption, whether this week's
 * check-in is done, and a big button that opens the check-in in the app.
 * Android widgets cannot hold text fields: typing happens in the app.
 *
 * Only primitives of the widget library here (no React Native views, no hooks).
 */

const FONT = "BalooBhaijaan2_700Bold";
const FONT_XB = "BalooBhaijaan2_800ExtraBold";

type Palette = Record<
  "bg" | "border" | "text" | "muted" | "primary" | "primaryEdge" | "onPrimary" | "chip" | "todoBg" | "todoText" | "doneBg" | "doneText",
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
  },
};

const VERDICT_COLOR: Record<"light" | "dark", Record<"economical" | "normal" | "slightly_high" | "high" | "check_entries", ColorProp>> = {
  light: { economical: "#06756E", normal: "#16733F", slightly_high: "#8F5400", high: "#C42F2F", check_entries: "#56637A" },
  dark: { economical: "#2CC8B9", normal: "#4CCB86", slightly_high: "#F5B04A", high: "#FF6B6B", check_entries: "#9AA8BA" },
};

const num = (n: number, digits = 0) => n.toLocaleString("fr-FR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Children of a row, in reading order: right to left in Arabic (widgets do not flip by themselves). */
const ordered = <T,>(items: T[]) => (isRTL() ? [...items].reverse() : items);

export function CheckinHomeWidget({ snap, theme }: { snap: WidgetSnapshot | null; theme: "light" | "dark" }) {
  const c = PALETTE[theme];
  const align = isRTL() ? "right" : "left";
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
        <Button text={t("fuel.phone.open")} c={c} uri={null} />
      </FlexWidget>
    );
  }

  const due = isDue(car);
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
              <FlexWidget key="dot" style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: (/^#[0-9a-f]{6}$/i.test(car.color) ? car.color : "#9AA0A6") as ColorProp, borderWidth: 1, borderColor: c.border, marginHorizontal: 6 }} />,
              <TextWidget key="name" text={car.name} maxLines={1} truncate="END" style={{ fontFamily: FONT_XB, fontSize: 17, color: c.text, textAlign: align }} />,
            ])}
          </FlexWidget>,
          <FlexWidget key="status" style={{ backgroundColor: due ? c.todoBg : c.doneBg, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 }}>
            <TextWidget text={due ? t("fuel.phone.todo") : t("fuel.phone.done")} style={{ fontFamily: FONT, fontSize: 12, color: due ? c.todoText : c.doneText }} />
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

      <Button text={`✏️ ${t("fuel.phone.enter")}`} c={c} uri={`robicar://checkin?vehicleId=${encodeURIComponent(car.id)}`} />
    </FlexWidget>
  );
}

/** Big 3D game button: darker edge under the face. Opens the check-in (or the app). */
function Button({ text, c, uri }: { text: string; c: Palette; uri: string | null }) {
  return (
    <FlexWidget clickAction={uri ? "OPEN_URI" : "OPEN_APP"} clickActionData={uri ? { uri } : undefined} style={{ width: "match_parent", backgroundColor: c.primaryEdge, borderRadius: 16, paddingBottom: 4 }}>
      <FlexWidget style={{ width: "match_parent", backgroundColor: c.primary, borderRadius: 16, paddingVertical: 7, alignItems: "center", justifyContent: "center" }}>
        <TextWidget text={text} style={{ fontFamily: FONT, fontSize: 15, color: c.onPrimary }} />
      </FlexWidget>
    </FlexWidget>
  );
}
