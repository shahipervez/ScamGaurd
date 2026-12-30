import type { ReactNode } from "react";
import { Form, Link, useNavigate, useNavigation, useSearchParams, useSubmit } from "react-router";
import "~/styles/library.css";
import "~/styles/pages.css";
import { Go } from "~/components/Sky";
import { useName } from "~/components/Stories";
import { load, orNull, type Schemas, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { LEGAL } from "~/lib/labels";
import { isLookup } from "~/lib/lookup";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/database";

const KINDS = { cases: "Cases in the news", stories: "People's stories", types: "Kinds of scam" } as const;
type Kind = keyof typeof KINDS;

export async function loader({ request }: Route.LoaderArgs) {
  const p = new URL(request.url).searchParams, api = serverApi(request);
  const q = (p.get("q") ?? "").trim().slice(0, 100), type = p.get("type") ?? "", district = p.get("district") ?? "", page = Math.max(1, Number(p.get("page")) || 1);
  const at = (k: Kind) => ({ type, district, page: p.get("kind") === k || (k === "cases" && !p.get("kind")) ? page : 1 });
  const [types, districts, found, cases, stories] = await Promise.all([
    load(api.get("/api/v1/scam-types/")), orNull(api.get("/api/v1/districts/")),
    q ? load(api.get("/api/v1/search/", { query: { q } })) : null,
    q ? null : load(api.get("/api/v1/cases/", { query: at("cases") })), q ? null : load(api.get("/api/v1/stories/", { query: { ...at("stories"), sort: "new" } }))]);
  // With nothing chosen, open the first part that has something in it.
  const asked = p.get("kind") as Kind | null;
  const kind: Kind = asked && asked in KINDS ? asked : cases?.count ? "cases" : stories?.count ? "stories" : type || district ? "cases" : "types";
  return { q, kind, page, found, cases, stories, types, districts: districts ?? [] };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Scam Database for Bangladesh | ScamGuard", description: "Scam cases in the news with every source linked, stories from people read by a moderator, and how each kind of scam works.", path: "/database" });

export default function Database({ loaderData: { q, kind, page, found, cases, stories, types, districts } }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const go = useNavigate();
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  const [params] = useSearchParams();
  const to = (change: Record<string, string>) => { const p = new URLSearchParams(params); p.delete("page"); for (const [k, v] of Object.entries(change)) if (v) p.set(k, v); else p.delete(k); return `?${p}`; };
  const type = params.get("type") ?? "", district = params.get("district") ?? "";
  const kinds = types.filter((x) => !type || x.slug === type);
  const count: Record<Kind, number> = { cases: cases?.count ?? 0, stories: stories?.count ?? 0, types: kinds.length };
  const now = kind === "cases" ? cases : kind === "stories" ? stories : null;
  const none = found && !found.is_number && !found.types.length && !found.stories.length && !found.cases.length;

  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t("Scam Database")}</h1>
        <p className="lede">{t("Every record says where it came from and how it was checked. It lists what happened. It is not a list of people or phone numbers.")}</p>
      </header>
      <Form className="db-search" role="search" onSubmit={(e) => {
        // A number or a link is checked, not searched, so it never reaches the address bar.
        const words = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        if (isLookup(words)) { e.preventDefault(); void go("/detector", { state: { text: words } }); }
      }}>
        <label className="sr" htmlFor="q">{t("Search the records, or look up one number or link")}</label>
        <input key={q} id="q" name="q" type="search" defaultValue={q} minLength={2} maxLength={100} placeholder={t("telegram job, ভুয়া টিকিট, or a number")} />
        <button className="btn solid">{t("Search")}</button>
      </Form>

      {found ? (
        <div aria-busy={busy}>
          <p><Link to="/database">{t("See all records")}</Link></p>
          {found.is_number && <p className="note">{t("That looks like a number or a link.")} <Link to="/detector" state={{ text: q }}>{t("Check it")}</Link></p>}
          {none && <div className="empty"><h2>{t("Nothing found for “{q}”", { q })}</h2><p>{t("Try fewer words, or the other language. That we found nothing does not mean it is genuine.")}</p></div>}
          <ul className="records">{found.cases.map((c) => <CaseRow key={c.id} c={c} />)}{found.stories.map((s) => <StoryRow key={s.id} s={s} />)}{found.types.map((x) => <TypeRow key={x.slug} x={x} />)}</ul>
        </div>
      ) : (
        <>
          <nav aria-label={t("Kinds of record")}><ul className="modes">{(Object.keys(KINDS) as Kind[]).map((k) => <li key={k}><Link to={to({ kind: k })} aria-current={k === kind ? "page" : undefined} preventScrollReset>{t(KINDS[k])} <span>{f.number(count[k])}</span></Link></li>)}</ul></nav>
          <Form className="filters" onChange={(e) => submit(e.currentTarget, { preventScrollReset: true })} preventScrollReset style={{ marginTop: 0 }}>
            <input type="hidden" name="kind" value={kind} />
            <label><span className="label">{t("Kind of scam")}</span><select key={type} name="type" defaultValue={type}><option value="">{t("All kinds")}</option>{types.map((x) => <option key={x.slug} value={x.slug}>{name(x)}</option>)}</select></label>
            {kind !== "types" && <label><span className="label">{t("District")}</span><select key={district} name="district" defaultValue={district}><option value="">{t("All districts")}</option>{districts.map((d) => <option key={d.slug} value={d.slug}>{name(d)}</option>)}</select></label>}
            <noscript><button className="btn">{t("Show")}</button></noscript>
            {(type || district) && <Link to={`/database?kind=${kind}`} preventScrollReset>{t("Clear")}</Link>}
          </Form>
          <div aria-busy={busy}>
            {count[kind] ? <ul className="records">
              {kind === "cases" && cases?.results.map((c) => <CaseRow key={c.id} c={c} />)}
              {kind === "stories" && stories?.results.map((s) => <StoryRow key={s.id} s={s} />)}
              {kind === "types" && kinds.map((x) => <TypeRow key={x.slug} x={x} />)}
            </ul> : <div className="empty"><h2>{t("No records here yet")}</h2><p>{kind === "stories" ? t("A story appears after a moderator reads it.") : t("A case appears when a news report about it is published.")} <Link to="/stories/new">{t("Tell your story")}</Link></p></div>}
            {now && (now.next || page > 1) && <nav className="row pages" aria-label={t("Pages")}>{page > 1 && <Link className="btn" to={to({ page: String(page - 1) })}>{t("Newer")}</Link>}{now.next && <Link className="btn" to={to({ page: String(page + 1) })}>{t("Older")}</Link>}</nav>}
          </div>
        </>
      )}

      <section className="know">
        <div><h2>{t("Looking for a phone number?")}</h2>
          <p>{t("Nobody can browse reported numbers here. A number can be stolen, sold or mistyped, and a list would hurt people who did nothing. Check one number at a time: you see a report only when at least two different people sent one and a moderator agreed.")}</p>
          <p><Link className="btn solid" to="/detector">{t("Check a number")}<Go /></Link></p></div>
        <div><h2>{t("Is something here wrong?")}</h2>
          <p>{t("Each record has its own “This is wrong” and “I am the owner” links. A moderator answers and can hide the record while it is checked.")}</p>
          <p><Link className="btn" to="/pages/moderation">{t("How we review")}</Link></p></div>
      </section>
    </div>
  );
}

