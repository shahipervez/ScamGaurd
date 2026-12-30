import { type FormEvent, useEffect, useState } from "react";
import { Link } from "react-router";
import "~/styles/pages.css";
import { Field } from "~/components/Field";
import { api, ApiError, type Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import { type Complaint, dayOf, type Kept, kept, move, next, type Place, PLACES, start, type State, type Step } from "~/lib/tracker";
import type { Route } from "./+types/tracker";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Case Tracker: follow your scam complaint | ScamGuard", description: "Keep the reference number, date and next step for your wallet, bank, police and cyber unit complaints in one place, on your own device.", path: "/tracker" });

const TITLE: Record<Place, string> = { wallet: "Wallet or bank told", gd: "GD at the police station", cyber: "Cyber police told", answer: "An answer about your money" };
const HELP: Record<Place, string> = {
  wallet: "Ask them to stop the payment. Write down the complaint number they give you.", gd: "Take your GD draft and proof. Ask for the GD number and the officer's name.",
  cyber: "Tell the CID Cyber Police Centre and give them the GD number.", answer: "The money is back, or they told you in writing why it is not." };
const REF: Record<Place, string> = { wallet: "Complaint number", gd: "GD number", cyber: "Reference number", answer: "Letter or message number" };
const STATE: Record<State, string> = { todo: "Not yet", waiting: "Told them, waiting", done: "Done" };
const STORY: Record<string, string> = { received: "Received", in_review: "In review", needs_info: "Needs more information", published: "Published", rejected: "Not published", withdrawn: "Withdrawn" };

export default function Tracker() {
  const t = useT();
  const [list, setList] = useState<Complaint[] | null>(null);
  const [lost, setLost] = useState(false);
  const [adding, setAdding] = useState(false);
  useEffect(() => { setList(kept.complaints()); }, []);
  const save = (all: Complaint[]) => { setList(all); setLost(!kept.save(all)); };
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), title = String(d.get("title")).trim();
    if (!title) return;
    save([start(crypto.randomUUID?.() ?? String(Date.now()), title, String(d.get("lost") ?? "").replace(/[^\d]/g, ""), dayOf(new Date())), ...(list ?? [])]);
    setAdding(false);
  };
  const today = dayOf(new Date());
  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t("Case Tracker")}</h1>
        <p className="lede">{t("One place for every office you wrote to: what you told them, the number they gave you, and when to ask again.")}</p>
        {!!list?.length && !adding && <p className="row"><button type="button" className="btn solid" onClick={() => setAdding(true)}>{t("Add another case")}</button></p>}
      </header>
      {lost && <p className="error" role="alert">{t("This browser would not save it. Check that you are not in private mode.")}</p>}
      {list && (adding || !list.length) && (
        <form className="sheet" onSubmit={add} style={{ maxWidth: 620, marginBottom: 40 }}>
          <Field label={t("What do you want to call it?")} hint={t("For example: Phone from a Facebook page")}>{(p) => <input {...p} name="title" maxLength={100} required autoComplete="off" />}</Field>
          <Field label={t("How much did you lose, in taka?")}>{(p) => <input {...p} name="lost" inputMode="numeric" maxLength={12} autoComplete="off" />}</Field>
          <div className="row"><button className="btn solid">{t("Start following it")}</button>{list.length > 0 && <button type="button" className="btn" onClick={() => setAdding(false)}>{t("Cancel")}</button>}</div>
        </form>
      )}
      {list?.map((c) => <Case key={c.id} c={c} today={today} change={(n) => save(list.map((x) => (x.id === n.id ? n : x)))} remove={() => save(list.filter((x) => x.id !== c.id))} />)}
      <Codes />
      <section className="know">
        <div><h2>{t("Who can see this")}</h2><p>{t("Only this device. We cannot see your cases, and no office sends us updates, so you mark each step yourself. On a shared phone, delete the case when you finish.")}</p></div>
        <div><h2>{t("Not told anyone yet?")}</h2><p>{t("Start with the wallet or bank. The first hour matters most.")}</p><p className="row"><Link className="btn alarm" to="/emergency">{t("I was just scammed")}</Link><Link className="btn" to="/emergency/papers">{t("Write my GD draft")}</Link></p></div>
      </section>
    </div>
  );
}

