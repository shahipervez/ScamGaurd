import type { ComponentRef, ReactNode, Ref } from "react";
import { Children } from "react";
import { ActivityIndicator, Pressable, type PressableProps, ScrollView, type ScrollViewProps, type StyleProp, Text, type TextProps, type TextStyle, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line, Path } from "react-native-svg";
import { rosette } from "../../../web/app/lib/guilloche";
import { useT } from "../lib/i18n";
import { GUTTER, TOUCH, useColours } from "../lib/theme";

type Kind = "h1" | "h2" | "h3" | "lede" | "body" | "strong" | "small" | "label";
const SIZE: Record<Kind, TextStyle> = {
  h1: { fontFamily: "Anek", fontSize: 29, lineHeight: 35 }, h2: { fontFamily: "Anek", fontSize: 21, lineHeight: 28 }, h3: { fontFamily: "HindBold", fontSize: 17, lineHeight: 25 },
  lede: { fontFamily: "Hind", fontSize: 18, lineHeight: 27 }, body: { fontFamily: "Hind", fontSize: 16.5, lineHeight: 25 }, strong: { fontFamily: "HindBold", fontSize: 16.5, lineHeight: 25 },
  small: { fontFamily: "Hind", fontSize: 14.5, lineHeight: 21 }, label: { fontFamily: "HindBold", fontSize: 15, lineHeight: 22 },
};
export function T({ as = "body", tone = "ink", style, ...rest }: TextProps & { ref?: Ref<ComponentRef<typeof Text>>; as?: Kind; tone?: "ink" | "muted" | "high" | "careful" | "clear" | "thread" | "violet" | "sheet" }) {
  const c = useColours();
  return <Text accessibilityRole={as === "h1" || as === "h2" || as === "h3" ? "header" : undefined} {...rest} style={[SIZE[as], { color: c[tone] }, style]} />;
}

export function Screen({ children, foot = 32, ...rest }: ScrollViewProps & { foot?: number }) {
  const c = useColours();
  const edge = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.paper }} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 18, paddingBottom: foot + edge.bottom, gap: 16, width: "100%", maxWidth: 680, alignSelf: "center" }}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" {...rest}>{children}</ScrollView>
  );
}

export function Button({ label, kind = "line", busy, grow, style, ...rest }: Omit<PressableProps, "style" | "children"> & { label: string; kind?: "solid" | "line" | "thread" | "quiet"; busy?: boolean; grow?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColours();
  const back = { solid: c.ink, thread: c.thread, line: "transparent", quiet: "transparent" }[kind];
  const front = kind === "solid" || kind === "thread" ? c.sheet : c.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy, disabled: Boolean(rest.disabled) }} android_ripple={{ color: c.mark }} {...rest}
      style={({ pressed }) => [{ minHeight: TOUCH, paddingHorizontal: kind === "quiet" ? 8 : 18, paddingVertical: 10, borderRadius: 3, borderWidth: kind === "line" ? 1.5 : 0, borderColor: c.ink, backgroundColor: back,
        alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 10, flexGrow: grow ? 1 : 0, opacity: rest.disabled && !busy ? 0.55 : pressed ? 0.8 : 1 }, style]}>
      {busy && <ActivityIndicator size="small" color={front} />}
      <T as="label" style={{ color: front, fontSize: 16.5, textAlign: "center", flexShrink: 1, textDecorationLine: kind === "quiet" ? "underline" : "none" }}>{label}</T>
    </Pressable>
  );
}

/** A full-width line you can press, with a rule under it: the app's way of listing things. */
export function RowLink({ title, note, onPress, right }: { title: string; note?: string; onPress: () => void; right?: ReactNode }) {
  const c = useColours();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} android_ripple={{ color: c.mark }} style={({ pressed }) => ({ minHeight: 56, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.line, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flex: 1 }}><T as="strong">{title}</T>{note ? <T as="small" tone="muted">{note}</T> : null}</View>
      {right}
      <Svg width={9} height={16} viewBox="0 0 9 16"><Path d="M1 1l7 7-7 7" stroke={c.muted} strokeWidth={1.8} fill="none" /></Svg>
    </Pressable>
  );
}

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" }, style]}>{children}</View>;

export function Tag({ children }: { children: string }) {
  const c = useColours();
  return <View style={{ borderWidth: 1, borderColor: c.ink, borderRadius: 2, paddingHorizontal: 6 }}><T as="small" style={{ fontFamily: "HindBold", fontSize: 13, lineHeight: 19 }}>{children}</T></View>;
}
export function Note({ children, tone = "violet" }: { children: ReactNode; tone?: "violet" | "high" | "careful" | "thread" }) {
  const c = useColours();
  return <View style={{ borderLeftWidth: 3, borderColor: c[tone], paddingLeft: 14, gap: 8 }}>{Children.map(children, (x) => (typeof x === "string" ? <T>{x}</T> : x))}</View>;
}

export function Rosette({ seed, size = 96, colour }: { seed: string; size?: number; colour?: string }) {
  const c = useColours();
  return <Svg width={size} height={size} viewBox="0 0 200 200" accessible={false} importantForAccessibility="no" aria-hidden>{rosette(seed, 9, 110).map((d, i) => <Path key={i} d={d} fill="none" stroke={colour ?? c.violet} strokeWidth={1.1} />)}</Svg>;
}

/** The security thread: woven into the edge of the paper, cut where a scam could have been stopped. */
export function Thread({ colour, done }: { colour?: string; done?: boolean }) {
  const c = useColours();
  return (
    <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 6 }} pointerEvents="none">
      <Svg width={6} height="100%"><Line x1={3} y1={0} x2={3} y2="100%" stroke={done ? c.line : colour ?? c.thread} strokeWidth={5} strokeDasharray="11 5" /></Svg>
    </View>
  );
}

export function Waiting({ what }: { what?: string }) {
  const c = useColours();
  const t = useT();
  return <View style={{ paddingVertical: 28, alignItems: "center", gap: 10 }} accessibilityLiveRegion="polite"><ActivityIndicator color={c.ink} /><T as="small" tone="muted">{what ?? t("Loading...")}</T></View>;
}
export function Failed({ again }: { again: () => void }) {
  const t = useT();
  return <Note tone="careful"><T accessibilityRole="alert">{t("We could not load this. Look at your connection.")}</T><Row><Button label={t("Try again")} onPress={again} /></Row></Note>;
}