function Row({ to, title, lang, facts, head, how, sample }: { to: string; title: string; lang?: string; facts: ReactNode; head: string; how: ReactNode; sample?: boolean }) {
  const t = useT();
  return <li><div><h2 lang={lang === "bn" ? "bn" : undefined}><Link to={to}>{title}</Link></h2><p className="muted small">{sample && <><span className="tag">{t("Sample")}</span> </>}{facts}</p></div><p className="checked-how"><b>{head}</b>{how}</p></li>;
}
const join = (x: (string | false | null | undefined)[]) => x.filter(Boolean).join(" · ");

function CaseRow({ c }: { c: Schemas["CaseCard"] }) {
  const t = useT(), f = useFormat(), name = useName();
  return <Row to={`/cases/${c.id}`} title={c.title} facts={join([c.event_date && f.date(c.event_date), c.district && name(c.district), c.scam_type && name(c.scam_type), c.legal_status && c.legal_status !== "none" && t("Status: {status}", { status: t(LEGAL[c.legal_status] ?? "").toLowerCase() })])}
    head={t("Reported in the news")} how={t("By {outlets}. Open it to read every source.", { outlets: c.outlets.join(", ") })} />;
}
function StoryRow({ s }: { s: Pick<Schemas["StoryCard"], "id" | "title" | "language" | "scam_type" | "district" | "amount_lost" | "published_at" | "is_sample" | "cluster_stories"> }) {
  const t = useT(), f = useFormat(), name = useName();
  return <Row to={`/stories/${s.id}`} title={s.title} lang={s.language} sample={s.is_sample} facts={join([s.published_at && f.date(s.published_at), s.district && name(s.district), s.scam_type && name(s.scam_type), !!s.amount_lost && t("Lost {amount}", { amount: f.taka(s.amount_lost) })])}
    head={s.cluster_stories > 1 ? t("Told by {n} people", { n: f.number(s.cluster_stories) }) : t("Told by one person")} how={t("Read by a moderator. We cannot prove each story.")} />;
}
function TypeRow({ x }: { x: { slug: string; name: string; name_bn?: string; summary?: string } }) {
  const t = useT(), name = useName();
  return <Row to={`/library/${x.slug}`} title={name(x)} facts={x.summary} head={t("A known pattern")} how={t("How it starts, its warning signs and how to stop it. Not about one event.")} />;
}
