import { useEffect, useId, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Pattern, Path, Rect, Stop } from "react-native-svg";
import { useReduceMotion } from "@/lib/motion";
import { useColorMode, useTheme } from "@/lib/theme";

/**
 * Modern game look: gradients, a decorated background, a light sweep on
 * the main buttons. Drawn with react-native-svg (already in the app): no
 * new native module, works in Expo Go and in the installed app.
 */

/**
 * A gradient stop's color and opacity: react-native-svg on Android draws an
 * "rgba(...)" stop color fully opaque (a see-through shade became a black
 * band over the car photos), so the alpha goes in stopOpacity.
 */
function stop(color: string): { stopColor: string; stopOpacity: number } {
  const m = color.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/i);
  return m ? { stopColor: `rgb(${m[1]},${m[2]},${m[3]})`, stopOpacity: Number(m[4]) } : { stopColor: color, stopOpacity: 1 };
}

/** A gradient filling its parent (top to bottom by default). Put it first, in a parent with overflow hidden. */
export function Gradient({ from, to, horizontal = false, style }: { from: string; to: string; horizontal?: boolean; style?: StyleProp<ViewStyle> }) {
  const id = "g" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <Svg style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2={horizontal ? "1" : "0"} y2={horizontal ? "0" : "1"}>
          <Stop offset="0" {...stop(from)} />
          <Stop offset="1" {...stop(to)} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * Screen background: a soft gradient (mint to lavender, or night blue to
 * deep purple), big blurred-looking shapes and faint diagonal stripes.
 */
export function GameBackground() {
  const t = useTheme();
  const dark = useColorMode() === "dark";
  const id = "g" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none" preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 800">
      <Defs>
        <LinearGradient id={`${id}bg`} x1="0" y1="0" x2="0.35" y2="1">
          <Stop offset="0" stopColor={t.bgTop} />
          <Stop offset="1" stopColor={t.bgBottom} />
        </LinearGradient>
        <Pattern id={`${id}st`} width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <Rect x="0" y="0" width="7" height="26" fill={dark ? "#FFFFFF" : t.primary} opacity={dark ? 0.025 : 0.035} />
        </Pattern>
      </Defs>
      <Rect x="0" y="0" width="400" height="800" fill={`url(#${id}bg)`} />
      <Circle cx="360" cy="70" r="150" fill={t.primary} opacity={dark ? 0.1 : 0.09} />
      <Circle cx="20" cy="430" r="170" fill={t.accent} opacity={dark ? 0.12 : 0.08} />
      <Circle cx="330" cy="760" r="140" fill={t.gold} opacity={dark ? 0.06 : 0.1} />
      <Rect x="0" y="0" width="400" height="800" fill={`url(#${id}st)`} />
      {/* A few sparkles, like a game lobby. */}
      {[
        [64, 120, 1],
        [300, 300, 0.8],
        [120, 640, 0.9],
        [350, 520, 0.7],
      ].map(([x, y, s]) => (
        <Path
          key={`${x}-${y}`}
          d={`M ${x} ${y! - 9 * s!} L ${x! + 2.5 * s!} ${y! - 2.5 * s!} L ${x! + 9 * s!} ${y} L ${x! + 2.5 * s!} ${y! + 2.5 * s!} L ${x} ${y! + 9 * s!} L ${x! - 2.5 * s!} ${y! + 2.5 * s!} L ${x! - 9 * s!} ${y} L ${x! - 2.5 * s!} ${y! - 2.5 * s!} Z`}
          fill={dark ? "#FFFFFF" : t.primary}
          opacity={dark ? 0.18 : 0.14}
        />
      ))}
    </Svg>
  );
}

/** A full screen with the game background behind its content. */
export function Backdrop({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ flex: 1, backgroundColor: t.bg }, style]}>
      <GameBackground />
      {children}
    </View>
  );
}

/**
 * A band of light sweeping across a shiny button every few seconds. Its
 * parent must have overflow hidden. Still when the phone asks for less motion.
 */
export function Shine({ every = 4200 }: { every?: number }) {
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion || width === 0) return;
    const a = Animated.loop(
      Animated.sequence([
        Animated.delay(every),
        Animated.timing(x, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(x, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [x, width, every, reduceMotion]);
  if (reduceMotion) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Animated.View
        style={{
          position: "absolute",
          top: -20,
          bottom: -20,
          width: 34,
          backgroundColor: "rgba(255,255,255,0.32)",
          transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-60, width + 40] }) }, { rotate: "20deg" }],
        }}
      />
    </View>
  );
}
