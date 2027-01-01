import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Shell } from "@/components/Shell";
import { titleKey } from "@/lib/title";

function Root() {
  const { t } = useTranslation();
  const key = useRouterState({ select: (s) => titleKey(s.location.pathname, (s.location.search as { tool?: string }).tool) });
  useEffect(() => {
    document.title = `${t(key)} · ${t("common.appName")}`;
  }, [key, t]);
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}

function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <h1 className="text-title-1 font-bold">{t("notFound.title")}</h1>
      <p className="mt-2 text-ink-2">{t("notFound.body")}</p>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Root,
  notFoundComponent: NotFound,
});
