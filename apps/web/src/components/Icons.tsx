import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size: number) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

/** Ring with a chromatin dot: Parasitized (always shown with the word, never colour alone). */
export function RingSpot({ size = 24, ...p }: P) {
  return (
    <svg {...base(size)} {...p}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="15.6" cy="8.6" r="2.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Ring with a check: Uninfected. */
export function CheckRing({ size = 24, ...p }: P) {
  return (
    <svg {...base(size)} {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.4l2.7 2.6L16.2 9.4" />
    </svg>
  );
}

/** Triangle: borderline / quality warning. */
export function Caution({ size = 24, ...p }: P) {
  const labelled = p["aria-label"] ? { role: "img", "aria-hidden": undefined } : {};
  return (
    <svg {...base(size)} {...labelled} {...p}>
      <path d="M12 3.8L21.2 19.6H2.8Z" />
      <path d="M12 10v4.4" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function VerdictIcon({ decision, size = 24, ...p }: P & { decision: string }) {
  return decision === "Parasitized" ? <RingSpot size={size} {...p} /> : <CheckRing size={size} {...p} />;
}

/** The slide-P mark (docs/design/logo/r3-winner.svg). */
export function LogoMark({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true} aria-label={title}>
      <rect width="512" height="512" rx="115" fill="#13344A" />
      <circle cx="278" cy="206" r="120" fill="#FFFFFF" />
      <circle cx="278" cy="206" r="102" fill="#D9A0AA" />
      <circle cx="290" cy="206" r="46" fill="none" stroke="#56167A" strokeWidth="18" />
      <circle cx="323" cy="173" r="24" fill="#56167A" />
      <rect x="116" y="86" width="76" height="340" rx="22" fill="#42CBD2" />
      <path d="M 116 336 H 192 V 404 A 22 22 0 0 1 170 426 H 138 A 22 22 0 0 1 116 404 Z" fill="#FFFFFF" />
      <rect x="116" y="330" width="76" height="8" fill="#13344A" />
    </svg>
  );
}
