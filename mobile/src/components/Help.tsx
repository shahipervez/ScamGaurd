import { type ReactNode, useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import type { Emergency } from "../lib/store";
import { keep, readKept } from "../lib/store";
import { type Locale, LocaleProvider, useFormat, useLocale, useT } from "../lib/i18n";
import { useColours } from "../lib/theme";
import { Button, Row, T } from "./Ui";

type Line = Emergency["contacts"][number];

/** The emergency pages speak Bangla on request, whatever the rest of the app does. The choice is remembered. */
let chosen: Locale = "en";
export function InMyLanguage({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(chosen);
  useEffect(() => { readKept<Locale>("help-language", chosen).then((l) => { chosen = l; setLocale(l); }); }, []);
  const flip = () => { chosen = locale === "bn" ? "en" : "bn"; setLocale(chosen); keep("help-language", chosen); };
  return <LocaleProvider locale={locale}><Row style={{ justifyContent: "flex-end" }}><Button label={locale === "bn" ? "English" : "বাংলা"} onPress={flip} /></Row>{children}</LocaleProvider>;
}

/** Confirmed numbers first. The ones we could not confirm stay available, but folded away and marked. */
export function Calls({ contacts }: { contacts: Line[] }) {
  const t = useT();
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const unsure = contacts.filter((c) => !c.checked);
  return (
    <View style={{ gap: 10 }}>
      {contacts.filter((c) => c.checked).map((c) => <Call key={c.number} c={c} />)}
      {unsure.length > 0 && <T as="label" accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ textDecorationLine: "underline", paddingVertical: 11 }}>{t("{n} more numbers we could not confirm yet", { n: f.number(unsure.length) })}</T>}
      {open && unsure.map((c) => <Call key={c.number} c={c} />)}
    </View>
  );
}

function Call({ c: line }: { c: Line }) {
  const t = useT();
  const f = useFormat();
  const c = useColours();
  const bn = useLocale() === "bn";
  const name = (bn && line.name_bn) || line.name;
  return (
    <View style={{ gap: 5 }}>
      {/* This opens the dialler with the number filled in. The person still presses call. */}
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${line.number}`} onPress={() => { Linking.openURL(`tel:${line.number}`).catch(() => {}); }} style={({ pressed }) => ({ minHeight: 56, backgroundColor: c.thread, paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", flexWrap: "wrap", alignItems: "center", alignContent: "center", justifyContent: "space-between", gap: 8, opacity: pressed ? 0.85 : 1, borderRadius: 3 })}>
        <T as="strong" tone="sheet" style={{ flexShrink: 1 }}>{name}</T><T as="h2" tone="sheet">{line.number}</T>
      </Pressable>
      <T as="small" tone="muted">{(bn && line.purpose_bn) || line.purpose} {line.checked ? `${t("Number checked {date} on", { date: f.date(line.checked) })} ${new URL(line.source_url!).hostname.replace(/^www\./, "")}.` : t("We could not confirm this number on an official page yet.")}</T>
    </View>
  );
}
