import { Link } from "react-router";
import "~/styles/library.css";
import { CaseLines } from "~/components/Cases";
import { Months } from "~/components/Charts";
import { ShareButton } from "~/components/ShareButton";
import { useName } from "~/components/Stories";
import { load, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/library-type";

export const loader = ({ request, params }: Route.LoaderArgs) => load(serverApi(request).get("/api/v1/library/{slug}/", { path: { slug: params.slug } }));
export const meta = ({ matches, loaderData: d }: Route.MetaArgs) => d ? seo(matches, {
  title: `${d.name}${d.name_bn ? ` (${d.name_bn})` : ""}: how it works and how to stop it | ScamGuard`, description: d.summary, path: `/library/${d.slug}`, image: `/share/type/${d.slug}.png`, article: true,
  jsonLd: { "@context": "https://schema.org", "@type": "Article", headline: `${d.name}: how it works and how to stop it`, description: d.summary, inLanguage: "en", about: { "@type": "Thing", name: d.name, alternateName: d.name_bn }, publisher: { "@type": "Organization", name: "ScamGuard" } },
}) : [];

export default function LibraryType({ loaderData: d }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const other = name(d) === d.name ? d.name_bn : d.name;
  const reported = d.media.some((m) => m.count), told = d.reports.some((m) => m.count);
  const shown = new Set(d.now?.cases.map((c) => c.id)), older = d.cases.filter((c) => !shown.has(c.id));
  return (
    <div className="wrap entry">
      <header>
        <p><Link to="/library">{t("Scam library")}</Link></p>
        <h1>{name(d)}</h1>
        {other && <p className="other-name" lang={other === d.name_bn ? "bn" : "en"}>{other}</p>}
        <p className="lede">{d.summary}</p>
      </header>
      <aside className="paid">
        <h2>{t("Already paid or shared something?")}</h2>
        <p>{t("The first hour matters most.")}</p>
        <Link className="btn alarm" to="/emergency">{t("Start the steps now")}</Link>
        {d.sensitive && <p className="small">{t("If someone is threatening you, it is not your fault, and you do not have to face it alone.")}</p>}
        <ShareButton path={`/library/${d.slug}`} title={d.name} label={t("Warn someone")} className="btn" />
      </aside>
      <div className="entry-body">
        <section><h2>{t("How it starts")}</h2><p>{d.how_it_starts}</p></section>
        <section><h2>{t("What they say")}</h2>
          <dl className="phrases">{d.phrases.map((p) => <div key={p.text}><dt lang="bn"><mark>{p.text}</mark></dt><dd>{p.meaning}</dd></div>)}</dl></section>
        <section className="signs"><h2>{t("Warning signs")}</h2><ul>{d.warning_signs.map((x) => <li key={x}>{x}</li>)}</ul></section>
        <section className="stop-it"><h2>{t("How to stop it")}</h2><ul>{d.how_to_stop.map((x) => <li key={x}>{x}</li>)}</ul></section>
        <section><h2>{t("If you already paid")}</h2><ol>{d.after_paying.map((x) => <li key={x}>{x}</li>)}</ol></section>
        <section>
          <h2>{t("How this scam works now")}</h2>
          {d.now ? <><p>{d.now.text}</p><p className="small muted">{t("Written on {date} from the news cases below, and approved by an admin.", { date: f.date(d.now.week) })}</p><CaseLines cases={d.now.cases} /></>
            : <p className="muted">{t("No note this week. We write one when at least two news cases show what is changing.")}</p>}
          {(reported || told) && <div className="two trend">
            {told && <Months cells={d.reports} title={t("What people told us")} value={t("Reports sent to ScamGuard, last 12 months")} />}
            {reported && <Months cells={d.media} source="news" title={t("What the news reported")} value={t("Cases in the news, last 12 months")} />}
          </div>}
        </section>
        {older.length > 0 && <section><h2>{shown.size ? t("Earlier cases in the news") : t("Recent cases in the news")}</h2><CaseLines cases={older} /><p><Link to={`/cases?type=${d.slug}`}>{t("All cases of this kind")}</Link></p></section>}
        {d.stories.length > 0 && <section><h2>{t("It happened to them")}</h2>
          <ul className="told">{d.stories.map((s) => <li key={s.id}><h3 lang={s.language === "bn" ? "bn" : undefined}><Link to={`/stories/${s.id}`}>{s.title}</Link></h3><p className="small muted">{s.is_sample && <span className="tag">{t("Sample")}</span>} {!!s.amount_lost && t("Lost {amount}", { amount: f.taka(s.amount_lost) })}</p></li>)}</ul></section>}
        <nav aria-label={t("Next in the library")} className="next-types"><h2>{t("Next in the library")}</h2><ul>{d.others.map((o) => <li key={o.slug}><Link to={`/library/${o.slug}`}>{name(o)}</Link></li>)}</ul></nav>
      </div>
    </div>
  );
}
