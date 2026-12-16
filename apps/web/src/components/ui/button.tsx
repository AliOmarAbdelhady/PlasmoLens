import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

// shadcn/ui-style button on the brand tokens. 44 px minimum target (tokens ios.minTarget).
const button = cva(
  "press inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 text-subhead font-semibold leading-5 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-on-accent hover:bg-[color-mix(in_oklab,var(--pl-accent)_88%,var(--pl-text))]",
        secondary: "bg-elevated text-ink ring-1 ring-rule hover:bg-[color-mix(in_oklab,var(--pl-elevated)_92%,var(--pl-text))]",
        ghost: "text-accent hover:bg-[color-mix(in_oklab,var(--pl-accent)_10%,transparent)]",
        onShell: "bg-on-shell text-shell hover:bg-[color-mix(in_oklab,var(--pl-on-shell)_90%,var(--pl-shell))]",
        onShellQuiet: "text-on-shell ring-1 ring-[color-mix(in_oklab,var(--pl-on-shell)_40%,transparent)] hover:bg-[color-mix(in_oklab,var(--pl-on-shell)_10%,transparent)]",
        danger: "text-danger ring-1 ring-[color-mix(in_oklab,var(--pl-danger)_45%,transparent)] hover:bg-[color-mix(in_oklab,var(--pl-danger)_8%,transparent)]",
      },
      size: { md: "", sm: "min-h-9 px-3 text-footnote", lg: "min-h-12 px-5 text-body" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends ComponentProps<"button">, VariantProps<typeof button> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(button({ variant, size }), className)} {...props} />;
}
