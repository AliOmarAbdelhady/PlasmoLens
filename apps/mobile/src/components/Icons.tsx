// Official Lucide SVGs, bundled locally. See assets/lucide/LICENSE.
import { I18nManager } from "react-native";
import { SvgXml } from "react-native-svg";
import { artwork } from "./artwork";
type Visual = { size?: number; color: string };
export function Glyph({
  name,
  size = 20,
  color,
}: Visual & { name: keyof typeof artwork }) {
  return (
    <SvgXml
      xml={artwork[name]}
      width={size}
      height={size}
      color={color}
      accessible={false}
    />
  );
}
export const RingSpot = (props: Visual) => (
  <Glyph name="circle-dot" {...props} />
);
export const Disclosure = (props: Visual) => (
  <Glyph
    name={I18nManager.isRTL ? "chevron-left" : "chevron-right"}
    {...props}
  />
);
export const CheckRing = (props: Visual) => (
  <Glyph name="circle-check" {...props} />
);
export const Caution = (props: Visual) => (
  <Glyph name="triangle-exclamation-point" {...props} />
);

export function VerdictIcon({
  decision,
  size,
  color,
}: {
  decision: string;
  size?: number;
  color: string;
}) {
  return decision === "Parasitized" ? (
    <RingSpot size={size} color={color} />
  ) : (
    <CheckRing size={size} color={color} />
  );
}
