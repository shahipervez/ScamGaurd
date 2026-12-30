import { type FormEvent, useRef, useState } from "react";
import { Link } from "react-router";
import "~/styles/deal.css";
import { Field } from "~/components/Field";
import { api, type ApiError, type Schemas } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { segments } from "~/lib/marks";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/lookalike";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Is this page a copy? | ScamGuard", description: "Compare a page someone sent you with the one you know. See which letters differ in the name and the address, and whether the logo was copied.", path: "/lookalike" });

const RESULT: Record<string, [string, string]> = {
  looks_alike: ["Same look, different address", "The name or picture matches, but the address does not. Go to the page you know and ask there if this one is theirs."],
  same_page: ["It is the same address", "This is the page you gave as the real one. Someone may still have taken it over, so be careful if it suddenly asks for money in a new way."],
  partly: ["Some parts are alike", "There is not enough here to say more. Add both addresses if you can. The address matters most."],
  different: ["These look like two different pages", "We found nothing that copies the other one."],
  not_enough: ["Not enough to compare", "Add more about both pages. The address matters most."] };

export default function Lookalike() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [bn, setBn] = useState(false);
  const [out, setOut] = useState<Schemas["LookalikeOutput"] | null>(null);
  const [logos, setLogos] = useState<Record<string, string>>({});
  const top = useRef<HTMLHeadingElement>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    for (const [k, v] of [...body.entries()]) if (v === "" || (v instanceof File && !v.size)) body.delete(k);
    setBusy(true); setError("");
    try { setOut(await api.post("/api/v1/deals/lookalike/", { body })); requestAnimationFrame(() => top.current?.focus()); }
    catch (x) { const err = x as ApiError; setError(err.fields?.detail ?? err.fields?.known_logo ?? err.fields?.shown_logo ?? t("That did not go through. Try again.")); }
    finally { setBusy(false); }
  };
  const side = (who: "known" | "shown") => (
    <fieldset className="slip" data-kind={who}>
      <legend><h2>{who === "known" ? t("The page you know") : t("The page you were sent")}</h2></legend>
      <Field label={t("Name on the page")}>{(p) => <input {...p} name={`${who}_name`} maxLength={80} />}</Field>
      <Field label={t("Address")} hint={who === "known" ? t("Open the page yourself and copy it from there.") : t("Copy the link. You do not need to open it.")}>{(p) => <input {...p} name={`${who}_url`} maxLength={600} inputMode="url" autoCapitalize="none" spellCheck={false} />}</Field>
      <div className="logo-in"><label className="btn small">{t("Add its picture")}<input type="file" className="sr" name={`${who}_logo`} accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; setLogos((all) => ({ ...all, [who]: f ? URL.createObjectURL(f) : "" })); }} /></label>
        {logos[who] && <img src={logos[who]} alt={t("The picture you added")} />}</div>
    </fieldset>
  );
  return (
    <div className="wrap deal">
      <header className="hero-words"><h1>{t("Is this page a copy?")}</h1><p className="lede">{t("A name and a logo can be copied in a minute. An address cannot. Put both pages next to each other.")}</p></header>
      <form onSubmit={submit} noValidate>
        <div className="slips pair">{side("known")}{side("shown")}</div>
        <p className="error" role="alert">{error}</p>
        <button className="btn solid big" disabled={busy}>{busy ? t("Comparing...") : t("Compare the two")}</button>
      </form>
      {out && (
        <section className="twins" data-result={out.result}>
          <div className="section-head"><h2 ref={top} tabIndex={-1}>{t(RESULT[out.result]![0])}</h2><button type="button" className="btn small" lang={bn ? "en" : "bn"} onClick={() => setBn(!bn)}>{bn ? "English" : "বাংলা"}</button></div>
          <p className="lede">{t(RESULT[out.result]![1])}</p>
          <ul>
            {out.rows.map((r, i) => (
              <li key={r.code + i} data-state={r.state}>
                <strong lang={bn && r.title_bn ? "bn" : undefined}>{(bn && r.title_bn) || t(r.title)}</strong>
                {r.known && r.shown && <p className="letters"><Letters text={r.known} at={r.known_marks} /><Letters text={r.shown} at={r.shown_marks} /></p>}
                {!r.known && r.shown && <p className="letters"><code>{r.shown}</code></p>}
                <span className="muted" lang={bn && r.why_bn ? "bn" : undefined}>{(bn && r.why_bn) || t(r.why)}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">{t("We compare what you give us. We cannot see who owns a page, and we do not call a page fake.")}</p>
          <p className="row"><Link className="btn" to="/deal">{t("Check the whole deal")}</Link><Link className="btn" to="/stories/new">{t("Report it")}</Link></p>
        </section>
      )}
    </div>
  );
}

function Letters({ text, at }: { text: string; at: number[][] }) {
  return <code>{segments(text, at.length ? [{ spans: at }] : []).map((p) => (p.reasons.length ? <mark key={p.start}>{p.text}</mark> : <span key={p.start}>{p.text}</span>))}</code>;
}
