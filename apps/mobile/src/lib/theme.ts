import { createContext, useContext } from "react";
import { useColorScheme } from "react-native";
import { t as tr, type TKey } from "@/i18n";

/**
 * Design tokens, game style: chunky panels and buttons with a solid "3D"
 * bottom edge (the `…Edge` colors), one accent (teal) for actions and Robi,
 * gold for tokens and rewards, green / amber / red for status only.
 * Text colors keep >= 4.5:1 on their backgrounds, outlines >= 3:1.
 */
const light = {
  bg: "#EAF3F7",
  /** Screen background gradient (mint to lavender) and the decorative accent. */
  bgTop: "#CBEFEA",
  bgBottom: "#ECE9FF",
  accent: "#7C5CFF",
  /** Shiny buttons: gradient faces. */
  primaryTop: "#0C998C",
  primaryBottom: "#05665F",
  goldTop: "#FFD978",
  goldBottom: "#FFA928",
  card: "#FFFFFF",
  surface2: "#E3EDF4",
  text: "#13203A",
  muted: "#56637A",
  /** Panel outline, and the thicker bottom edge under it. */
  border: "#D2DEE9",
  edge: "#B9CADA",
  /** Unfocused input outline: must be visible (>= 3:1). */
  inputBorder: "#7D8A9B",
  primary: "#06756E",
  primaryEdge: "#034A45",
  primarySoft: "#D7F3EF",
  primarySoftEdge: "#9FD9D1",
  primaryText: "#FFFFFF",
  /** Tokens and rewards: gold face, darker edge, dark text on it. */
  gold: "#FFB547",
  goldEdge: "#C47A12",
  goldText: "#3D2600",
  danger: "#C42F2F",
  dangerEdge: "#8A1C1C",
  dangerSoft: "#FDE8E8",
  dangerSoftEdge: "#F1B5B5",
  warning: "#8F5400",
  warningSoft: "#FFF1D6",
  warningSoftEdge: "#F0CB8A",
  success: "#16733F",
  successEdge: "#0C4F2A",
  successSoft: "#E1F5EA",
  successSoftEdge: "#A6DAB9",
  /** Icon or text on a solid status color (green check...). */
  onStatus: "#FFFFFF",
  shadow: "#0E1726",
  overlay: "rgba(14,23,38,0.55)",
  /** Single-series chart marks (validated: lightness band, chroma, 3:1). */
  chart: "#0d9488",
  grid: "#E1E9F0",
};

const dark: typeof light = {
  bg: "#0B1522",
  bgTop: "#0B1726",
  bgBottom: "#1A1238",
  accent: "#9D86FF",
  primaryTop: "#43E0D0",
  primaryBottom: "#1FA698",
  goldTop: "#FFD978",
  goldBottom: "#FFA928",
  card: "#152234",
  surface2: "#1D2C40",
  text: "#EEF3F9",
  muted: "#9AA8BA",
  border: "#2B3E56",
  edge: "#22334A",
  inputBorder: "#64748C",
  primary: "#2CC8B9",
  primaryEdge: "#13796F",
  primarySoft: "#103A37",
  primarySoftEdge: "#1C5A54",
  primaryText: "#04211F",
  gold: "#FFB547",
  goldEdge: "#A8650B",
  goldText: "#3D2600",
  danger: "#FF6B6B",
  dangerEdge: "#A83636",
  dangerSoft: "#3A1616",
  dangerSoftEdge: "#6A2626",
  warning: "#F5B04A",
  warningSoft: "#3A2A10",
  warningSoftEdge: "#5E4418",
  success: "#4CCB86",
  successEdge: "#22804B",
  successSoft: "#113221",
  successSoftEdge: "#1E5A3A",
  onStatus: "#0B1522",
  shadow: "#000000",
  overlay: "rgba(0,0,0,0.6)",
  chart: "#1aa89a",
  grid: "#1F2D3F",
};

export type Theme = typeof light;

/** Light (white) by default; the owner can choose dark, or follow the phone ("system"). */
export type ThemePreference = "system" | "light" | "dark";

export const ThemePreferenceContext = createContext<{
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
}>({ preference: "light", setPreference: () => {} });

export function useThemePreference() {
  return useContext(ThemePreferenceContext);
}

export function useColorMode(): "light" | "dark" {
  const system = useColorScheme();
  const { preference } = useContext(ThemePreferenceContext);
  if (preference === "system") return system === "dark" ? "dark" : "light";
  return preference;
}

export function useTheme(): Theme {
  return useColorMode() === "dark" ? dark : light;
}

/**
 * Fonts, loaded in the root layout: Inter for French, Cairo for Arabic
 * (Inter has no Arabic letters) for reading text; Baloo Bhaijaan 2, round
 * and chunky like a game, for titles, buttons and counters (it has both
 * Latin and Arabic letters). Switched by applyFonts() when the language
 * changes; the app is then remounted so every style picks them up.
 */
