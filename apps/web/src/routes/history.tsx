import { createFileRoute, Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Caution, VerdictIcon } from "@/components/Icons";
import { PageHeader } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { pct, when } from "@plasmolens/domain";
import { history } from "@/lib/history";
import { useHistory } from "@/lib/useHistory";

function History() {
  const { t, i18n } = useTranslation();
  const list = useHistory();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <PageHeader title={t("history.title")} sub={t("history.sub")} />
      <div className="mx-auto -mt-6 max-w-3xl space-y-4 px-4 sm:px-6">
        {!list.length ? (
          <div className="rounded-card bg-elevated p-6">
            <p className="text-body font-semibold">{t("history.emptyTitle")}</p>
            <p className="mt-1 text-subhead text-ink-2">{t("history.emptyBody")}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild><Link to="/analyse">{t("history.analyse")}</Link></Button>
              <Button asChild variant="secondary"><Link to="/demo">{t("history.demo")}</Link></Button>
            </div>
          </div>
        ) : (
          <>
            <ul className="divide-y-[0.5px] divide-rule overflow-hidden rounded-card bg-elevated">
              {list.map((e) => (
                <li key={e.id} className="flex items-center gap-3 p-3 ps-3">
                  <Link to="/result/$id" params={{ id: e.id }} className="press flex min-w-0 flex-1 items-center gap-3 rounded-control">
                    <span className="specimen grid size-14 shrink-0 place-items-center overflow-hidden rounded-thumb">
                      <img src={e.image} alt="" className="max-h-full max-w-full" />
                    </span>
                    <span className="min-w-0">
                      <span className={cn("flex items-center gap-1.5 text-body font-semibold",
                        e.result.decision === "Parasitized" ? "text-para" : "text-uninf")}>
                        <VerdictIcon decision={e.result.decision} size={18} />{t(`decision.${e.result.decision}`)}
                        <span className="text-subhead font-normal text-ink-2">{pct(e.result.probability_parasitized, i18n.language)}</span>
                        {(e.result.borderline || !e.result.reliable) && <Caution size={16} className="text-warn" aria-label={t("history.flagged")} />}
                      </span>
                      <bdi lang="en" className="block truncate text-footnote text-ink-2">{e.filename}</bdi>
                      <span className="block text-caption text-ink-2">{when(e.createdAt, i18n.language)}</span>
                    </span>
                  </Link>
                  <button type="button" onClick={() => history.remove(e.id)} aria-label={t("history.remove", { name: e.filename })}
                    className="press grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-ink/5 hover:text-danger">
                    <Trash2 size={18} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="danger" onClick={() => setConfirm(true)}>{t("history.clear")}</Button>
          </>
        )}
        <Dialog open={confirm} onOpenChange={setConfirm} title={t("history.clearTitle")} description={t("history.clearBody", { count: list.length })}>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirm(false)}>{t("common.cancel")}</Button>
            <Button variant="danger" onClick={() => { history.clear(); setConfirm(false); }}>{t("history.clearConfirm")}</Button>
          </div>
        </Dialog>
      </div>
    </>
  );
}

export const Route = createFileRoute("/history")({ component: History });
