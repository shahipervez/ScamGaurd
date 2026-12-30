import type { ReactNode } from "react";
import { Link } from "react-router";
import "~/styles/home.css";
import { Aether } from "~/components/Aether";
import { Checker } from "~/components/Checker";
import { Player } from "~/components/Latest";
import { Go, Sky } from "~/components/Sky";
import { Autopsy, useName } from "~/components/Stories";
import { Bounce, Rush, Slips } from "~/components/Trouble";
import { orNull, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/home";
import "~/styles/aether.css";
import "~/styles/stories.css";
import "~/styles/latest.css";

// The checker must work even when the rest of the page has nothing to show.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const api = serverApi(request);
  const latest = (kind: "news" | "video", page_size: number) => orNull(api.get("/api/v1/latest/", { query: { kind, page_size } }));
  const [home, news, videos] = await Promise.all([orNull(api.get("/api/v1/home/")), latest("news", 9), latest("video", 6)]);
  return { home, news: news?.results ?? [], videos };
};
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "ScamGuard: check a message, link or number before you pay",
  description: "Paste a suspicious message, link or wallet number and see what is wrong with it. Free, in Bangla, Banglish and English.", path: "/",
  jsonLd: { "@context": "https://schema.org", "@type": "WebSite", name: "ScamGuard", inLanguage: ["en", "bn"] } });

const READS = ["Messages", "Links", "Wallet numbers", "Screenshots", "QR codes"] as const;

