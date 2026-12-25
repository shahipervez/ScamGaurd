import { type FormEvent, useEffect, useState } from "react";
import { Link } from "react-router";
import "~/styles/alerts.css";
import { ChooseAlerts, EVERYTHING } from "~/components/Follow";
import { Field } from "~/components/Field";
import { useName } from "~/components/Stories";
import { api, ApiError, load, orNull, serverApi } from "~/lib/api";
import { useFormat, useLocale, useT } from "~/lib/i18n";
import { canPush, followHere, savedToken } from "~/lib/push";
import { seo } from "~/lib/seo";
import { useRoot } from "~/root";
import type { Route } from "./+types/alerts";

export async function loader({ request }: Route.LoaderArgs) {
  const s = serverApi(request);
  const [page, types, districts] = await Promise.all([load(s.get("/api/v1/alerts/")), orNull(s.get("/api/v1/scam-types/")), orNull(s.get("/api/v1/districts/"))]);
  return { ...page, types: types ?? [], districts: districts ?? [] };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "Scam alerts for Bangladesh | ScamGuard", description: "New scam warnings, by kind of scam, district or word. Free, and you can stop at any time.", path: "/alerts" });

export default function Alerts({ loaderData: d }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const bn = useLocale() === "bn";
  return (
    <div className="wrap alerts">
      <header><h1>{t("Know the trick before it reaches you")}</h1>
        <p className="lede">{t("Short warnings when a new scam starts to spread. Follow your district, one kind of scam or a word.")}</p></header>
      <section aria-labelledby="follow" className="sheet follow"><h2 id="follow">{t("Get alerts")}</h2><Follow d={d} /></section>
      <section aria-labelledby="recent" className="recent">
        <h2 id="recent">{t("Recent alerts")}</h2>
        {d.alerts.length === 0 ? <p className="empty">{t("No alerts yet. When we send one, it is listed here.")} <Link to="/latest">{t("Read the latest news")}</Link></p>
          : d.alerts.map((a) => (
            <article key={a.id} id={a.id}>
              <h3>{a.title}</h3>
              <p className="muted small">{a.urgent && <span className="tag urgent">{t("Urgent")}</span>} {a.sent_at && f.date(a.sent_at)}{a.district && ` · ${bn ? a.district.name_bn : a.district.name}`}</p>
              <p>{a.body}</p>
              {a.scam_type && <p><Link to={`/library/${a.scam_type.slug}`}>{t("How \"{name}\" works", { name: name(a.scam_type) })}</Link></p>}
            </article>
          ))}
      </section>
    </div>
  );
}

function Follow({ d }: { d: Route.ComponentProps["loaderData"] }) {
  const t = useT();
  const key = useRoot()?.site?.push_key ?? "";
  const [choices, setChoices] = useState(EVERYTHING);
  const [able, setAble] = useState(false);
  const [mine, setMine] = useState("");
  const [state, setState] = useState<"" | "busy" | "on" | "mailed">("");
  const [error, setError] = useState("");
  useEffect(() => { setAble(canPush()); setMine(savedToken()); }, []);
  const web = d.channels.web && key;
  const here = async () => {
    setState("busy"); setError("");
    try { setMine(await followHere(key, choices)); setState("on"); }
    catch (e) { setState(""); setError((e as Error).message === "denied" ? t("Your browser is blocking alerts from this site. Allow them in the site settings, then try again.") : t("This device could not switch alerts on. Try again, or use another way.")); }
  };
  const mail = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const address = String(new FormData(e.currentTarget).get("email"));
    setState("busy"); setError("");
    try { await api.post("/api/v1/alerts/subscribe/", { body: { channel: "email", address, ...choices } }); setState("mailed"); }
    catch (x) { setState(""); setError((x as ApiError).fields?.address ?? t("That did not go through. Try again.")); }
  };
  if (state === "on") return <p role="status" className="note"><strong>{t("Alerts are on for this device.")}</strong> <a href={`/alerts/manage#${mine}`}>{t("Change or stop them")}</a></p>;
  if (state === "mailed") return <p role="status" className="note"><strong>{t("Look in your inbox.")}</strong> {t("Open the link we sent to finish. If it is not there in a few minutes, look in spam.")}</p>;
  if (!web && !d.channels.email && !d.channels.telegram)
    return <p className="note warn">{t("Sending alerts is not connected on this site yet. Until then, new alerts are shown on this page and at the top of every page when they are urgent.")}</p>;
  return (
    <>
      <ChooseAlerts value={choices} onChange={setChoices} types={d.types} districts={d.districts} />
      <p className="error" role="alert">{error}</p>
      {web && (able ? <p className="row"><button type="button" className="btn solid" onClick={here} disabled={state === "busy"}>{mine ? t("Update alerts on this device") : t("Alert me on this device")}</button>
        {mine && <a href={`/alerts/manage#${mine}`}>{t("Change or stop them")}</a>}</p>
        : <p className="small muted">{t("This browser cannot show alerts. On an iPhone, add ScamGuard to the home screen first.")}</p>)}
      {d.channels.email && <form onSubmit={mail} className="by-mail"><Field label={t("Or by email")} hint={t("Urgent alerts at once, the rest once a week.")}>{(p) => <input {...p} type="email" name="email" required autoComplete="email" />}</Field><button className="btn" disabled={state === "busy"}>{t("Send me the link")}</button></form>}
      {d.channels.telegram && <p><a className="btn" href={d.channels.telegram} rel="noreferrer">{t("Join the Telegram channel")}</a></p>}
    </>
  );
}
