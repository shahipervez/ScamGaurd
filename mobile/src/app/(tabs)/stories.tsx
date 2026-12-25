import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Image, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Button, Failed, Rosette, Row, T, Tag, Waiting } from "../../components/Ui";
import { api, mediaUrl, type Schemas } from "../../lib/api";
import { useFormat, useT } from "../../lib/i18n";
import { SITE } from "../../lib/site";
import { useLoad } from "../../lib/store";
import { GUTTER, TOUCH, useColours } from "../../lib/theme";

type Card = Schemas["StoryCard"];

export default function Stories() {
  const t = useT();
  const c = useColours();
  const [type, setType] = useState("");
  const [list, setList] = useState<Card[]>([]);
  const [state, setState] = useState<"first" | "more" | "pull" | "failed" | "">("first");
  const next = useRef<number | null>(1);
  const turn = useRef(0);
  const types = useLoad(() => api.get("/api/v1/scam-types/"), []);
  const load = useCallback(async (page: number, how: "first" | "more" | "pull") => {
    const mine = ++turn.current;
    setState(how);
    try {
      const d = await api.get("/api/v1/stories/", { query: { page, ...(type ? { type } : {}) } });
      if (mine !== turn.current) return;
      next.current = d.next ? page + 1 : null;
      setList((old) => (page === 1 ? d.results : [...old, ...d.results.filter((x) => !old.some((o) => o.id === x.id))]));
      setState("");
    } catch { if (mine === turn.current) setState("failed"); }
  }, [type]);
  useEffect(() => { setList([]); load(1, "first"); }, [load]);
  const chips = [{ slug: "", name: t("All") }, ...(types.data ?? []).filter((x) => x.stories > 0)];
  return (
    <FlatList data={list} keyExtractor={(s) => s.id} renderItem={({ item }) => <Post s={item} />} style={{ backgroundColor: c.paper }} contentContainerStyle={{ paddingBottom: 40, width: "100%", maxWidth: 680, alignSelf: "center" }}
      onEndReachedThreshold={0.6} onEndReached={() => { if (!state && next.current) load(next.current, "more"); }}
      refreshControl={<RefreshControl refreshing={state === "pull"} onRefresh={() => load(1, "pull")} tintColor={c.ink} />}
      ListHeaderComponent={<View style={{ gap: 14, paddingTop: 14 }}>
        <Row style={{ paddingHorizontal: GUTTER, justifyContent: "space-between", flexWrap: "nowrap" }}><T style={{ flex: 1 }} tone="muted">{t("What happened, in their own words.")}</T><Button label={t("Tell yours")} onPress={() => { WebBrowser.openBrowserAsync(`${SITE}/stories/new`).catch(() => {}); }} /></Row>
        {chips.length > 2 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 4 }} accessibilityRole="tablist">
          {chips.map((x) => <Pressable key={x.slug} accessibilityRole="tab" accessibilityState={{ selected: type === x.slug }} onPress={() => setType(x.slug)} style={{ minHeight: TOUCH, justifyContent: "center", paddingHorizontal: 10, borderBottomWidth: 3, borderColor: type === x.slug ? c.thread : "transparent" }}><T as={type === x.slug ? "strong" : "body"}>{x.name}</T></Pressable>)}
        </ScrollView>}
      </View>}
      ListEmptyComponent={state === "" ? <T style={{ padding: GUTTER }}>{t("No stories here yet.")}</T> : undefined}
      ListFooterComponent={state === "failed" ? <View style={{ padding: GUTTER }}><Failed again={() => load(next.current ?? 1, list.length ? "more" : "first")} /></View> : state === "first" || state === "more" ? <Waiting /> : undefined} />
  );
}

function Post({ s }: { s: Card }) {
  const t = useT();
  const f = useFormat();
  const c = useColours();
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push(`/story/${s.id}`)} accessibilityRole="button" android_ripple={{ color: c.mark }} style={{ paddingHorizontal: GUTTER, paddingVertical: 20, borderBottomWidth: 1, borderColor: c.line, gap: 7 }}>
      <Row style={{ gap: 8 }}><T as="small"><T as="label" style={{ fontSize: 14.5 }}>{s.name || t("Anonymous")}</T>{s.district ? `  ${s.district.name}` : ""}{s.published_at ? `  ${f.date(s.published_at)}` : ""}</T>{s.is_sample && <Tag>{t("Sample")}</Tag>}</Row>
      <T as="h2">{s.title}</T>
      <T numberOfLines={4}>{s.excerpt}</T>
      {s.image && <Image source={{ uri: mediaUrl(s.image) }} accessibilityLabel={t("Evidence, with private details covered")} resizeMode="cover" style={{ width: "100%", height: 190, backgroundColor: c.wash }} />}
      <T as="small" tone="muted">{[s.scam_type?.name, s.amount_lost ? t("Lost {amount}", { amount: f.taka(s.amount_lost) }) : "", t("Comments: {n}", { n: f.number(s.comments) })].filter(Boolean).join("  ·  ")}</T>
      {s.cluster && s.cluster_stories > 1 && <Row><Rosette seed={s.cluster} size={36} /><T as="small" style={{ flexShrink: 1 }}>{t("{n} stories about the same scam", { n: f.number(s.cluster_stories) })}</T></Row>}
    </Pressable>
  );
}