export default function Home({ loaderData: { home, news, videos } }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const s = home?.featured;
  const tool = (to: string, title: string, text: string) => <li><Link to={to}><h3>{title}</h3><p>{text}</p></Link></li>;
  return (
    <>
      <Checker hero>
        <div className="reads"><p>{t("It reads what scams are made of")}</p><ul>{READS.map((x) => <li key={x}>{t(x)}</li>)}</ul></div>
      </Checker>

      <section className="wrap home-part" aria-labelledby="why">
        <Head id="why" label={t("The problem")} title={t("Scams change faster than warnings do")} text={t("Three things that make a good person pay, and what we do about each.")} />
        <div className="troubles">
          <article><h3>{t("The words keep changing")}</h3><p>{t("A list of known messages misses the next one. We look for the trick behind the words, not the exact words.")}</p><Slips /></article>
          <article className="lit"><h3>{t("They do not let you think")}</h3><p>{t("One more message, one more deadline, one more fee. DealTrace puts them in order so you can see what moved.")}</p><Rush /></article>
          <article><h3>{t("Afterwards you go in circles")}</h3><p>{t("The bank, the wallet company and the police each ask for papers. The Case Tracker keeps every step in one place.")}</p><Bounce /></article>
        </div>
      </section>

      <section className="wrap home-part" aria-labelledby="tools">
        <Head id="tools" label={t("The tools")} title={t("Before you pay, and after")} />
        <div className="big-tools">
          <Link to="/deal" className="big-tool"><div><h3>DealTrace AI</h3><p>{t("Put the post, the chat, the invoice and the payment request side by side. Every promise that changed is marked, word for word.")}</p></div><Pairs /></Link>
          <Link to="/detector" className="big-tool"><div><h3>{t("AI Scam Detector")}</h3><p>{t("Check an image, a link, a message or a QR code. Fixed rules set the result, and it shows every reason.")}</p></div><Lines /></Link>
        </div>
        <ul className="small-tools">
          {tool("/database", t("Scam Database"), t("Scam cases and stories, each with where it came from."))}
          {tool("/map", t("Scam Map"), t("What is being reported near you, district by district."))}
          {tool("/research", t("Research Dashboard"), t("Which scams are growing, with the numbers behind it."))}
          {tool("/report", t("Report Center"), t("Tell us, or prepare the papers for the police."))}
          {tool("/vault", t("Evidence Vault"), t("Keep your proof locked, on your own device."))}
          {tool("/tracker", t("Case Tracker"), t("Follow each complaint until someone answers."))}
        </ul>
      </section>

      <div className="wrap">
        <section className="meet void" aria-labelledby="meet">
          <Aether mood="rest" found="rest" only="(min-width: 760px)" frame={{ x: 0.72, y: 0.5, zoom: 0.72, eyes: true }} />
          <div>
            <h2 id="meet">AETHER</h2>
            <p>{t("It reads what they sent you and draws the trick out of it, word by word, in Bangla and English.")}</p>
            <p className="row"><Link className="btn solid" to="/aether">{t("Ask AETHER")}<Go /></Link></p>
          </div>
        </section>
      </div>

      {s && (
        <section className="wrap home-part featured" aria-labelledby="how">
          <header>
            <h2 id="how">{t("Where one scam could have ended")}</h2>
            <p className="lede" lang={s.language === "bn" ? "bn" : undefined}>{s.title}</p>
            <p className="post-meta">{s.is_sample && <span className="tag">{t("Sample")}</span>}{!!s.amount_lost && <span>{t("Lost {amount}", { amount: f.taka(s.amount_lost) })}</span>}{s.scam_type && <Link to={`/library/${s.scam_type.slug}`}>{name(s.scam_type)}</Link>}</p>
            <p><Link className="btn" to={`/stories/${s.id}`}>{t("Read the whole story")}</Link></p>
          </header>
          <Autopsy steps={s.steps} lang={s.language} />
        </section>
      )}

      {news.length > 0 && (
        <section className="home-part" aria-labelledby="new">
          <div className="wrap"><Head id="new" title={t("It is happening now")} text={t("Real reports from Bangladeshi news. Each one opens at its source.")} /></div>
          <ul className="wire" tabIndex={0} aria-label={t("Latest scam news")}>
            {news.map((i) => (
              <li key={i.id}><h3 lang={i.language === "bn" ? "bn" : undefined}><a href={i.url} rel="noopener nofollow external">{i.title}</a></h3>
                <p><strong>{i.source}</strong>{[i.published_at && f.date(i.published_at), i.district && name(i.district)].filter(Boolean).join(", ")}</p></li>
            ))}
          </ul>
          <p className="wrap wire-more"><Link className="btn" to="/latest">{t("All news")}</Link></p>
        </section>
      )}

      {!!videos?.results.length && (
        <section className="wrap home-part" aria-labelledby="videos">
          <Head id="videos" title={t("Watch how they do it")} text={t("{n} videos about scams in Bangladesh, sorted by kind.", { n: f.number(videos.count) })} />
          <ul className="reel">{videos.results.map((i) => (
            <li key={i.id}><Player id={i.video} title={i.title} thumb={i.thumbnail_url} /><h3 lang={i.language === "bn" ? "bn" : undefined}><a href={i.url} rel="noopener nofollow external">{i.title}</a></h3>
              <p><strong>{i.source}</strong>{i.published_at && f.date(i.published_at)}</p></li>))}
          </ul>
          <p className="wire-more"><Link className="btn" to="/videos">{t("All videos and posts")}</Link></p>
        </section>
      )}

      <Sky below className="last-sky">
        <section className="wrap last" aria-labelledby="last">
          <h2 id="last">{t("Stop the next scam")} <span>{t("before it reaches someone")}</span></h2>
          <p className="lede">{t("Your story, with every name and number covered, is a warning someone else can use.")}</p>
          <p className="row"><Link className="btn" to="/report">{t("Open the Report Center")}</Link><Link className="btn solid" to="/stories/new">{t("Tell your story")}<Go /></Link></p>
        </section>
      </Sky>
    </>
  );
}

const Head = ({ id, label, title, text }: { id: string; label?: string; title: string; text?: ReactNode }) => (
  <header className="part-head">{label && <p className="eyebrow">{label}</p>}<h2 id={id}>{title}</h2>{text && <p>{text}</p>}</header>
);

/** DealTrace in one picture: what was said, and what it became. */
function Pairs() {
  const t = useT();
  const rows = [[t("Storage"), "128 GB", "64 GB"], [t("When you pay"), t("Cash on delivery"), t("৳5,000 first")], [t("Delivery"), t("Free"), "৳150"], [t("Returns"), t("7 days"), t("No returns")]];
  return <dl className="pairs">{rows.map(([k, a, b]) => <div key={k}><dt>{k}</dt><dd><s>{a}</s> <b>{b}</b></dd></div>)}</dl>;
}
function Lines() {
  const t = useT();
  return (
    <p className="lines-demo"><q>{t("Your bKash account will")} <mark>{t("close today")}</mark>. <mark>{t("Tell us the OTP")}</mark> {t("to keep it.")} <mark>{t("Do not tell anyone")}</mark>.</q>
      <span>{t("Rushed you")}</span><span>{t("Asked for a code")}</span><span>{t("Asked for secrecy")}</span></p>
  );
}
