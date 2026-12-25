import { useEffect, useState } from "react";
import { AccessibilityInfo, useColorScheme } from "react-native";
import { type Colours, colours } from "./colours";

export const useColours = (): Colours => colours[useColorScheme() === "dark" ? "dark" : "light"];
export function useCalm() {
  const [calm, setCalm] = useState<boolean | null>(null);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setCalm, () => setCalm(true));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setCalm);
    return () => sub?.remove();
  }, []);
  return calm;
}
export const GUTTER = 18;
/** Nothing you press is smaller than this. */
export const TOUCH = 48;
