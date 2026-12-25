import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Field } from "~/components/Field";
import { api, type ApiError, type Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";

type Source = Schemas["SourceRow"];
const HEALTH: Record<string, string> = { ok: "Working", failing: "Failing", waiting: "Not run yet", off: "Off" };
const RUN: Record<string, string> = { running: "Running", ok: "OK", failed: "Failed", not_connected: "Not connected", quota: "Quota used up" };
const KIND: Record<string, string> = { rss: "RSS feed", news_sitemap: "News sitemap", gdelt: "GDELT", youtube_channel: "YouTube channel", youtube_search: "YouTube search", facebook_page: "Facebook page", manual: "Pasted links" };
const QUOTA: Record<string, string> = { youtube: "YouTube units today", "youtube-search": "YouTube searches today" };

/** What staff should see first: a source without its key is neither working nor failing. */
const state = (s: Source) => (s.enabled && s.runs[0]?.status === "not_connected" ? "not_connected" : s.health);

export default function Sources() {
  const t = useT();
  const f = useFormat();
  const q = useQuery({ queryKey: ["sources"], queryFn: () => api.get("/api/v1/desk/sources/"), refetchInterval: 30_000 });
  const [adding, setAdding] = useState(false);
  if (q.isPending) return <p>{t("Loading...")}</p>;
  if (q.isError) return <p className="error" role="alert">{t("The list did not load.")} <button type="button" className="btn small" onClick={() => q.refetch()}>{t("Try again")}</button></p>;
  const { sources, quota, services } = q.data;
  const order = ["failing", "ok", "waiting", "not_connected", "off"];
  const rows = sources.toSorted((a, b) => order.indexOf(state(a)) - order.indexOf(state(b)));
  const n = (k: string) => sources.filter((s) => state(s) === k).length;
  return (
    <div>
      <div className="section-head"><h1>{t("Sources")}</h1><button type="button" className="btn small" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? t("Close") : t("Add a source")}</button></div>
      <p>{t("{ok} working, {bad} failing, {nc} not connected, {off} off.", { ok: f.number(n("ok")), bad: f.number(n("failing")), nc: f.number(n("not_connected")), off: f.number(n("off")) })}</p>
      {adding && <Add done={() => setAdding(false)} />}
      <div className="sources">{rows.map((s) => <Row key={s.id} s={s} />)}</div>
      <div className="desk-two">
        <section><h2>{t("Quota")}</h2>
          {quota.map((x) => <p key={x.service}><label>{t(QUOTA[x.service] ?? x.service)}: <b className="num">{f.number(x.used)}</b> / <span className="num">{f.number(x.limit)}</span><meter min={0} max={x.limit} high={x.limit * 0.8} value={x.used} /></label></p>)}
          <p className="small muted">{t("Resets at midnight Pacific time. We stop at 90%.")}</p></section>
        <section><h2>{t("Outside services")}</h2>
          <ul className="services">{services.map((s) => <li key={s.name}><strong>{s.name}</strong> <span className="tag" data-state={s.connected ? "ok" : "off"}>{s.connected ? t("Connected") : t("Not connected")}</span>{!s.connected && <p className="small muted">{t("Works without it:")} {s.without} <code>{s.setting}</code></p>}</li>)}</ul></section>
      </div>
    </div>
  );
}

