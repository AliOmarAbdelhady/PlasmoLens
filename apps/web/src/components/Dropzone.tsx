import { Upload } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";

export const ACCEPT = "image/png,image/jpeg,image/webp";

/** File picker + drop target. Files go to the API untouched (the apps never process images). */
export function Dropzone({ multiple, onFiles, disabled, label, hint }: {
  multiple?: boolean; onFiles: (files: File[]) => void; disabled?: boolean; label: string; hint: string;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (disabled) return;
    const files = [...e.dataTransfer.files];
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
      className={cn("rounded-card border-2 border-dashed bg-elevated p-6 text-center transition-colors sm:p-10",
        over ? "border-accent bg-[color-mix(in_oklab,var(--pl-accent)_6%,var(--pl-elevated))]" : "border-rule")}>
      <Upload className="mx-auto text-accent" size={32} aria-hidden />
      <p className="mt-3 text-title-3 font-semibold">{label}</p>
      <p className="mx-auto mt-1 max-w-[52ch] text-subhead text-ink-2" id={`${id}-hint`}>{hint}</p>
      <input ref={input} id={id} type="file" accept={ACCEPT} multiple={multiple} className="peer sr-only" disabled={disabled}
        aria-describedby={`${id}-hint`}
        onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) onFiles(f); e.target.value = ""; }} />
      <label htmlFor={id} className={cn("press mt-5 inline-flex min-h-11 cursor-pointer items-center rounded-control bg-accent px-5 text-subhead font-semibold text-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent",
        disabled && "pointer-events-none opacity-50")}>
        {multiple ? t("upload.chooseMany") : t("upload.chooseOne")}
      </label>
      <p className="mt-3 text-footnote text-ink-2">{t("upload.formats")}</p>
    </div>
  );
}
