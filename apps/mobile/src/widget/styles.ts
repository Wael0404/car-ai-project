import * as SecureStore from "expo-secure-store";
import type { ColorProp } from "react-native-android-widget";
import type { TKey } from "@/i18n";

/**
 * The looks of "Ma voiture", chosen in the app's settings (one for all the
 * widgets on the phone): colors, and for "Épuré" fewer things, a bigger clock.
 * Plain data, read by the widget's task with the app closed.
 */

export interface WidgetPalette {
  card: ColorProp;
  border: ColorProp;
  ink: ColorProp;
  text: ColorProp;
  sub: ColorProp;
  faint: ColorProp;
  track: ColorProp;
  good: ColorProp;
  soon: ColorProp;
  late: ColorProp;
  btn: ColorProp;
  btnLine: ColorProp;
  icon: ColorProp;
  field: ColorProp;
  fieldBorder: ColorProp;
  accent: ColorProp;
  todoBg: ColorProp;
  todoText: ColorProp;
  doneBg: ColorProp;
  doneText: ColorProp;
  robiBg: ColorProp;
  dot: ColorProp;
}

export const WIDGET_STYLE_IDS = ["light", "night", "teal", "lavender", "glass", "simple"] as const;
export type WidgetStyleId = (typeof WIDGET_STYLE_IDS)[number];

export interface WidgetLook {
  id: WidgetStyleId;
  label: TKey;
  palette: WidgetPalette;
  /** Drawn over the card color. */
  gradient?: { from: ColorProp; to: ColorProp; orientation: "TL_BR" | "TOP_BOTTOM" };
  /** Dark background: the car's shadow is stronger. */
  dark?: boolean;
  /** Only the clock, the car and the shortcuts (no boxes, no Robi). */
  simple?: boolean;
}

const LIGHT: WidgetPalette = {
  card: "#FFFFFF",
  border: "#E2E8F0",
  ink: "#0F172A",
  text: "#1E293B",
  sub: "#64748B",
  faint: "#94A3B8",
  track: "#E7EBF0",
  good: "#16A34A",
  soon: "#D97706",
  late: "#DC2626",
  btn: "#F1F5F9",
  btnLine: "#E2E8F0",
  icon: "#334155",
  field: "#F8FAFC",
  fieldBorder: "#CBD5E1",
  accent: "#0E7C74",
  todoBg: "#FEF3C7",
  todoText: "#92400E",
  doneBg: "#DCFCE7",
  doneText: "#166534",
  robiBg: "#E6F6F4",
  dot: "#F59E0B",
};

const NIGHT: WidgetPalette = {
  card: "#0F1B2D",
  border: "#22324A",
  ink: "#F1F5F9",
  text: "#E2E8F0",
  sub: "#94A3B8",
  faint: "#7A8BA3",
  track: "#25354D",
  good: "#4ADE80",
  soon: "#FBBF24",
  late: "#F87171",
  btn: "#172539",
  btnLine: "#2A3B55",
  icon: "#CBD5E1",
  field: "#142236",
  fieldBorder: "#33465F",
  accent: "#5EEAD4",
  todoBg: "#3D3115",
  todoText: "#FCD34D",
  doneBg: "#133522",
  doneText: "#86EFAC",
  robiBg: "#12302F",
  dot: "#F59E0B",
};

/** White text on a color or a photo: shared by "Turquoise" and "Verre". */
const ON_COLOR = {
  ink: "#FFFFFF",
  text: "#F8FAFC",
  icon: "#FFFFFF",
  accent: "#FFFFFF",
  track: "rgba(255, 255, 255, 0.28)",
  btn: "rgba(255, 255, 255, 0.16)",
  btnLine: "rgba(255, 255, 255, 0.3)",
  field: "rgba(255, 255, 255, 0.14)",
  fieldBorder: "rgba(255, 255, 255, 0.5)",
  robiBg: "rgba(255, 255, 255, 0.16)",
  doneBg: "rgba(255, 255, 255, 0.22)",
  doneText: "#FFFFFF",
  todoBg: "#FDE68A",
  todoText: "#78350F",
  good: "#86EFAC",
  soon: "#FDE68A",
  late: "#FECACA",
  dot: "#FBBF24",
} satisfies Partial<WidgetPalette>;

const TEAL: WidgetPalette = {
  ...ON_COLOR,
  card: "#08867D",
  border: "#0A9488",
  sub: "#CCFBF1",
  faint: "#A7F3E7",
};

const GLASS: WidgetPalette = {
  ...ON_COLOR,
  card: "rgba(15, 23, 42, 0.5)",
  border: "rgba(255, 255, 255, 0.22)",
  sub: "#E2E8F0",
  faint: "#CBD5E1",
};

const LAVENDER: WidgetPalette = {
  ...LIGHT,
  card: "#E4EEF8",
  border: "#D6D0FA",
  ink: "#13203A",
  sub: "#56637A",
  faint: "#7C8799",
  track: "rgba(19, 32, 58, 0.12)",
  btn: "rgba(255, 255, 255, 0.7)",
  btnLine: "#D6D0FA",
  icon: "#4C3BB8",
  field: "#FFFFFF",
  fieldBorder: "#C9C2F4",
  accent: "#6D4AFF",
  robiBg: "rgba(255, 255, 255, 0.7)",
};

export const WIDGET_LOOKS: Record<WidgetStyleId, WidgetLook> = {
  light: { id: "light", label: "fuel.phone.style.light", palette: LIGHT },
  night: { id: "night", label: "fuel.phone.style.night", palette: NIGHT, dark: true },
  teal: { id: "teal", label: "fuel.phone.style.teal", palette: TEAL, gradient: { from: "#0FA596", to: "#05605A", orientation: "TL_BR" }, dark: true },
  lavender: { id: "lavender", label: "fuel.phone.style.lavender", palette: LAVENDER, gradient: { from: "#CBEFEA", to: "#E9E4FF", orientation: "TL_BR" } },
  glass: { id: "glass", label: "fuel.phone.style.glass", palette: GLASS, dark: true },
  simple: { id: "simple", label: "fuel.phone.style.simple", palette: LIGHT, simple: true },
};

export const DEFAULT_LOOK = WIDGET_LOOKS.light;

const STYLE_KEY = "carai.phoneWidget.style.v1";

const isStyle = (s: string | null): s is WidgetStyleId => WIDGET_STYLE_IDS.some((id) => id === s);

export async function loadWidgetStyle(): Promise<WidgetStyleId> {
  try {
    const s = await SecureStore.getItemAsync(STYLE_KEY);
    return isStyle(s) ? s : DEFAULT_LOOK.id;
  } catch {
    return DEFAULT_LOOK.id;
  }
}

export async function saveWidgetStyle(id: WidgetStyleId): Promise<void> {
  await SecureStore.setItemAsync(STYLE_KEY, id);
}
