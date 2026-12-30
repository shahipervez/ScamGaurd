import { NavLink, Outlet, redirect, useOutletContext } from "react-router";
import "~/styles/desk.css";
import { load, serverApi } from "~/lib/api";
import { useT } from "~/lib/i18n";
import type { Route } from "./+types/layout";

export async function loader({ request }: Route.LoaderArgs) {
  const { user } = await load(serverApi(request).get("/api/v1/auth/session/"));
  if (!user) throw redirect("/sign-in?next=/desk");
  if (!user.abilities.length) throw new Response("Not allowed", { status: 403 });
  return { user };
}
export const meta = () => [{ title: "Staff | ScamGuard" }, { name: "robots", content: "noindex" }];

/** Tabs a role can use. The API checks the role again on every request. */
const TABS = [["", "Dashboard", "stats"], ["queue", "Queue", "moderate"], ["patterns", "Early patterns", "moderate"], ["news", "News", "moderate"], ["sources", "Sources", "sources"], ["trends", "Weekly notes", "trends"], ["alerts", "Alerts", "content"], ["look", "Homepage and colours", "content"], ["audit", "Audit log", "audit"]] as const;
export const useAbilities = () => useOutletContext<string[]>();

export default function Desk({ loaderData: { user } }: Route.ComponentProps) {
  const t = useT();
  return (
    <div className="wrap desk">
      <nav className="desk-tabs" aria-label={t("Staff")}>
        {TABS.filter(([, , a]) => user.abilities.includes(a)).map(([to, label]) => <NavLink key={to} to={`/desk${to && `/${to}`}`} end={!to}>{t(label)}</NavLink>)}
        {user.abilities.includes("content") && <a href="/control/">{t("Edit content")}</a>}
      </nav>
      <Outlet context={user.abilities} />
    </div>
  );
}
