import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import "~/styles/deal.css";
import { Constellation, Counts, Findings, Ledger, Notes, split } from "~/components/Deal";
import { Field } from "~/components/Field";
import { keep, type Kept, kept } from "~/components/Passport";
import { api, type ApiError, type Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { OPINION, PROMISE } from "~/lib/labels";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/passport";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "A second opinion | ScamGuard", description: "Someone asked you to look at a deal before they pay.", path: "/passport", noindex: true });

/** With a code after the #: what a trusted person sees. Without one: the links made on this device. */
export default function PassportPage() {
  const t = useT();
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => { const read = () => setCode(location.hash.slice(1)); read(); addEventListener("hashchange", read); return () => removeEventListener("hashchange", read); }, []);
  return <div className="wrap deal">{code === null ? <p className="empty">{t("Opening...")}</p> : code ? <Shared key={code} code={code} /> : <Mine />}</div>;
}

function Shared({ code }: { code: string }) {
  const t = useT();
  const f = useFormat();
  const [deal, setDeal] = useState<Schemas["SharedDeal"] | null>(null);
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState("");
  useEffect(() => { api.post("/api/v1/deals/shared/", { body: { code } }).then(setDeal).catch((e: ApiError) => setError(e.status === 404 ? t("This link has ended, or the owner closed it.") : t("The page did not load. Try again in a minute."))); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <><h1>{t("Nothing to see here")}</h1><p className="lede">{error}</p><p><Link className="btn solid" to="/deal">{t("Check a deal of your own")}</Link></p></>;
  if (!deal) return <p className="empty">{t("Opening...")}</p>;
  return (
    <>
      <header className="hero-words"><h1>{deal.title ? t("Should they pay for this? {what}", { what: deal.title }) : t("Should they pay for this?")}</h1>
        {deal.note && <blockquote className="asked">{deal.note}</blockquote>}
        <Counts findings={deal.findings} />
        <p className="muted small">{t("Private details are covered. This page ends on {date}.", { date: f.date(deal.expires_at, true) })}</p></header>
      <Constellation deal={deal} chosen={chosen} choose={setChosen} />
      <Opinion code={code} deal={deal} done={setDeal} />
      <Notes notes={deal.notes.filter((n) => !n.about)} />
      <Findings deal={deal} chosen={chosen} notes={deal.notes} />
      <Ledger deal={deal} />
    </>
  );
}

function Opinion({ code, deal, done }: { code: string; deal: Schemas["SharedDeal"]; done: (d: Schemas["SharedDeal"]) => void }) {
  const t = useT();
  const [form, setForm] = useState({ about: "", mark: "", name: "", text: "" });
  const [state, setState] = useState<"" | "busy" | "sent" | "failed" | "choose">("");
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.mark) return setState("choose");
    setState("busy");
    try { done(await api.post("/api/v1/deals/shared/note/", { body: { code, ...form } })); setForm({ ...form, about: "", mark: "", text: "" }); setState("sent"); } catch { setState("failed"); }
  };
  return (
    <form className="sheet opinion-form" onSubmit={send}>
      <h2>{t("What do you think?")}</h2>
      <fieldset className="marks"><legend className="sr">{t("Your answer")}</legend>
        {Object.entries(OPINION).map(([k, label]) => <label key={k} data-mark={k}><input type="radio" name="mark" checked={form.mark === k} onChange={() => { setForm({ ...form, mark: k }); setState(""); }} /><span>{t(label)}</span></label>)}</fieldset>
      <div className="two">
        <Field label={t("About")}>{(p) => <select {...p} value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })}><option value="">{t("The whole deal")}</option>{[...split(deal.findings).wrong, ...split(deal.findings).open].map((x) => <option key={x.code + x.field} value={x.code + x.field}>{t(PROMISE[x.field] ?? x.field)}: {t(x.title)}</option>)}</select>}</Field>
        <Field label={t("Your name, so they know who answered")}>{(p) => <input {...p} maxLength={40} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
      </div>
      <Field label={t("Anything to add?")}>{(p) => <input {...p} maxLength={300} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />}</Field>
      <button className="btn solid" disabled={state === "busy"}>{t("Send the answer")}</button>
      <p role="status" className={state === "failed" || state === "choose" ? "error" : "sent"}>{state === "sent" ? t("Sent. Call them too if it is urgent.") : state === "failed" ? t("That did not go through. Try again.") : state === "choose" ? t("Choose one of the three answers first.") : ""}</p>
    </form>
  );
}

function Mine() {
  const t = useT();
  const [all, setAll] = useState<Kept[]>([]);
  useEffect(() => setAll(kept()), []);
  const drop = useCallback((owner: string) => { const next = kept().filter((x) => x.owner !== owner); keep(next); setAll(next); }, []);
  return (
    <>
      <header className="hero-words"><h1>{t("Deals you asked about")}</h1><p className="lede">{t("Links you made on this device. Close one, and everything behind it is deleted.")}</p></header>
      {all.length ? all.map((x) => <MineRow key={x.owner} item={x} drop={drop} />) : <p className="empty">{t("No open links on this device.")} <Link to="/deal">{t("Check a deal")}</Link></p>}
    </>
  );
}

const LOG: Record<string, string> = { made: "Link made", opened: "Opened", answered: "Someone answered" };
function MineRow({ item, drop }: { item: Kept; drop: (owner: string) => void }) {
  const t = useT();
  const f = useFormat();
  const [deal, setDeal] = useState<Schemas["MyDeal"] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api.post("/api/v1/deals/mine/", { body: { owner: item.owner } }).then(setDeal).catch((e: ApiError) => (e.status === 404 ? drop(item.owner) : setError(t("This one did not load. Try again in a minute.")))); }, [item.owner]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = async () => { try { await api.post("/api/v1/deals/close/", { body: { owner: item.owner } }); drop(item.owner); } catch { setError(t("It was not closed. Try again.")); } };
  const about = (key: string) => deal?.findings.find((x) => x.code + x.field === key)?.title;
  return (
    <section className="mine">
      <h2>{deal?.title || item.title || t("A deal without a name")}</h2>
      {deal && <>
        {deal.notes.length ? deal.notes.map((n) => <p key={n.created_at} className="opinion" data-mark={n.mark}><strong>{n.name || t("Someone you asked")}: {t(OPINION[n.mark]!)}</strong>{n.about && <> <span className="muted">{t(about(n.about) ?? "")}.</span></>}{n.text && <> {n.text}</>}</p>) : <p>{t("Nobody has answered yet.")}</p>}
        <details><summary>{t("What happened with this link")}</summary><ul className="log">{deal.log.map((x, i) => <li key={i}>{t(LOG[x.what] ?? x.what)} <span className="muted">{f.date(x.at, true)}</span></li>)}</ul></details>
        <p className="muted small">{t("Ends on {date}.", { date: f.date(deal.expires_at, true) })}</p></>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row"><a className="btn small" href={`#${item.code}`}>{t("See what they see")}</a><button type="button" className="btn small" onClick={close}>{t("Close it and delete")}</button></div>
    </section>
  );
}
