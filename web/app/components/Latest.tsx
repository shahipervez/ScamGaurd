import { useState } from "react";
import { Link } from "react-router";
import { useName } from "~/components/Stories";
import type { Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { LEGAL } from "~/lib/labels";

type Item = Schemas["LatestItem"];

/** Nothing loads from YouTube until someone presses play. */
export function Player({ id, title, thumb }: { id: string; title: string; thumb?: string }) {
  const t = useT();
  const [on, setOn] = useState(false);
  if (on) return <iframe className="player" src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />;
  return (
    <button type="button" className="player" onClick={() => setOn(true)}>
      {thumb && <img src={thumb} alt="" loading="lazy" width={320} height={180} />}
      <span>{t("Play video")}</span>
    </button>
  );
}

/** Meta's own embed, kept apart from our page in a sandboxed frame. */
function FacebookPost({ item }: { item: Item }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "on" | "off">("idle");
  const show = async () => setState((await fetch(`/api/v1/latest/${item.id}/embed/`).catch(() => null))?.ok ? "on" : "off");
  if (state === "on") return <iframe className="fb-post" src={`/api/v1/latest/${item.id}/embed/`} title={item.title} sandbox="allow-scripts allow-popups" />;
  if (state === "off") return <p className="small muted">{t("The post cannot be shown here. Open it on Facebook with the link above.")}</p>;
  return <button type="button" className="btn small" onClick={show}>{t("Show the post here")}</button>;
}

export function NewsItem({ item }: { item: Item }) {
  const t = useT();
  const name = useName();
  const bn = (l?: string) => (l === "bn" ? "bn" : undefined);
  return (
    <article className="news">
      <p className="news-source"><strong>{item.source}</strong>{item.district && <span>{name(item.district)}</span>}{item.kind === "video" && <span>{t("Video")}</span>}{item.kind === "post" && <span>{t("Public post")}</span>}</p>
      <h3 lang={bn(item.language)}><a href={item.url} rel="noopener nofollow external">{item.title}</a></h3>
      {item.legal_status !== "none" && <p className="small">{t("Status of the person named:")} <strong>{t(LEGAL[item.legal_status] ?? "")}</strong>. <a href={item.legal_source} rel="noopener nofollow external">{t("Source")}</a></p>}
      {item.kind === "video" && item.video && <Player id={item.video} title={item.title} thumb={item.thumbnail_url} />}
      {item.kind === "post" && <FacebookPost item={item} />}
      {item.summary && <p className="news-what">{item.summary}</p>}
      {item.scam_type && <p className="news-type"><Link to={`/library/${item.scam_type.slug}`}>{t("How this works: {name}", { name: name(item.scam_type) })}</Link></p>}
      {item.also.length > 0 && (
        <div className="also"><p>{t("Also reported by")}</p>
          <ul>{item.also.map((a) => <li key={a.id}><a href={a.url} rel="noopener nofollow external"><strong>{a.source}</strong>: <span lang={bn(a.language)}>{a.title}</span></a></li>)}</ul></div>
      )}
      <p className="news-foot small">{item.case && item.also.length > 0 && <Link to={`/cases/${item.case}`}>{t("Case page")}</Link>}<Link to={`/dispute?type=item&id=${item.id}&kind=wrong`}>{t("This is wrong")}</Link><Link to={`/dispute?type=item&id=${item.id}&kind=owner`}>{t("I am the owner")}</Link></p>
    </article>
  );
}

/** Items under the day they were published, like a newspaper file. */
export function ByDay({ items }: { items: Item[] }) {
  const f = useFormat();
  const days = new Map<string, Item[]>();
  for (const i of items) { const day = f.date(i.published_at ?? ""); days.set(day, [...(days.get(day) ?? []), i]); }
  return <>{[...days].map(([day, rows]) => <section className="day" key={day}><h2>{day}</h2><div>{rows.map((i) => <NewsItem key={i.id} item={i} />)}</div></section>)}</>;
}
