import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { Field } from "~/components/Field";
import { useName } from "~/components/Stories";
import { api, ApiError, type Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";

type Story = Schemas["DeskStory"];

export default function DeskStory() {
  const { id = "" } = useParams();
  const t = useT();
  const q = useQuery({ queryKey: ["desk", id], queryFn: () => api.get("/api/v1/desk/stories/{public_id}/", { path: { public_id: id } }), refetchOnWindowFocus: false, staleTime: 240_000 });
  if (q.isPending) return <p>{t("Loading...")}</p>;
  if (q.isError) return <p className="error">{t("This story did not load. It may have been withdrawn.")}</p>;
  return <Editor key={id} story={q.data} />;
}

function Editor({ story }: { story: Story }) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const client = useQueryClient();
  const path = { public_id: story.id };
  const [draft, setDraft] = useState({ public_title: story.public_title ?? "", public_body: story.public_body ?? "", scam_type: story.scam_type, steps: story.steps });
  const [note, setNote] = useState("");
  const [contact, setContact] = useState("");
  const types = useQuery({ queryKey: ["types"], queryFn: () => api.get("/api/v1/scam-types/") });
  const keep = (s: Story) => { client.setQueryData(["desk", story.id], s); client.invalidateQueries({ queryKey: ["queue"] }); };
  const save = useMutation({ mutationFn: () => api.patch("/api/v1/desk/stories/{public_id}/", { path, body: draft }),
    onSuccess: (s) => { keep(s); setDraft({ public_title: s.public_title ?? "", public_body: s.public_body ?? "", scam_type: s.scam_type, steps: s.steps }); } });
  const decide = useMutation({ mutationFn: async (action: string) => {
    if (action === "publish") await save.mutateAsync();
    return api.post("/api/v1/desk/stories/{public_id}/decide/", { path, body: { action, note } });
  }, onSuccess: keep });
  const step = (i: number, change: Partial<Story["steps"][number]>) => setDraft({ ...draft, steps: draft.steps.map((s, j) => (j === i ? { ...s, ...change } : s)) });
  const move = (i: number, by: number) => { const s = [...draft.steps]; const [x] = s.splice(i, 1); s.splice(i + by, 0, x!); setDraft({ ...draft, steps: s }); };
  const error = (decide.error ?? save.error) as ApiError | null;
  const problems = (error?.data as { detail?: string[] } | undefined)?.detail;
  return (
    <div className="desk-story">
      <p><Link to="/desk/queue">{t("Back to the queue")}</Link></p>
      <div className="section-head"><h1>{story.private_title}</h1><span className="tag state">{t(({ received: "New", in_review: "In review", needs_info: "Waiting for the writer", published: "Published", rejected: "Not published", withdrawn: "Withdrawn" } as Record<string, string>)[story.status as string] ?? "")}</span></div>
      {story.flags.length > 0 && <div className="flags">{story.flags.map((x) => <span className="tag" key={x}>{x}</span>)}</div>}
      <div className="desk-two">
        <section className="private">
          <h2>{t("What they wrote")} <span className="muted small">{t("private")}</span></h2>
          <p className="pre">{story.private_body}</p>
          {story.reporter_answer && <><h3>{t("Their answer")}</h3><p className="pre">{story.reporter_answer}</p></>}
          <p className="small muted">{[story.payment_method, story.contact_way, story.amount_lost ? f.taka(story.amount_lost) : "", story.district, story.incident_date].filter(Boolean).join(", ")}</p>
          {story.has_contact && (contact ? <p>{t("Contact:")} <strong>{contact}</strong></p>
            : <button type="button" className="btn quiet small" onClick={async () => setContact((await api.post("/api/v1/desk/stories/{public_id}/contact/", { path })).contact)}>{t("Show contact (this is logged)")}</button>)}
        </section>
        <section>
          <h2>{t("What everyone will see")}</h2>
          <Field label={t("Title")}>{(p) => <input {...p} value={draft.public_title} maxLength={160} onChange={(e) => setDraft({ ...draft, public_title: e.target.value })} />}</Field>
          <Field label={t("Story")} hint={t("Names, numbers, addresses and links are removed again when you save.")}>{(p) => <textarea {...p} rows={10} value={draft.public_body} onChange={(e) => setDraft({ ...draft, public_body: e.target.value })} />}</Field>
          <Field label={t("Kind of scam")}>{(p) => <select {...p} value={draft.scam_type ?? ""} onChange={(e) => setDraft({ ...draft, scam_type: e.target.value || null })}><option value="">{t("Choose one")}</option>{types.data?.map((x) => <option key={x.slug} value={x.slug}>{name(x)}</option>)}</select>}</Field>
        </section>
      </div>
      <section>
        <h2>{t("Timeline")}</h2>
        <p className="muted small">{t("Drafted from their words. Name the trick at each step and mark the one moment it could have been stopped.")}</p>
        <ol className="step-edit">
          {draft.steps.map((s, i) => (
            <li key={i}>
              <textarea aria-label={t("Step {n}", { n: i + 1 })} rows={2} value={s.text} maxLength={400} onChange={(e) => step(i, { text: e.target.value })} />
              <select aria-label={t("Trick at step {n}", { n: i + 1 })} value={s.trick} onChange={(e) => step(i, { trick: e.target.value as typeof s.trick })}>{Object.entries(story.tricks).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
              <label className="check"><input type="checkbox" checked={s.could_stop ?? false} onChange={(e) => step(i, { could_stop: e.target.checked })} /><span>{t("Could have stopped here")}</span></label>
              {s.could_stop && <input aria-label={t("What would have stopped it")} placeholder={t("What would have stopped it")} maxLength={300} value={s.stop_tip ?? ""} onChange={(e) => step(i, { stop_tip: e.target.value })} />}
              <div className="row"><button type="button" className="btn quiet small" disabled={!i} onClick={() => move(i, -1)}>{t("Up")}</button><button type="button" className="btn quiet small" disabled={i === draft.steps.length - 1} onClick={() => move(i, 1)}>{t("Down")}</button><button type="button" className="btn quiet small" onClick={() => setDraft({ ...draft, steps: draft.steps.filter((_, j) => j !== i) })}>{t("Remove")}</button></div>
            </li>
          ))}
        </ol>
        <button type="button" className="btn small" onClick={() => setDraft({ ...draft, steps: [...draft.steps, { text: "", trick: "none", could_stop: false, stop_tip: "" }] })}>{t("Add a step")}</button>
      </section>
      {story.evidence.length > 0 && <section><h2>{t("Pictures")}</h2>{story.evidence.map((e) => <Evidence key={e.id} first={e} />)}</section>}
      {story.reports.length > 0 && <section><h2>{t("Numbers, pages and links")}</h2><p className="muted small">{t("Shown to the public only when two different people have an approved report.")}</p>{story.reports.map((r) => <Report key={r.id} first={r} />)}</section>}
      <section className="decide">
        <h2>{t("Decision")}</h2>
        {story.problems.length > 0 && <ul className="note warn">{story.problems.map((p) => <li key={p}>{t(p)}</li>)}</ul>}
        <Field label={t("Message to the writer")} hint={t("Needed when you ask for more or do not publish.")} error={error?.fields?.note}>{(p) => <textarea {...p} rows={2} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />}</Field>
        {error && !error.fields?.note && <div className="error" role="alert">{Array.isArray(problems) ? problems.map((p) => <p key={p}>{t(p)}</p>) : t("That did not go through. Try again.")}</div>}
        {save.isSuccess && !decide.isPending && !error && <p role="status">{t("Saved.")}</p>}
        <div className="row">
          <button type="button" className="btn" disabled={save.isPending} onClick={() => save.mutate()}>{t("Save")}</button>
          {story.status === "published" ? <button type="button" className="btn alarm" onClick={() => decide.mutate("unpublish")}>{t("Take it down")}</button>
            : <button type="button" className="btn solid" disabled={decide.isPending} onClick={() => decide.mutate("publish")}>{t("Publish")}</button>}
          <button type="button" className="btn" disabled={decide.isPending} onClick={() => decide.mutate("ask")}>{t("Ask the writer")}</button>
          <button type="button" className="btn quiet" disabled={decide.isPending} onClick={() => decide.mutate("reject")}>{t("Do not publish")}</button>
        </div>
        {story.status === "published" && <p><Link to={`/stories/${story.id}`}>{t("See the public page")}</Link></p>}
      </section>
    </div>
  );
}

function Report({ first }: { first: Schemas["DeskReport"] }) {
  const t = useT();
  const [r, setR] = useState(first);
  const act = async (approve: boolean) => setR(await api.post("/api/v1/desk/reports/{id}/", { path: { id: r.id }, body: { approve } }));
  return (
    <div className="desk-row">
      <div><strong className="num">{r.value}</strong> <span className="muted">{t("shown as")} {r.masked}</span><p className="small muted">{t("Approved reports from other people: {n}", { n: r.others })}</p></div>
      <div className="flags">{r.suspicious && <span className="tag" data-hot>{r.suspicious}</span>}</div>
      <div className="row"><span className="tag state">{t(({ pending: "Waiting", approved: "Approved", rejected: "Rejected" } as Record<string, string>)[r.status as string] ?? "")}</span>
        <button type="button" className="btn small" aria-pressed={r.status === "approved"} onClick={() => act(true)}>{t("Approve")}</button><button type="button" className="btn quiet small" onClick={() => act(false)}>{t("Reject")}</button></div>
    </div>
  );
}

/** The redaction table: check what was covered, draw more boxes, then approve. */
function Evidence({ first }: { first: Schemas["DeskEvidence"] }) {
  const t = useT();
  const [e, setE] = useState(first);
  const [boxes, setBoxes] = useState(first.boxes.map((b) => [...b.slice(0, 4).map(Number), b[4]] as (number | string)[]));
  const [original, setOriginal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [from, setFrom] = useState<[number, number] | null>(null);
  const [now, setNow] = useState<number[] | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const saved = useRef(JSON.stringify(boxes));
  useEffect(() => { saved.current = JSON.stringify(e.boxes.map((b) => [...b.slice(0, 4).map(Number), b[4]])); }, [e]);
  const at = (ev: PointerEvent): [number, number] => { const r = svg.current!.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * e.width, ((ev.clientY - r.top) / r.height) * e.height]; };
  const box = (a: [number, number], b: [number, number]) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])].map(Math.round);
  const up = () => { if (now && now[2]! > 6 && now[3]! > 6) setBoxes([...boxes, [...now, "added"]]); setFrom(null); setNow(null); };
  const send = async (approved: boolean) => {
    setBusy(true); setError(false);
    try { const n = await api.patch("/api/v1/desk/evidence/{id}/", { path: { id: e.id }, body: JSON.stringify(boxes) === saved.current && !approved ? { approved } : { boxes, approved } }); setE(n); setBoxes(n.boxes.map((b) => [...b.slice(0, 4).map(Number), b[4]] as (number | string)[])); }
    catch { setError(true); } finally { setBusy(false); }
  };
  if (!e.has_original) return <p className="muted">{t("The original was deleted under our retention rules.")}</p>;
  return (
    <div className="evidence">
      <svg ref={svg} viewBox={`0 0 ${e.width} ${e.height}`} role="img" aria-label={t("Evidence with {n} covered areas", { n: boxes.length })}
        onPointerDown={(ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); setFrom(at(ev)); }} onPointerMove={(ev) => from && setNow(box(from, at(ev)))} onPointerUp={up}>
        <image href={original ? e.original_url : e.redacted_url} width={e.width} height={e.height} />
        {[...boxes, ...(now ? [now] : [])].map((b, i) => <rect key={i} x={b[0]} y={b[1]} width={b[2]} height={b[3]} className={original ? "outline" : "cover"} vectorEffect="non-scaling-stroke" />)}
      </svg>
      <div>
        <p>{e.approved ? <span className="tag state">{t("Approved")}</span> : <span className="tag">{t("Not public")}</span>}</p>
        {!e.text_checked && <p className="note warn">{t("Text was not fully checked, because Bangla text reading is not connected. Look for numbers and names yourself.")}</p>}
        {e.scan !== "clean" && <p className="small muted">{t("Virus scan: not connected. The picture was rebuilt from its pixels.")}</p>}
        <p className="small">{t("Drag on the picture to cover more.")}</p>
        <ul className="plain">{boxes.map((b, i) => <li key={i} className="row"><span>{i + 1}. {t(({ face: "Face", phone: "Number", id_number: "Number", code: "QR code", person: "Name", email: "Email", address: "Address", link: "Link", added: "Added by hand" } as Record<string, string>)[String(b[4])] ?? "Other")}</span><button type="button" className="btn quiet small" onClick={() => setBoxes(boxes.filter((_, j) => j !== i))}>{t("Uncover")}</button></li>)}</ul>
        <label className="check"><input type="checkbox" checked={original} onChange={(x) => setOriginal(x.target.checked)} /><span>{t("Look at the original (this is logged)")}</span></label>
        <div className="row"><button type="button" className="btn solid small" disabled={busy} onClick={() => send(true)}>{t("Approve this version")}</button>{e.approved && <button type="button" className="btn small" disabled={busy} onClick={() => send(false)}>{t("Make it private")}</button>}</div>
        {error && <p className="error" role="alert">{t("That did not go through. Try again.")}</p>}
      </div>
    </div>
  );
}
