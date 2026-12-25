import { Link } from "react-router";
import "~/styles/library.css";
import { useName } from "~/components/Stories";
import { load, serverApi } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { WHERE } from "~/lib/labels";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/library";

export const loader = async ({ request }: Route.LoaderArgs) => ({ types: await load(serverApi(request).get("/api/v1/scam-types/")) });
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Scam library: know a scam by its first words | ScamGuard", description: "The common scams in Bangladesh, listed by the first thing they say to you. How each one starts, its warning signs and how to stop it.", path: "/library" });

export default function Library({ loaderData: { types } }: Route.ComponentProps) {
  const t = useT();
  const name = useName();
  return (
    <div className="wrap">
      <header className="lib-head">
        <h1>{t("What did they say to you?")}</h1>
        <p className="lede">{t("Most scams open with the same few lines. Find the one you heard, then see what comes next and how to stop it.")}</p>
        <nav className="row" aria-label={t("Parts of the library")}>{Object.entries(WHERE).map(([k, label]) => <a key={k} href={`#${k}`}>{t(label)}</a>)}</nav>
      </header>
      {Object.entries(WHERE).map(([k, label]) => (
        <section className="lib-part" id={k} key={k} aria-labelledby={`${k}-h`}>
          <h2 id={`${k}-h`}>{t(label)}</h2>
          <ul>
            {types.filter((x) => x.where === k).map((x) => (
              <li key={x.slug}>
                <Link to={`/library/${x.slug}`}>
                  <q lang="bn">{x.heard}</q>
                  <span><strong>{name(x)}</strong> {x.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="note section">{t("Not here? New scams start every week.")} <Link to="/">{t("Check the message")}</Link> {t("or")} <Link to="/latest">{t("read the latest news")}</Link>.</p>
    </div>
  );
}
