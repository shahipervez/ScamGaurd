import { Link } from "react-router";
import "~/styles/home.css";
import { Aether } from "~/components/Aether";
import { DistrictMap } from "~/components/Charts";
import { Checker } from "~/components/Checker";
import { NewsItem } from "~/components/Latest";
import { Autopsy, useName } from "~/components/Stories";
import { orNull, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/home";
import "~/styles/aether.css";
import "~/styles/latest.css";
import "~/styles/stories.css";

// The checker must work even when the rest of the page has nothing to show.
export const loader = async ({ request }: Route.LoaderArgs) => ({ home: await orNull(serverApi(request).get("/api/v1/home/")) });
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "ScamGuard: check a message, link or number before you pay",
  description: "Paste a suspicious message, link or wallet number and see what is wrong with it. Free, in Bangla, Banglish and English.", path: "/",
  jsonLd: { "@context": "https://schema.org", "@type": "WebSite", name: "ScamGuard", inLanguage: ["en", "bn"] } });

export default function Home({ loaderData: { home } }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const s = home?.featured, c = home?.numbers.community, m = home?.numbers.media;
  return (
    <div className="wrap home">
      <Checker />
      <section className="meet void" aria-labelledby="meet">
        <Aether mood="rest" found="rest" only="(min-width: 760px)" frame={{ x: 0.72, y: 0.5, zoom: 0.72, eyes: true }} />
        <div>
          <h2 id="meet">AETHER</h2>
          <p>{t("It reads what they sent you and draws the trick out of it, word by word, in Bangla and English.")}</p>
          <p className="row"><Link className="btn solid" to="/aether">{t("Ask AETHER")}</Link><Link className="btn" to="/deal">{t("Check a whole deal")}</Link></p>
        </div>
      </section>
      {!!home?.latest.length && (
        <section className="section" aria-labelledby="new">
          <div className="section-head"><h2 id="new">{t("New scams in the news")}</h2><Link to="/latest">{t("All news")}</Link></div>
          <div className="fresh">{home.latest.map((i) => <NewsItem key={i.id} item={i} />)}</div>
        </section>
      )}
      {s && (
        <section className="section featured" aria-labelledby="how">
          <header>
            <h2 id="how">{t("Where one scam could have ended")}</h2>
            <p className="lede" lang={s.language === "bn" ? "bn" : undefined}>{s.title}</p>
            <p className="post-meta">{s.is_sample && <span className="tag">{t("Sample")}</span>}{!!s.amount_lost && <span>{t("Lost {amount}", { amount: f.taka(s.amount_lost) })}</span>}{s.scam_type && <Link to={`/library/${s.scam_type.slug}`}>{name(s.scam_type)}</Link>}</p>
            <p><Link className="btn" to={`/stories/${s.id}`}>{t("Read the whole story")}</Link></p>
          </header>
          <Autopsy steps={s.steps} lang={s.language} />
        </section>
      )}
      {c && m && (
        <section className="section near" aria-labelledby="near">
          <div>
            <h2 id="near">{t("Where it is happening")}</h2>
            {c.total ? <p>{t("{n} people have told us what happened to them.", { n: f.number(c.total) })}{c.lost ? ` ${t("Together they say they lost {amount}.", { amount: f.taka(c.lost) })}` : ""}</p>
              : <p>{t("A district gets its colour when 5 people there have told us. Smaller numbers stay hidden, so nobody can be recognised.")}</p>}
            {m.total > 0 && <p>{m.total === 1 ? t("Separately, 1 case in the news.") : t("Separately, {n} cases in the news.", { n: f.number(m.total) })}</p>}
            <p className="row"><Link className="btn solid" to="/stories/new">{t("Tell your story")}</Link><Link to="/numbers">{t("See all the numbers")}</Link></p>
          </div>
          <DistrictMap cells={c.districts} label={t("Map of reports sent to ScamGuard, by district.")} />
        </section>
      )}
    </div>
  );
}