export const gameFont = {
  semibold: "BalooBhaijaan2_600SemiBold",
  bold: "BalooBhaijaan2_700Bold",
  extrabold: "BalooBhaijaan2_800ExtraBold",
};
const INTER = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  extrabold: "Inter_800ExtraBold",
};
const CAIRO = {
  regular: "Cairo_400Regular",
  medium: "Cairo_500Medium",
  semibold: "Cairo_600SemiBold",
  bold: "Cairo_700Bold",
  extrabold: "Cairo_800ExtraBold",
};

export const font = { ...INTER };

/**
 * Type scale: [fontSize, lineHeight, font]. Titles use the game font: its
 * capitals are small for its size and its letters reach high and low, so
 * it is set a bit bigger, with more line height (never clipped).
 */
export const type = {
  display: { fontSize: 32, lineHeight: 44, fontFamily: gameFont.extrabold, letterSpacing: 0 },
  title: { fontSize: 24, lineHeight: 34, fontFamily: gameFont.bold, letterSpacing: 0 },
  heading: { fontSize: 18, lineHeight: 26, fontFamily: gameFont.bold },
  body: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontFamily: font.semibold },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: font.regular },
  label: { fontSize: 14, lineHeight: 20, fontFamily: gameFont.bold, letterSpacing: 0.6, textTransform: "uppercase" as "uppercase" | "none" },
  micro: { fontSize: 11, lineHeight: 15, fontFamily: font.regular },
};

/**
 * Arabic: Cairo, a bit more line height (taller letters), and no letter
 * spacing (it breaks the joining between Arabic letters) nor capitals.
 */
export function applyFonts(lang: "fr" | "ar") {
  const ar = lang === "ar";
  Object.assign(font, ar ? CAIRO : INTER);
  const lh = (n: number) => (ar ? Math.round(n * 1.25) : n);
  // New objects, never changed in place: React Native freezes (in development)
  // every style object it has already received, and changing one throws.
  // The game font is the same in both languages; Arabic letters need a little more height.
  const glh = (n: number) => (ar ? Math.round(n * 1.1) : n);
  type.display = { ...type.display, lineHeight: glh(44) };
  type.title = { ...type.title, lineHeight: glh(34) };
  type.heading = { ...type.heading, lineHeight: glh(26) };
  type.body = { ...type.body, fontFamily: font.regular, lineHeight: lh(22) };
  type.bodyStrong = { ...type.bodyStrong, fontFamily: font.semibold, lineHeight: lh(22) };
  type.caption = { ...type.caption, fontFamily: font.regular, lineHeight: lh(18) };
  type.label = { ...type.label, letterSpacing: ar ? 0 : 0.6, textTransform: ar ? "none" : "uppercase", lineHeight: glh(20) };
  type.micro = { ...type.micro, fontFamily: font.regular, lineHeight: lh(15) };
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 20, xl: 24, pill: 999 } as const;

/** Height of the solid bottom edge that makes panels and buttons look 3D. */
export const edge = { panel: 5, button: 5, small: 3 } as const;

/** Paint colors offered when adding a car (a VIN does not encode the color). */
export const PAINT_COLORS = [
  { name: "Blanc", hex: "#f2f2f2" },
  { name: "Noir", hex: "#1b1b1d" },
  { name: "Gris", hex: "#8a9099" },
  { name: "Argent", hex: "#c4c8cc" },
  { name: "Bleu", hex: "#1f4e9c" },
  { name: "Rouge", hex: "#b3202a" },
  { name: "Vert", hex: "#2f6b3f" },
  { name: "Beige", hex: "#cdb994" },
  { name: "Marron", hex: "#5a3d2b" },
  { name: "Jaune", hex: "#e7b923" },
  { name: "Orange", hex: "#d9661f" },
];

const PAINT_NAME_KEY: Record<string, TKey> = {
  "#f2f2f2": "ui.paint.white",
  "#1b1b1d": "ui.paint.black",
  "#8a9099": "ui.paint.grey",
  "#c4c8cc": "ui.paint.silver",
  "#1f4e9c": "ui.paint.blue",
  "#b3202a": "ui.paint.red",
  "#2f6b3f": "ui.paint.green",
  "#cdb994": "ui.paint.beige",
  "#5a3d2b": "ui.paint.brown",
  "#e7b923": "ui.paint.yellow",
  "#d9661f": "ui.paint.orange",
};

/** Name of a paint color in the owner's language ("Gris" / "رمادي"); the hex itself if unknown. */
export function paintColorName(hex: string): string {
  const key = PAINT_NAME_KEY[hex.toLowerCase()];
  return key ? tr(key) : hex;
}
