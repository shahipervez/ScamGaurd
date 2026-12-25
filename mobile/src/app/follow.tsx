import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Button, Failed, Note, Row, Screen, T, Waiting } from "../components/Ui";
import { api } from "../lib/api";
import { useT } from "../lib/i18n";
import { followHere, following, stopHere } from "../lib/push";
import { useLoad } from "../lib/store";
import { TOUCH, useColours } from "../lib/theme";

export default function Follow() {
  const t = useT();
  const router = useRouter();
  const [types, setTypes] = useState<string[]>([]);
  const [places, setPlaces] = useState<string[]>([]);
  const [on, setOn] = useState(false);
  const [state, setState] = useState<"" | "busy" | "denied" | "failed">("");
  const lists = useLoad(() => Promise.all([api.get("/api/v1/scam-types/"), api.get("/api/v1/districts/")]), []);
  useEffect(() => { following().then((x) => { if (x) { setTypes(x.scam_types); setPlaces(x.districts); setOn(x.alerts); } }); }, []);
  if (!lists.data) return <Screen>{lists.busy ? <Waiting /> : <Failed again={lists.again} />}</Screen>;
  const [kinds, districts] = lists.data;
  const run = async (what: () => Promise<unknown>) => { setState("busy"); try { await what(); router.back(); } catch (e) { setState((e as Error).message === "denied" ? "denied" : "failed"); } };
  return (
    <Screen>
      <T as="h1">{t("Which alerts do you want?")}</T>
      <T>{types.length + places.length ? t("You get an alert when any one of these fits, and every urgent alert for the whole country.") : t("Nothing chosen: you get every alert.")}</T>
      <Pick title={t("Your district")} all={districts} chosen={places} change={setPlaces} />
      <Pick title={t("Kinds of scam")} all={kinds} chosen={types} change={setTypes} />
      {state === "denied" && <Note tone="careful"><T accessibilityRole="alert">{t("Your phone is blocking notifications from ScamGuard.")}</T><Row><Button label={t("Open phone settings")} onPress={() => { Linking.openSettings(); }} /></Row></Note>}
      {state === "failed" && <T tone="high" accessibilityRole="alert">{t("That did not go through. Try again.")}</T>}
      <Button kind="solid" busy={state === "busy"} disabled={state === "busy"} label={on ? t("Save my choices") : t("Turn on alerts")} onPress={() => run(() => followHere({ scam_types: types, districts: places }))} />
      {on && <Button label={t("Stop all alerts on this phone")} disabled={state === "busy"} onPress={() => run(stopHere)} />}
      <T as="small" tone="muted">{t("We keep only your phone's push address and these choices. No name, no location.")}</T>
    </Screen>
  );
}

function Pick({ title, all, chosen, change }: { title: string; all: { slug: string; name: string }[]; chosen: string[]; change: (v: string[]) => void }) {
  const c = useColours();
  const t = useT();
  const [open, setOpen] = useState(false);
  const names = all.filter((x) => chosen.includes(x.slug)).map((x) => x.name).join(", ");
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 58, borderBottomWidth: 1.5, borderColor: c.ink, paddingVertical: 9 }}><T as="strong">{title}</T><T tone="muted">{names || t("All")}</T></Pressable>
      {open && <View style={{ maxHeight: undefined }}>{all.map((x) => {
        const on = chosen.includes(x.slug);
        return (
          <Pressable key={x.slug} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => change(on ? chosen.filter((y) => y !== x.slug) : [...chosen, x.slug])} style={{ minHeight: TOUCH, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderColor: c.line }}>
            <View style={{ width: 22, height: 22, borderWidth: 2, borderColor: c.ink, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on && <T as="label" tone="sheet" style={{ fontSize: 15, lineHeight: 18 }}>✓</T>}</View><T style={{ flex: 1 }}>{x.name}</T>
          </Pressable>
        );
      })}</View>}
    </View>
  );
}
