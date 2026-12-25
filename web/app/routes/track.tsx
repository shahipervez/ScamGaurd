import { type FormEvent, useEffect, useState } from "react";
import { Link } from "react-router";
import "~/styles/stories.css";
import { Field } from "~/components/Field";
import { api, ApiError, type Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/track";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "Follow your story | ScamGuard", description: "See what happened to a story you sent.", path: "/track", noindex: true });

export default function Track() {
  const t = useT();
  const f = useFormat();
  const [token, setToken] = useState("");
  const [data, setData] = useState<Schemas["TrackStatus"] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [sure, setSure] = useState(false);

  // The code sits after "#", which browsers never send to a server.
  const ask = async (code: string, extra: object = {}) => {
    setBusy(true);
    setError("");
    try { setData(await api.post("/api/v1/stories/track/", { body: { token: code, ...extra } })); setSure(false); setAnswer(""); }
    catch (e) { setError((e as ApiError).fields?.token ?? t("We could not check that. Try again in a minute.")); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    const code = location.hash.slice(1);
    if (code) { setToken(code); setTimeout(() => ask(code), 300); } // after the CSRF token arrives
  }, []);
  const submit = (e: FormEvent) => { e.preventDefault(); const code = token.includes("#") ? token.split("#")[1]! : token; setToken(code); ask(code.trim()); };

  if (!data) {
    return (
      <div className="wrap narrow">
        <h1>{t("Follow your story")}</h1>
        <form onSubmit={submit} style={{ marginTop: 24 }}>
          <Field label={t("Your private link or code")} error={error}>{(p) => <input {...p} value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" required />}</Field>
          <button className="btn solid" disabled={busy}>{busy ? t("Looking...") : t("See the status")}</button>
        </form>
      </div>
    );
  }
  const end = { rejected: t("Not published"), withdrawn: t("Withdrawn") }[data.status as string];
  const at = { received: 0, in_review: 1, needs_info: 1, published: 2 }[data.status as string] ?? 1;
  const steps = [
    [t("Received"), t("We have it. Nothing is public.")],
    [data.status === "needs_info" ? t("Needs more information") : t("In review"), data.status === "needs_info" ? t("The moderator has a question for you.") : t("A moderator reads it and covers private details.")],
    [end ?? t("Published"), end ? (data.status === "withdrawn" ? t("Your words, pictures and contact were deleted.") : data.note) : t("Everyone can read the public version.")],
  ];
  return (
    <div className="wrap narrow stack">
      <h1>{t("Follow your story")}</h1>
      <p className="lede">{data.status !== "withdrawn" && <>“{data.title}”, </>}{t("sent on {date}", { date: f.date(data.created_at) })}</p>
      <ol className="autopsy status" aria-label={t("Status")}>{steps.map(([a, b], i) => <li key={a} data-ahead={(!end && i > at) || undefined} aria-current={(end ? i === 2 : i === at) ? "step" : undefined}><h2>{a}</h2>{(end || i <= at) && <p>{b}</p>}</li>)}</ol>
      {data.id && <Link className="btn solid" to={`/stories/${data.id}`}>{t("Read it as others see it")}</Link>}
      {data.status === "needs_info" && (
        <form onSubmit={(e) => { e.preventDefault(); ask(token, { answer }); }}>
          <p className="note">{data.note}</p>
          <Field label={t("Your answer")} hint={t("Only the moderator sees this.")}>{(p) => <textarea {...p} value={answer} onChange={(e) => setAnswer(e.target.value)} required maxLength={4000} />}</Field>
          <button className="btn solid" disabled={busy || !answer.trim()}>{t("Send answer")}</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {data.status !== "withdrawn" && (sure ? (
        <div className="note bad"><p>{t("This deletes your words, pictures and contact for good. It cannot be undone.")}</p>
          <div className="row"><button type="button" className="btn alarm" disabled={busy} onClick={() => ask(token, { withdraw: true })}>{t("Yes, delete it")}</button><button type="button" className="btn" onClick={() => setSure(false)}>{t("Keep it")}</button></div></div>
      ) : <button type="button" className="btn quiet" onClick={() => setSure(true)}>{t("Withdraw and delete my story")}</button>)}
    </div>
  );
}
