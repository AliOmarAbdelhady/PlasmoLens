import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";

// shadcn/ui-style dialog. The sheet itself is glass-free: it holds cell images (content layer).
export function Dialog({ open, onOpenChange, title, description, children, className, onCloseAutoFocus }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: ReactNode; description?: ReactNode;
  children: ReactNode; className?: string; onCloseAutoFocus?: (e: Event) => void;
}) {
  const { t } = useTranslation();
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-scrim data-[state=open]:animate-[fade-in_200ms_ease-out]" />
        <D.Content onCloseAutoFocus={onCloseAutoFocus} className={cn("fixed start-1/2 top-1/2 z-50 max-h-[92dvh] w-[min(720px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-card bg-elevated p-5 text-ink shadow-dialog outline-none rtl:translate-x-1/2 data-[state=open]:animate-[sheet-in_260ms_var(--pl-ease-interface)]", className)}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <D.Title className="text-title-3 font-semibold">{title}</D.Title>
              {description ? <D.Description className="mt-1 text-subhead text-ink-2">{description}</D.Description>
                : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close className="press -me-2 -mt-2 grid size-11 place-items-center rounded-full text-ink-2 hover:bg-ink/5" aria-label={t("common.close")}>
              <X size={20} aria-hidden />
            </D.Close>
          </div>
          <div className="mt-4">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
