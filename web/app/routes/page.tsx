import type { ReactNode } from "react";
import { Link } from "react-router";
import { PAGES } from "~/content/pages.server";
import { useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/page";

export function loader({ params }: Route.LoaderArgs) {
  const page = Object.hasOwn(PAGES, params.slug) ? PAGES[params.slug] : undefined;
  if (!page) throw new Response(null, { status: 404 });
  return { slug: params.slug, page };
}
export const meta = ({ matches, loaderData }: Route.MetaArgs) =>
  loaderData ? seo(matches, { title: `${loaderData.page.title} | ScamGuard`, description: loaderData.page.summary, path: `/pages/${loaderData.slug}` }) : [];

/** Turns [words](address) into links. Everything else stays plain text. */
function linked(text: string): ReactNode[] {
  return text.split(/(\[[^\]]+\]\([^)\s]+\))/).map((part, i) => {
    const m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (!m) return part;
    return m[2]!.startsWith("/") ? <Link key={i} to={m[2]!}>{m[1]}</Link> : <a key={i} href={m[2]} rel="noopener">{m[1]}</a>;
  });
}

export default function Page({ loaderData: { page } }: Route.ComponentProps) {
  const t = useT();
  return (
    <article className="wrap narrow">
      <h1>{t(page.title)}</h1>
      <p className="lede">{t(page.summary)}</p>
      {page.draft && <p className="note warn">{t("This is a draft. A lawyer in Bangladesh must check it before the site opens to the public.")}</p>}
      {page.sections.map((s) => (
        <section key={s.title} className="page-part">
          <h2>{t(s.title)}</h2>
          {s.text?.map((x) => <p key={x}>{linked(t(x))}</p>)}
          {s.list && <ul>{s.list.map((x) => <li key={x}>{linked(t(x))}</li>)}</ul>}
          {s.rows && <dl className="kept">{s.rows.map(([k, v]) => <div key={k}><dt>{t(k)}</dt><dd>{t(v)}</dd></div>)}</dl>}
        </section>
      ))}
    </article>
  );
}
