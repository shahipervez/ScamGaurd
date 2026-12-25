import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type ApiError, type Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { LEGAL } from "~/lib/labels";

type Item = Schemas["DeskItem"];
type Status = "held" | "published" | "rejected";

export default function News() {
  const t = useT();
  const f = useFormat();
  const [status, setStatus] = useState<Status>("held");
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["items", status, page], queryFn: () => api.get("/api/v1/desk/items/", { query: { status, page } }) });
  const types = useQuery({ queryKey: ["types"], queryFn: () => api.get("/api/v1/scam-types/"), staleTime: Infinity });
  return (
    <div>
      <div className="section-head"><h1>{t("News")}</h1>
        <label className="row"><span>{t("Show")}</span><select value={status} onChange={(e) => { setStatus(e.target.value as Status); setPage(1); }}><option value="held">{t("Waiting")}</option><option value="published">{t("Published")}</option><option value="rejected">{t("Rejected")}</option></select></label></div>
      <p className="muted">{t("Items publish themselves only when the source is trusted, the headline is clearly about a scam, and it holds no name or number. The rest wait here.")}</p>
      {q.isPending && <p>{t("Loading...")}</p>}
      {q.isError && <p className="error" role="alert">{t("The list did not load.")} <button type="button" className="btn small" onClick={() => q.refetch()}>{t("Try again")}</button></p>}
      {q.data?.results.map((i) => <Row key={i.id} item={i} types={types.data ?? []} />)}
      {q.data?.count === 0 && <p className="empty">{t("Nothing waiting.")}</p>}
      {q.data && (q.data.next || page > 1) && <p className="row">{page > 1 && <button type="button" className="btn small" onClick={() => setPage(page - 1)}>{t("Back")}</button>}{q.data.next && <button type="button" className="btn small" onClick={() => setPage(page + 1)}>{t("More")}</button>}<span className="muted small">{t("{n} in total", { n: f.number(q.data.count) })}</span></p>}
    </div>
  );
}

function Row({ item, types }: { item: Item; types: Schemas["TypeOption"][] }) {
  const t = useT();
  const f = useFormat();
  const client = useQueryClient();
  const [title, setTitle] = useState(item.title);
  const [type, setType] = useState(item.scam_type);
  const [who, setWho] = useState("");
  const act = useMutation({
    mutationFn: (action: "publish" | "reject") => api.post("/api/v1/desk/items/{public_id}/decide/", { path: { public_id: item.id }, body: {
      action, title, scam_type: type || null, ...(who === "nobody" ? { no_name: true } : who ? { legal_status: who as "alleged" } : {}) } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["items"] }) });
  const errors = Object.values((act.error as ApiError | null)?.fields ?? {});
  return (
    <article className="desk-row wide" aria-label={item.title}>
      <div>
        <p className="small muted">{item.source}, {item.published_at && f.date(item.published_at)}, {t("score {n}", { n: f.number(Math.round((item.relevance ?? 0) * 100)) })}. <a href={item.url} rel="noopener nofollow external" target="_blank">{t("Open the source")}</a></p>
        <textarea aria-label={t("Headline")} lang={item.language === "bn" ? "bn" : undefined} rows={2} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} />
        <p className="flags">{item.flags.map((x) => <span className="tag" key={x} data-hot={/person|Contains/.test(x) || undefined}>{x}</span>)}</p>
      </div>
      <div>
        <select aria-label={t("Kind of scam")} value={type} onChange={(e) => setType(e.target.value)}><option value="">{t("Kind of scam: not set")}</option>{types.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select>
        {item.names_person && (
          <select aria-label={t("Person in the headline")} value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">{t("Does it name a person?")}</option><option value="nobody">{t("No, it names nobody")}</option>
            {Object.entries(LEGAL).map(([k, v]) => <option key={k} value={k}>{t("Yes, and the source says: {status}", { status: t(v) })}</option>)}
          </select>
        )}
        <div className="row">
          {item.status !== "published" && <button type="button" className="btn small" disabled={act.isPending} onClick={() => act.mutate("publish")}>{t("Publish")}</button>}
          {item.status !== "rejected" && <button type="button" className="btn quiet small" disabled={act.isPending} onClick={() => act.mutate("reject")}>{item.status === "published" ? t("Take down") : t("Reject")}</button>}
        </div>
        {act.isError && <p className="error" role="alert">{errors.join(" ") || t("That did not go through. Try again.")}</p>}
      </div>
    </article>
  );
}
