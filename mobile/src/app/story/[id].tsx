import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Image, Pressable, Share, View } from "react-native";
import { CONTACT, PAYMENT, REACTION } from "../../../../web/app/lib/labels";
import { Button, Failed, Note, Rosette, Row, RowLink, Screen, T, Tag, Thread, Waiting } from "../../components/Ui";
import { api, ApiError, mediaUrl, type Schemas } from "../../lib/api";
import { useFormat, useT } from "../../lib/i18n";
import { SITE } from "../../lib/site";
import { useApp, useLoad } from "../../lib/store";
import { TOUCH, useColours } from "../../lib/theme";

const open = (path: string) => { WebBrowser.openBrowserAsync(SITE + path).catch(() => {}); };

export default function Story() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const f = useFormat();
  const c = useColours();
  const router = useRouter();
  const { saved, toggleSaved } = useApp();
  const got = useLoad(async () => {
    const path = { public_id: id };
    const [story, comments] = await Promise.all([api.get("/api/v1/stories/{public_id}/", { path }), api.get("/api/v1/stories/{public_id}/comments/", { path, query: { page_size: 50 } })]);
    return { story, comments: comments.results };
  }, [id]);
  if (!got.data) {
    const gone = got.error instanceof ApiError && got.error.status === 404;
    return <Screen>{got.busy ? <Waiting /> : gone ? <><T as="h1">{t("This story is not here")}</T><T>{t("It may be under review, or taken down.")}</T></> : <Failed again={got.again} />}</Screen>;
  }
  const { story: s, comments } = got.data;
  const facts = ([[t("Kind of scam"), s.scam_type?.name], [t("Money lost"), s.amount_lost ? f.taka(s.amount_lost) : ""], [t("How it began"), s.contact_way && t(CONTACT[s.contact_way]!)], [t("Paid with"), s.payment_method && t(PAYMENT[s.payment_method]!)], [t("District"), s.district?.name]] as [string, string][]).filter(([, v]) => v);
  const isSaved = saved.some((x) => x.id === s.id);
  return (
    <Screen>
      <Row style={{ gap: 8 }}><T as="small"><T as="label" style={{ fontSize: 14.5 }}>{s.name || t("Anonymous")}</T>{s.published_at ? `  ${f.date(s.published_at)}` : ""}</T>{s.is_sample && <Tag>{t("Sample")}</Tag>}</Row>
      <T as="h1">{s.title}</T>
      {s.is_sample && <Note>{t("This story is invented. It shows how a published story looks.")}</Note>}
      {s.body.split(/\n{2,}/).map((p, i) => <T key={i} style={{ fontSize: 17.5, lineHeight: 28 }}>{p}</T>)}
      {s.images.map((m) => <Image key={m.url} source={{ uri: mediaUrl(m.url) }} accessibilityLabel={t("Evidence, with private details covered")} resizeMode="contain" style={{ width: "100%", aspectRatio: m.width / m.height, backgroundColor: c.wash }} />)}
      <Row style={{ flexWrap: "nowrap", gap: 14, marginTop: 4 }}><Rosette seed={s.cluster ?? s.id} size={84} /><T style={{ flex: 1 }}><T as="h2">{f.number(s.people)}</T> {s.people === 1 ? t("person has told us about this scam") : t("people say this scam happened to them")}</T></Row>
      <View>{facts.map(([k, v]) => <View key={k} style={{ flexDirection: "row", gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: c.line }}><T tone="muted" style={{ width: 118 }}>{k}</T><T as="strong" style={{ flex: 1 }}>{v}</T></View>)}</View>
      {s.reported.map((r) => <Note key={r.shown} tone="careful"><T as="strong">{r.shown}</T><T>{t("Reported by {n} people", { n: f.number(r.reports) })}</T></Note>)}
      {s.steps.length > 0 && <View style={{ gap: 14, marginTop: 8 }}><T as="h2">{t("How it was done to them")}</T><Autopsy steps={s.steps} /></View>}
      <Reactions id={s.id} first={s.reactions} mine={s.mine} />
      <Row>
        <Button grow label={t("Share this story")} onPress={() => { Share.share({ message: `${s.title}\n${SITE}/stories/${s.id}` }).catch(() => {}); }} />
        <Button grow label={isSaved ? t("Saved") : t("Save")} accessibilityState={{ selected: isSaved }} kind={isSaved ? "solid" : "line"} onPress={() => toggleSaved({ id: s.id, title: s.title })} />
      </Row>
      <View style={{ gap: 4 }}>
        <T as="h2">{t("Comments: {n}", { n: f.number(comments.length) })}</T>
        {comments.map((x) => <View key={x.id} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }}><T as="small"><T as="label" style={{ fontSize: 14.5 }}>{x.name || t("Anonymous")}</T>  {f.date(x.created_at)}</T><T>{x.text}</T></View>)}
        <Row><Button label={t("Write a comment on the site")} onPress={() => open(`/stories/${s.id}#comments`)} /></Row>
      </View>
      {s.related.length > 0 && <View><T as="h2">{t("More like this")}</T>{s.related.map((r) => <RowLink key={r.id} title={r.title} onPress={() => router.push(`/story/${r.id}`)} />)}</View>}
      <Row>{([["wrong", "This is wrong"], ["owner", "I am the owner"], ["abuse", "Report abuse"]] as const).map(([kind, label]) => <Button key={kind} kind="quiet" label={t(label)} onPress={() => open(`/dispute?type=story&id=${s.id}&kind=${kind}`)} />)}</Row>
    </Screen>
  );
}

