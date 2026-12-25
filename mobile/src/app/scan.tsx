import { CameraView, useCameraPermissions } from "expo-camera";
import { useIsFocused, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Linking, View } from "react-native";
import { Button, Note, Row, Screen, T } from "../components/Ui";
import { hand } from "../lib/checking";
import { useT } from "../lib/i18n";
import { read, type Scanned } from "../lib/qr";
import { useColours } from "../lib/theme";

export default function Scan() {
  const t = useT();
  const c = useColours();
  const router = useRouter();
  const focused = useIsFocused();
  const [allowed, ask] = useCameraPermissions();
  const [got, setGot] = useState<Scanned | null>(null);
  const busy = useRef(false);
  const again = () => { busy.current = false; setGot(null); };
  if (!allowed) return <Screen><T>{t("Loading...")}</T></Screen>;
  if (!allowed.granted) {
    return (
      <Screen>
        <T as="h1">{t("See what a QR code hides")}</T>
        <T>{t("ScamGuard needs the camera to read a code. It reads the code on this phone and keeps no picture.")}</T>
        <Row>{allowed.canAskAgain ? <Button kind="solid" label={t("Use the camera")} onPress={ask} /> : <Button kind="solid" label={t("Open phone settings")} onPress={() => { Linking.openSettings(); }} />}</Row>
      </Screen>
    );
  }
  if (got) {
    return (
      <Screen>
        {got.kind === "payment" ? <>
          <T as="h1">{t("This is a payment code")}</T>
          <T as="lede">{got.name ? t("It says it pays: {name}", { name: [got.name, got.city].filter(Boolean).join(", ") }) : t("It does not say who gets the money.")}</T>
          {!got.valid && <Note tone="careful">{t("The code is damaged or was changed. Do not use it.")}</Note>}
          <Note><T>{t("Anyone can print a name in a code. Before you type your PIN, look at the name your wallet app shows and ask the shop if it is theirs.")}</T><T>{t("You never need to scan a code or type a PIN to receive money.")}</T></Note>
        </> : <>
          <T as="h1">{t("The code says")}</T>
          <View style={{ backgroundColor: c.sheet, padding: 16, borderWidth: 1, borderColor: c.line }}><T selectable>{got.text}</T></View>
          <Button kind="solid" label={t("Check it")} onPress={() => { hand({ kind: "text", text: got.text }); router.replace("/result"); }} />
          <T as="small" tone="muted">{t("We have not opened it.")}</T>
        </>}
        <Row><Button label={t("Scan another")} onPress={again} /></Row>
      </Screen>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: "black" }}>
      {focused && <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={({ data }) => { if (busy.current || !data) return; busy.current = true; setGot(read(data)); }} />}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: c.paper, padding: 18, gap: 4 }}>
        <T as="strong">{t("Point the camera at the code")}</T><T as="small" tone="muted">{t("Nothing opens by itself. You see what is inside first.")}</T>
      </View>
    </View>
  );
}
