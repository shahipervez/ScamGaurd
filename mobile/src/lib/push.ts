import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "./api";
import { keep, readKept } from "./store";

/** Phone push goes through an Expo project. Until a build has its id, the app says "Not connected" instead of pretending. */
const project = (): string | undefined => Constants.easConfig?.projectId ?? (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;
export const pushState = () => (Platform.OS === "web" || !Device.isDevice ? "no-device" : project() ? "ready" : "not-connected");

export interface Choices { scam_types: string[]; districts: string[] }
export interface Following extends Choices { token: string; alerts: boolean }
export const following = () => readKept<Following | null>("alerts", null);

/** Throws Error("denied") when the person said no. `choices` empty: only family questions. */
export async function followHere(choices?: Choices) {
  if (Platform.OS === "android") await Notifications.setNotificationChannelAsync("default", { name: "Scam alerts", importance: Notifications.AndroidImportance.HIGH });
  const have = await Notifications.getPermissionsAsync();
  const { granted } = have.granted ? have : await Notifications.requestPermissionsAsync();
  if (!granted) throw new Error("denied");
  const { data: address } = await Notifications.getExpoPushTokenAsync({ projectId: project()! });
  const before = await following();
  const { token } = await api.post("/api/v1/alerts/subscribe/", { body: { channel: "app", address, alerts: Boolean(choices), ...choices } });
  const next: Following = { token, alerts: Boolean(choices) || (before?.alerts ?? false), scam_types: choices?.scam_types ?? before?.scam_types ?? [], districts: choices?.districts ?? before?.districts ?? [] };
  await keep("alerts", next);
  return next;
}
export async function stopHere() {
  const have = await following();
  if (have) await api.post("/api/v1/alerts/manage/", { body: { token: have.token, action: "stop" } });
  await keep("alerts", null);
}
