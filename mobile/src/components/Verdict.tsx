import { type ComponentRef, useEffect, useRef } from "react";
import { AccessibilityInfo, Platform, type Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { Schemas } from "../lib/api";
import { useT } from "../lib/i18n";
import { useColours } from "../lib/theme";
import { Rosette, T } from "./Ui";

export type Level = Schemas["CheckOutput"]["level"];
const TONE = { high: "high", careful: "careful", none: "clear" } as const;

/** Shape and words carry the verdict. Colour only repeats it. */
export function Sign({ level, size = 34 }: { level: Level; size?: number }) {
  const c = useColours();
  const ink = c[TONE[level]];
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      {level === "high" && <><Path d="M12 3h16l9 9v16l-9 9H12l-9-9V12z" fill={ink} /><Path d="M20 10v13M20 28v2.5" stroke={c.paper} strokeWidth={4} /></>}
      {level === "careful" && <><Path d="M20 3 38 36H2z" fill={ink} /><Path d="M20 14v11M20 29v2.5" stroke={c.paper} strokeWidth={3.6} /></>}
      {level === "none" && <><Circle cx={20} cy={20} r={16} fill="none" stroke={ink} strokeWidth={3.5} strokeDasharray="6 4" /><Path d="M13 20h14" stroke={ink} strokeWidth={3.5} /></>}
    </Svg>
  );
}

export function Verdict({ level, id }: { level: Level; id: string }) {
  const t = useT();
  const c = useColours();
  const title = useRef<ComponentRef<typeof Text>>(null);
  const [name, line] = {
    high: [t("High risk"), t("There are strong warning signs here. Do not pay or share a code.")],
    careful: [t("Be careful"), t("Some things here do not look right. Check before you pay.")],
    none: [t("No warning found"), t("We found no reports. That does not prove it is genuine.")],
  }[level] as [string, string];
  useEffect(() => {
    if (Platform.OS === "web") return;
    const wait = setTimeout(() => { if (title.current) AccessibilityInfo.sendAccessibilityEvent(title.current, "focus"); }, 300);
    return () => clearTimeout(wait);
  }, [id]);
  return (
    <View style={{ borderTopWidth: 5, borderColor: c[TONE[level]], paddingTop: 16, overflow: "hidden" }}>
      <View style={{ position: "absolute", right: -34, top: -14, opacity: 0.75 }} pointerEvents="none"><Rosette seed={id} size={150} colour={c[TONE[level]]} /></View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingRight: 96 }}>
        <Sign level={level} />
        <T as="h1" ref={title} tone={TONE[level]} style={{ flexShrink: 1 }}>{name}</T>
      </View>
      <T as="lede" style={{ marginTop: 8, paddingRight: 84 }}>{line}</T>
    </View>
  );
}
