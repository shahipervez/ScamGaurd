import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import * as Notifications from "expo-notifications";
import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { useEffect } from "react";
import { Platform, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useT } from "../lib/i18n";
import { inside } from "../lib/shared";
import { AppProvider } from "../lib/store";
import { useColours } from "../lib/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});
if (Platform.OS !== "web") Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

export const unstable_settings = { initialRouteName: "(tabs)" };

export default function Layout() {
  const [loaded, failed] = useFonts({ Anek: require("../../assets/Anek.ttf"), Hind: require("../../assets/Hind.ttf"), HindBold: require("../../assets/HindBold.ttf") });
  const dark = useColorScheme() === "dark";
  const c = useColours();
  const t = useT();
  useEffect(() => { if (loaded || failed) SplashScreen.hideAsync().catch(() => {}); }, [loaded, failed]);
  if (!loaded && !failed) return null;
  const base = dark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: c.thread, background: c.paper, card: c.paper, text: c.ink, border: c.line, notification: c.thread } };
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemeProvider value={theme}>
          <StatusBar style={dark ? "light" : "dark"} />
          <Taps />
          <Stack screenOptions={{ headerTitleStyle: { fontFamily: "Anek", fontSize: 18 }, headerShadowVisible: false, headerBackButtonDisplayMode: "minimal", contentStyle: { backgroundColor: c.paper } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "ScamGuard" }} />
            <Stack.Screen name="result" options={{ title: t("Result") }} />
            <Stack.Screen name="handle-share" options={{ title: t("Result") }} />
            <Stack.Screen name="scan" options={{ title: t("Scan a QR code") }} />
            <Stack.Screen name="story/[id]" options={{ title: t("Story") }} />
            <Stack.Screen name="steps/[paid]" options={{ title: t("I was just scammed") }} />
            <Stack.Screen name="follow" options={{ title: t("Get alerts") }} />
            <Stack.Screen name="family" options={{ title: t("Family guardian") }} />
            <Stack.Screen name="sign-in" options={{ title: t("Sign in"), presentation: "modal" }} />
          </Stack>
        </ThemeProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}

/** A tapped notification opens one of our own screens, never an address from the message. */
function Taps() {
  const router = useRouter();
  useEffect(() => {
    if (Platform.OS === "web") return;
    const open = (r: Notifications.NotificationResponse | null) => {
      const url = r?.notification.request.content.data?.url;
      if (!r) return;
      router.push((typeof url === "string" ? inside(url) : null) ?? "/alerts");
      Notifications.clearLastNotificationResponse();
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [router]);
  return null;
}
