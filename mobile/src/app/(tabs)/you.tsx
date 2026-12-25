import Constants from "expo-constants";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { View } from "react-native";
import { Input } from "../../components/Input";
import { Button, Note, Row, RowLink, Screen, T } from "../../components/Ui";
import { api, ApiError } from "../../lib/api";
import { useT } from "../../lib/i18n";
import { SITE } from "../../lib/site";
import { useApp } from "../../lib/store";

export default function You() {
  const t = useT();
  const router = useRouter();
  const { user, saved, signOut } = useApp();
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const open = (path: string) => { WebBrowser.openBrowserAsync(SITE + path).catch(() => {}); };
  return (
    <Screen>
      {user ? <View style={{ gap: 4 }}><T as="h1">{user.username}</T><T tone="muted">{t("Signed in on this phone.")}</T></View>
        : <View style={{ gap: 12 }}><T as="h1">{t("You do not need an account")}</T><T>{t("Checking, stories, alerts and emergency steps work without one. The family guardian needs one, so both of you know who is asking.")}</T><Row><Button label={t("Sign in")} onPress={() => router.push("/sign-in")} /><Button label={t("Create an account")} onPress={() => router.push("/sign-in?create=1")} /></Row></View>}
      <View>
        <RowLink title={t("Family guardian")} note={t("One tap to ask someone you trust")} onPress={() => router.push("/family")} />
        <RowLink title={t("My report")} note={t("Look up a story with its tracking code")} onPress={() => open("/stories/track")} />
        <RowLink title={t("Practise on a fake scammer")} note={t("Short chats and lessons")} onPress={() => open("/learn")} />
        <RowLink title={t("Look up a kind of scam")} onPress={() => open("/library")} />
      </View>
      <View><T as="h2">{t("Saved stories")}</T>{saved.length ? saved.map((s) => <RowLink key={s.id} title={s.title} onPress={() => router.push(`/story/${s.id}`)} />) : <T tone="muted">{t("Stories you save stay on this phone only.")}</T>}</View>
      <View>
        <T as="h2">{t("About ScamGuard")}</T>
        <RowLink title={t("How we review")} onPress={() => open("/pages/moderation")} /><RowLink title={t("Ask for a correction")} onPress={() => open("/dispute")} /><RowLink title={t("Privacy")} onPress={() => open("/pages/privacy")} /><RowLink title={t("Terms")} onPress={() => open("/pages/terms")} />
      </View>
      {user && <Row><Button busy={busy} label={t("Sign out")} onPress={async () => { setBusy(true); await signOut(); setBusy(false); }} /><Button kind="quiet" label={t("Delete my account")} onPress={() => setRemoving(!removing)} /></Row>}
      {user && removing && <Remove />}
      <T as="small" tone="muted">{t("ScamGuard is not the police, a bank or a government service. A report here does not file a case.")}{"\n"}{t("Version {v}", { v: Constants.expoConfig?.version ?? "1.0.0" })}</T>
    </Screen>
  );
}

function Remove() {
  const t = useT();
  const { forget } = useApp();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const go = async () => {
    try { await api.del("/api/v1/auth/account/", { body: { password } }); await forget(); }
    catch (e) { setError(e instanceof ApiError ? e.fields.password ?? e.message : t("That did not go through. Try again.")); }
  };
  return <Note tone="high"><T as="strong">{t("This cannot be undone.")}</T><T>{t("Your name, contact details, comments, family questions and alerts are deleted. Published stories stay, with nothing that points to you.")}</T><Input label={t("Password")} secureTextEntry autoCapitalize="none" value={password} onChangeText={setPassword} error={error} /><Row><Button kind="solid" disabled={!password} label={t("Delete my account for good")} onPress={go} /></Row></Note>;
}
