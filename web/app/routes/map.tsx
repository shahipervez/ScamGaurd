import { useEffect, useRef } from "react";
import { Form, Link, useNavigate, useNavigation, useSearchParams, useSubmit } from "react-router";
import "~/styles/library.css";
import "~/styles/pages.css";
import { CaseLines } from "~/components/Cases";
import { DISTRICT_NAMES, DistrictMap } from "~/components/Charts";
import { useName } from "~/components/Stories";
import { load, orNull, type Schemas, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/map";

const SINCE = { "30": "Last 30 days", "90": "Last 3 months", "365": "Last 12 months" } as const;

export async function loader({ request }: Route.LoaderArgs) {
  const p = new URL(request.url).searchParams, api = serverApi(request);
  const since = (p.get("since") ?? "") in SINCE ? (p.get("since") as "30") : undefined, type = p.get("type") ?? "";
  const district = (p.get("district") ?? "") in DISTRICT_NAMES ? p.get("district")! : "";
  /** Every case page is public, so counting them per district hides nobody. */
  const cases = async () => {
    const all: Schemas["CaseCard"][] = [];
    for (let page = 1; page <= 10; page++) {
      const got = await api.get("/api/v1/cases/", { query: { type, page, page_size: 50 } });
      all.push(...got.results);
      if (!got.next) break;
    }
    const from = since ? new Date(Date.now() - Number(since) * 864e5).toISOString().slice(0, 10) : "";
    return all.filter((c) => !from || (c.event_date ?? "") >= from);
  };
  const [numbers, found, types, stories, news] = await Promise.all([
    load(api.get("/api/v1/numbers/", { query: { since, type } })), load(cases()), orNull(api.get("/api/v1/scam-types/")),
    district ? orNull(api.get("/api/v1/stories/", { query: { district, type, page_size: 3 } })) : null, district ? orNull(api.get("/api/v1/latest/", { query: { district, type, page_size: 4 } })) : null]);
  const count = new Map<string, number>();
  for (const c of found) if (c.district) count.set(c.district.slug, (count.get(c.district.slug) ?? 0) + 1);
  const told = numbers.community.districts;
  const layer = p.get("layer") === "news" || p.get("layer") === "told" ? (p.get("layer") as "news" | "told") : told.length ? "told" : "news";
  return { layer, district, told, toldTotal: numbers.community.total, newsTotal: found.length, placeless: found.filter((c) => !c.district).length, types: types ?? [],
    news: [...count].map(([key, n]) => ({ key, count: n })).sort((a, b) => b.count - a.count),
    here: district ? { cases: found.filter((c) => c.district?.slug === district).slice(0, 5), stories: stories?.results ?? [], latest: news?.results ?? [] } : null };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Scam Map of Bangladesh by district | ScamGuard", description: "Scams by district in Bangladesh: what the news reported and what people told us, on two separate maps.", path: "/map" });

export default function MapPage({ loaderData: { layer, district, told, toldTotal, news, newsTotal, placeless, types, here } }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const go = useNavigate();
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  const [params] = useSearchParams();
  const head = useRef<HTMLHeadingElement>(null);
  const asked = useRef(false);
  const to = (change: Record<string, string>) => { const p = new URLSearchParams(params); for (const [k, v] of Object.entries(change)) if (v) p.set(k, v); else p.delete(k); return `/map?${p}`; };
  // After a choice, the reading moves to that district. On a phone it is below the map.
  useEffect(() => { if (asked.current && district) { asked.current = false; head.current?.focus({ preventScroll: true }); if (innerWidth < 980) head.current?.scrollIntoView({ block: "start" }); } }, [district]);
  const cells = layer === "news" ? news : told;
  const place = district ? name(DISTRICT_NAMES[district]!) : "";
  const at = (list: { key: string; count: number | null }[]) => list.find((x) => x.key === district)?.count ?? 0;
  const names = Object.entries(DISTRICT_NAMES).map(([k, d]) => [k, name(d)] as const).sort((a, b) => a[1].localeCompare(b[1]));
  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t("Scam Map")}</h1>
        <p className="lede">{t("What is being reported, district by district. News and people's reports are two different maps, and we never add them together.")}</p>
      </header>
      <nav aria-label={t("Which map")}><ul className="modes">
        <li><Link to={to({ layer: "news" })} aria-current={layer === "news" ? "page" : undefined} preventScrollReset>{t("In the news")} <span>{f.number(newsTotal)}</span></Link></li>
        <li><Link to={to({ layer: "told" })} aria-current={layer === "told" ? "page" : undefined} preventScrollReset>{t("What people told us")} <span>{toldTotal === null ? t("under 5") : f.number(toldTotal)}</span></Link></li>
      </ul></nav>
      <div className="map-page" aria-busy={busy}>
        <div>
          <Form className="filters" onChange={(e) => { asked.current = (e.target as unknown as HTMLSelectElement).name === "district"; void submit(e.currentTarget, { preventScrollReset: true }); }} preventScrollReset>
            <input type="hidden" name="layer" value={layer} />
            <label><span className="label">{t("District")}</span><select key={district} name="district" defaultValue={district}><option value="">{t("All districts")}</option>{names.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <label><span className="label">{t("Date")}</span><select name="since" defaultValue={params.get("since") ?? ""}><option value="">{t("All time")}</option>{Object.entries(SINCE).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select></label>
            <label><span className="label">{t("Kind of scam")}</span><select name="type" defaultValue={params.get("type") ?? ""}><option value="">{t("All kinds")}</option>{types.map((x) => <option key={x.slug} value={x.slug}>{name(x)}</option>)}</select></label>
            <noscript><button className="btn">{t("Show")}</button></noscript>
          </Form>
          <DistrictMap cells={cells} source={layer} chosen={district || undefined} label={layer === "news" ? t("Map of scam cases in the news, by district.") : t("Map of reports sent to ScamGuard, by district.")}
            onPick={(k) => { asked.current = true; void go(to({ district: k }), { preventScrollReset: true }); }} />
        </div>
        <section className="place" aria-labelledby="place">
          {district && here ? (
            <>
              <h2 id="place" ref={head} tabIndex={-1}>{place}</h2>
              <dl className="place-figures">
                <div><dt>{t("Cases in the news")}</dt><dd>{f.number(at(news))}</dd></div>
                <div><dt>{t("What people told us")}</dt>{at(told) ? <dd>{f.number(at(told))}</dd> : <dd className="few">{t("Too few reports to show a number safely.")}</dd>}</div>
              </dl>
              {here.cases.length > 0 && <><h3>{t("Cases in the news")}</h3><CaseLines cases={here.cases} as="h4" /></>}
              {here.stories.length > 0 && <><h3>{t("Stories")}</h3><ul className="busiest">{here.stories.map((s) => <li key={s.id}><Link to={`/stories/${s.id}`} lang={s.language === "bn" ? "bn" : undefined}><span>{s.title}{s.is_sample && <> <span className="tag">{t("Sample")}</span></>}</span></Link></li>)}</ul></>}
              {here.latest.length > 0 && <><h3>{t("Latest news")}</h3><ul className="busiest">{here.latest.map((i) => <li key={i.id}><a href={i.url} rel="noopener nofollow external" lang={i.language === "bn" ? "bn" : undefined}><span>{i.title} <span className="muted small" lang="en">{i.source}</span></span></a></li>)}</ul></>}
              {!here.cases.length && !here.stories.length && !here.latest.length && <p>{t("Nothing recorded here yet. That does not mean no scams happen here. Most are never reported.")}</p>}
              <p className="row" style={{ marginTop: 26 }}><Link className="btn solid" to="/stories/new">{t("Report one from here")}</Link><Link className="btn" to="/alerts">{t("Get alerts")}</Link><Link to={to({ district: "" })} preventScrollReset>{t("All districts")}</Link></p>
            </>
          ) : (
            <>
              <h2 id="place">{cells.length ? t("Where most are reported") : t("Nothing to draw yet")}</h2>
              {cells.length ? <ol className="busiest">{cells.slice(0, 8).map((c) => <li key={c.key}><Link to={to({ district: c.key })} preventScrollReset onClick={() => { asked.current = true; }}><span>{name(DISTRICT_NAMES[c.key] ?? { name: c.key })}</span><strong className="num">{f.number(c.count ?? 0)}</strong></Link></li>)}</ol>
                : <p>{layer === "told" ? t("We draw a district after 5 people from there have told us. Before that, someone could be recognised.") : t("No news case matches this choice yet.")}</p>}
              <p className="small muted" style={{ marginTop: 18 }}>{layer === "news" && placeless > 0 && <>{t("{n} more cases did not name a district.", { n: f.number(placeless) })} </>}{t("A busy district has more people and more reporters. It is not a sign that people there are dishonest.")}</p>
              <p><Link className="btn" to="/research">{t("See the numbers over time")}</Link></p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
