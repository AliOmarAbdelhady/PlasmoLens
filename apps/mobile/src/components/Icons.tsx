/**
 * Verdict icons — colour is never the only signal (WCAG 1.4.1): Parasitized = ring with a spot
 * (the brand's ring-form, drawn here), Uninfected = check in a ring, Borderline = triangle.
 * System glyphs come from SF Symbols (iOS) or Material Symbols (Android) via expo-symbols.
 */
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { View, I18nManager } from "react-native";

export function RingSpot({ size = 20, color }: { size?: number; color: string }) {
  const ring = Math.max(1.5, size / 10);
  const dot = size * 0.32;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: ring, borderColor: color }}>
      <View style={{ position: "absolute", width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color,
        top: size * 0.16, end: size * 0.16 }} />
    </View>
  );
}

type Sym = SymbolViewProps["name"];
export function Glyph({ ios, android, size = 20, color }: { ios: string; android: string; size?: number; color: string }) {
  return <SymbolView name={{ ios, android } as Sym} size={size} tintColor={color} />;
}

/**
 * "Go deeper" disclosure chevron. It must point toward the reading end: right in English, left in
 * Arabic. The process language stays the device's (usually LTR) when RTL is forced, so SF Symbols
 * cannot auto-mirror it; we choose the direction from I18nManager instead.
 */
export const Disclosure = ({ size = 14, color }: { size?: number; color: string }) => I18nManager.isRTL
  ? <Glyph ios="chevron.backward" android="chevron_left" size={size} color={color} />
  : <Glyph ios="chevron.forward" android="chevron_right" size={size} color={color} />;

export const CheckRing = ({ size = 20, color }: { size?: number; color: string }) =>
  <Glyph ios="checkmark.circle" android="check_circle" size={size} color={color} />;

export const Caution = ({ size = 20, color }: { size?: number; color: string }) =>
  <Glyph ios="exclamationmark.triangle.fill" android="warning" size={size} color={color} />;

export function VerdictIcon({ decision, size, color }: { decision: string; size?: number; color: string }) {
  return decision === "Parasitized" ? <RingSpot size={size} color={color} /> : <CheckRing size={size} color={color} />;
}
