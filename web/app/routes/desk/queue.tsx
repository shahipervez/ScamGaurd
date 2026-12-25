import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api, type Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";

const STATUS: Record<string, string> = { received: "New", in_review: "In review", needs_info: "Waiting for the writer", open: "Open", credible: "Hidden during review" };
const KIND: Record<string, string> = { wrong: "This is wrong", owner: "I am the owner", takedown: "Takedown request", appeal: "Appeal", abuse: "Abuse" };

export default function Queue() {
  const t = useT();
  const f = useFormat();
  const go = useNavigate();
  const client = useQueryClient();
  const list = useRef<HTMLDivElement>(null);
  const q = useQuery({ queryKey: ["queue"], queryFn: () => api.get("/api/v1/desk/queue/"), refetchInterval: 60_000 });
  const comment = useMutation({ mutationFn: ({ id, approve }: { id: number; approve: boolean }) => api.post("/api/v1/desk/comments/{id}/", { path: { id }, body: { approve } }), onSuccess: () => client.invalidateQueries({ queryKey: ["queue"] }) });

  // j and k move, Enter opens, a approves, x rejects.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) || e.ctrlKey || e.metaKey) return;
      const rows = [...(list.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])], at = rows.indexOf(document.activeElement as HTMLElement);
      if (e.key === "j" || e.key === "k") { e.preventDefault(); rows[Math.min(rows.length - 1, Math.max(0, at + (e.key === "j" ? 1 : -1)))]?.focus(); }
      const row = rows[at];
      if (!row) return;
      if (e.key === "Enter" && row.dataset.open && e.target === row) go(row.dataset.open);
      if ((e.key === "a" || e.key === "x") && row.dataset.comment) comment.mutate({ id: +row.dataset.comment, approve: e.key === "a" });
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  if (q.isPending) return <p>{t("Loading the queue...")}</p>;
  if (q.isError) return <p className="error" role="alert">{t("The queue did not load.")} <button type="button" className="btn small" onClick={() => q.refetch()}>{t("Try again")}</button></p>;
  const { stories, comments, disputes } = q.data;
  return (
    <div ref={list}>
      <div className="section-head"><h1>{t("Queue")}</h1><p className="muted small">{t("Keys: j and k move, Enter opens, a approves, x rejects.")}</p></div>
      <section>
        <h2>{t("Corrections and disputes")} <span className="count num">{f.number(disputes.length)}</span></h2>
        {disputes.length ? disputes.map((d) => <DisputeRow key={d.id} d={d} />) : <p className="muted">{t("Nothing waiting.")}</p>}
      </section>
      <section>
        <h2>{t("Stories")} <span className="count num">{f.number(stories.length)}</span></h2>
        {stories.length ? stories.map((s) => (
          <article className="desk-row" key={s.id} data-row data-open={`/desk/stories/${s.id}`} tabIndex={0} aria-label={s.title}>
            <div><Link to={`/desk/stories/${s.id}`}><strong>{s.title}</strong></Link>
              <p className="small muted">{f.date(s.created_at)}, {t("pictures: {n}", { n: s.images })}, {t("numbers or links: {n}", { n: s.reports })}</p></div>
            <div className="flags">{s.flags.map((x) => <span className="tag" key={x} data-hot={/recovery|same text|used in/i.test(x) || undefined}>{x}</span>)}</div>
            <span className="tag state">{t(STATUS[s.status as string] ?? "")}</span>
          </article>
        )) : <p className="muted">{t("Nothing waiting.")}</p>}
      </section>
      <section>
        <h2>{t("Comments")} <span className="count num">{f.number(comments.length)}</span></h2>
        {comment.isError && <p className="error" role="alert">{t("That did not go through. Try again.")}</p>}
        {comments.length ? comments.map((c) => (
          <article className="desk-row" key={c.id} data-row data-comment={c.id} tabIndex={0} aria-label={t("Comment")}>
            <div><p>{c.text}</p>{c.public !== c.text && <p className="small"><span className="muted">{t("Will show as:")}</span> {c.public}</p>}
              <p className="small muted">{t("On")} <Link to={`/stories/${c.story}`}>{c.story_title}</Link></p></div>
            <div className="flags">{c.flags.map((x) => <span className="tag" key={x} data-hot={/recovery/i.test(x) || undefined}>{x}</span>)}</div>
            <div className="row"><button type="button" className="btn small" onClick={() => comment.mutate({ id: c.id, approve: true })}>{t("Approve")}</button><button type="button" className="btn quiet small" onClick={() => comment.mutate({ id: c.id, approve: false })}>{t("Reject")}</button></div>
          </article>
        )) : <p className="muted">{t("Nothing waiting.")}</p>}
      </section>
    </div>
  );
}

function DisputeRow({ d }: { d: Schemas["QueueDispute"] }) {
  const t = useT();
  const f = useFormat();
  const client = useQueryClient();
  const [note, setNote] = useState("");
  const [reply, setReply] = useState(false);
  const act = useMutation({ mutationFn: (action: "credible" | "uphold" | "reject") => api.post("/api/v1/desk/disputes/{id}/", { path: { id: d.id }, body: { action, note, publish_reply: reply } }), onSuccess: () => client.invalidateQueries({ queryKey: ["queue"] }) });
  return (
    <article className="desk-row wide" data-row tabIndex={0} aria-label={d.subject} data-open={d.link ?? undefined}>
      <div>
        <p><strong>{t(KIND[d.kind as string] ?? "")}</strong>: {d.link ? <Link to={d.link}>{d.subject}</Link> : d.subject}</p>
        <p className="pre">{d.message}</p>
        {d.reply && <label className="check"><input type="checkbox" checked={reply} onChange={(e) => setReply(e.target.checked)} /><span>{t("Publish their reply:")} “{d.reply}”</span></label>}
        {d.contact && <p className="small">{t("Contact:")} {d.contact}</p>}
        <input aria-label={t("Reason, for the log")} placeholder={t("Reason, for the log")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </div>
      <div>
        <span className="tag state">{t(STATUS[d.status as string] ?? "")}</span>
        <p className={d.late ? "error small" : "small muted"}>{d.late ? t("Late: due {date}", { date: f.date(d.due_at) }) : t("Due {date}", { date: f.date(d.due_at) })}</p>
        <div className="row">
          {d.status === "open" && <button type="button" className="btn small" disabled={act.isPending} onClick={() => act.mutate("credible")}>{t("Hide while we check")}</button>}
          <button type="button" className="btn small" disabled={act.isPending} onClick={() => act.mutate("uphold")}>{t("They are right")}</button>
          <button type="button" className="btn quiet small" disabled={act.isPending} onClick={() => act.mutate("reject")}>{t("Keep the record")}</button>
        </div>
        {act.isError && <p className="error" role="alert">{t("That did not go through. Try again.")}</p>}
      </div>
    </article>
  );
}
