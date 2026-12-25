import { useFocusEffect, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { RefreshControl, View } from "react-native";
import { Button, Failed, Note, Row, Screen, T, Waiting } from "../../components/Ui";
import { api } from "../../lib/api";
import { useFormat, useT } from "../../lib/i18n";
import { type Following, following, pushState } from "../../lib/push";
import { SITE } from "../../lib/site";
import { keep, readKept, useLoad } from "../../lib/store";
import { useColours } from "../../lib/theme";

export default function Alerts() {
  const t = useT();
  const f = useFormat();
  const c = useColours();
  const router = useRouter();
  const [mine, setMine] = useState<Following | null>(null);
  useFocusEffect(useCallback(() => { following().then(setMine); }, []));
  const got = useLoad(async () => {
    try { const d = await api.get("/api/v1/alerts/"); keep("alerts-list", d); return { ...d, old: false }; }
    catch (e) { const d = await readKept<Awaited<ReturnType<typeof api.get<"/api/v1/alerts/">>> | null>("alerts-list", null); if (d) return { ...d, old: true }; throw e; }
  }, []);
  const push = pushState();
  return (
    <Screen refreshControl={<RefreshControl refreshing={got.busy && Boolean(got.data)} onRefresh={got.again} tintColor={c.ink} />}>
      {mine?.alerts ? <Note><T as="strong">{t("Alerts are on for this phone.")}</T><Row><Button label={t("Change or stop them")} onPress={() => router.push("/follow")} /></Row></Note>
        : push === "ready" ? <View style={{ gap: 10 }}><T as="lede">{t("Know about a new scam before it reaches you.")}</T><Button kind="solid" label={t("Choose my alerts")} onPress={() => router.push("/follow")} /></View>
        : <Note tone="careful"><T as="strong">{push === "no-device" ? t("Phone alerts work only on a real phone.") : t("Phone alerts are not connected in this version of the app.")}</T><T>{t("You can still read every alert here, or follow by email on the site.")}</T><Row><Button label={t("Open the site")} onPress={() => { WebBrowser.openBrowserAsync(`${SITE}/alerts`).catch(() => {}); }} /></Row></Note>}
      <T as="h2" style={{ marginTop: 6 }}>{t("Latest alerts")}</T>
      {got.data?.old && <T as="small" tone="careful">{t("No internet. These are the alerts from last time.")}</T>}
      {!got.data ? (got.busy ? <Waiting /> : <Failed again={got.again} />) : got.data.alerts.length === 0 ? <T>{t("No alerts yet. When our team confirms something, it appears here.")}</T>
        : got.data.alerts.map((a) => (
          <View key={a.id} style={{ borderTopWidth: a.urgent ? 4 : 1, borderColor: a.urgent ? c.thread : c.line, paddingTop: 12, gap: 5 }}>
            {a.urgent && <T as="label" tone="thread">{t("Urgent")}</T>}
            <T as="h3">{a.title}</T><T>{a.body}</T>
            <T as="small" tone="muted">{[a.sent_at ? f.date(a.sent_at) : "", a.district?.name ?? t("Whole country"), a.scam_type?.name].filter(Boolean).join("  ·  ")}</T>
          </View>))}
    </Screen>
  );
}
