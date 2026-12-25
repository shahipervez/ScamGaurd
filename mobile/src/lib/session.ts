import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/** The sign-in token lives in the phone's keychain. In a browser preview it is only kept in memory. */
const KEY = "scamguard-token";
let token: string | null | undefined;
export async function getToken() {
  if (token === undefined) token = Platform.OS === "web" ? null : await SecureStore.getItemAsync(KEY).catch(() => null);
  return token;
}
export async function setToken(next: string | null) {
  token = next;
  if (Platform.OS === "web") return;
  if (next) await SecureStore.setItemAsync(KEY, next, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  else await SecureStore.deleteItemAsync(KEY);
}