/** The scam taken apart along the security thread. Where it could have been stopped, the thread is cut. */
function Autopsy({ steps }: { steps: Schemas["Step"][] }) {
  const t = useT();
  const c = useColours();
  return (
    <View accessibilityRole="list">
      {steps.map((s, i) => (
        <View key={i}>
          <View style={{ paddingLeft: 22, paddingBottom: 18, gap: 3 }}><Thread /><T>{s.text}</T>{s.trick !== "none" && <T as="small" tone="muted">{t("The trick:")} <T as="label" style={{ fontSize: 14.5 }}>{t(s.trick_name)}</T></T>}</View>
          {s.could_stop && <View style={{ marginBottom: 14, marginTop: -4, paddingVertical: 12, borderTopWidth: 2, borderBottomWidth: 2, borderColor: c.clear, gap: 3 }}><T as="h3" tone="clear">{t("It could have stopped here")}</T>{s.stop_tip ? <T>{s.stop_tip}</T> : null}</View>}
        </View>
      ))}
    </View>
  );
}

function Reactions({ id, first, mine }: { id: string; first: Schemas["ReactionCounts"]; mine?: string[] }) {
  const t = useT();
  const f = useFormat();
  const c = useColours();
  const [counts, setCounts] = useState(first);
  const [on, setOn] = useState(new Set(mine ?? []));
  const [failed, setFailed] = useState(false);
  const press = async (kind: "same" | "helped" | "strong") => {
    const next = !on.has(kind);
    const flip = (add: boolean) => setOn((s) => { const n = new Set(s); if (add) n.add(kind); else n.delete(kind); return n; });
    flip(next); setFailed(false);
    try { setCounts(await api.post("/api/v1/stories/{public_id}/react/", { path: { public_id: id }, body: { kind, on: next } })); } catch { flip(!next); setFailed(true); }
  };
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      {(["same", "helped", "strong"] as const).map((k) => (
        <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: on.has(k) }} onPress={() => press(k)} style={{ minHeight: TOUCH, paddingHorizontal: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderWidth: 1.5, borderColor: on.has(k) ? c.ink : c.control, backgroundColor: on.has(k) ? c.ink : "transparent", borderRadius: 24 }}>
          <T as="label" style={on.has(k) && { color: c.sheet }}>{t(REACTION[k]!)}</T><T as="label" style={on.has(k) && { color: c.sheet }}>{f.number(counts[k])}</T>
        </Pressable>
      ))}
      {failed && <T tone="high" accessibilityRole="alert">{t("That did not go through. Try again.")}</T>}
    </View>
  );
}
