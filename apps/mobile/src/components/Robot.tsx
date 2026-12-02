import * as Haptics from "expo-haptics";
import { memo, useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";
import { Button, Txt } from "@/components/ui";
import { t as tr, isRTL } from "@/i18n";
import { useReduceMotion } from "@/lib/motion";
import { radius, space, useTheme } from "@/lib/theme";

/**
 * "sleeping": no token left; "tired": not enough tokens for the action;
 * "celebrate": tokens just received (or something done).
 */
export type RobotMood = "happy" | "thinking" | "alert" | "wave" | "celebrate" | "tired" | "sleeping";

const FACE = "#0B1F2A";
const CYAN = "#7CF5E8";
const AMBER = "#FFB547";
/** Antenna and closed eyes while asleep. */
const DIM = "#5D7A8C";
/** The "Zzz" while asleep: readable on a white card and on the dark game panel. */
const SNORE = "#7FA7BF";
const SWEAT = "#8FD3FF";
const BLUSH = "#FF8FA3";
const BATTERY_LOW = "#FF7A59";
const BATTERY_FULL = "#4CD787";

const lightOf = (mood: RobotMood) => (mood === "sleeping" ? DIM : mood === "alert" || mood === "tired" ? AMBER : CYAN);

/** A "Z" in the robot's 10x10 box (drawn, so it never depends on a font). */
function ZGlyph({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 10 10">
      <Path d="M1.5 1.5h7l-7 7h7" stroke={color} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Every layer shares the robot's 100x100 grid, so parts line up exactly. */
function Layer({ size, children, style }: { size: number; children: ReactNode; style?: object }) {
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {children}
      </Svg>
    </Animated.View>
  );
}

const loop = (anim: Animated.CompositeAnimation) => Animated.loop(anim);
const tween = (v: Animated.Value, toValue: number, duration: number, easing = Easing.inOut(Easing.sin)) =>
  Animated.timing(v, { toValue, duration, easing, useNativeDriver: true });

/**
 * Robi, the app's assistant, drawn in SVG and animated in layers on the
 * native thread: it floats, blinks, looks around while it thinks (antenna
 * pulsing), waves hello, jumps with joy, and moves its mouth while talking.
 * Without tokens it sleeps (closed eyes, "Zzz"); short of tokens it is tired
 * (heavy eyelids, yawns, a drop of sweat). Still when the phone asks to
 * reduce motion.
 */
export const Robot = memo(function Robot({
  size = 72,
  mood = "happy",
  talking = false,
  energy,
  onPress,
}: {
  size?: number;
  mood?: RobotMood;
  /** Mouth moves (while a message is being written). */
  talking?: boolean;
  /** 0..1: a battery on its chest (tokens screens). Hidden when undefined. */
  energy?: number;
  /** Robi reacts to a tap (wiggle) then calls this. */
  onPress?: () => void;
}) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [v] = useState(() => ({
    float: new Animated.Value(0),
    jump: new Animated.Value(0),
    tilt: new Animated.Value(0),
    blink: new Animated.Value(1),
    look: new Animated.Value(0),
    mouth: new Animated.Value(1),
    arm: new Animated.Value(0),
    halo: new Animated.Value(0),
    sparkle: new Animated.Value(0),
    zzz: [0, 1, 2].map(() => new Animated.Value(0)),
    drop: new Animated.Value(0),
    yawn: new Animated.Value(0),
  }));

  // Idle life: float + blink + antenna halo: faster while thinking, slow when
  // tired or asleep (breathing; no blink with closed eyes, no halo asleep).
  // Restarts only when the pace changes, not on every mood.
  const pace = mood === "thinking" ? "fast" : mood === "tired" || mood === "sleeping" ? "slow" : "normal";
  const eyesOpen = mood !== "sleeping" && mood !== "celebrate";
  const awake = mood !== "sleeping";
  useEffect(() => {
    if (reduceMotion) return;
    const floatMs = pace === "fast" ? 900 : pace === "slow" ? 2200 : 1400;
    const anims = [loop(Animated.sequence([tween(v.float, 1, floatMs), tween(v.float, 0, floatMs)]))];
    if (eyesOpen) {
      const heavy = pace === "slow";
      anims.push(
        loop(
          Animated.sequence([
            Animated.delay(heavy ? 1800 : 2600),
            tween(v.blink, 0.1, heavy ? 180 : 70, Easing.linear),
            tween(v.blink, 1, heavy ? 260 : 90, Easing.linear),
          ]),
        ),
      );
    }
    if (awake) {
      const pulse = pace === "fast" ? 750 : pace === "slow" ? 2400 : 1600;
      const rest = pace === "fast" ? 100 : pace === "slow" ? 1600 : 900;
      anims.push(
        loop(
          Animated.sequence([
            Animated.timing(v.halo, { toValue: 1, duration: pulse, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.timing(v.halo, { toValue: 0, duration: 0, useNativeDriver: true }),
            Animated.delay(rest),
          ]),
        ),
      );
    }
    anims.forEach((a) => a.start());
    return () => {
      anims.forEach((a) => a.stop());
      // Never leave the eyes half-closed or the halo frozen.
      v.blink.setValue(1);
      v.halo.setValue(0);
    };
  }, [pace, eyesOpen, awake, reduceMotion, v]);

  // Mood-specific moves.
  useEffect(() => {
    if (reduceMotion) return;
    let anim: Animated.CompositeAnimation | null = null;
    if (mood === "thinking") {
      // Eyes scan left and right, head slightly tilted: "I'm looking for it".
      anim = Animated.parallel([
        loop(Animated.sequence([tween(v.look, -1, 500), Animated.delay(250), tween(v.look, 1, 700), Animated.delay(250), tween(v.look, 0, 400)])),
        tween(v.tilt, -0.6, 400),
      ]);
    } else if (mood === "wave") {
      anim = Animated.sequence([
        Animated.delay(200),
        // No reset between strokes: the hand goes smoothly back and forth.
        Animated.loop(Animated.sequence([tween(v.arm, 1, 220), tween(v.arm, 0.2, 220)]), { iterations: 3, resetBeforeIteration: false }),
        tween(v.arm, 0, 250),
      ]);
    } else if (mood === "celebrate") {
      anim = Animated.parallel([
        Animated.sequence([
          Animated.spring(v.jump, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 10 }),
          Animated.spring(v.jump, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 12 }),
          Animated.spring(v.jump, { toValue: 0.6, useNativeDriver: true, speed: 18, bounciness: 8 }),
          Animated.spring(v.jump, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 10 }),
        ]),
        Animated.sequence([Animated.timing(v.sparkle, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true })]),
        Animated.sequence([
          Animated.loop(Animated.sequence([tween(v.arm, 1, 200), tween(v.arm, 0.4, 200)]), { iterations: 3, resetBeforeIteration: false }),
          tween(v.arm, 0, 250),
        ]),
      ]);
      v.sparkle.setValue(0);
    } else if (mood === "alert") {
      // A short shake to catch the eye, once.
      anim = Animated.sequence([tween(v.tilt, 1, 70), tween(v.tilt, -1, 90), tween(v.tilt, 0.6, 80), tween(v.tilt, 0, 80)]);
    } else if (mood === "sleeping") {
      // Head resting on the side; "Z"s float up one after the other.
      const reset = (z: Animated.Value) => Animated.timing(z, { toValue: 0, duration: 0, useNativeDriver: true });
      anim = Animated.parallel([
        tween(v.tilt, -0.55, 700),
        loop(Animated.stagger(900, v.zzz.map((z) => Animated.sequence([tween(z, 1, 2600, Easing.out(Easing.quad)), reset(z)])))),
      ]);
    } else if (mood === "tired") {
      // Head drooping and swaying, a drop of sweat, a yawn now and then.
      anim = Animated.parallel([
        loop(Animated.sequence([tween(v.tilt, 0.45, 1800), tween(v.tilt, 0.15, 1800)])),
        loop(
          Animated.sequence([
            Animated.delay(900),
            tween(v.drop, 1, 1300, Easing.in(Easing.quad)),
            Animated.timing(v.drop, { toValue: 0, duration: 0, useNativeDriver: true }),
            Animated.delay(1400),
          ]),
        ),
        loop(Animated.sequence([Animated.delay(3200), tween(v.yawn, 1, 450), Animated.delay(700), tween(v.yawn, 0, 380), Animated.delay(1600)])),
      ]);
    } else {
      // Happy: glance around now and then.
      anim = loop(Animated.sequence([Animated.delay(3800), tween(v.look, 0.6, 300), Animated.delay(500), tween(v.look, 0, 300)]));
    }
    anim.start();
    return () => {
      anim?.stop();
      v.look.setValue(0);
      v.tilt.setValue(0);
      v.arm.setValue(0);
      v.jump.setValue(0);
      v.sparkle.setValue(0);
      v.zzz.forEach((z) => z.setValue(0));
      v.drop.setValue(0);
      v.yawn.setValue(0);
    };
  }, [mood, reduceMotion, v]);

  // Mouth moves while talking.
  useEffect(() => {
    if (reduceMotion || !talking) return;
    const a = loop(Animated.sequence([tween(v.mouth, 0.25, 110, Easing.linear), tween(v.mouth, 1, 130, Easing.linear)]));
    a.start();
    return () => {
      a.stop();
      v.mouth.setValue(1);
    };
  }, [talking, reduceMotion, v]);

  // Where the head rests in this mood (a tap wiggles it, then it goes back).
  const restTilt = mood === "sleeping" ? -0.55 : mood === "tired" ? 0.3 : mood === "thinking" ? -0.6 : 0;
  function poke() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (!reduceMotion) {
      Animated.sequence([tween(v.tilt, 1, 80), tween(v.tilt, -1, 120), tween(v.tilt, restTilt, 100)]).start();
    }
    onPress?.();
  }

  const body = t.primary;
  const eye = lightOf(mood);
  const u = size / 100; // one grid unit in px

  // Asleep or tired: slumped a little lower, breathing instead of floating.
  const sink = mood === "sleeping" ? 3 * u : mood === "tired" ? 2 * u : 0;
  const amp = mood === "sleeping" ? 2.5 * u : mood === "tired" ? 3.5 * u : 6 * u;
  const bodyMotion = {
    transform: [
      { translateY: Animated.add(v.float.interpolate({ inputRange: [0, 1], outputRange: [sink, sink - amp] }), v.jump.interpolate({ inputRange: [0, 1], outputRange: [0, -22 * u] })) },
      { rotate: v.tilt.interpolate({ inputRange: [-1, 1], outputRange: ["-8deg", "8deg"] }) },
    ],
  };

  const smile = mood === "happy" || mood === "wave";
  const battery =
    energy === undefined ? null : (
      <G>
        <Rect x={41} y={79.5} width={16} height={9} rx={2.5} fill={FACE} />
        <Rect x={57} y={82} width={2.4} height={4} rx={1} fill={FACE} />
        {energy > 0 ? (
          <Rect
            x={43}
            y={81.5}
            width={12 * Math.min(1, energy)}
            height={5}
            rx={1.2}
            fill={energy < 0.5 ? BATTERY_LOW : energy < 1 ? AMBER : BATTERY_FULL}
          />
        ) : null}
      </G>
    );
  const robot = (
    <Animated.View style={[{ width: size, height: size }, bodyMotion]}>
      {/* antenna halo (off while asleep) */}
      {awake ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 50 * u - 6 * u,
            top: 6 * u - 6 * u,
            width: 12 * u,
            height: 12 * u,
            borderRadius: 6 * u,
            backgroundColor: eye,
            opacity: v.halo.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
            transform: [{ scale: v.halo.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }],
          }}
        />
      ) : null}
      {/* body, head, visor */}
      <Layer size={size}>
        <Rect x={48} y={6} width={4} height={12} rx={2} fill={body} />
        <Circle cx={50} cy={6} r={5} fill={eye} />
        <Rect x={10} y={36} width={8} height={18} rx={4} fill={body} />
        <Rect x={82} y={36} width={8} height={18} rx={4} fill={body} />
        <Rect x={16} y={18} width={68} height={54} rx={20} fill={body} />
        <Rect x={24} y={28} width={52} height={34} rx={14} fill={FACE} />
        <Rect x={30} y={74} width={40} height={20} rx={9} fill={body} opacity={0.9} />
        {battery ?? <Circle cx={50} cy={84} r={4} fill={FACE} />}
        {/* left arm, mirror of the waving one */}
        <Rect x={14} y={78} width={14} height={6} rx={3} fill={body} />
        <Circle cx={13} cy={81} r={3.6} fill={body} />
        {mood === "celebrate" ? (
          <G opacity={0.75}>
            <Ellipse cx={31} cy={52} rx={3.6} ry={2.2} fill={BLUSH} />
            <Ellipse cx={69} cy={52} rx={3.6} ry={2.2} fill={BLUSH} />
          </G>
        ) : null}
      </Layer>
      {/* eyes: look around + blink */}
      <Layer
        size={size}
        style={{
          transformOrigin: "50% 41.5%",
          transform: [
            { translateX: v.look.interpolate({ inputRange: [-1, 1], outputRange: [-4 * u, 4 * u] }) },
            { translateY: mood === "thinking" ? -2 * u : 0 },
            { scaleY: v.blink },
          ],
        }}
      >
        {mood === "sleeping" ? (
          // Closed: two little arcs.
          <G>
            <Path d="M35 41 Q39 45.5 43 41" stroke={eye} strokeWidth={2.6} fill="none" strokeLinecap="round" />
            <Path d="M57 41 Q61 45.5 65 41" stroke={eye} strokeWidth={2.6} fill="none" strokeLinecap="round" />
          </G>
        ) : mood === "celebrate" ? (
          // Smiling eyes "^ ^".
          <G>
            <Path d="M35 43.5 Q39 37 43 43.5" stroke={eye} strokeWidth={3} fill="none" strokeLinecap="round" />
            <Path d="M57 43.5 Q61 37 65 43.5" stroke={eye} strokeWidth={3} fill="none" strokeLinecap="round" />
          </G>
        ) : mood === "tired" ? (
          // Half-closed under heavy eyelids.
          <G>
            <Rect x={35} y={41.5} width={8} height={3.6} rx={1.8} fill={eye} />
            <Rect x={57} y={41.5} width={8} height={3.6} rx={1.8} fill={eye} />
            <Path d="M34 40.6 L44 39.4" stroke={eye} strokeWidth={1.6} strokeLinecap="round" opacity={0.6} />
            <Path d="M56 39.4 L66 40.6" stroke={eye} strokeWidth={1.6} strokeLinecap="round" opacity={0.6} />
          </G>
        ) : (
          <G>
            <Rect x={35} y={38} width={8} height={7} rx={3} fill={eye} />
            <Rect x={57} y={38} width={8} height={7} rx={3} fill={eye} />
          </G>
        )}
      </Layer>
      {/* tired: the wavy mouth gives way to a yawn now and then */}
      {mood === "tired" && !talking ? (
        <>
          <Layer size={size} style={{ opacity: v.yawn.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
            <Path d="M41 54.5 Q43.25 52.5 45.5 54.5 T50 54.5 T54.5 54.5 T59 54.5" stroke={eye} strokeWidth={2.4} fill="none" strokeLinecap="round" />
          </Layer>
          <Layer size={size} style={{ opacity: v.yawn, transformOrigin: "50% 54%", transform: [{ scaleY: v.yawn.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }}>
            <Ellipse cx={50} cy={54} rx={4} ry={4.2} fill={eye} />
          </Layer>
        </>
      ) : null}
      {/* mouth: talks */}
      <Layer size={size} style={{ transformOrigin: "50% 54%", transform: [{ scaleY: v.mouth }] }}>
        {talking ? (
          <Ellipse cx={50} cy={54} rx={6} ry={3.6} fill={eye} />
        ) : mood === "tired" ? null : mood === "sleeping" ? (
          <Ellipse cx={50} cy={54.5} rx={2.6} ry={2.2} fill={eye} />
        ) : mood === "celebrate" ? (
          <Path d="M40 51 Q50 62 60 51 Z" fill={eye} />
        ) : smile ? (
          <Path d="M40 52 Q50 59 60 52" stroke={eye} strokeWidth={3} fill="none" strokeLinecap="round" />
        ) : mood === "thinking" ? (
          <G>
            <Circle cx={44} cy={54} r={1.8} fill={eye} />
            <Circle cx={50} cy={54} r={1.8} fill={eye} />
            <Circle cx={56} cy={54} r={1.8} fill={eye} />
          </G>
        ) : (
          <Rect x={44} y={52} width={12} height={3} rx={1.5} fill={eye} />
        )}
      </Layer>
      {/* right arm: waves from the shoulder */}
      <Layer
        size={size}
        style={{
          transformOrigin: "73% 81%",
          transform: [{ rotate: v.arm.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-70deg"] }) }],
        }}
      >
        <Rect x={72} y={78} width={14} height={6} rx={3} fill={body} />
        <Circle cx={87} cy={81} r={3.6} fill={body} />
      </Layer>
      {/* sparkles when celebrating */}
      {mood === "celebrate" && !reduceMotion
        ? [0, 1, 2, 3, 4, 5].map((i) => {
            const angle = (i / 6) * Math.PI * 2 - Math.PI / 2;
            const dist = 46 * u;
            return (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: 50 * u - 4 * u,
                  top: 40 * u - 4 * u,
                  width: 8 * u,
                  height: 8 * u,
                  borderRadius: 1.5 * u,
                  backgroundColor: i % 2 ? AMBER : CYAN,
                  opacity: v.sparkle.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
                  transform: [
                    { translateX: v.sparkle.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * dist] }) },
                    { translateY: v.sparkle.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * dist] }) },
                    { scale: v.sparkle.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1.2, 0.6] }) },
                    // Little gems rather than dots.
                    { rotate: "45deg" },
                  ],
                }}
              />
            );
          })
        : null}
      {/* asleep: "Z z z" rising from the head */}
      {mood === "sleeping"
        ? v.zzz.map((z, i) => {
            const box = (8 + i * 3) * u;
            return (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: 70 * u,
                  top: 12 * u - i * 2 * u,
                  opacity: reduceMotion ? 1 - i * 0.25 : z.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 1, 0] }),
                  transform: reduceMotion
                    ? [{ translateX: i * 9 * u }, { translateY: -i * 9 * u }]
                    : [
                        { translateX: z.interpolate({ inputRange: [0, 1], outputRange: [0, 14 * u] }) },
                        { translateY: z.interpolate({ inputRange: [0, 1], outputRange: [0, -26 * u] }) },
                        { scale: z.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.15] }) },
                      ],
                }}
              >
                <ZGlyph size={box} color={SNORE} />
              </Animated.View>
            );
          })
        : null}
      {/* tired: a drop of sweat sliding down the forehead */}
      {mood === "tired" ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 74 * u,
            top: 20 * u,
            opacity: reduceMotion ? 1 : v.drop.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ translateY: reduceMotion ? 3 * u : v.drop.interpolate({ inputRange: [0, 1], outputRange: [0, 9 * u] }) }],
          }}
        >
          <Svg width={7 * u} height={10 * u} viewBox="0 0 10 14">
            <Path d="M5 0.5C5 0.5 0.8 6.2 0.8 9.2a4.2 4.2 0 0 0 8.4 0C9.2 6.2 5 0.5 5 0.5z" fill={SWEAT} stroke={FACE} strokeWidth={0.6} />
          </Svg>
        </Animated.View>
      ) : null}
    </Animated.View>
  );

  // Screen readers hear how Robi feels when it matters (tokens).
  const label =
    mood === "sleeping"
      ? tr("credits.robi.a11y.sleeping")
      : mood === "tired"
        ? tr("credits.robi.a11y.tired")
        : tr("common.robiName");
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={{ width: size, height: size }}>
        {robot}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={poke} hitSlop={8} style={{ width: size, height: size }}>
      {robot}
    </Pressable>
  );
});

