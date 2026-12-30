import { Link, useSearchParams } from "react-router";
import "~/styles/deal.css";
import { InMyLanguage } from "~/components/Emergency";
import { load, serverApi } from "~/lib/api";
import { useFormat, useLocale, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/recover";

export const loader = async ({ request }: Route.LoaderArgs) => ({ guide: await load(serverApi(request).get("/api/v1/recovery/")) });
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "After a scam, wherever you are | ScamGuard", description: "Choose your country, how you paid and what happened. Get the steps in order, with official places to report.", path: "/recover" });

const PAID = [["wallet", "Mobile wallet"], ["bank", "Bank transfer"], ["card", "Card"], ["remittance", "Money transfer company"], ["crypto", "Crypto"], ["none", "I did not pay, but I shared something"]] as const;
const WHAT = [["shopping", "Shopping"], ["impersonation", "Someone pretended to be a company or official"], ["job", "Job or investment"], ["threat", "Threats or blackmail"]] as const;

/** ReturnRoute. The choices stand in the address, so the page works without scripts and can be sent to a relative abroad. */
export default function RecoverPage({ loaderData }: Route.ComponentProps) {
  return <InMyLanguage><Recover guide={loaderData.guide} /></InMyLanguage>;
}

function Recover({ guide }: Route.ComponentProps["loaderData"]) {
  const t = useT();
  const f = useFormat();
  const bn = useLocale() === "bn";
  const [params] = useSearchParams();
  const say = (p: { text: string; text_bn: string }) => (bn ? p.text_bn : p.text);
  const country = guide.countries.find((c) => c.code === params.get("in"));
  const paid = PAID.find(([k]) => k === params.get("paid"))?.[0];
  const what = WHAT.find(([k]) => k === params.get("what"))?.[0];
  const to = (key: string, value: string) => { const p = new URLSearchParams(params); p.set(key, value); return `?${p}`; };
  const other = new URLSearchParams(params); other.set("lang", bn ? "en" : "bn");
  const Pick = ({ name, title, options, now }: { name: string; title: string; options: (readonly [string, string])[]; now?: string }) => (
    <section className="pick"><h2>{title}</h2><ul>{options.map(([k, label]) => <li key={k}><Link to={to(name, k)} replace preventScrollReset aria-current={now === k ? "true" : undefined}>{label}</Link></li>)}</ul></section>
  );
  return (
    <div className="wrap deal recover">
      <p className="row"><a className="btn small" lang={bn ? "en" : "bn"} href={`?${other}`}>{bn ? "English" : "বাংলা"}</a></p>
      <header className="hero-words"><h1>{t("After a scam, wherever you are")}</h1><p className="lede">{t("Answer three questions. You get the steps in the order that matters.")}</p></header>
      <Pick name="in" title={t("Where are you?")} now={country?.code} options={guide.countries.map((c) => [c.code, bn ? c.name_bn : c.name] as const)} />
      <Pick name="paid" title={t("How did you pay?")} now={paid} options={PAID.map(([k, l]) => [k, t(l)] as const)} />
      <Pick name="what" title={t("What happened?")} now={what} options={WHAT.map(([k, l]) => [k, t(l)] as const)} />
      {country && paid && what && (
        <section className="route" aria-labelledby="route">
          <h2 id="route">{t("Do this, in this order")}</h2>
          <ol className="how">
            {what === "threat" && <li><strong>{t("Do not pay them")}</strong>{t("Paying usually brings a second demand. If someone may hurt you, call the emergency number where you are.")}</li>}
            <li><strong>{t("Stop the money")}</strong>{say(guide.first[paid]!)}</li>
            <li><strong>{t("Keep the proof")}</strong><ul>{guide.keep[what]!.map((x) => <li key={x.text}>{say(x)}</li>)}</ul></li>
            <li><strong>{t("Tell the site where it happened")}</strong>{say(guide.market)}</li>
            <li><strong>{t("Report it officially")}</strong>
              {country.code === "bd" ? <><p>{t("For Bangladesh we have the numbers and a police draft ready.")}</p><Link className="btn alarm" to="/emergency">{t("Open the emergency steps")}</Link></>
                : country.offices.length ? <ul className="offices">{country.offices.map((o) => <li key={o.url}><a href={o.url} rel="noopener external">{o.name}</a>{o.number && <a className="num" href={`tel:${o.number.replace(/\s/g, "")}`}>{o.number}</a>}<span>{bn ? o.about_bn : o.about}</span></li>)}</ul>
                  : <p>{t("We have not checked the official places in your country yet. Ask your bank and the local police. Use numbers from their own websites.")}</p>}</li>
          </ol>
          <p className="note warn">{say(guide.warning)}</p>
          <p className="muted small">{t("Addresses last looked at on {date}. We are not a bank, the police or a lawyer, and rules differ by place.", { date: f.date(guide.checked) })}</p>
        </section>
      )}
    </div>
  );
}
