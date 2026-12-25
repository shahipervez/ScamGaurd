import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "../../components/Icon";
import { T } from "../../components/Ui";
import { useT } from "../../lib/i18n";
import { useColours } from "../../lib/theme";

export default function TabsLayout() {
  const c = useColours();
  const t = useT();
  const edge = useSafeAreaInsets();
  const icon = (name: Parameters<typeof Icon>[0]["name"]) => ({ color }: { color: unknown }) => <Icon name={name} colour={name === "now" ? c.thread : String(color)} />;
  return (
    <Tabs screenOptions={{ headerTitleStyle: { fontFamily: "Anek", fontSize: 19 }, headerShadowVisible: false, headerTitleAlign: "left", tabBarActiveTintColor: c.ink, tabBarInactiveTintColor: c.muted,
      tabBarLabelStyle: { fontFamily: "HindBold", fontSize: 12, lineHeight: 17 }, tabBarStyle: { backgroundColor: c.sheet, borderTopColor: c.line, height: 64 + edge.bottom, paddingBottom: edge.bottom }, tabBarItemStyle: { paddingVertical: 5 }, tabBarActiveBackgroundColor: c.wash }}>
      <Tabs.Screen name="index" options={{ title: t("Check"), headerTitle: "ScamGuard", tabBarIcon: icon("check") }} />
      <Tabs.Screen name="stories" options={{ title: t("Stories"), tabBarIcon: icon("stories") }} />
      <Tabs.Screen name="emergency" options={{ title: t("Scammed?"), headerTitle: t("I was just scammed"), tabBarIcon: icon("now"), tabBarLabel: ({ children }) => <T as="label" tone="thread" numberOfLines={1} style={{ fontSize: 12, lineHeight: 17 }}>{children}</T> }} />
      <Tabs.Screen name="alerts" options={{ title: t("Alerts"), tabBarIcon: icon("alerts") }} />
      <Tabs.Screen name="you" options={{ title: t("You"), tabBarIcon: icon("you") }} />
    </Tabs>
  );
}
