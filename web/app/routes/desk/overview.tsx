import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { api } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { useAbilities } from "./layout";

const DAY = 864e5;

/** What is waiting, oldest promise first. Each part shows only to a role that can act on it, and the API checks that again. */
export default function Overview() {
  const t = useT();
  const f = useFormat();
  const can = useAbilities();
  const mod = can.includes("moderate"), src = can.includes("sources"), notes = can.includes("trends");
  const queue = useQuery({ queryKey: ["queue"], queryFn: () => api.get("/api/v1/desk/queue/"), refetchInterval: 60_000, enabled: mod });
  const held = useQuery({ queryKey: ["items", "held", 1], queryFn: () => api.get("/api/v1/desk/items/", { query: { status: "held", page: 1 } }), enabled: mod });
  const patterns = useQuery({ queryKey: ["patterns"], queryFn: () => api.get("/api/v1/desk/patterns/"), enabled: mod });
  const sources = useQuery({ queryKey: ["sources"], queryFn: () => api.get("/api/v1/desk/sources/"), enabled: src });
  const trends = useQuery({ queryKey: ["trends"], queryFn: () => api.get("/api/v1/desk/trends/"), enabled: notes });
  const numbers = useQuery({ queryKey: ["numbers", "30"], queryFn: () => api.get("/api/v1/numbers/", { query: { since: "30" } }) });

  const tile = (to: string, label: string, q: { isPending: boolean; isError: boolean }, value: number | undefined, note?: ReactNode, hot = false) => (
    <Link className="tile" to={to} data-hot={hot || undefined}><span>{label}</span><strong className="num">{q.isError ? "!" : value === undefined ? "…" : f.number(value)}</strong><small>{q.isError ? t("Did not load.") : note}</small></Link>
  );
  const waiting = queue.data ? [
    ...queue.data.disputes.map((d) => ({ key: `d${d.id}`, to: "/desk/queue", title: d.subject, kind: t("Correction"), when: d.late ? t("Late: due {date}", { date: f.date(d.due_at) }) : t("Due {date}", { date: f.date(d.due_at) }), late: d.late, order: +new Date(d.due_at) })),
    ...queue.data.stories.map((s) => { const due = +new Date(s.created_at) + 2 * DAY; return { key: s.id, to: `/desk/stories/${s.id}`, title: s.title, kind: t("Story"), when: t("Sent {date}", { date: f.date(s.created_at) }), late: due < Date.now(), order: due }; }),
  ].sort((a, b) => a.order - b.order).slice(0, 8) : [];
  const late = queue.data?.disputes.filter((d) => d.late).length ?? 0;
  const failing = sources.data?.sources.filter((s) => s.health === "failing").length;
  const off = sources.data?.services.filter((s) => !s.connected) ?? [];
  const drafts = trends.data?.results.filter((x) => !x.approved).length;
  return (
    <div>
      <div className="section-head"><h1>{t("Admin Dashboard")}</h1>{mod && <Link className="btn small solid" to="/desk/queue">{t("Open the queue")}</Link>}</div>
      <div className="tiles">
        {mod && <>
          {tile("/desk/queue", t("Stories to read"), queue, queue.data?.stories.length, t("Usually read within two days"))}
          {tile("/desk/queue", t("Corrections"), queue, queue.data?.disputes.length, late ? t("{n} late", { n: f.number(late) }) : t("None late"), late > 0)}
          {tile("/desk/queue", t("Comments"), queue, queue.data?.comments.length, t("Waiting for approval"))}
          {tile("/desk/news", t("News held back"), held, held.data?.count, t("Needs a person to decide"))}
          {tile("/desk/patterns", t("Early patterns"), patterns, patterns.data?.patterns.length, t("Reports that look alike"))}
        </>}
        {src && tile("/desk/sources", t("Sources failing"), sources, failing, sources.data && t("{n} in total", { n: f.number(sources.data.sources.length) }), !!failing)}
        {notes && tile("/desk/trends", t("Weekly notes"), trends, drafts, t("Drafts to approve"))}
        {numbers.data && tile("/research", t("News cases, last 30 days"), numbers, numbers.data.media.total, t("Public on the site"))}
      </div>
      {mod && <section>
        <h2>{t("Waiting longest")}</h2>
        {queue.isPending && <p>{t("Loading...")}</p>}
        {queue.isError && <p className="error" role="alert">{t("The queue did not load.")} <button type="button" className="btn small" onClick={() => queue.refetch()}>{t("Try again")}</button></p>}
        {queue.data && (waiting.length ? <ul className="waiting">{waiting.map((w) => <li key={w.key}><span className="tag state">{w.kind}</span><Link to={w.to}>{w.title}</Link><span className={w.late ? "error small" : "small muted"}>{w.when}</span></li>)}</ul> : <p className="muted">{t("Nothing waiting.")}</p>)}
      </section>}
      {src && off.length > 0 && <section><h2>{t("Not connected yet")}</h2><p className="muted">{t("The site works without these. Each adds something once its key is set.")}</p><ul className="waiting">{off.map((s) => <li key={s.name}><strong>{s.name}</strong><span className="small muted">{s.without}</span></li>)}</ul></section>}
    </div>
  );
}
