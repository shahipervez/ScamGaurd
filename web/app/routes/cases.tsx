import { Form, Link, useSearchParams, useSubmit } from "react-router";
import { CaseLines } from "~/components/Cases";
import { useName } from "~/components/Stories";
import { load, orNull, serverApi } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { LEGAL } from "~/lib/labels";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/cases";

export async function loader({ request }: Route.LoaderArgs) {
  const p = new URL(request.url).searchParams, api = serverApi(request);
  const status = p.get("status") ?? "", page = Math.max(1, Number(p.get("page")) || 1);
  const [cases, types] = await Promise.all([
    load(api.get("/api/v1/cases/", { query: { type: p.get("type") ?? "", status: status in LEGAL ? (status as "alleged") : undefined, page } })), orNull(api.get("/api/v1/scam-types/"))]);
  return { cases, types: types ?? [], page };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Scam cases in the news | ScamGuard", description: "Scam cases reported by Bangladeshi news outlets, one page per case, with every source linked.", path: "/cases" });

export default function Cases({ loaderData: { cases, types, page } }: Route.ComponentProps) {
  const t = useT();
  const name = useName();
  const submit = useSubmit();
  const [params] = useSearchParams();
  const at = (n: number) => { const p = new URLSearchParams(params); p.set("page", String(n)); return `?${p}`; };
  return (
    <div className="wrap">
      <h1>{t("Cases in the news")}</h1>
      <p className="lede">{t("One page for each case, with a link to everyone who reported it.")}</p>
      <Form className="filters" onChange={(e) => submit(e.currentTarget)}>
        <label><span className="label">{t("Kind of scam")}</span><select name="type" defaultValue={params.get("type") ?? ""}><option value="">{t("All kinds")}</option>{types.map((x) => <option key={x.slug} value={x.slug}>{name(x)}</option>)}</select></label>
        <label><span className="label">{t("Status of the person named")}</span><select name="status" defaultValue={params.get("status") ?? ""}><option value="">{t("Any, or nobody named")}</option>{Object.entries(LEGAL).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select></label>
        <noscript><button className="btn">{t("Show")}</button></noscript>
      </Form>
      {cases.results.length ? <CaseLines as="h2" cases={cases.results} /> : <div className="empty"><h2>{t("No cases here yet")}</h2><p>{t("A case appears after a moderator reads the reports about it.")} <Link to="/latest">{t("Read the latest news")}</Link></p></div>}
      {(cases.next || page > 1) && <nav className="row pages" aria-label={t("Pages")}>{page > 1 && <Link className="btn" to={at(page - 1)}>{t("Newer")}</Link>}{cases.next && <Link className="btn" to={at(page + 1)}>{t("Older")}</Link>}</nav>}
    </div>
  );
}
