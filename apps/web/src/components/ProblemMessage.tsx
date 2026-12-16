import { ApiProblem } from "@plasmolens/api-client";
import { useTranslation } from "react-i18next";

/** RFC 9457 errors from the API, translated by their stable code: what went wrong + what to do. */
export function ProblemMessage({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const code = error instanceof ApiProblem ? error.code : "unknown";
  const detail = error instanceof ApiProblem ? error.detail : "";
  return (
    <div role="alert" className="rounded-card border border-danger/50 bg-elevated p-4 text-subhead">
      <p className="font-semibold text-danger">{t(`errors.${code}.title`, { defaultValue: t("errors.unknown.title") })}</p>
      <p className="mt-1 text-ink-2">{t(`errors.${code}.fix`, { defaultValue: detail || t("errors.unknown.fix") })}</p>
    </div>
  );
}
