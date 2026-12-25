/**
 * Platform themes from @plasmolens/tokens (DECISIONS 2026-12-12: iOS follows Apple HIG,
 * Android uses a floating dock and the shared Studio palette). Appearance defaults to the
 * system setting on both platforms until overridden in Settings.
 */
import { android, brand, color, ios } from "@plasmolens/tokens";
import { Platform, useColorScheme, type TextStyle } from "react-native";

export const isIOS = Platform.OS === "ios";

/** 4-pt spacing scale (HIG and M3 both lay out on a 4/8-pt grid). `xxs` is for hairline nudges only. */
export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  x3l: 28,
  x4l: 48,
} as const;

/** Pressed / disabled feedback (iOS dims; Android adds a ripple on top). */
const opacity = { pressed: 0.7, disabled: 0.45 };

/**
 * Largest Dynamic Type multiplier for display-size text (titles ≥ 28 pt). Body text scales fully;
 * a 28 pt word at ×3 no longer fits a phone width and would break mid-word.
 */
export const displayMaxScale = 1.6;

type Scheme = "light" | "dark";

export interface Theme {
  scheme: Scheme;
  c: {
    ground: string; // screen background
    shell: string; // ink header band (verdict area on top of the result)
    onShell: string;
    onShellSecondary: string;
    card: string; // content cards (opaque: glass is never used in content)
    text: string;
    text2: string;
    rule: string;
    accent: string;
    onAccent: string;
    tonal: string; // M3 secondary container / iOS tinted fill for secondary buttons
    onTonal: string;
    para: string;
    paraContainer: string;
    uninf: string;
    uninfContainer: string;
    warn: string;
    warnWash: string;
    danger: string;
    specimen: string;
    onSpecimen: string; // text on the black specimen well
    onSpecimenSecondary: string;
    specimenFrame: string;
    track: string;
    ripple: string; // Android pressed state layer (M3: content colour at 12%)
    scrim: string; // dims an image while it is being analysed
    onScrim: string;
  };
  font: { mono: string };
  weight: { strong: TextStyle["fontWeight"] };
  radius: {
    card: number;
    well: number;
    control: number;
    field: number;
    thumb: number;
    small: number;
    capsule: number;
  };
  space: typeof space;
  opacity: { pressed: number; disabled: number };
  spring: { dampingRatio: number; duration: number };
  minTarget: number;
  hairline: number;
  type: Record<
    | "largeTitle"
    | "title1"
    | "title2"
    | "title3"
    | "headline"
    | "body"
    | "callout"
    | "subhead"
    | "footnote"
    | "caption"
    | "label",
    TextStyle
  >;
}

const pick = (s: {
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
}): TextStyle => ({
  fontSize: s.fontSize,
  lineHeight: s.lineHeight,
  letterSpacing: s.letterSpacing,
  fontWeight: String(s.fontWeight) as TextStyle["fontWeight"],
});

/** iOS: the HIG text styles (SF Pro is the system font, so no fontFamily). */
const iosType: Theme["type"] = {
  largeTitle: { ...pick(ios.typography.largeTitle), fontWeight: "700" },
  title1: { ...pick(ios.typography.title1), fontWeight: "700" },
  title2: { ...pick(ios.typography.title2), fontWeight: "600" },
  title3: { ...pick(ios.typography.title3), fontWeight: "600" },
  headline: pick(ios.typography.headline),
  body: pick(ios.typography.body),
  callout: pick(ios.typography.callout),
  subhead: pick(ios.typography.subheadline),
  footnote: pick(ios.typography.footnote),
  caption: pick(ios.typography.caption1),
  label: pick(ios.typography.headline), // button titles
};

type Brand = Record<keyof (typeof color)["light"], string>;

const specimenText = (b: Brand) => ({
  onSpecimen: b.onSpecimen,
  onSpecimenSecondary: b.onSpecimenSecondary,
  specimenFrame: b.specimenFrame,
});

/** Alpha suffixes on token colours: M3 pressed state layer is 12% (0x1F); the busy scrim is 53% (0x88). */
const overlays = (content: string, scrim: string) => ({
  ripple: `${content}1F`,
  scrim: `${scrim}88`,
  onScrim: color.dark.text, // light text on the dark scrim in both schemes
});

