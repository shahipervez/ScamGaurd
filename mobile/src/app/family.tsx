import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, Share, View } from "react-native";
import { ANSWER, VERDICT } from "../../../web/app/lib/labels";
import { Input } from "../components/Input";
import { Button, Failed, Note, Row, Screen, T, Waiting } from "../components/Ui";
import { api, ApiError, type Schemas } from "../lib/api";
import { useFormat, useT } from "../lib/i18n";
import { followHere, pushState } from "../lib/push";
import { SITE } from "../lib/site";
import { useApp, useLoad } from "../lib/store";
import { useColours } from "../lib/theme";

type Family = Schemas["Family"];
const failure = (e: unknown, otherwise: string) => (e instanceof ApiError ? Object.values(e.fields)[0] ?? otherwise : otherwise);

export default function FamilyScreen() {
  const { user, ready } = useApp();
  const t = useT();
  const router = useRouter();
  if (!ready) return <Screen><Waiting /></Screen>;
  if (user) return <Home />;
  return (
    <Screen>
      <T as="h1">{t("One button to ask: is this real?")}</T>
      <T as="lede">{t("Your mother gets a strange message. She taps once. You see it on your phone and answer: fake, genuine, or call me.")}</T>
      <Button kind="solid" label={t("Create an account")} onPress={() => router.push("/sign-in?create=1")} /><Button label={t("Sign in")} onPress={() => router.push("/sign-in")} />
      <T tone="muted">{t("Either of you can end it at any time. Questions are kept encrypted and deleted after 30 days.")}</T>
    </Screen>
  );
}

function Home() {
  const t = useT();
  const c = useColours();
  const got = useLoad(() => api.get("/api/v1/family/"), []);
  const { again, set } = got;
  const [error, setError] = useState("");
  // Look again while the screen is open: somebody may be waiting before they pay.
  useFocusEffect(useCallback(() => { const timer = setInterval(() => { api.get("/api/v1/family/").then(set, () => {}); }, 20_000); return () => clearInterval(timer); }, [])); // eslint-disable-line react-hooks/exhaustive-deps
  if (!got.data) return <Screen>{got.busy ? <Waiting /> : <Failed again={again} />}</Screen>;
  const d = got.data;
  const open = d.to_answer.filter((q) => !q.answer);
  const run = async (what: () => Promise<Family | void>) => { setError(""); try { const next = await what(); if (next) set(next); else await again(); } catch (e) { setError(failure(e, t("That did not go through. Try again."))); } };
  const invite = () => run(async () => {
    const { code } = await api.post("/api/v1/family/invite/", {});
    await Share.share({ message: `${t("When I get a strange message, I want to ask you before I pay. Open this and say yes:")}\n${SITE}/guardian#join=${code}` });
  });
  const end = (p: Schemas["Member"]) => Alert.alert(t("End this with {name}?", { name: p.name }), t("The questions between you are deleted."), [{ text: t("Cancel"), style: "cancel" }, { text: t("End this"), style: "destructive", onPress: () => run(async () => { await api.del("/api/v1/family/{id}/", { path: { id: p.id } }); }) }]);
  const people = (title: string, list: Schemas["Member"][]) => list.length > 0 && <View><T as="label">{title}</T>{list.map((p) => <View key={p.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderColor: c.line, paddingVertical: 4 }}><T>{p.name}</T><Button kind="quiet" label={t("End this")} onPress={() => end(p)} /></View>)}</View>;
  return (
    <Screen refreshControl={<RefreshControl refreshing={got.busy} onRefresh={again} tintColor={c.ink} />}>
      {error ? <Note tone="high"><T accessibilityRole="alert">{error}</T></Note> : null}
      {open.length > 0 && <View style={{ gap: 14 }}><T as="h1">{t("Waiting for your answer")}</T>{open.map((q) => <Answer key={q.id} q={q} run={run} />)}</View>}
      {d.guardians.length > 0 ? <Ask names={d.guardians.map((g) => g.name).join(", ")} run={run} /> : <View style={{ gap: 10 }}><T as="h1">{t("One button to ask: is this real?")}</T><T>{t("Send a link to one person you trust. It works after they say yes.")}</T></View>}
      <Join run={run} />
      {d.guardians.length < 3 && <Button kind={d.guardians.length ? "line" : "solid"} label={t("Invite someone I trust")} onPress={invite} />}
      {d.waiting > 0 && <T as="small" tone="muted">{t("One invitation is waiting. The link works once, for two days.")}</T>}
      {d.asked.length > 0 && <View style={{ gap: 12 }}><T as="h2">{t("What you asked")}</T>{d.asked.map((q) => <Asked key={q.id} q={q} />)}</View>}
      {people(t("You can ask"), d.guardians)}{people(t("They can ask you"), d.wards)}
      {(d.guardians.length > 0 || d.wards.length > 0) && !d.notified && <Notify run={run} />}
    </Screen>
  );
}

