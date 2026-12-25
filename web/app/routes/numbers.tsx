import { Form, Link, useNavigation, useSearchParams, useSubmit } from "react-router";
import "~/styles/numbers.css";
import { DISTRICT_NAMES, DistrictMap, Months, Ranked } from "~/components/Charts";
import { useName } from "~/components/Stories";
import { load, orNull, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { AGE, PAYMENT } from "~/lib/labels";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/numbers";

const SINCE = { "30": "Last 30 days", "90": "Last 3 months", "365": "Last 12 months" } as const;
const LOSS = { none: "Nothing", small: "Under ৳5,000", medium: "৳5,000 to ৳49,999", large: "৳50,000 to ৳4,99,999", huge: "৳5,00,000 or more" } as const;
const pick = <K extends string>(options: Record<K, string>, v: string | null) => (v && v in options ? (v as K) : undefined);

export async function loader({ request }: Route.LoaderArgs) {
  const p = new URL(request.url).searchParams, api = serverApi(request);
  const [numbers, types] = await Promise.all([
    load(api.get("/api/v1/numbers/", { query: { since: pick(SINCE, p.get("since")), type: p.get("type") ?? "", loss: pick(LOSS, p.get("loss")), age: pick(AGE as Record<"18_29", string>, p.get("age")) } })),
    orNull(api.get("/api/v1/scam-types/"))]);
  return { numbers, types: types ?? [] };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Scam map and numbers for Bangladesh | ScamGuard", description: "What people told us, what the news reported and what officials published, kept apart. By district, type of scam, loss and age.", path: "/numbers" });

export default function NumbersPage({ loaderData: { numbers: { community: c, media: m, official }, types } }: Route.ComponentProps) {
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
  return (
    <div className="wrap report">
      <h1>{t("Scams in numbers")}</h1>
      <p className="lede">{t("Three kinds of numbers live here, and we never add them together. Most scams are never reported, so every figure is lower than the truth.")}</p>
      <Form className="filters" onChange={(e) => submit(e.currentTarget, { preventScrollReset: true })} preventScrollReset>
        {choose("since", t("Date"), t("All time"), Object.entries(SINCE).map(([k, v]) => [k, t(v)]))}
        {choose("type", t("Kind of scam"), t("All kinds"), types.map((x) => [x.slug, name(x)]))}
        {choose("loss", t("Money lost"), t("Any amount"), Object.entries(LOSS).map(([k, v]) => [k, t(v)]))}
        {choose("age", t("Age"), t("All ages"), Object.entries(AGE).map(([k, v]) => [k, t(v)]))}
        <noscript><button className="btn">{t("Show")}</button></noscript>
        {filtered && <Link to="/numbers" preventScrollReset>{t("Clear")}</Link>}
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
                <p><Link to="/cases">{t("Read the cases")}</Link></p>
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
