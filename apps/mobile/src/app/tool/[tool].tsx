import { Booth } from "@/components/Booth";
import { Live } from "@/components/Live";
import { Replay, Competition } from "@/components/Replay";
import { Optics } from "@/components/Optics";
import { useMutation } from "@tanstack/react-query";
import { trainingExample } from "@/lib/sample";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Compare } from "@/components/Compare";
import { Inspect } from "@/components/Inspect";
import { Learn } from "@/components/Learn";
import { Discovery, Passport, Queue } from "@/components/Review";
import { CellRow, icons } from "@/components/Studio";
import { Button, Card, Disclaimer, Screen, SectionTitle, Txt } from "@/components/ui";
import { history, useHistory } from "@/lib/history";
import { useTheme } from "@/lib/theme";

export default function ToolScreen() {
  const { tool, id } = useLocalSearchParams<{ tool: string; id?: string }>();
  const { t } = useTranslation();
  const th = useTheme();
  const rows = useHistory();
  const [chosen, choose] = useState(id);
  const [limit, more] = useState(5);
  const row = rows.find((r) => r.id === chosen);
  const demo = useMutation({ mutationFn: trainingExample });
  const stored = useMemo(() => row && history.get(row.id), [row]);
  const entry = stored ?? demo.data;
  const valid = Object.prototype.hasOwnProperty.call(icons, tool);
  function content() {
    if (!valid) return <Button title={t("lab.open")} onPress={() => router.replace("/model")} />;
    if(tool==="competition")return <Competition/>;
    if (tool === "discovery") return <Discovery />;
    if (tool === "queue") return <Queue />;
    if(tool==="booth")return <Booth/>;
    if(tool==="live")return <Live/>;
    if (["challenge", "academy"].includes(tool)) return <Learn tool={tool} />;
    if (!entry)
      return (
        <>
          <SectionTitle>{t("lab.pick")}</SectionTitle>
          {rows.length > 0 ? (
            <Card>
              {rows.slice(0, limit).map((item) => (
                <CellRow key={item.id} row={item} onPress={() => choose(item.id)} />
              ))}
              {limit < rows.length && (
                <Button kind="plain" title={t("lab.next")} onPress={() => more(limit + 5)} />
              )}
            </Card>
          ) : (
            <Txt color={th.c.text2}>{t("lab.try")}</Txt>
          )}
          {chosen && <Txt color={th.c.warn}>{t("mobile.missingBody")}</Txt>}
          <Button
            title={t("lab.sample")}
            onPress={() => demo.mutate()}
            busy={demo.isPending}
            disabled={demo.isPending}
          />
          {demo.isError && <Txt color={th.c.warn}>{t("mobile.demoUnavailable")}</Txt>}
          <Button
            kind="secondary"
            title={t("result.analyseAnother")}
            onPress={() => router.navigate("/analyse")}
          />
        </>
      );
    return (
      <>
        <Card>
          <Txt v="caption" color={th.c.accent}>
            {t("lab.switch")}
          </Txt>
          <CellRow
            row={
              row ?? {
                ...entry,
                decision: entry.result.decision,
                probability: entry.result.probability_parasitized,
                flagged: !entry.result.reliable,
              }
            }
            onPress={() => {
              demo.reset();
              choose(undefined);
            }}
          />
        </Card>
        {tool==="microscope"||tool==="heatmap"?<Optics key={entry.id} entry={entry} tool={tool}/>:
        tool==="replay"?<Replay key={entry.id} entry={entry}/>:
        tool === "passport" ? (
          <Passport entry={entry} />
        ) : tool === "compare" || tool === "opinion" ? (
          <Compare key={entry.id} tool={tool} entry={entry} />
        ) : (
          (tool === "stress" || tool === "trees" || tool === "evidence" || tool === "audit") && (
            <Inspect key={entry.id} tool={tool} entry={entry} />
          )
        )}
      </>
    );
  }
  return (
    <>
      <Stack.Screen
        options={{ title: t(valid ? "lab." + tool : "lab.studio"), headerBackButtonDisplayMode: "minimal" }}
      />
      <Screen key={entry?.id} keyboardShouldPersistTaps="handled">
        {content()}
        <Disclaimer />
      </Screen>
    </>
  );
}
