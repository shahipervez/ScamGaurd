import { Stack, useRouter } from "expo-router";
import { Button, Row, Screen, T } from "../components/Ui";
import { useT } from "../lib/i18n";

export default function NotFound() {
  const t = useT();
  const router = useRouter();
  return (
    <Screen>
      <Stack.Screen options={{ title: "ScamGuard" }} />
      <T as="h1">{t("This page is not here")}</T>
      <T>{t("The link may be old or typed wrong.")}</T>
      <Row><Button kind="solid" label={t("Check something")} onPress={() => router.replace("/")} /></Row>
    </Screen>
  );
}
