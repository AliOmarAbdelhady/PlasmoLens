// Launch intro. The native launch screen (plugins/with-brand-splash.js) shows the mark, 100 x 120,
// centred on navy. This overlay's first frame is the same picture, so the hand-over is invisible.
// Then, in about one second: the mark rises, "PlasmoLens" types out, the overlay fades away.
// https://docs.swmansion.com/react-native-reanimated/docs/animations/withTiming/
// https://docs.swmansion.com/react-native-reanimated/docs/animations/withDelay/
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { SvgXml } from "react-native-svg";
import { intro } from "@/lib/theme";

const NAME = "PlasmoLens";
const SPLIT = 6; // "Plasmo" in white, "Lens" in the logo glass colour (brand wordmark)

/** Timeline in ms — kept short on purpose. */
export const INTRO = { rise: 260, riseDelay: 60, typeStart: 220, perChar: 28, hold: 140, fade: 240, lift: 34, settle: 120 } as const;
const typed = INTRO.typeStart + NAME.length * INTRO.perChar;

export function Intro({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion();
  const [count, setCount] = useState(reduced ? NAME.length : 0);
  const y = useSharedValue(0);
  const scale = useSharedValue(1);
  const fade = useSharedValue(1);
  const words = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    const out = Easing.out(Easing.cubic);
    const timers: ReturnType<typeof setTimeout>[] = [];
    const start = () => {
      if (!reduced) {
        y.value = withDelay(INTRO.riseDelay, withTiming(-INTRO.lift, { duration: INTRO.rise, easing: out }));
        scale.value = withDelay(INTRO.riseDelay, withTiming(0.86, { duration: INTRO.rise, easing: out }));
        words.value = withDelay(INTRO.typeStart - 40, withTiming(1, { duration: 120 }));
        for (let i = 0; i < NAME.length; i++)
          timers.push(setTimeout(() => setCount(i + 1), INTRO.typeStart + (i + 1) * INTRO.perChar));
      }
      const end = reduced ? 350 : typed + INTRO.hold;
      fade.value = withDelay(end, withTiming(0, { duration: INTRO.fade, easing: Easing.in(Easing.quad) }, (done) => {
        if (done) runOnJS(onDone)();
      }));
    };
    // The app mounts behind this overlay in the same moment. Start once those first frames are on
    // screen, so the motion is not squeezed into a busy frame (the logo simply holds until then).
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => timers.push(setTimeout(start, INTRO.settle)));
    });
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [reduced, onDone, y, scale, fade, words]);

  const shell = useAnimatedStyle(() => ({ opacity: fade.value }));
  const mark = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { scale: scale.value }] }));
  const text = useAnimatedStyle(() => ({ opacity: words.value, transform: [{ translateY: y.value }] }));
  const caret = count < NAME.length;

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.shell, shell]} accessible={false}>
      <Animated.View style={[styles.mark, mark]}>
        <SvgXml xml={intro.mark} width={intro.markWidth} height={intro.markHeight} />
      </Animated.View>
      <Animated.View style={[styles.wordRow, text]}>
        <Text style={styles.word} allowFontScaling={false} accessibilityLabel={NAME}>
          {NAME.slice(0, Math.min(count, SPLIT))}
          <Text style={{ color: intro.accent }}>{count > SPLIT ? NAME.slice(SPLIT, count) : ""}</Text>
          {/* Caret, then the invisible remainder: the word stays centred while it types. */}
          <Text style={{ color: caret ? intro.accent : intro.hidden, fontWeight: intro.caretWeight }}>|</Text>
          <Text style={{ color: intro.hidden }}>{NAME.slice(count)}</Text>
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shell: { backgroundColor: intro.ground, alignItems: "center", justifyContent: "center", zIndex: 1000, elevation: 1000 },
  // Exactly centred like the native launch screen; the word sits below without moving the mark.
  mark: { width: intro.markWidth, height: intro.markHeight },
  wordRow: { position: "absolute", top: "50%", marginTop: intro.markHeight / 2 + intro.gap, flexDirection: "row", direction: "ltr" },
  word: { ...intro.type, color: intro.word, writingDirection: "ltr" },
});
