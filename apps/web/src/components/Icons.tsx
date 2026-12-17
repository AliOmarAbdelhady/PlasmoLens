import { CircleCheck, CircleDot, TriangleAlert } from "lucide-react";
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

export const RingSpot = ({size=24,...props}:P) => <CircleDot size={size} aria-hidden {...props}/>;
export const CheckRing = ({size=24,...props}:P) => <CircleCheck size={size} aria-hidden {...props}/>;
export const Caution = ({size=24,...props}:P) => <TriangleAlert size={size} aria-hidden={props["aria-label"] ? undefined : true} {...props}/>;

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