export function makeTheme(scheme: Scheme, os: string = Platform.OS): Theme {
  const b = color[scheme];
  if (os === "ios") {
    return {
      scheme,
      c: {
        ground: b.ground,
        shell: b.shell,
        onShell: b.onShell,
        onShellSecondary: b.onShellSecondary,
        card: b.elevated,
        text: b.text,
        text2: b.textSecondary,
        rule: b.separator,
        accent: b.accent,
        onAccent: b.onAccent,
        tonal: b.tonalFill,
        onTonal: b.onTonalFill,
        para: b.parasitized,
        paraContainer: android.color.extended[scheme].parasitizedContainer,
        uninf: b.uninfected,
        uninfContainer: android.color.extended[scheme].uninfectedContainer,
        warn: b.warning,
        warnWash: b.warningWash,
        danger: b.danger,
        specimen: b.specimen,
        ...specimenText(b),
        track: b.track,
        ...overlays(b.text, android.color[scheme].scrim),
      },
      font: { mono: "Menlo" },
      weight: { strong: "600" },
      radius: {
        card: ios.radius.card,
        well: ios.radius.well,
        control: ios.radius.control,
        field: ios.radius.well,
        thumb: ios.radius.control,
        small: android.shape.small,
        capsule: ios.radius.capsule,
      },
      space,
      opacity,
      // Critically damped default spring (tokens ios.spring.default, WWDC18 "Designing Fluid Interfaces").
      spring: {
        dampingRatio: ios.spring.default.dampingRatio,
        duration: ios.spring.default.response,
      },
      minTarget: ios.minTarget,
      hairline: ios.hairline,
      type: iosType,
    };
  }
  const m = android.color[scheme];
  const x = android.color.extended[scheme];
  return {
    scheme,
    c: {
      ground: b.ground,
      shell: b.shell,
      onShell: b.onShell,
      onShellSecondary: b.onShellSecondary,
      card: b.elevated,
      text: b.text,
      text2: b.textSecondary,
      rule: b.separator,
      accent: b.accent,
      onAccent: b.onAccent,
      tonal: b.tonalFill,
      onTonal: b.onTonalFill,
      para: x.parasitized,
      paraContainer: x.parasitizedContainer,
      uninf: x.uninfected,
      uninfContainer: x.uninfectedContainer,
      warn: x.warning,
      warnWash: x.warningContainer,
      danger: m.error,
      specimen: b.specimen,
      ...specimenText(b),
      track: m.surfaceContainerHighest,
      ...overlays(m.onSurface, m.scrim),
    },
    font: { mono: "monospace" },
    weight: { strong: "600" },
    radius: {
      card: 26,
      well: 18,
      control: 26,
      field: 18,
      thumb: android.shape.small,
      small: android.shape.small,
      capsule: ios.radius.capsule,
    },
    space,
    opacity,
    spring: {
      dampingRatio: ios.spring.default.dampingRatio,
      duration: ios.spring.default.response,
    },
    minTarget: android.minTarget,
    hairline: 1,
    type: iosType,
  };
}

const themes = { light: makeTheme("light"), dark: makeTheme("dark") };

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? themes.dark : themes.light;
}

// Android glass surfaces use native gradients, with opaque base colours for older renderers.
export const glass = {
  hero: "linear-gradient(123deg, #091C39 5%, #103E63 54%, #007D87 100%)",
  cell: "radial-gradient(ellipse at 48% 44%, #8F194B 2%, #DD3254 30%, #FF967E 54%, #FF5567 75%, #B91953 95%)",
  white: "#FFFFFF",
  ice: "#CCF3FF",
  ink: "#10223C",
  glow: "#74F2FF",
  edge: "#FFFFFF35",
  reflection: "#FFFFFF82",
  dockShadow: "0px 5px 17px #06183833",
  shadow: "0px 4px 12px #0719380D",
  dockHeight: 68,
  caption: { fontSize: 11, lineHeight: 14, fontWeight: "600" } as const,
  wash: (dark: boolean) =>
    dark
      ? "linear-gradient(145deg, #10303B 0%, #0B191F 41%, #102B35 100%)"
      : "linear-gradient(145deg, #DBF4F7 0%, #F2F7F7 50%, #DAEEED 100%)",
};

/**
 * Launch intro (src/components/Intro.tsx). Matches the native launch screen
 * (plugins/with-brand-splash.js): the mark is 100 x 120 dp/pt, centred on logo ink.
 */
const b = brand;
export const intro = {
  ground: b.logoInk,
  accent: b.logoGlass,
  word: b.logoLabel,
  // Android ignores "transparent" on nested Text; a zero-alpha colour hides letters but keeps width.
  hidden: `${b.logoInk}00`,
  markWidth: 100,
  markHeight: 120,
  gap: space.xs,
  type: { fontSize: 32, fontWeight: "700", letterSpacing: 0.4 } as const,
  caretWeight: "300" as const,
  // assets/splash/mark.svg with token colours.
  mark: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="116 86 282 340">
<circle cx="278" cy="206" r="120" fill="${b.logoLabel}"/><circle cx="278" cy="206" r="102" fill="${b.logoCell}"/>
<circle cx="290" cy="206" r="46" fill="none" stroke="${b.logoRing}" stroke-width="18"/><circle cx="323" cy="173" r="24" fill="${b.logoRing}"/>
<rect x="116" y="86" width="76" height="340" rx="22" fill="${b.logoGlass}"/>
<path d="M 116 336 H 192 V 404 A 22 22 0 0 1 170 426 H 138 A 22 22 0 0 1 116 404 Z" fill="${b.logoLabel}"/>
<rect x="116" y="330" width="76" height="8" fill="${b.logoInk}"/></svg>`,
};