function Row({ s }: { s: Source }) {
  const t = useT();
  const f = useFormat();
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ["sources"] });
  const run = useMutation({ mutationFn: () => api.post("/api/v1/desk/sources/{id}/run/", { path: { id: s.id } }), onSuccess: refresh });
  const save = useMutation({ mutationFn: (body: Partial<Pick<Source, "enabled" | "trusted" | "interval_minutes" | "address">>) => api.patch("/api/v1/desk/sources/{id}/", { path: { id: s.id }, body }), onSuccess: refresh });
  const last = s.runs[0], st = state(s);
  const errors = Object.values((save.error as ApiError | null)?.fields ?? {});
  return (
    <details className="source" data-state={st}>
      <summary><span className="dot" aria-hidden="true" /><strong>{s.name}</strong><span className="muted small">{t(KIND[s.kind] ?? "")}</span><span className="state">{t(HEALTH[st] ?? RUN[st] ?? "")}</span>
        <span className="small muted">{last && last.status !== "ok" && last.message ? `${last.message} ${f.date(last.started_at, true)}` : last ? t("{found} found, {held} held, {time}", { found: f.number(last.fetched ?? 0), held: f.number(last.held ?? 0), time: f.date(last.started_at, true) }) : s.note}</span></summary>
      <div className="source-body">
        {s.note && <p>{s.note}</p>}
        <form onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget); save.mutate({ address: String(d.get("address")), interval_minutes: Number(d.get("interval")) }); }}>
          {s.kind !== "manual" && <Field label={s.kind === "youtube_search" ? t("Search words, separated by |") : t("Address")}>{(p) => <input {...p} name="address" defaultValue={s.address} maxLength={500} />}</Field>}
          <Field label={t("Minutes between runs")}>{(p) => <input {...p} name="interval" type="number" min={15} max={10080} defaultValue={s.interval_minutes} />}</Field>
          <label className="check"><input type="checkbox" checked={s.trusted} onChange={(e) => save.mutate({ trusted: e.target.checked })} /><span>{t("Trusted: clear items publish themselves")}</span></label>
          <div className="row"><button className="btn small">{t("Save")}</button>
            <button type="button" className="btn small" onClick={() => save.mutate({ enabled: !s.enabled })}>{s.enabled ? t("Switch off") : t("Switch on")}</button>
            {s.kind !== "manual" && <button type="button" className="btn solid small" disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? t("Running...") : t("Run now")}</button>}</div>
          {save.isSuccess && <p role="status" className="small">{t("Saved.")}</p>}
          {(save.isError || run.isError) && <p className="error" role="alert">{errors.join(" ") || t("That did not go through. Try again.")}</p>}
        </form>
        {s.runs.length > 0 && <div className="scroll" role="region" tabIndex={0} aria-label={t("Latest runs")}><table><thead><tr><th>{t("Run")}</th><th>{t("Result")}</th><th>{t("Found")}</th><th>{t("New")}</th><th>{t("Held")}</th><th>{t("Seen before")}</th><th>{t("Other news")}</th></tr></thead>
          <tbody>{s.runs.map((r) => <tr key={r.id}><td>{f.date(r.started_at, true)}</td><td>{t(RUN[r.status as string] ?? "")}{r.message && <span className="small muted">. {r.message}</span>}</td>{[r.fetched, r.published, r.held, r.duplicates, r.irrelevant].map((x, i) => <td className="num" key={i}>{f.number(x ?? 0)}</td>)}</tr>)}</tbody></table></div>}
      </div>
    </details>
  );
}

function Add({ done }: { done: () => void }) {
  const t = useT();
  const client = useQueryClient();
  const add = useMutation({ mutationFn: (d: FormData) => api.post("/api/v1/desk/sources/", { body: {
    name: String(d.get("name")), slug: String(d.get("name")).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `source-${Date.now()}`,
    kind: d.get("kind") as "rss", address: String(d.get("address")), region: d.get("region") as "bd", trusted: false } }), onSuccess: () => { client.invalidateQueries({ queryKey: ["sources"] }); done(); } });
  const errors = (add.error as ApiError | null)?.fields ?? {};
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); add.mutate(new FormData(e.currentTarget)); };
  return (
    <form className="add-source" onSubmit={submit}>
      <Field label={t("Name")} error={errors.name ?? errors.slug}>{(p) => <input {...p} name="name" required maxLength={80} />}</Field>
      <Field label={t("Method")}>{(p) => <select {...p} name="kind">{["rss", "news_sitemap", "youtube_channel", "youtube_search"].map((k) => <option key={k} value={k}>{t(KIND[k]!)}</option>)}</select>}</Field>
      <Field label={t("Address")} hint={t("Feed link, @channel or search words.")} error={errors.address}>{(p) => <input {...p} name="address" required maxLength={500} />}</Field>
      <Field label={t("Region")}>{(p) => <select {...p} name="region"><option value="bd">{t("Bangladesh")}</option><option value="world">{t("World")}</option></select>}</Field>
      <p className="small muted">{t("A new source starts untrusted, so everything it finds waits for a moderator.")}</p>
      <button className="btn solid small" disabled={add.isPending}>{t("Add a source")}</button>
      {add.isError && Object.keys(errors).length === 0 && <p className="error" role="alert">{t("That did not go through. Try again.")}</p>}
    </form>
  );
}
