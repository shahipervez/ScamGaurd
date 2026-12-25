import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { TextInput, View } from "react-native";
import { Button, Note, Row, Screen, T, Thread } from "../../components/Ui";
import { hand } from "../../lib/checking";
import { useT } from "../../lib/i18n";
import { LONGEST, type ToCheck } from "../../lib/shared";
import { useColours } from "../../lib/theme";

export default function Check() {
  const t = useT();
  const c = useColours();
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const go = (x: ToCheck) => { setError(""); hand(x); router.push("/result"); };
  const submit = () => (text.trim() ? go({ kind: "text", text }) : setError(t("Paste a message, number or link first.")));
  const paste = async () => {
    const got = (await Clipboard.getStringAsync().catch(() => "")).trim();
    if (got) { setText(got.slice(0, LONGEST)); setError(""); } else setError(t("There is no copied text to paste."));
  };
  const picture = async () => {
    // The phone's own picker: the app sees only the picture chosen, so it needs no permission.
    const got = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, exif: false });
    const one = got.assets?.[0];
    if (one) go({ kind: "image", uri: one.uri, type: one.mimeType ?? "image/jpeg" });
  };
  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <T as="h1">{t("Hold it to the light before you pay")}</T>
        <T as="lede" tone="muted">{t("Got a strange message, link or number? Put it on the paper.")}</T>
      </View>
      <View style={{ backgroundColor: c.sheet, borderWidth: 1.5, borderColor: error ? c.high : c.control, borderRadius: 2, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: 7, top: 0, bottom: 0 }}><Thread /></View>
        <TextInput value={text} onChangeText={(x) => { setText(x); setError(""); }} multiline maxLength={LONGEST} textAlignVertical="top" accessibilityLabel={t("Message, link, phone or wallet number")}
          placeholder={t("Paste a message, link or number here")} placeholderTextColor={c.muted} selectionColor={c.thread} autoCapitalize="none"
          style={{ minHeight: 150, maxHeight: 280, paddingLeft: 26, paddingRight: 14, paddingVertical: 14, fontFamily: "Hind", fontSize: 18, lineHeight: 28, color: c.ink }} />
      </View>
      {error ? <T tone="high" accessibilityRole="alert">{error}</T> : null}
      <Button kind="solid" label={t("Check it")} onPress={submit} style={{ minHeight: 56 }} />
      <Row>
        <Button grow label={t("Paste")} onPress={paste} />
        <Button grow label={t("Screenshot")} onPress={picture} />
        <Button grow label={t("QR code")} onPress={() => router.push("/scan")} />
      </Row>
      <T as="small" tone="muted">{t("Free, no sign-in. We do not keep your message.")}</T>
      <View style={{ height: 6 }} />
      <Note>
        <T as="h3">{t("Faster: share it to ScamGuard")}</T>
        <T>{t("In WhatsApp, Messenger, SMS or your browser: press and hold the message, tap Share, then choose ScamGuard.")}</T>
      </Note>
    </Screen>
  );
}
