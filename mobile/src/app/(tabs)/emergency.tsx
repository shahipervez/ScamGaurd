import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { Calls, InMyLanguage } from "../../components/Help";
import { RowLink, Screen, T } from "../../components/Ui";
import { useLocale, useT } from "../../lib/i18n";
import { useEmergency } from "../../lib/store";
import { useColours } from "../../lib/theme";

export default function EmergencyTab() {
  return <Screen><InMyLanguage><Ask /></InMyLanguage></Screen>;
}

function Ask() {
  const d = useEmergency();
  const t = useT();
  const c = useColours();
  const bn = useLocale() === "bn";
  const router = useRouter();
  const pick = (slugs: string[]) => d.choices.filter((x) => slugs.includes(x.slug));
  return (
    <>
      <View style={{ gap: 6 }}><T as="h1">{t("How did they get your money?")}</T><T as="lede" tone="muted">{t("Choose one. We show you what to do first.")}</T></View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {pick(["bkash", "nagad", "rocket", "bank", "card", "cash", "crypto"]).map((x) => (
          <Pressable key={x.slug} accessibilityRole="button" onPress={() => router.push(`/steps/${x.slug}`)} style={({ pressed }) => ({ flexBasis: "46%", flexGrow: 1, minHeight: 58, justifyContent: "center", paddingHorizontal: 14, backgroundColor: pressed ? c.wash : c.sheet, borderWidth: 1.5, borderColor: c.ink, borderRadius: 3 })}><T as="strong">{bn ? x.label_bn : x.label}</T></Pressable>
        ))}
      </View>
      <View><T as="h2">{t("Or something else happened")}</T>{pick(["code", "app", "threat"]).map((x) => <RowLink key={x.slug} title={bn ? x.label_bn : x.label} onPress={() => router.push(`/steps/${x.slug}`)} />)}</View>
      <View style={{ gap: 12 }}><T as="h2">{t("Are you in danger now?")}</T><Calls contacts={d.contacts.filter((x) => x.group === "danger")} /></View>
      <T as="small" tone="muted">{t("These steps and numbers are kept on your phone. They open without internet.")}</T>
    </>
  );
}
