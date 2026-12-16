import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Shell } from "@/components/Shell";

function Root() {
  const { t } = useTranslation();
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    const key = path === "/" ? "home" : path.startsWith("/result") ? "result" : path.slice(1);
    document.title = `${t(`titles.${key}`, { defaultValue: t("common.appName") })} · ${t("common.appName")}`;
  }, [path, t]);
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
