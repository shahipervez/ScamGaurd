import { Link, useSearchParams } from "react-router";
import "~/styles/latest.css";
import { FacebookPost, Player } from "~/components/Latest";
import { useName } from "~/components/Stories";
import { load, orNull, type Schemas, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/videos";

export async function loader({ request }: Route.LoaderArgs) {
  const p = new URL(request.url).searchParams;
  const kind = p.get("kind") === "post" ? "post" as const : "video" as const;
  const page = Math.max(1, Number(p.get("page")) || 1);
  const api = serverApi(request);
  const [items, types] = await Promise.all([
    load(api.get("/api/v1/latest/", { query: { region: "bd", kind, type: p.get("type") ?? undefined, page, page_size: 24 } })),
    orNull(api.get("/api/v1/latest/types/", { query: { kind } })),
  ]);
  return { items, types: types ?? [], kind, page };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Scam videos and posts from Bangladesh | ScamGuard", description: "YouTube videos and public Facebook posts about scams in Bangladesh, sorted by kind of scam. Watch how each one works.", path: "/videos" });

export default function Videos({ loaderData: { items, types, kind, page } }: Route.ComponentProps) {
  const t = useT();
  const name = useName();
  const [params] = useSearchParams();
  const type = params.get("type") ?? "";
  const at = (change: { kind?: string; type?: string; page?: number }) => {
    const next = { kind: kind === "post" ? "post" : "", type, page: 0, ...change };
    const p = new URLSearchParams(Object.entries(next).filter(([, v]) => v).map(([k, v]) => [k, String(v)]));
    return `/videos${p.size ? `?${p}` : ""}`;
  };
  const chosen = types.find((x) => x.slug === type);
  return (
    <div className="wrap">
      <h1>{t("Scam videos and posts")}</h1>
      <p className="lede">{t("How people were cheated in Bangladesh, as TV channels, newspapers and the police showed it on YouTube and Facebook.")}</p>
      <nav className="tabs" aria-label={t("Where it is from")}>
        <span><Link to={at({ kind: "", type: "" })} aria-current={kind === "video" ? "page" : undefined}>{t("YouTube videos")}</Link><Link to={at({ kind: "post", type: "" })} aria-current={kind === "post" ? "page" : undefined}>{t("Facebook posts")}</Link></span>
      </nav>
      {types.length > 1 && (
        <nav aria-label={t("Kind of scam")}>
          <ul className="kinds">
            <li><Link to={at({ type: "" })} aria-current={!type ? "page" : undefined} preventScrollReset>{t("All kinds")}</Link></li>
            {types.map((x) => <li key={x.slug}><Link to={at({ type: x.slug })} aria-current={x.slug === type ? "page" : undefined} preventScrollReset>{name(x)} <small>{x.count}</small></Link></li>)}
          </ul>
        </nav>
      )}
      {chosen && <p className="kind-more"><Link to={`/library/${chosen.slug}`}>{t("How this works: {name}", { name: name(chosen) })}</Link></p>}
      {items.results.length > 0 ? <ul className="reel">{items.results.map((i) => <Card key={i.id} item={i} />)}</ul>
        : <div className="empty"><h2>{t("Nothing here yet")}</h2><p><Link to="/videos">{t("See every video")}</Link></p></div>}
      {(items.next || page > 1) && (
        <nav className="row pages" aria-label={t("Pages")}>
          {page > 1 && <Link className="btn" to={at({ page: page - 1 })}>{t("Newer")}</Link>}
          {items.next && <Link className="btn" to={at({ page: page + 1 })}>{t("Older")}</Link>}
        </nav>
      )}
      <p className="muted small reel-note">{t("Each video and post stays with the people who made it. We keep only the link. A person shown in one is accused, not convicted, unless the source says so.")} <Link to="/latest#send">{t("Seen one that is missing? Send us the link.")}</Link></p>
    </div>
  );
}

function Card({ item }: { item: Schemas["LatestItem"] }) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  return (
    <li>
      {item.kind === "video" ? <Player id={item.video} title={item.title} thumb={item.thumbnail_url} /> : <FacebookPost item={item} />}
      <h2 lang={item.language === "bn" ? "bn" : undefined}><a href={item.url} rel="noopener nofollow external">{item.title}</a></h2>
      <p><strong>{item.source}</strong>{[item.published_at && f.date(item.published_at), item.district && name(item.district)].filter(Boolean).join(", ")}</p>
      <p className="news-foot small"><Link to={`/dispute?type=item&id=${item.id}&kind=wrong`}>{t("This is wrong")}</Link><Link to={`/dispute?type=item&id=${item.id}&kind=owner`}>{t("I am the owner")}</Link></p>
    </li>
  );
}
