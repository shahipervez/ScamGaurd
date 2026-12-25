import { Redirect, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Calls, InMyLanguage } from "../../components/Help";
import { Button, Note, Row, Screen, T, Thread } from "../../components/Ui";
import { useFormat, useLocale, useT } from "../../lib/i18n";
import { SITE } from "../../lib/site";
import { fresh, mark, type Kept } from "../../lib/progress";
import { keep, readKept, useEmergency } from "../../lib/store";

export default function Steps() {
  const { paid } = useLocalSearchParams<{ paid: string }>();
  return <Screen><InMyLanguage><List key={paid} paid={paid} /></InMyLanguage></Screen>;
}

const progress: Record<string, string[]> = {};

function List({ paid }: { paid: string }) {
  const d = useEmergency();
  const t = useT();
  const f = useFormat();
  const bn = useLocale() === "bn";
  const [done, setDone] = useState<string[]>(progress[paid] ?? []);
  useEffect(() => {
    let here = true;
    readKept<Kept>("steps", {}).then((k) => {
      const now = fresh(k, Date.now());
      keep("steps", now); // drops what is older than a day
      if (here && !progress[paid]?.length && now[paid]) setDone(now[paid].done);
    });
    return () => { here = false; };
  }, [paid]);
  const change = (next: string[]) => {
    progress[paid] = next; setDone(next);
    readKept<Kept>("steps", {}).then((k) => keep("steps", mark(k, paid, next, Date.now())));
  };
  const choice = d.choices.find((x) => x.slug === paid);
  if (!choice) return <Redirect href="/emergency" />;
  const steps = choice.steps.map((slug) => d.steps.find((s) => s.slug === slug)!).filter(Boolean);
  const now = steps.find((s) => !done.includes(s.slug))?.slug;
  const contacts = (group: string) => d.contacts.filter((x) => {
    if (x.group === "women") return group === "police" || group === "danger";
    if (x.group !== group) return false;
    return group !== "provider" || !choice.payment_method || x.payment_method === choice.payment_method;
  });
  const say = (x: { text: string; text_bn: string }) => (bn ? x.text_bn : x.text);
  const lang = bn ? "&lang=bn" : "";
  return (
    <>
      <View style={{ gap: 4 }}><T tone="muted">{bn ? choice.label_bn : choice.label}</T><T as="h1">{t("Do these now, in this order")}</T>
        <T accessibilityLiveRegion="polite">{now ? t("{done} of {all} done.", { done: f.number(done.length), all: f.number(steps.length) }) : t("You have done everything on this list. That took courage.")}</T></View>
      <View>
        {steps.map((s, i) => {
          const finished = done.includes(s.slug);
          return (
            <View key={s.slug} style={{ paddingLeft: 24, paddingBottom: 30, gap: 12 }}>
              <Thread done={finished} />
              <T as="h2" tone={finished ? "muted" : "ink"}>{f.number(i + 1)}. {bn ? s.title_bn : s.title}</T>
              {!finished && <>
                <Calls contacts={contacts(s.group)} />
                {s.do.map((x) => <View key={x.text} style={{ flexDirection: "row", gap: 10 }}><T tone="thread">•</T><T style={{ flex: 1 }}>{say(x)}</T></View>)}
                {s.say && <Note tone="thread"><T as="label">{t("You can say this:")}</T><T>{say(s.say)}</T></Note>}
                {s.slug === "police" && <><Row><Button label={t("Write my GD draft")} onPress={() => { WebBrowser.openBrowserAsync(`${SITE}/emergency/papers?paid=${choice.payment_method || ""}${lang}`).catch(() => {}); }} /></Row><T as="small" tone="muted">{t("The draft needs internet. Nothing you type there is kept.")}</T></>}
              </>}
              <Row><Button kind={finished ? "quiet" : "line"} label={finished ? t("Not done yet") : t("I have done this")} accessibilityLabel={`${finished ? t("Not done yet") : t("I have done this")}: ${bn ? s.title_bn : s.title}`} onPress={() => change(finished ? done.filter((x) => x !== s.slug) : [...done, s.slug])} /></Row>
            </View>
          );
        })}
      </View>
      {done.length > 0 && <Row><Button kind="quiet" label={t("Clear this list")} onPress={() => change([])} /></Row>}
      <T as="small" tone="muted">{t("ScamGuard is not the police, a bank or a government service. A report here does not file a case.")}</T>
    </>
  );
}
