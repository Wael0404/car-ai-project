import Svg, { Path } from "react-native-svg";

const GOLD = { body: "#FFB547", low: "#F29A1F", table: "#FFD27F", core: "#FFC560", edge: "#A35F00", shine: "#FFF6E0" };
const GREY = { body: "#B7C0CB", low: "#9AA5B2", table: "#CDD4DC", core: "#C2CAD3", edge: "#6F7B89", shine: "#EEF1F4" };

/**
 * The token, drawn as a faceted gold gem (the app's currency, like in a
 * game). `empty`: a grey gem, for a slot not filled yet. Decorative: the
 * number or text next to it says the amount.
 */
export function Gem({ size = 18, empty = false }: { size?: number; empty?: boolean }) {
  const c = empty ? GREY : GOLD;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M6 3.5h12l4.5 5.5L12 21.5 1.5 9z" fill={c.body} />
      <Path d="M1.5 9h21L12 21.5z" fill={c.low} />
      <Path d="M6 3.5L9 9h6l3-5.5z" fill={c.table} />
      <Path d="M9 9l3 12.5L15 9z" fill={c.core} />
      <Path d="M6 3.5h12l4.5 5.5L12 21.5 1.5 9z" fill="none" stroke={c.edge} strokeWidth={1.3} strokeLinejoin="round" />
      <Path d="M7.6 5.3l1.3 2.2" stroke={c.shine} strokeWidth={1.4} strokeLinecap="round" />
    </Svg>
  );
}