/**
 * Robi's head alone, small (the token counter in the top bar): how it feels
 * at a glance. Asleep, a little "z" floats up.
 */
export function RobiFace({ size = 24, mood = "happy" }: { size?: number; mood?: RobotMood }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [z] = useState(() => new Animated.Value(0));
  const sleeping = mood === "sleeping";
  useEffect(() => {
    if (!sleeping || reduceMotion) return;
    const a = loop(
      Animated.sequence([
        Animated.timing(z, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(z, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(500),
      ]),
    );
    a.start();
    return () => {
      a.stop();
      z.setValue(0);
    };
  }, [sleeping, reduceMotion, z]);

  const light = lightOf(mood);
  const stroke = { stroke: light, fill: "none", strokeLinecap: "round" as const };
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Rect x={19} y={1.5} width={2} height={6} rx={1} fill={t.primary} />
        <Circle cx={20} cy={3} r={2.6} fill={light} />
        <Rect x={3} y={7} width={34} height={29} rx={11} fill={t.primary} />
        <Rect x={7} y={12} width={26} height={19} rx={7.5} fill={FACE} />
        {sleeping ? (
          <G>
            <Path d="M12 19.5 Q14.5 22.5 17 19.5" strokeWidth={2} {...stroke} />
            <Path d="M23 19.5 Q25.5 22.5 28 19.5" strokeWidth={2} {...stroke} />
            <Circle cx={20} cy={26.5} r={1.4} fill={light} />
          </G>
        ) : mood === "tired" ? (
          <G>
            <Rect x={12} y={19.5} width={5} height={2.6} rx={1.3} fill={light} />
            <Rect x={23} y={19.5} width={5} height={2.6} rx={1.3} fill={light} />
            <Path d="M15.5 26.5 Q16.6 25.3 17.75 26.5 T20 26.5 T22.25 26.5 T24.5 26.5" strokeWidth={1.6} {...stroke} />
          </G>
        ) : mood === "celebrate" ? (
          <G>
            <Path d="M12 21.5 Q14.5 16.5 17 21.5" strokeWidth={2.2} {...stroke} />
            <Path d="M23 21.5 Q25.5 16.5 28 21.5" strokeWidth={2.2} {...stroke} />
            <Path d="M15.5 24.5 Q20 30.5 24.5 24.5 Z" fill={light} />
          </G>
        ) : (
          <G>
            <Rect x={12} y={17} width={5} height={5.5} rx={2} fill={light} />
            <Rect x={23} y={17} width={5} height={5.5} rx={2} fill={light} />
            <Path d="M16 25.5 Q20 28.5 24 25.5" strokeWidth={2} {...stroke} />
          </G>
        )}
      </Svg>
      {sleeping ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            right: -size * 0.12,
            top: -size * 0.04,
            opacity: reduceMotion ? 1 : z.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }),
            transform: reduceMotion
              ? []
              : [
                  { translateY: z.interpolate({ inputRange: [0, 1], outputRange: [size * 0.12, -size * 0.12] }) },
                  { scale: z.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.1] }) },
                ],
          }}
        >
          <ZGlyph size={size * 0.38} color={SNORE} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Three dots bouncing: "Robi is writing…". */
