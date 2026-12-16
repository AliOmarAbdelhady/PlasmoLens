// https://reactnative.dev/docs/linking and https://docs.expo.dev/linking/into-other-apps/
// Open the printable site in the system browser. Use the same public origin as the QR service.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Image, Linking, Share } from "react-native";
import { SITE_URL } from "@/lib/api";
import { space, useTheme } from "@/lib/theme";
import { Button, Card, Row, SectionTitle, Txt } from "./ui";

export function Booth() {
  const { t } = useTranslation();
  const th = useTheme();
  const [number, select] = useState(1);
  const [poster, showPoster] = useState(false);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const site = useQuery({
    queryKey: ["booth-origin"],
    queryFn: async () => {
      const response = await fetch(SITE_URL + "/api/v1/booth/site");
      if (!response.ok) throw new Error("QR unavailable");
      return (await response.json() as { origin: string }).origin;
    },
  });
  const n = poster ? 1 : number;
  const link = site.data + "/booth?sample=" + n;
  const unable = () => Alert.alert(t("learn.failed"));
  function change(value: number, mode = false) {
    select(value);
    showPoster(mode);
    fail(false);
  }
  return <>
    <Button kind="secondary" title={t(poster ? "booth.title" : "booth.poster")} onPress={() => change(number,!poster)} />
    <Card style={{gap:space.md}}>
      <SectionTitle>{t(poster ? "booth.poster" : "booth.sample",{ n })}</SectionTitle>
      {!poster && <Row style={{justifyContent:"space-between",flexWrap:"wrap"}}>
        <Button kind="plain" title={t("lab.prev")} disabled={n===1} onPress={()=>change(n-1)} />
        <Txt mono>{n} / 20</Txt>
        <Button kind="plain" title={t("lab.next")} disabled={n===20} onPress={()=>change(n+1)} />
      </Row>}
      {site.isError || failed ? <>
        <Txt accessibilityRole="alert" color={th.c.warn}>{t("booth.unavailable")}</Txt>
        <Button title={t("live.retry")} onPress={()=>{fail(false);retry(attempt+1);void site.refetch();}} />
      </> : site.data ? <>
        <Image key={n+"-"+attempt} source={{uri:SITE_URL+"/api/v1/booth/"+n+"/qr.png"}}
          accessibilityLabel={t("booth.scan")} onError={()=>fail(true)} resizeMode="contain"
          style={{alignSelf:"center",width:"100%",maxWidth:230,aspectRatio:1}} />
        <Txt selectable v="footnote">{link}</Txt>
        {/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(site.data) &&
          <Txt v="footnote" color={th.c.warn}>{t("booth.local")}</Txt>}
        <Button title={t("learn.share")} onPress={()=>void Share.share({message:link}).catch(unable)} />
      </> : <Txt>{t("common.loading")}</Txt>}
    </Card>
    <Button kind="secondary" title={t(poster ? "booth.printPoster" : "booth.print")}
      onPress={()=>void Linking.openURL(SITE_URL+"/booth"+(poster?"#poster":"")).catch(unable)} />
  </>;
}
