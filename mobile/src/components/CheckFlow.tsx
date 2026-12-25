import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Image, Share, View } from "react-native";
import { api, ApiError, type Schemas } from "../lib/api";
import { check } from "../lib/checking";
import { useFormat, useT } from "../lib/i18n";
import type { ToCheck } from "../lib/shared";
import { SITE } from "../lib/site";
import { useApp } from "../lib/store";
import { useColours } from "../lib/theme";
import { Paper } from "./Paper";
import { Button, Note, Row, RowLink, Screen, T, Tag } from "./Ui";
import { Verdict } from "./Verdict";

type Result = Schemas["CheckOutput"];
const FOUND = { phone: "Phone or wallet number", link: "Website", facebook: "Facebook page" } as const;

/** From a message to an answer. The same screen serves the check button, the share sheet, a screenshot and a QR code. */
export function CheckFlow({ input, extra, done }: { input: ToCheck; extra?: string; done?: () => void }) {
  const t = useT();
  const router = useRouter();
  const c = useColours();
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const again = () => router.replace("/");
  const run = useCallback(async () => {
    setError("");
    if (input.kind !== "text" && input.kind !== "image") return;
    try { setResult(await check(input)); done?.(); }
    catch (e) {
      setError(e instanceof ApiError ? (e.status === 429 ? t("That is a lot of checks. Wait a minute and try again.") : e.fields.text ?? e.fields.image ?? t("We could not check this. Try again."))
        : t("No internet right now, so we cannot check it. Until you can: do not pay, and do not read out a code."));
    }
  }, [input, t, done]);
  useEffect(() => { run(); }, [run]);

  if (input.kind === "unsupported" || input.kind === "empty") {
    return <Screen><T as="h1">{t("We cannot read this kind of file")}</T><T>{t("Share a message, a link or a screenshot.")}</T><Row><Button kind="solid" label={t("Check something else")} onPress={again} /></Row></Screen>;
  }
  if (!result) {
    return (
      <Screen>
        {error ? <Note tone="careful"><T as="strong" accessibilityRole="alert">{error}</T><Row><Button kind="solid" label={t("Try again")} onPress={run} /><Button label={t("I was just scammed")} onPress={() => router.push("/emergency")} /></Row></Note>
          : <T as="h2" accessibilityLiveRegion="polite">{t("Holding it to the light...")}</T>}
        {input.kind === "text" ? <Paper text={input.text} reasons={[]} busy={!error} /> : <Image source={{ uri: input.uri }} accessibilityLabel={t("The picture you chose")} resizeMode="contain" style={{ width: "100%", height: 380, backgroundColor: c.wash }} />}
      </Screen>
    );
  }
  return (
    <Screen>
      <Verdict level={result.level} id={result.id} />
      {extra && <Note>{extra}</Note>}
      <Paper text={result.text} reasons={result.reasons} note={input.kind === "image" ? t("This is what we could read in your picture.") : undefined} />
      <Next result={result} />
      <More result={result} />
      <Row><Button label={t("Check something else")} onPress={again} /></Row>
    </Screen>
  );
}

function Next({ result }: { result: Result }) {
  const t = useT();
  const steps = result.what_to_do.slice(result.level === "none" ? 1 : 0);
  return (
    <View style={{ gap: 12 }}>
      <T as="h2">{t("What to do now")}</T>
      {steps.map((s, i) => <View key={s} style={{ flexDirection: "row", gap: 10 }}><T as="strong" style={{ width: 20 }}>{i + 1}.</T><T style={{ flex: 1 }}>{t(s)}</T></View>)}
      <AskFamily text={result.text} />
      <Row>
        <Button grow label={t("Share this result")} onPress={() => { Share.share({ message: `${t("Check this before you pay")}\n${SITE}/check/${result.id}` }).catch(() => {}); }} />
        <Button grow label={t("Report it")} onPress={() => { WebBrowser.openBrowserAsync(`${SITE}/stories/new`).catch(() => {}); }} />
      </Row>
      <T as="small" tone="muted">{t("The shared page shows the reasons, not your message.")}</T>
    </View>
  );
}

function AskFamily({ text }: { text: string }) {
  const t = useT();
  const router = useRouter();
  const { user } = useApp();
  const [names, setNames] = useState("");
  const [state, setState] = useState<"" | "busy" | "sent" | "failed">("");
  useEffect(() => { if (user) api.get("/api/v1/family/").then((f) => setNames(f.guardians.map((g) => g.name).join(", ")), () => {}); }, [user]);
  if (!names) return <Button kind="solid" label={t("Ask someone I trust")} onPress={() => router.push("/family")} />;
  if (state === "sent") return <Note><T as="strong" accessibilityRole="alert">{t("Sent to {name}.", { name: names })}</T><Row><Button label={t("See the answer here")} onPress={() => router.push("/family")} /></Row></Note>;
  const ask = async () => { setState("busy"); try { await api.post("/api/v1/family/ask/", { body: { text } }); setState("sent"); } catch { setState("failed"); } };
  return <><Button kind="solid" busy={state === "busy"} disabled={state === "busy"} label={t("Ask {name}: is this real?", { name: names })} onPress={ask} />{state === "failed" && <T tone="high" accessibilityRole="alert">{t("That did not go through. Try again.")}</T>}</>;
}

function More({ result }: { result: Result }) {
  const t = useT();
  const f = useFormat();
  const c = useColours();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const type = result.scam_types[0];
  return (
    <View style={{ gap: 18 }}>
      {type && <View style={{ gap: 6 }}><T as="h2">{t("This looks like: {name}", { name: type.name })}</T><T>{type.summary}</T><Row><Button label={t("See how this scam works")} onPress={() => { WebBrowser.openBrowserAsync(`${SITE}/library/${type.slug}`).catch(() => {}); }} /></Row></View>}
      {result.found.length > 0 && <View style={{ gap: 10 }}><T as="h2">{t("What we picked out")}</T>{result.found.map((x) => (
        <View key={x.kind + x.shown}><T as="small" tone="muted">{t(FOUND[x.kind])}</T><T as="strong">{x.shown}</T><T>{x.reports ? t("Reported by {n} people", { n: f.number(x.reports) }) : t("No approved reports")}</T>{x.owner_reply ? <T as="small">{t("Reply from the owner:")} {x.owner_reply}</T> : null}</View>))}</View>}
      {result.explanation ? <Note><T>{result.explanation}</T><T as="small" tone="muted">{t("Written by an AI model from the reasons above. It does not decide the result.")}</T></Note> : null}
      {result.facts.map((x) => <Note key={x}>{x}</Note>)}
      {result.similar.length > 0 && <View><T as="h2">{t("People this happened to")}</T>{result.similar.map((s) => <RowLink key={s.id} title={s.title} onPress={() => router.push(`/story/${s.id}`)} right={s.is_sample ? <Tag>{t("Sample")}</Tag> : undefined} />)}</View>}
      <View>
        <T as="label" accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ textDecorationLine: "underline", paddingVertical: 12 }}>{t("What we checked")}</T>
        {open && result.checks.map((x, i) => <View key={i} style={{ flexDirection: "row", gap: 12, justifyContent: "space-between", paddingVertical: 7, borderBottomWidth: 1, borderColor: c.line }}><T as="small" style={{ flex: 1 }}>{t(x.name)} {x.about}</T><T as="small" tone="muted">{x.state === "done" ? t("Checked") : t(x.note || "Not checked")}</T></View>)}
      </View>
    </View>
  );
}
