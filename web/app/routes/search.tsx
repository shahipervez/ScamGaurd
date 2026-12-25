import { Form, Link } from "react-router";
import "~/styles/latest.css";
import "~/styles/stories.css";
import { CaseLines } from "~/components/Cases";
import { NewsItem } from "~/components/Latest";
import { useName } from "~/components/Stories";
import { load, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/search";

export async function loader({ request }: Route.LoaderArgs) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  return { q, found: q ? await load(serverApi(request).get("/api/v1/search/", { query: { q } })) : null };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "Search | ScamGuard", description: "Search scams, stories, cases and news.", path: "/search", noindex: true });

export default function Search({ loaderData: { q, found } }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const none = found && !found.is_number && !found.types.length && !found.stories.length && !found.cases.length && !found.news.length;
  return (
    <div className="wrap narrow search">
      <h1>{t("Search")}</h1>
      <Form role="search" className="search-box">
        <label className="sr" htmlFor="q">{t("Search scams, stories, cases and news")}</label>
        <input key={q} id="q" name="q" type="search" defaultValue={q} required minLength={2} maxLength={100} placeholder={t("telegram job, ভুয়া টিকিট, loan app")} />
        <button className="btn solid">{t("Search")}</button>
      </Form>
      {!found && <p className="muted">{t("Search in Bangla or English. To look up a phone number or link, use the checker.")} <Link to="/">{t("Open the checker")}</Link></p>}
      {found?.is_number && <div className="note"><p><strong>{t("That looks like a number or a link.")}</strong> {t("Use the checker for those. It shows a report only when at least two different people sent one and a moderator approved it.")}</p><p><Link className="btn" to="/">{t("Open the checker")}</Link></p></div>}
      {none && <div className="empty"><h2>{t("Nothing found for “{q}”", { q })}</h2><p>{t("Try fewer words, or the other language. That we found nothing does not mean it is genuine.")}</p><p><Link to="/library">{t("Look through the scam library")}</Link></p></div>}
      {!!found?.types.length && <section><h2>{t("Scam library")}</h2><ul className="lines">{found.types.map((x) => <li key={x.slug}><Link to={`/library/${x.slug}`}><strong>{name(x)}</strong></Link><br />{x.summary}</li>)}</ul></section>}
      {!!found?.stories.length && <section><h2>{t("Stories")}</h2><ul className="lines">{found.stories.map((s) => <li key={s.id}><Link to={`/stories/${s.id}`} lang={s.language === "bn" ? "bn" : undefined}><strong>{s.title}</strong></Link>{s.is_sample && <> <span className="tag">{t("Sample")}</span></>}{!!s.amount_lost && <><br /><span className="small muted">{t("Lost {amount}", { amount: f.taka(s.amount_lost) })}</span></>}</li>)}</ul></section>}
      {!!found?.cases.length && <section><h2>{t("Cases in the news")}</h2><CaseLines cases={found.cases} /></section>}
      {!!found?.news.length && <section><h2>{t("Latest scam news")}</h2><div className="hits">{found.news.map((i) => <NewsItem key={i.id} item={i} />)}</div></section>}
    </div>
  );
}
