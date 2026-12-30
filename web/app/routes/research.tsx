import { Form, Link, useNavigation, useSearchParams, useSubmit } from "react-router";
import "~/styles/numbers.css";
import "~/styles/pages.css";
import { DISTRICT_NAMES, DistrictMap, Months, Ranked, Table } from "~/components/Charts";
import { useName } from "~/components/Stories";
import { load, orNull, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { AGE, PAYMENT } from "~/lib/labels";
import { csv, type Rise, rising } from "~/lib/rising";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/research";

const SINCE = { "30": "Last 30 days", "90": "Last 3 months", "365": "Last 12 months" } as const;
const LOSS = { none: "Nothing", small: "Under ৳5,000", medium: "৳5,000 to ৳49,999", large: "৳50,000 to ৳4,99,999", huge: "৳5,00,000 or more" } as const;
const pick = <K extends string>(options: Record<K, string>, v: string | null) => (v && v in options ? (v as K) : undefined);

export async function loader({ request }: Route.LoaderArgs) {
  const p = new URL(request.url).searchParams, api = serverApi(request);
  const [numbers, types, month, quarter] = await Promise.all([
    load(api.get("/api/v1/numbers/", { query: { since: pick(SINCE, p.get("since")), type: p.get("type") ?? "", loss: pick(LOSS, p.get("loss")), age: pick(AGE as Record<"18_29", string>, p.get("age")) } })),
    orNull(api.get("/api/v1/scam-types/")), orNull(api.get("/api/v1/numbers/", { query: { since: "30" } })), orNull(api.get("/api/v1/numbers/", { query: { since: "90" } }))]);
  return { numbers, types: types ?? [], trend: month && quarter ? rising(month.media.types, quarter.media.types) : null };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Research Dashboard: scams in Bangladesh in numbers | ScamGuard", description: "Which scams are growing in Bangladesh. What people told us, what the news reported and what officials published, kept apart, with a file to download.", path: "/research" });

export default function Research({ loaderData: { numbers: { community: c, media: m, official }, types, trend } }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  const [params] = useSearchParams();
  const kinds = new Map(types.map((x) => [x.slug, name(x)]));
  const filtered = ["since", "type", "loss", "age"].some((k) => params.get(k));
  const choose = (key: string, label: string, all: string, options: [string, string][]) => (
    <label><span className="label">{label}</span><select key={params.get(key) ?? ""} name={key} defaultValue={params.get(key) ?? ""}><option value="">{all}</option>{options.map(([v, x]) => <option key={v} value={v}>{x}</option>)}</select></label>
  );
  const type = (x: { key: string; count: number | null }) => ({ key: x.key, count: x.count ?? 0, label: <Link to={`/library/${x.key}`}>{kinds.get(x.key) ?? x.key}</Link> });
  const download = () => {
    const rows: (string | number)[][] = [["source", "measure", "key", "name", "count"]];
    const add = (source: string, measure: string, list: { key: string; count: number | null }[], label: (k: string) => string) => list.forEach((x) => rows.push([source, measure, x.key, label(x.key), x.count ?? "fewer than 5"]));
    const same = (k: string) => k, kind = (k: string) => kinds.get(k) ?? k, place = (k: string) => DISTRICT_NAMES[k]?.name ?? k;
    rows.push(["people", "reports", "total", "", c.total ?? "fewer than 5"], ["news", "cases", "total", "", m.total]);
    add("people", "reports by district", c.districts, place); add("people", "reports by kind", c.types, kind); add("people", "reports by payment", c.payments, (k) => PAYMENT[k] ?? k); add("people", "reports by month", c.months, same); add("people", "taka lost by month", c.losses, same);
    add("news", "cases by district", m.districts, place); add("news", "cases by kind", m.types, kind); add("news", "cases by month", m.months, same);
    for (const o of official) rows.push(["official", o.label, o.period, `${o.publisher} ${o.source_url}`, o.value]);
    const url = URL.createObjectURL(new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: "scamguard-numbers.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  return (
    <div className="wrap report">
      <header className="page-head">
        <h1>{t("Research Dashboard")}</h1>
        <p className="lede">{t("Three kinds of numbers live here, and we never add them together. Most scams are never reported, so every figure is lower than the truth.")}</p>
        <p className="row"><button type="button" className="btn" onClick={download}>{t("Download these numbers (CSV)")}</button><Link className="btn" to="/map">{t("Open the Scam Map")}</Link></p>
      </header>
      {trend && <Trend rows={trend} label={(k) => kinds.get(k) ?? k} />}
      <h2 className="section">{t("All the numbers")}</h2>
      <Form className="filters" onChange={(e) => submit(e.currentTarget, { preventScrollReset: true })} preventScrollReset>
        {choose("since", t("Date"), t("All time"), Object.entries(SINCE).map(([k, v]) => [k, t(v)]))}
        {choose("type", t("Kind of scam"), t("All kinds"), types.map((x) => [x.slug, name(x)]))}
        {choose("loss", t("Money lost"), t("Any amount"), Object.entries(LOSS).map(([k, v]) => [k, t(v)]))}
        {choose("age", t("Age"), t("All ages"), Object.entries(AGE).map(([k, v]) => [k, t(v)]))}
        <noscript><button className="btn">{t("Show")}</button></noscript>
        {filtered && <Link to="/research" preventScrollReset>{t("Clear")}</Link>}
      </Form>
      <div aria-busy={busy} className="figures">
        <section className="kind" aria-labelledby="told">
          <header><h2 id="told">{t("What people told us")}</h2><p>{t("Stories sent to ScamGuard and read by a moderator. We cannot prove each one.")}</p></header>
          <div>
            {c.total ? (
              <>
                <dl className="totals"><div><dt>{t("Reports")}</dt><dd>{f.number(c.total)}</dd></div><div><dt>{t("Money people say they lost")}</dt><dd>{c.lost ? f.taka(c.lost) : t("Too few to show")}</dd></div></dl>
                <div className="map-and">
                  <DistrictMap cells={c.districts} label={t("Map of reports sent to ScamGuard, by district.")} />
                  <div>
                    {c.types.length > 0 && <Ranked title={t("Kinds of scam")} rows={c.types.map(type)} />}
                    {c.payments.length > 0 && <Ranked title={t("How they paid")} rows={c.payments.map((x) => ({ key: x.key, count: x.count ?? 0, label: t(PAYMENT[x.key] ?? x.key) }))} />}
                  </div>
                </div>
                <div className="two trend">
                  <Months cells={c.months} title={t("Reports each month")} value={t("Number of reports")} />
                  <Months cells={c.losses} kind="taka" title={t("Reported losses each month")} value={t("Taka people say they lost")} />
                </div>
              </>
            ) : <div className="empty"><h3>{c.total === 0 ? t("No reports here yet") : t("Fewer than 5 reports")}</h3><p>{c.total === 0 ? t("We show numbers after 5 people have told us.") : t("We do not show numbers for so few people, because someone could be recognised.")} <Link to="/stories/new">{t("Tell your story")}</Link></p>
              <DistrictMap cells={[]} label={t("Map of Bangladesh. No district has 5 reports yet.")} /></div>}
            {c.small_hidden && !!c.total && <p className="small muted">{t("Groups with fewer than 5 people are left out so nobody can be recognised. Sometimes one larger group is left out too, when it would give the small one away. The parts can add up to less than the total.")}</p>}
          </div>
        </section>
        <section className="kind" aria-labelledby="news">
          <header><h2 id="news">{t("What the news reported")}</h2><p>{t("Cases found in Bangladeshi news. One case can have many victims. News rarely gives a loss or an age, so those two filters do not change this part.")}</p></header>
          <div>
            {m.total ? (
              <>
                <dl className="totals"><div><dt>{t("Cases")}</dt><dd>{f.number(m.total)}</dd></div></dl>
                <div className="two trend">
                  <Months cells={m.months} source="news" title={t("Cases each month")} value={t("Number of cases")} />
                  {m.types.length > 0 && <Ranked title={t("Kinds of scam")} rows={m.types.map(type)} source="news" />}
                </div>
                {m.districts.length > 0 && <p>{t("Districts named most:")} {m.districts.slice(0, 6).map((d) => `${name(DISTRICT_NAMES[d.key] ?? { name: d.key })} (${f.number(d.count ?? 0)})`).join(", ")}.</p>}
                {m.small_hidden && <p className="small muted">{t("Districts with fewer than 5 cases are not listed.")}</p>}
                <p><Link to="/database?kind=cases">{t("Read the cases")}</Link></p>
              </>
            ) : <p className="empty">{t("No cases match.")} <Link to="/latest">{t("Read the latest news")}</Link></p>}
          </div>
        </section>
        <section className="kind" aria-labelledby="official">
          <header><h2 id="official">{t("What officials published")}</h2><p>{t("Copied from the source and never changed. The filters above do not touch these.")}</p></header>
          <div>
            {official.length ? (
              <ul className="official">{official.map((o) => <li key={o.label + o.period}><strong>{o.value}</strong><div><p>{o.label}, {o.period}</p><p className="small muted"><a href={o.source_url} rel="noopener external">{o.publisher}</a>, {f.date(o.source_date)}</p></div></li>)}</ul>
            ) : <p className="empty">{t("No official figures added yet. We add one only with a link to where it was published.")}</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

/** What is growing in the news: each kind of scam against its own usual month. */
function Trend({ rows, label }: { rows: Rise[]; label: (key: string) => string }) {
  const t = useT();
  const f = useFormat();
  const one = (n: number) => f.number(Math.round(n * 10) / 10);
  const clear = rows.filter((r) => r.trend !== "few"), few = rows.length - clear.length;
  const top = Math.max(...clear.flatMap((r) => [r.now, r.before]), 1);
  const way = { up: t("Rising"), same: t("About the same"), down: t("Falling"), few: "" };
  return (
    <section aria-labelledby="rising">
      <h2 id="rising">{t("What is rising now")}</h2>
      <p className="muted" style={{ marginTop: 10 }}>{t("News cases by kind of scam. More cases can also mean more reporting.")}</p>
      {clear.length ? (
        <>
          <ul className="key"><li><i />{t("Last 30 days")}</li><li><i />{t("A usual month in the 60 days before")}</li></ul>
          <ul className="rising">{clear.slice(0, 8).map((r) => (
            <li key={r.key} data-trend={r.trend}><Link to={`/library/${r.key}`}>{label(r.key)}</Link>
              <div className="bars" aria-hidden="true"><span><i style={{ width: `${(r.now / top) * 100}%` }} /><b className="num">{one(r.now)}</b></span><span><i style={{ width: `${(r.before / top) * 100}%` }} /><b className="num">{one(r.before)}</b></span></div>
              <span className="way">{way[r.trend]}</span></li>))}</ul>
          <Table head={[t("Kind of scam"), t("Last 30 days / usual month")]} rows={clear.map((r) => [label(r.key), `${one(r.now)} / ${one(r.before)}`])} />
        </>
      ) : <p className="empty">{t("Too few cases in the last 3 months to call anything a trend. We need at least 5 of one kind.")} <Link to="/latest">{t("Read the latest news")}</Link></p>}
      {clear.length > 0 && few > 0 && <p className="small muted">{t("{n} other kinds had fewer than 5 cases, too few to compare.", { n: f.number(few) })}</p>}
    </section>
  );
}