function TypingDots() {
  const t = useTheme();
  const [dots] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  useEffect(() => {
    const a = Animated.loop(
      Animated.stagger(
        140,
        dots.map((d) => Animated.sequence([tween(d, 1, 220), tween(d, 0, 220)])),
      ),
    );
    a.start();
    return () => a.stop();
  }, [dots]);
  return (
    <View style={{ flexDirection: "row", gap: 5, paddingVertical: 6 }} accessibilityLabel={tr("ui.robot.typing")}>
      {dots.map((d, i) => (
        <Animated.View
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: t.muted,
            transform: [{ translateY: d.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }],
            opacity: d.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
          }}
        />
      ))}
    </View>
  );
}

/**
 * Text written as if Robi were typing it (fast). Screen readers get the
 * whole sentence at once. Restarts only when the text changes.
 */
function useTypewriter(text: string | null, enabled: boolean) {
  const animate = enabled && !!text;
  const [st, setSt] = useState({ text, shown: 0, done: !animate });
  // New message: start again (adjusting state while rendering, as React recommends).
  if (st.text !== text) setSt({ text, shown: 0, done: !animate });

  // Only timers here; safe when React runs effects twice in development.
  useEffect(() => {
    if (!animate || !text) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const pause = setTimeout(() => {
      // About 90 characters per second, in ~45 steps at most.
      const step = Math.max(2, Math.ceil(text.length / 45));
      timer = setInterval(() => {
        setSt((s) => {
          const shown = Math.min(text.length, s.shown + step);
          if (shown >= text.length && timer) clearInterval(timer);
          return { ...s, shown, done: shown >= text.length };
        });
      }, 22);
    }, 450);
    return () => {
      clearTimeout(pause);
      if (timer) clearInterval(timer);
    };
  }, [text, animate]);

  if (!animate) return { shown: text?.length ?? 0, typing: false, waiting: false };
  return { shown: st.shown, typing: !st.done, waiting: !st.done && st.shown === 0 };
}

