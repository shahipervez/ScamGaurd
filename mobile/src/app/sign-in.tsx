import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Input } from "../components/Input";
import { Button, Screen, T } from "../components/Ui";
import { ApiError } from "../lib/api";
import { useT } from "../lib/i18n";
import { useApp } from "../lib/store";

export default function SignIn() {
  const t = useT();
  const router = useRouter();
  const { signIn } = useApp();
  const [create, setCreate] = useState(useLocalSearchParams<{ create?: string }>().create === "1");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErrors({});
    try { await signIn(name.trim(), password, create); router.back(); }
    catch (e) {
      const x = e as ApiError;
      setErrors(e instanceof ApiError ? (x.status === 429 ? { detail: t("Too many tries. Wait a few minutes.") } : Object.keys(x.fields).length ? x.fields : { detail: x.message }) : { detail: t("We could not reach ScamGuard. Look at your connection.") });
    } finally { setBusy(false); }
  };
  return (
    <Screen>
      <T as="h1">{create ? t("Create an account") : t("Sign in")}</T>
      <T>{t("You can check, read and use the emergency steps without an account. You need one only for the family guardian.")}</T>
      <Input label={t("Username")} hint={create ? t("Use a made-up name. Others can see it.") : undefined} value={name} onChangeText={setName} error={errors.username} autoCapitalize="none" autoCorrect={false} autoComplete="username" />
      <Input label={t("Password")} hint={create ? t("At least 10 characters.") : undefined} value={password} onChangeText={setPassword} error={errors.password} secureTextEntry autoCapitalize="none" autoComplete={create ? "new-password" : "current-password"} />
      {(errors.detail || errors.non_field_errors) && <T tone="high" accessibilityRole="alert">{errors.detail || errors.non_field_errors}</T>}
      <Button kind="solid" busy={busy} disabled={busy || !name.trim() || !password} label={create ? t("Create an account") : t("Sign in")} onPress={go} />
      <Button kind="quiet" label={create ? t("I already have an account") : t("Create an account")} onPress={() => { setCreate(!create); setErrors({}); }} />
    </Screen>
  );
}
