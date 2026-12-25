import { Form, Link, useNavigation, useSearchParams, useSubmit } from "react-router";
import "~/styles/stories.css";
import { Post, useName } from "~/components/Stories";
import { load, orNull, serverApi } from "~/lib/api";
import { useDeviceList } from "~/lib/device";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/stories";

export async function loader({ request }: Route.LoaderArgs) {
  const p = new URL(request.url).searchParams;
  const api = serverApi(request);
  const page = Math.max(1, Number(p.get("page")) || 1);
  const [stories, types] = await Promise.all([
    load(api.get("/api/v1/stories/", { query: { type: p.get("type") ?? "", district: p.get("district") ?? "", cluster: p.get("cluster") ?? "", sort: p.get("sort") === "same" ? "same" : "new", page } })),
    orNull(api.get("/api/v1/scam-types/")),
  ]);
  return { stories, types: types ?? [], page };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Scam stories from people in Bangladesh | ScamGuard", description: "Real accounts of how scams happened, step by step, and the moment each one could have been stopped.", path: "/stories" });

export default function Stories({ loaderData: { stories, types, page } }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const submit = useSubmit();
  const [params] = useSearchParams();
  const busy = useNavigation().state !== "idle";
  const [saved] = useDeviceList("saved");
  const link = (n: number) => { const p = new URLSearchParams(params); p.set("page", String(n)); return `?${p}`; };
  const filtered = params.get("type") || params.get("cluster") || params.get("district");
  return (
    <div className="wrap feed">
      <header className="feed-head">
        <h1>{t("What happened to people like you")}</h1>
        <p className="lede">{t("Every story is read by a moderator first. Names and numbers are covered.")}</p>
        <p className="row" style={{ marginTop: 18 }}><Link className="btn solid" to="/stories/new">{t("Tell your story")}</Link><Link to="/track">{t("Follow a story you sent")}</Link></p>
      </header>
      <aside className="feed-side">
        <Form onChange={(e) => submit(e.currentTarget)}>
          <label className="label" htmlFor="type">{t("Kind of scam")}</label>
          <select id="type" name="type" defaultValue={params.get("type") ?? ""}>
            <option value="">{t("All kinds")}</option>
            {types.map((x) => <option key={x.slug} value={x.slug}>{name(x)}{x.stories ? ` (${f.number(x.stories)})` : ""}</option>)}
          </select>
          <label className="label" htmlFor="sort">{t("Order")}</label>
          <select id="sort" name="sort" defaultValue={params.get("sort") ?? "new"}>
            <option value="new">{t("Newest first")}</option>
            <option value="same">{t("Happened to most people")}</option>
          </select>
          <noscript><button className="btn small">{t("Show")}</button></noscript>
        </Form>
        {saved.length > 0 && <p className="small muted">{t("You saved {n} stories on this device.", { n: f.number(saved.length) })} <Link to="/account">{t("See them")}</Link></p>}
      </aside>
      <div className="posts" aria-busy={busy}>
        {stories.results.map((s) => <Post key={s.id} s={s} />)}
        {stories.results.length === 0 && (
          <div className="empty">
            <h2>{filtered ? t("No stories here yet") : t("No one has told a story yet")}</h2>
            <p>{t("Yours could be the first warning someone else reads.")}</p>
            {filtered && <Link to="/stories">{t("See all stories")}</Link>}
          </div>
        )}
        {(stories.next || page > 1) && (
          <nav className="row pages" aria-label={t("Pages")}>
            {page > 1 && <Link className="btn" to={link(page - 1)}>{t("Newer")}</Link>}
            {stories.next && <Link className="btn" to={link(page + 1)}>{t("Older")}</Link>}
          </nav>
        )}
      </div>
    </div>
  );
}
