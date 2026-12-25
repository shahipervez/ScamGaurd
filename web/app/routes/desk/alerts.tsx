import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Field } from "~/components/Field";
import { api, type ApiError, type Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { useAbilities } from "./layout";

type Alert = Schemas["DeskAlert"];
const BLANK = { title: "", body: "", urgent: false, scam_type: null as string | null, district: null as string | null };
const KEY = ["desk-alerts"];

export default function DeskAlerts() {
  const t = useT();
  const q = useQuery({ queryKey: KEY, queryFn: () => api.get("/api/v1/desk/alerts/") });
  const [edit, setEdit] = useState<Alert | null>(null);
  const drafts = q.data?.results.filter((a) => a.status === "draft") ?? [];
  const sent = q.data?.results.filter((a) => a.status === "sent") ?? [];
  return (
    <div>
      <h1>{t("Alerts")}</h1>
      <p className="muted">{t("Say what is happening and what to do. No names, numbers or links. An urgent alert goes out at once to everyone it fits, so an admin has to send it.")}</p>
      <Write key={edit?.id ?? "new"} alert={edit} done={() => setEdit(null)} />
      {q.isPending && <p>{t("Loading...")}</p>}
      {q.isError && <p className="error" role="alert">{t("The list did not load.")} <button type="button" className="btn small" onClick={() => q.refetch()}>{t("Try again")}</button></p>}
      {drafts.length > 0 && <section><h2>{t("Drafts")} <span className="count">{drafts.length}</span></h2>{drafts.map((a) => <Row key={a.id} a={a} edit={() => { setEdit(a); scrollTo({ top: 0 }); }} />)}</section>}
      {sent.length > 0 && <section><h2>{t("Sent")}</h2>{sent.map((a) => <Row key={a.id} a={a} />)}</section>}
      {q.data?.count === 0 && <p className="empty">{t("No alerts yet.")}</p>}
    </div>
  );
}

function Write({ alert, done }: { alert: Alert | null; done: () => void }) {
  const t = useT();
  const client = useQueryClient();
  const [v, setV] = useState(alert ? { title: alert.title, body: alert.body, urgent: alert.urgent ?? false, scam_type: alert.scam_type ?? null, district: alert.district ?? null } : BLANK);
  const types = useQuery({ queryKey: ["types"], queryFn: () => api.get("/api/v1/scam-types/"), staleTime: Infinity });
  const places = useQuery({ queryKey: ["districts"], queryFn: () => api.get("/api/v1/districts/"), staleTime: Infinity });
  const save = useMutation({
    mutationFn: () => alert ? api.patch("/api/v1/desk/alerts/{public_id}/", { path: { public_id: alert.id }, body: v }) : api.post("/api/v1/desk/alerts/", { body: v }),
    onSuccess: () => { setV(BLANK); done(); return client.invalidateQueries({ queryKey: KEY }); } });
  const errors = (save.error as ApiError | null)?.fields ?? {};
  return (
    <form className="decide" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <h2>{alert ? t("Edit draft") : t("Write an alert")}</h2>
      <Field label={t("Title")} error={errors.title}>{(p) => <input {...p} required maxLength={120} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />}</Field>
      <Field label={t("What is happening, and what to do")} error={errors.body}>{(p) => <textarea {...p} required maxLength={500} rows={3} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} />}</Field>
      <div className="two">
        <Field label={t("Kind of scam")}>{(p) => <select {...p} value={v.scam_type ?? ""} onChange={(e) => setV({ ...v, scam_type: e.target.value || null })}><option value="">{t("Any")}</option>{types.data?.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select>}</Field>
        <Field label={t("District")}>{(p) => <select {...p} value={v.district ?? ""} onChange={(e) => setV({ ...v, district: e.target.value || null })}><option value="">{t("The whole country")}</option>{places.data?.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select>}</Field>
      </div>
      <label className="check"><input type="checkbox" checked={v.urgent} onChange={(e) => setV({ ...v, urgent: e.target.checked })} /> {t("Urgent: email at once and show at the top of every page for two days")}</label>
      <div className="row"><button className="btn solid small" disabled={save.isPending}>{t("Save draft")}</button>{alert && <button type="button" className="btn small quiet" onClick={done}>{t("Cancel")}</button>}
        {save.isError && !errors.title && !errors.body && <span className="error" role="alert">{t("That did not go through. Try again.")}</span>}</div>
    </form>
  );
}

function Row({ a, edit }: { a: Alert; edit?: () => void }) {
  const t = useT();
  const f = useFormat();
  const client = useQueryClient();
  const admin = useAbilities().includes("alerts");
  const [sure, setSure] = useState(false);
  const act = useMutation({ mutationFn: async (what: "send" | "delete") => { if (what === "send") await api.post("/api/v1/desk/alerts/{public_id}/send/", { path: { public_id: a.id } }); else await api.del("/api/v1/desk/alerts/{public_id}/", { path: { public_id: a.id } }); }, onSuccess: () => client.invalidateQueries({ queryKey: KEY }) });
  const went = Object.entries(a.delivery ?? {});
  return (
    <div className="desk-row">
      <div><h3>{a.title}</h3><p>{a.body}</p></div>
      <div className="small">
        <p>{a.urgent && <span className="tag urgent">{t("Urgent")}</span>} {[a.scam_type, a.district].filter(Boolean).join(", ") || t("Everyone")}</p>
        <p className="muted">{a.by} · {f.date(a.sent_at ?? a.created_at, true)}</p>
        {a.status === "sent" && <p>{went.length ? went.map(([k, n]) => `${k.replace(/_/g, " ")}: ${n}`).join(", ") : t("Shown on the site.")}</p>}
      </div>
      {edit && <div className="row">
        {a.urgent && !admin ? <span className="muted small">{t("Waiting for an admin")}</span>
          : sure ? <><button type="button" className="btn small alarm" disabled={act.isPending} onClick={() => act.mutate("send")}>{t("Yes, send now")}</button><button type="button" className="btn small quiet" onClick={() => setSure(false)}>{t("Wait")}</button></>
          : <button type="button" className="btn small solid" onClick={() => setSure(true)}>{t("Send")}</button>}
        {!sure && <><button type="button" className="btn small" onClick={edit}>{t("Edit")}</button><button type="button" className="btn small quiet" onClick={() => act.mutate("delete")}>{t("Delete")}</button></>}
        {act.isError && <span className="error" role="alert">{t("That did not go through. Try again.")}</span>}
      </div>}
    </div>
  );
}