function Case({ c, today, change, remove }: { c: Complaint; today: string; change: (c: Complaint) => void; remove: () => void }) {
  const t = useT();
  const f = useFormat();
  const [sure, setSure] = useState(false);
  const n = next(c, today);
  const say = n.kind === "ask" ? (n.late ? t("Ask again now: {what}. You planned it for {date}.", { what: t(TITLE[n.place]), date: f.date(n.due) }) : t("Ask again today: {what}.", { what: t(TITLE[n.place]) }))
    : n.kind === "do" ? t("Next: {what}.", { what: t(TITLE[n.place]) }) : n.kind === "wait" ? t("Nothing to do until {date}.", { date: f.date(n.due) }) : t("This case is finished.");
  const put = (place: Place, part: Partial<Step>) => change({ ...c, steps: { ...c.steps, [place]: { ...c.steps[place], ...part } } });
  return (
    <article className="complaint" aria-labelledby={`c-${c.id}`}>
      <header>
        <div><h2 id={`c-${c.id}`}>{c.title}</h2><p className="muted small" style={{ margin: "6px 0 0" }}>{[c.lost && t("Lost {amount}", { amount: f.taka(+c.lost) }), c.started && t("Following since {date}", { date: f.date(c.started) })].filter(Boolean).join(", ")}</p>
          <p className="next-up" role="status" data-late={(n.kind === "ask" && n.late) || undefined}>{say}</p></div>
        <div className="row"><button type="button" className="btn small" onClick={() => change({ ...c, closed: !c.closed })}>{c.closed ? t("Open it again") : t("Close this case")}</button>
          {sure ? <><button type="button" className="btn alarm small" onClick={remove}>{t("Yes, delete it")}</button><button type="button" className="btn small" onClick={() => setSure(false)}>{t("Keep it")}</button></> : <button type="button" className="btn quiet small" onClick={() => setSure(true)}>{t("Delete")}</button>}</div>
      </header>
      {!c.closed && (
        <ol className="track-steps">
          {PLACES.map((p) => {
            const s = c.steps[p];
            return (
              <li key={p} data-state={s.state}>
                <h3 id={`${c.id}-${p}`}>{t(TITLE[p])}</h3><p className="muted small">{t(HELP[p])}</p>
                <div className="states" role="radiogroup" aria-labelledby={`${c.id}-${p}`}>{(["todo", "waiting", "done"] as const).map((x) => <label key={x}><input type="radio" name={`${c.id}-${p}`} checked={s.state === x} onChange={() => change(move(c, p, x, today))} /><span>{t(STATE[x])}</span></label>)}</div>
                {s.state !== "todo" && (
                  <div className="track-fields">
                    <Field label={t(REF[p])}>{(a) => <input {...a} value={s.ref} maxLength={80} autoComplete="off" onChange={(e) => put(p, { ref: e.target.value })} />}</Field>
                    <Field label={t("Date")}>{(a) => <input {...a} type="date" value={s.date} max={today} onChange={(e) => put(p, { date: e.target.value })} />}</Field>
                    {s.state === "waiting" && <Field label={t("Ask again on")}>{(a) => <input {...a} type="date" value={s.due} onChange={(e) => put(p, { due: e.target.value })} />}</Field>}
                    <div className="wide"><Field label={t("Who you spoke to and what they said")}>{(a) => <input {...a} value={s.note} maxLength={400} autoComplete="off" onChange={(e) => put(p, { note: e.target.value })} />}</Field></div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
}

/** Stories sent to ScamGuard. The private code works like a key, so it is kept only if the person asks. */
function Codes() {
  const t = useT();
  const f = useFormat();
  const [codes, setCodes] = useState<Kept[]>([]);
  const [status, setStatus] = useState<Record<string, Schemas["TrackStatus"] | string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ask = (code: string) => api.post("/api/v1/stories/track/", { body: { token: code } });
  useEffect(() => {
    const all = kept.codes();
    setCodes(all);
    for (const { code } of all) ask(code).then((s) => setStatus((o) => ({ ...o, [code]: s }))).catch((e) => setStatus((o) => ({ ...o, [code]: (e as ApiError).fields?.token ?? t("We could not check that. Try again in a minute.") })));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, raw = String(new FormData(form).get("code")).trim(), code = raw.includes("#") ? raw.split("#")[1]! : raw;
    if (!code || codes.some((c) => c.code === code)) return;
    setBusy(true); setError("");
    try {
      const s = await ask(code), all = [{ code, title: s.title }, ...codes];
      setStatus((o) => ({ ...o, [code]: s })); setCodes(all); form.reset();
      if (!kept.saveCodes(all)) setError(t("This browser would not save it. Check that you are not in private mode."));
    } catch (x) { setError((x as ApiError).fields?.token ?? t("We could not check that. Try again in a minute.")); } finally { setBusy(false); }
  };
  const drop = (code: string) => { const all = codes.filter((c) => c.code !== code); setCodes(all); kept.saveCodes(all); };
  return (
    <section className="section" aria-labelledby="codes">
      <h2 id="codes">{t("Stories you sent to ScamGuard")}</h2>
      {codes.length > 0 && <ul className="codes">{codes.map(({ code, title }) => {
        const s = status[code];
        return <li key={code}><div><strong>{(typeof s === "object" && s.title) || title || t("Your story")}</strong><br /><span className="small muted">{typeof s === "object" ? `${t(STORY[s.status as string] ?? "")}, ${t("sent on {date}", { date: f.date(s.created_at) })}` : s ?? t("Looking...")}</span></div>
          <span className="row"><a className="btn small" href={`/track#${code}`}>{typeof s === "object" && s.status === "needs_info" ? t("Answer the question") : t("Open it")}</a><button type="button" className="btn quiet small" onClick={() => drop(code)}>{t("Stop following")}</button></span></li>;
      })}</ul>}
      <form onSubmit={add} style={{ marginTop: 18 }}>
        <div className="code-in"><Field label={t("Your private link or code")}>{(p) => <input {...p} name="code" autoComplete="off" required aria-invalid={!!error || undefined} />}</Field><button className="btn" disabled={busy}>{busy ? t("Looking...") : t("Follow it")}</button></div>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="small muted" style={{ marginTop: 10 }}>{t("You got it when you sent the story. Anyone with it can see the status and withdraw the story.")}</p>
      </form>
    </section>
  );
}