type Run = (what: () => Promise<Family | void>) => Promise<void>;
function Ask({ names, run }: { names: string; run: Run }) {
  const t = useT();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => { setBusy(true); await run(async () => { const f = await api.post("/api/v1/family/ask/", { body: { text } }); setText(""); return f; }); setBusy(false); };
  return <View style={{ gap: 10 }}><Input label={t("Message, link or number")} multiline maxLength={6000} value={text} onChangeText={setText} /><Button kind="solid" busy={busy} disabled={busy || !text.trim()} label={t("Ask {name}: is this real?", { name: names })} onPress={send} /></View>;
}
const Bubble = ({ text }: { text: string }) => { const c = useColours(); return <View style={{ backgroundColor: c.sheet, borderWidth: 1, borderColor: c.line, padding: 12, borderRadius: 10, borderBottomLeftRadius: 0 }}><T>{text}</T></View>; };
function Asked({ q }: { q: Schemas["Question"] }) {
  const t = useT();
  const f = useFormat();
  return <View style={{ gap: 6 }}><Bubble text={q.text} /><T as="strong" tone={q.answer === "fake" ? "high" : "ink"}>{q.answer ? t(ANSWER[q.answer]!, { name: q.name }) : t("Waiting for {name}. Do not pay yet.", { name: q.name })}</T>{q.note ? <T>{q.note}</T> : null}<T as="small" tone="muted">{f.date(q.created_at)}  ·  {t("Our check says: {verdict}", { verdict: t(VERDICT[q.level ?? "none"] ?? VERDICT.none!) })}</T></View>;
}
function Answer({ q, run }: { q: Schemas["Question"]; run: Run }) {
  const t = useT();
  const [note, setNote] = useState("");
  const reply = (answer: "fake" | "genuine" | "call") => run(() => api.post("/api/v1/family/answer/{id}/", { path: { id: q.id }, body: { answer, note } }));
  return (
    <View style={{ gap: 10 }}>
      <T as="strong">{t("{name} asks: is this real?", { name: q.name })}</T><Bubble text={q.text} />
      <T as="small" tone="muted">{t("Our check says: {verdict}", { verdict: t(VERDICT[q.level ?? "none"] ?? VERDICT.none!) })}</T>
      <Input label={t("Add a few words, if you like")} value={note} onChangeText={setNote} maxLength={300} />
      <Row><Button grow kind="solid" label={t("It is fake")} onPress={() => reply("fake")} /><Button grow label={t("Call me first")} onPress={() => reply("call")} /><Button grow label={t("It is genuine")} onPress={() => reply("genuine")} /></Row>
    </View>
  );
}
/** The other person's link opens on the site. Here the same link can be pasted. */
function Join({ run }: { run: Run }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const [who, setWho] = useState<{ name: string; code: string } | null>(null);
  const look = () => run(async () => { const code = /join=([\w-]{8,40})/.exec(link)?.[1] ?? link.trim(); const got = await api.post("/api/v1/family/join/", { body: { code } }); setWho({ name: got.name, code }); });
  const yes = () => run(async () => { await api.post("/api/v1/family/join/", { body: { code: who!.code, agree: true } }); setWho(null); setOpen(false); setLink(""); });
  if (who) return <Note><T as="h3">{t("{name} wants to ask you before they pay", { name: who.name })}</T><T>{t("If you say yes, they can send you a message and ask if it is real. You see only what they send. You can stop at any time.")}</T><Row><Button kind="solid" label={t("Yes, they can ask me")} onPress={yes} /><Button label={t("Not now")} onPress={() => setWho(null)} /></Row></Note>;
  if (!open) return <Button kind="quiet" label={t("I was sent an invitation")} onPress={() => setOpen(true)} />;
  return <View style={{ gap: 10 }}><Input label={t("Paste the link they sent you")} value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} /><Row><Button kind="solid" disabled={!link.trim()} label={t("Look who is asking")} onPress={look} /></Row></View>;
}
function Notify({ run }: { run: Run }) {
  const t = useT();
  const [denied, setDenied] = useState(false);
  useEffect(() => setDenied(false), []);
  if (pushState() !== "ready") return <Note tone="careful">{t("Phone alerts are not connected in this version of the app. Open this screen to see new questions.")}</Note>;
  return <Note><T>{t("Get told on this device when there is a question or an answer. The message itself is never shown on the lock screen.")}</T>{denied && <T tone="high" accessibilityRole="alert">{t("Your phone is blocking notifications from ScamGuard.")}</T>}<Row><Button label={t("Tell me on this device")} onPress={() => run(async () => { try { await followHere(); } catch (e) { if ((e as Error).message === "denied") { setDenied(true); return; } throw e; } })} /></Row></Note>;
}
