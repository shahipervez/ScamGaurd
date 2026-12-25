import Constants from "expo-constants";
import { Platform } from "react-native";

/** Where the ScamGuard site runs. Set EXPO_PUBLIC_SITE_URL for a real build; in development the computer running Expo is used. */
function find() {
  const set = process.env.EXPO_PUBLIC_SITE_URL;
  if (set) return set.replace(/\/+$/, "");
  if (Platform.OS === "web" && typeof location !== "undefined") return location.origin;
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return host ? `http://${host}:3000` : "";
}
export const SITE = find();
