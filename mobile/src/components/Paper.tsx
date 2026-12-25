import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { arrange, type Segment, segments } from "../../../web/app/lib/marks";
import type { Schemas } from "../lib/api";
import { useT } from "../lib/i18n";
import { type Colours } from "../lib/colours";
import { useCalm, useColours } from "../lib/theme";
import { T, Thread } from "./Ui";

const RAISED = ["¹", "²", "³", "⁴", "⁵"];
const words = { fontFamily: "Hind", fontSize: 18, lineHeight: 30 } as const;

function Marked({ parts, c, lit, plain }: { parts: Segment[]; c: Colours; lit: number | null; plain?: boolean }) {
  return (
    <Text style={[words, { color: c.ink }]}>
      {parts.map((p) => {
        const on = !plain && p.reasons.length > 0;
        const strong = lit !== null && p.reasons.includes(lit);
        return (
          <Text key={p.start}>
            {on ? <Text style={{ backgroundColor: strong ? c.thread : c.mark, color: strong ? c.sheet : c.ink, textDecorationLine: "underline", textDecorationColor: c.thread }}>{p.text}</Text> : p.text}
            {p.ends.map((i) => <Text key={i} style={{ fontFamily: "HindBold", color: plain ? "transparent" : c.thread }}>{RAISED[i]}</Text>)}
          </Text>
        );
      })}
    </Text>
  );
}

/** The message on security paper. A band of light crosses it once and leaves the warning signs showing. */
export function Paper({ text, reasons: all, note, busy }: { text: string; reasons: Schemas["Reason"][]; note?: string; busy?: boolean }) {
  const t = useT();
  const c = useColours();
  const calm = useCalm();
  const { main, rest } = useMemo(() => arrange(all), [all]);
  const parts = useMemo(() => segments(text, main), [text, main]);
  const [width, setWidth] = useState(0);
  const [seen, setSeen] = useState(false);
  const [lit, setLit] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const light = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!width || calm === null) return;
    if (calm) { setSeen(true); return; }
    light.setValue(0);
    const go = Animated.timing(light, { toValue: 1, duration: busy ? 1500 : 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    if (busy) { const loop = Animated.loop(go); loop.start(); return () => loop.stop(); }
    go.start(({ finished }) => { if (finished) setSeen(true); });
    return () => go.stop();
  }, [width, calm, busy, light]);

  const edge = light.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] });
  const back = light.interpolate({ inputRange: [0, 1], outputRange: [width, 0] });
  const beam = light.interpolate({ inputRange: [0, 1], outputRange: [-46, width] });
  const inside = { paddingLeft: 24, paddingRight: 16, paddingVertical: 16 };
  const moving = !seen && !calm && width > 0;
  return (
    <View style={{ gap: 14 }}>
      <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ backgroundColor: c.sheet, borderWidth: 1, borderColor: c.line, borderRadius: 2, overflow: "hidden" }}>
        <View style={{ position: "absolute", left: 7, top: 0, bottom: 0 }}><Thread /></View>
        <View style={inside}>
          {note && <T as="small" tone="muted" style={{ marginBottom: 6 }}>{note}</T>}
          <Marked parts={parts} c={c} lit={lit} plain={!seen} />
        </View>
        {moving && !busy && main.length > 0 && (
          <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden", transform: [{ translateX: edge }] }]}>
            <Animated.View style={{ width: width - 2, transform: [{ translateX: back }] }}>
              <View style={inside}>{note && <T as="small" style={{ marginBottom: 6, color: "transparent" }}>{note}</T>}<Marked parts={parts} c={c} lit={null} /></View>
            </Animated.View>
          </Animated.View>
        )}
        {moving && <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, width: 46, backgroundColor: c.beam, opacity: 0.55, transform: [{ translateX: beam }] }} />}
      </View>
      {main.length > 0 && (
        <View accessibilityRole="list" accessibilityLabel={t("Reasons")} style={{ gap: 2 }}>
          {main.map((r, i) => (
            <View key={r.code} style={{ flexDirection: "row", gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderColor: c.line }} onTouchStart={() => setLit(i)} onTouchEnd={() => setLit(null)} onTouchCancel={() => setLit(null)}>
              <T as="h3" tone="thread" style={{ width: 16 }}>{i + 1}</T>
              <View style={{ flex: 1 }}><T as="strong">{t(r.title)}</T><T as="small" tone="muted" style={{ fontSize: 15.5, lineHeight: 23 }}>{t(r.why)}</T></View>
            </View>
          ))}
          {rest.length > 0 && !more && <T as="label" onPress={() => setMore(true)} accessibilityRole="button" style={{ textDecorationLine: "underline", paddingVertical: 12 }}>{t("Smaller signs: {n}", { n: rest.length })}</T>}
          {more && rest.map((r) => <T key={r.code} style={{ paddingVertical: 6 }}><T as="strong">{t(r.title)}.</T> {t(r.why)}</T>)}
        </View>
      )}
    </View>
  );
}
