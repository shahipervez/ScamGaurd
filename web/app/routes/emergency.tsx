import { useEffect, useRef, useState } from "react";
import { Link, type ShouldRevalidateFunctionArgs, useSearchParams } from "react-router";
import "~/styles/emergency.css";
import { CallList, InMyLanguage, Tools } from "~/components/Emergency";
import { load, type Schemas, serverApi } from "~/lib/api";
import { useFormat, useLocale, useT } from "~/lib/i18n";
import { keepEmergency } from "~/lib/push";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/emergency";

/** Steps are all here already. Asking again would break every tap without internet. */
export const shouldRevalidate = ({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) => currentUrl.pathname !== nextUrl.pathname && defaultShouldRevalidate;
export const loader = ({ request }: Route.LoaderArgs) => load(serverApi(request).get("/api/v1/emergency/"));
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "I was just scammed: what to do now | ScamGuard", description: "Steps for the first hour after a scam in Bangladesh: who to call, how to secure your accounts, what to save and how to tell the police.", path: "/emergency" });

export default function EmergencyPage({ loaderData: d }: Route.ComponentProps) {
  useEffect(() => { const wait = setTimeout(() => keepEmergency().catch(() => {}), 1500); return () => clearTimeout(wait); }, []);
  const [params, setParams] = useSearchParams();
  useEffect(() => { const kept = new URLSearchParams(location.hash.slice(1)); if (kept.has("paid") || kept.has("lang")) setParams(kept, { replace: true }); }, [setParams]);
  const choice = d.choices.find((c) => c.slug === params.get("paid"));
  return <InMyLanguage>{choice ? <Steps key={choice.slug} d={d} choice={choice} /> : <Ask d={d} />}</InMyLanguage>;
}

type Data = Schemas["Emergency"];
type Choice = Data["choices"][number];

function useSearch() {
  const [params] = useSearchParams();
  return (paid: string) => { const p = new URLSearchParams(params); if (paid) p.set("paid", paid); else p.delete("paid"); return `?${p}`; };
}

function Ask({ d }: { d: Data }) {
  const t = useT();
  const bn = useLocale() === "bn";
  const to = useSearch();
  const list = (slugs: string[]) => d.choices.filter((c) => slugs.includes(c.slug)).map((c) => <li key={c.slug}><Link to={to(c.slug)}>{bn ? c.label_bn : c.label}</Link></li>);
  return (
    <div className="wrap em">
      <Tools exit={false} />
      <h1>{t("How did they get your money?")}</h1>
      <p className="lede">{t("Choose one. We show you what to do first.")}</p>
      <h2 className="sr">{t("I paid with")}</h2>
      <ul className="em-choices">{list(["bkash", "nagad", "rocket", "bank", "card", "cash", "crypto"])}</ul>
      <h2>{t("Or something else happened")}</h2>
      <ul className="em-choices wide">{list(["code", "app", "threat"])}</ul>
      <div className="em-danger"><h2>{t("Are you in danger now?")}</h2><CallList contacts={d.contacts.filter((c) => c.group === "danger")} /></div>
    </div>
  );
}

function Steps({ d, choice }: { d: Data; choice: Choice }) {
  const t = useT();
  const bn = useLocale() === "bn";
  const to = useSearch();
  const [params] = useSearchParams();
  const f = useFormat();
  const key = `emergency-${choice.slug}`;
  const [done, setDone] = useState<string[]>([]);
  const titles = useRef<Record<string, HTMLHeadingElement | null>>({});
  // Kept for this tab only, so a shared phone does not remember it.
  useEffect(() => { try { setDone(JSON.parse(sessionStorage.getItem(key) ?? "[]")); } catch { /* private mode */ } }, [key]);
  const steps = choice.steps.map((slug) => d.steps.find((s) => s.slug === slug)!);
  const now = steps.find((s) => !done.includes(s.slug))?.slug;
  const mark = (slug: string) => {
    const next = done.includes(slug) ? done.filter((x) => x !== slug) : [...done, slug];
    setDone(next);
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ }
    const target = next.includes(slug) ? steps.find((s) => !next.includes(s.slug))?.slug : slug;
    if (target) requestAnimationFrame(() => { const el = titles.current[target]; el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); });
  };
  const contactsFor = (group: string) => d.contacts.filter((c) => {
    if (c.group === "women") return group === "police" || group === "danger";
    if (c.group !== group) return false;
    return group !== "provider" || !choice.payment_method || c.payment_method === choice.payment_method;
  }).sort((a, b) => Number(b.checked !== null) - Number(a.checked !== null));
  const text = (x: { text: string; text_bn: string }) => (bn ? x.text_bn : x.text);
  const lang = params.get("lang");
  const papers = `/emergency/papers?${new URLSearchParams({ ...(choice.payment_method && choice.payment_method !== "threat" ? { paid: choice.payment_method } : {}), ...(lang ? { lang } : {}) })}`;
  return (
    <div className="wrap em">
      <Tools exit={choice.slug === "threat"} />
      <p>{bn ? choice.label_bn : choice.label} <Link to={to("")}>{t("Change")}</Link></p>
      <h1>{t("Do these now, in this order")}</h1>
      <p className="lede" role="status">{now ? t("{done} of {all} done.", { done: f.number(done.length), all: f.number(steps.length) }) : t("You have done everything on this list. That took courage.")}</p>
      <ol className="em-steps">
        {steps.map((s) => {
          const finished = done.includes(s.slug);
          return (
            <li key={s.slug} data-done={finished || undefined} aria-current={s.slug === now ? "step" : undefined}>
              <h2 ref={(el) => { titles.current[s.slug] = el; }} tabIndex={-1}>{bn ? s.title_bn : s.title}</h2>
              {!finished && <>
                <CallListIfAny contacts={contactsFor(s.group)} />
                <ul className="em-do">{s.do.map((x) => <li key={x.text}>{text(x)}</li>)}</ul>
                {s.say && <blockquote className="em-say"><p className="small"><strong>{t("You can say this:")}</strong></p><p>{text(s.say)}</p></blockquote>}
                {s.slug === "police" && <p className="row"><Link className="btn solid" to={papers}>{t("Write my GD draft")}</Link><a href="https://gd.police.gov.bd/" rel="noopener external">{t("Online GD, Bangladesh Police")}</a></p>}
              </>}
              <button type="button" className={finished ? "btn small quiet" : "btn small"} onClick={() => mark(s.slug)}>{finished ? t("Not done yet") : t("I have done this")}<span className="sr">: {bn ? s.title_bn : s.title}</span></button>
            </li>
          );
        })}
      </ol>
      <aside className="em-after">
        <p>{t("ScamGuard is not the police, a bank or a government service. A report here does not file a case.")}</p>
        <p><Link to="/stories/new">{t("When you are ready, tell your story to warn others")}</Link></p>
      </aside>
    </div>
  );
}
const CallListIfAny = ({ contacts }: { contacts: Data["contacts"] }) => (contacts.length ? <CallList contacts={contacts} /> : null);