/**
 * Robi + a speech bubble: one short, useful message about the current
 * screen, with an optional action. The bubble pops in, Robi "writes" the
 * message (dots, then the text appears) and moves its mouth meanwhile.
 */
export function RobotGuide({
  mood = "happy",
  title,
  children,
  action,
  compact,
}: {
  mood?: RobotMood;
  title?: string;
  children: ReactNode;
  action?: { label: string; onPress: () => void };
  compact?: boolean;
}) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const text = typeof children === "string" ? children : null;
  const { shown, typing, waiting } = useTypewriter(text, !reduceMotion);
  const [pop] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));

  useEffect(() => {
    if (reduceMotion) {
      pop.setValue(1);
      return;
    }
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 7 }).start();
  }, [pop, reduceMotion, title, text]);

  useEffect(() => {
    // Screen readers hear the message even while it is being "typed".
    if (text && mood === "alert") AccessibilityInfo.announceForAccessibility([title, text].filter(Boolean).join(". "));
  }, [text, title, mood]);

  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <Robot size={compact ? 52 : 64} mood={mood} talking={typing && !waiting} />
      <Animated.View
        style={[
          styles.bubble,
          { backgroundColor: t.card, borderColor: t.border, shadowColor: t.shadow },
          {
            opacity: pop,
            transform: [
              { translateX: pop.interpolate({ inputRange: [0, 1], outputRange: [isRTL() ? 10 : -10, 0] }) },
              { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
            ],
          },
        ]}
      >
        {/* Points at Robi: on the left in French, on the right in Arabic. */}
        <View
          style={[
            styles.tail,
            { backgroundColor: t.card, borderColor: t.border, transform: [{ rotate: isRTL() ? "-45deg" : "45deg" }] },
          ]}
        />
        {title ? <Txt variant="bodyStrong">{title}</Txt> : null}
        {text !== null ? (
          // The full text is always laid out (the part not yet "written" is
          // invisible), so the bubble has its final height from the start and
          // nothing below it moves. The typing dots sit on top meanwhile.
          <View>
            <Txt variant={compact ? "caption" : "body"} tone="muted" accessibilityLabel={text}>
              {text.slice(0, shown)}
              <Txt variant={compact ? "caption" : "body"} style={{ color: "transparent" }}>
                {text.slice(shown)}
              </Txt>
            </Txt>
            {waiting ? (
              <View style={{ position: "absolute", start: 0, top: 0 }} pointerEvents="none">
                <TypingDots />
              </View>
            ) : null}
          </View>
        ) : (
          children
        )}
        {action ? (
          <View style={{ marginTop: space.sm }}>
            <Button label={action.label} onPress={action.onPress} variant="secondary" size="md" />
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  bubble: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.md,
    gap: 4,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  tail: {
    position: "absolute",
    start: -6,
    top: 22,
    width: 12,
    height: 12,
    // Rotation is set while rendering (it depends on the language).
    borderStartWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
