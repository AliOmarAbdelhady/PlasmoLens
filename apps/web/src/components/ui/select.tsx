// https://www.radix-ui.com/primitives/docs/components/select
// https://ui.shadcn.com/docs/components/radix/select
import { Select as S } from "radix-ui";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";

type Props<T extends string | number> = {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (next: T) => void;
  format?: (value: T) => string;
  inline?: boolean;
  hideLabel?: boolean;
};
export function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
  format = String,
  inline,
  hideLabel,
}: Props<T>) {
  const { i18n } = useTranslation();
  return (
    <div
      className={
        inline
          ? "flex min-w-0 flex-wrap items-center justify-between gap-3"
          : "grid min-w-0 gap-2"
      }
    >
      {!hideLabel && (
        <span className="text-subhead font-semibold">{label}</span>
      )}
      <S.Root
        dir={i18n.dir()}
        value={String(value)}
        onValueChange={(key) => {
          const next = options.find((v) => String(v) === key);
          if (next !== undefined) onChange(next);
        }}
      >
        <S.Trigger
          aria-label={label}
          className="group flex min-h-11 min-w-32 max-w-full items-center justify-between gap-3 rounded-control border border-rule bg-ground/70 px-3 text-start text-subhead font-semibold text-ink transition-colors hover:border-accent/60 focus-visible:ring-2 focus-visible:ring-accent data-[state=open]:border-accent"
        >
          <span className="min-w-0 truncate">
            <S.Value />
          </span>
          <S.Icon asChild>
            <ChevronDown
              aria-hidden
              size={17}
              className="shrink-0 text-accent motion-safe:transition-transform group-data-[state=open]:rotate-180"
            />
          </S.Icon>
        </S.Trigger>
        <S.Portal>
          <S.Content
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            align="start"
            className="select-menu z-[100] overflow-hidden rounded-well border border-rule bg-elevated/95 text-ink shadow-dialog backdrop-blur-xl"
          >
            <S.ScrollUpButton className="grid h-7 place-items-center text-accent">
              <ChevronUp size={16} />
            </S.ScrollUpButton>
            <S.Viewport className="p-1">
              {options.map((v) => (
                <S.Item
                  key={v}
                  value={String(v)}
                  textValue={format(v)}
                  className="flex min-h-11 cursor-pointer select-none items-center justify-between gap-4 rounded-control px-3 py-2 text-subhead outline-none data-[state=checked]:bg-accent/10 data-[state=checked]:font-semibold data-[state=checked]:text-accent data-[highlighted]:bg-accent/15 data-[highlighted]:ring-1 data-[highlighted]:ring-inset data-[highlighted]:ring-accent/40"
                >
                  <S.ItemText>{format(v)}</S.ItemText>
                  <span className="size-4 shrink-0">
                    <S.ItemIndicator>
                      <Check size={16} aria-hidden />
                    </S.ItemIndicator>
                  </span>
                </S.Item>
              ))}
            </S.Viewport>
            <S.ScrollDownButton className="grid h-7 place-items-center text-accent">
              <ChevronDown size={16} />
            </S.ScrollDownButton>
          </S.Content>
        </S.Portal>
      </S.Root>
    </div>
  );
}
