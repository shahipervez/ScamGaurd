import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import "~/styles/stories.css";
import { Field } from "~/components/Field";
import { Rosette } from "~/components/Rosette";
import { ShareButton } from "~/components/ShareButton";
import { Autopsy, Reactions, RecordLinks, useName } from "~/components/Stories";
import { api, ApiError, load, serverApi } from "~/lib/api";
import { useDeviceList } from "~/lib/device";
import { useFormat, useT } from "~/lib/i18n";
import { CONTACT, PAYMENT } from "~/lib/labels";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/story";

export async function loader({ request, params }: Route.LoaderArgs) {
  const client = serverApi(request), path = { public_id: params.id };
  const [story, comments] = await Promise.all([load(client.get("/api/v1/stories/{public_id}/", { path })), load(client.get("/api/v1/stories/{public_id}/comments/", { path, query: { page_size: 50 } }))]);
  return { story, comments: comments.results };
}
export const meta = ({ matches, loaderData, params }: Route.MetaArgs) => loaderData ? seo(matches, {
  title: `${loaderData.story.title} | ScamGuard`, description: loaderData.story.excerpt.slice(0, 155), path: `/stories/${params.id}`, image: `/share/story/${params.id}.png`,
  article: true, noindex: loaderData.story.is_sample,
  jsonLd: { "@context": "https://schema.org", "@type": "Article", headline: loaderData.story.title, datePublished: loaderData.story.published_at, author: { "@type": "Person", name: loaderData.story.name || "Anonymous" }, publisher: { "@type": "Organization", name: "ScamGuard" } },
}) : [];

const SHOWN = { phone: "Phone or wallet number", link: "Website", facebook: "Facebook page" } as const;

export default function Story({ loaderData: { story: s, comments } }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const [saved, toggle] = useDeviceList("saved");
  const lang = s.language === "bn" ? "bn" : undefined;
  const facts = [
    s.scam_type && [t("Kind of scam"), <Link key="t" to={`/library/${s.scam_type.slug}`}>{name(s.scam_type)}</Link>],
    s.amount_lost && [t("Money lost"), f.taka(s.amount_lost)],
    s.contact_way && [t("How it began"), t(CONTACT[s.contact_way]!)],
    s.payment_method && [t("Paid with"), t(PAYMENT[s.payment_method]!)],
    s.district && [t("District"), name(s.district)],
    s.month && [t("Month"), new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${s.month}-01T00:00:00Z`))],
  ].filter(Boolean) as [string, React.ReactNode][];
  return (
    <div className="wrap story">
      <article>
        <header>
          <p className="post-meta"><strong>{s.name || t("Anonymous")}</strong>{s.published_at && <time dateTime={s.published_at}>{f.date(s.published_at)}</time>}{s.is_sample && <span className="tag">{t("Sample")}</span>}</p>
          <h1 lang={lang}>{s.title}</h1>
          {s.is_sample && <p className="note">{t("This story is invented. It shows how a published story looks.")}</p>}
        </header>
        <div className="story-body" lang={lang}>{s.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
        {s.images.map((m) => <img key={m.url} src={m.url} width={m.width} height={m.height} alt={t("Evidence, with private details covered")} loading="lazy" className="story-img" />)}
        {s.video_url && <p><a href={s.video_url} rel="noopener noreferrer nofollow">{t("Open the video they shared")}</a></p>}
        <section aria-labelledby="autopsy">
          <h2 id="autopsy">{t("How it was done to them")}</h2>
          <Autopsy steps={s.steps} lang={s.language} />
        </section>
      </article>
      <aside className="story-side">
        <div className="people" data-group={s.people > 1 || undefined}>
          <Rosette seed={s.cluster ?? s.id} size={112} />
          <p><strong className="num">{f.number(s.people)}</strong> {s.people === 1 ? t("person has told us about this scam") : t("people say this scam happened to them")}</p>
        </div>
        <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {s.reported.length > 0 && (
          <section>
            <h3>{t("What they used")}</h3>
            <ul className="plain">{s.reported.map((r) => <li key={r.shown}><span className="muted small">{t(SHOWN[r.kind])}</span><br /><strong className="num">{r.shown}</strong><br />{t("Reported by {n} people", { n: f.number(r.reports) })}</li>)}</ul>
          </section>
        )}
      </aside>
      <div className="story-end">
        <Reactions id={s.id} counts={s.reactions} mine={s.mine} />
        <div className="row">
          <ShareButton path={`/stories/${s.id}`} title={s.title} label={t("Share this story")} />
          <button type="button" className="btn" aria-pressed={saved.includes(s.id)} onClick={() => toggle(s.id)}>{saved.includes(s.id) ? t("Saved on this device") : t("Save")}</button>
        </div>
        <Comments id={s.id} list={comments} />
        {s.related.length > 0 && (
          <section>
            <h2>{t("More like this")}</h2>
            <ul className="lines">{s.related.map((r) => <li key={r.id}><Link to={`/stories/${r.id}`}>{r.title}</Link>{r.is_sample && <> <span className="tag">{t("Sample")}</span></>}</li>)}</ul>
          </section>
        )}
        <RecordLinks type="story" id={s.id} />
      </div>
    </div>
  );
}

function Comments({ id, list }: { id: string; list: { id: number; text: string; name: string; created_at: string }[] }) {
  const t = useT();
  const f = useFormat();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError({});
    try {
      await api.post("/api/v1/stories/{public_id}/comments/", { path: { public_id: id }, body: Object.fromEntries(new FormData(form)) });
      form.reset();
      setSent(true);
    } catch (x) {
      const err = x as ApiError;
      setError(err.status === 429 ? { text: t("You have sent a lot of comments. Try again in an hour.") } : err.fields?.text || err.fields?.name ? err.fields : { text: t("We could not send that. Try again.") });
    } finally { setBusy(false); }
  };
  return (
    <section id="comments">
      <h2>{t("Comments")}</h2>
      <div className="note bad"><p><strong>{t("Nobody can get your money back for a fee.")}</strong> {t("People who promise that, here or anywhere, are running a second scam. Do not contact them.")}</p></div>
      {list.length ? <ul className="comments">{list.map((c) => <li key={c.id}><p className="post-meta"><strong>{c.name || t("Anonymous")}</strong><time dateTime={c.created_at}>{f.date(c.created_at)}</time></p><p>{c.text}</p></li>)}</ul>
        : <p className="muted">{t("No comments yet. A kind word helps.")}</p>}
      {sent ? <p className="note" role="status">{t("Thank you. A moderator reads every comment before it appears.")}</p> : (
        <form onSubmit={submit}>
          <Field label={t("Add a comment")} hint={t("Do not write names or numbers. We cover them if you do.")} error={error.text}>{(p) => <textarea {...p} name="text" required maxLength={1500} rows={3} />}</Field>
          <Field label={t("Name to show")} hint={t("Leave empty to stay anonymous.")} error={error.name}>{(p) => <input {...p} name="name" maxLength={40} autoComplete="off" />}</Field>
          <input className="sr" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <button className="btn" disabled={busy}>{busy ? t("Sending...") : t("Send comment")}</button>
        </form>
      )}
    </section>
  );
}
