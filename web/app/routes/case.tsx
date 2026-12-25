import { Link } from "react-router";
import "~/styles/stories.css";
import { CaseLines } from "~/components/Cases";
import { RecordLinks, useName } from "~/components/Stories";
import { load, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { LEGAL } from "~/lib/labels";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/case";

export const loader = ({ request, params }: Route.LoaderArgs) => load(serverApi(request).get("/api/v1/cases/{public_id}/", { path: { public_id: params.id } }));
export const meta = ({ matches, loaderData: c }: Route.MetaArgs) => c ? seo(matches, {
  title: `${c.title} | ScamGuard`, description: c.summary || `Reported by ${c.outlets.join(", ")}. Every source linked.`, path: `/cases/${c.id}`, image: `/share/case/${c.id}.png`, article: true,
  jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: c.title, dateModified: c.updated_at, citation: c.coverage.map((x) => ({ "@type": "NewsArticle", headline: x.title, url: x.url, publisher: { "@type": "Organization", name: x.source } })) },
}) : [];

export default function Case({ loaderData: c }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const named = c.legal_status && c.legal_status !== "none";
  return (
    <div className="wrap narrow case">
      <p><Link to="/cases">{t("Cases in the news")}</Link></p>
      <h1>{c.title}</h1>
      <p className="post-meta">{c.event_date && <time dateTime={c.event_date}>{f.date(c.event_date)}</time>}{c.district && <span>{name(c.district)}</span>}{c.scam_type && <Link to={`/library/${c.scam_type.slug}`}>{name(c.scam_type)}</Link>}</p>
      {named && (
        <div className="note warn"><p><strong>{t("Status of the person named: {status}", { status: t(LEGAL[c.legal_status!] ?? "") })}.</strong> {c.legal_status !== "convicted" && t("No court has found them guilty.")} {c.status_source_url && <a href={c.status_source_url} rel="noopener nofollow external">{t("Where this status comes from")}</a>}{c.status_checked_at && <>, {t("checked on {date}", { date: f.date(c.status_checked_at) })}</>}.</p></div>
      )}
      {c.summary && <p className="lede">{c.summary}</p>}
      <section><h2>{t("Who reported it")}</h2>
        <ul className="lines">{c.coverage.map((x) => <li key={x.id}><a href={x.url} rel="noopener nofollow external" lang={x.language === "bn" ? "bn" : undefined}>{x.title}</a><br /><span className="small muted"><strong>{x.source}</strong>{x.published_at && `, ${f.date(x.published_at)}`}</span></li>)}</ul>
        <p className="small muted">{t("We link to the reporting. The full story stays with the people who wrote it.")}</p></section>
      {c.related.length > 0 && <section><h2>{t("Similar cases")}</h2><CaseLines cases={c.related} /></section>}
      <RecordLinks type="case" id={c.id} />
    </div>
  );
}
