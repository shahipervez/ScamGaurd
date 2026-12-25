import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link, redirect, useNavigate, useRevalidator } from "react-router";
import "~/styles/stories.css";
import { Field } from "~/components/Field";
import { api, ApiError, load, serverApi, setCsrf } from "~/lib/api";
import { useDeviceList } from "~/lib/device";
import { useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/account";

export async function loader({ request }: Route.LoaderArgs) {
  const { user } = await load(serverApi(request).get("/api/v1/auth/session/"));
  if (!user) throw redirect("/sign-in?next=/account");
  return { user };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "Your account | ScamGuard", description: "Your saved stories, data and settings.", path: "/account", noindex: true });

export default function Account({ loaderData: { user } }: Route.ComponentProps) {
  const t = useT();
  const go = useNavigate();
  const again = useRevalidator();
  const [saved, toggle] = useDeviceList("saved");
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const stories = useQuery({ queryKey: ["saved", saved], enabled: saved.length > 0,
    queryFn: () => Promise.all(saved.slice(0, 30).map((id) => api.get("/api/v1/stories/{public_id}/", { path: { public_id: id } }).catch(() => null))) });
  const leave = async () => { setCsrf((await api.post("/api/v1/auth/logout/")).csrf); await again.revalidate(); go("/"); };
  const download = async () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await api.get("/api/v1/auth/account/"), null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "scamguard-my-data.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const remove = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try { await api.del("/api/v1/auth/account/", { body: Object.fromEntries(new FormData(e.currentTarget)) }); await again.revalidate(); location.href = "/"; }
    catch (x) { setError((x as ApiError).fields?.password ?? t("We could not delete it. Try again.")); }
  };
  return (
    <div className="wrap narrow">
      <h1>{user.username}</h1>
      <p className="row" style={{ marginTop: 16 }}>
        {user.abilities.includes("stats") && <Link className="btn solid" to="/desk">{t("Open the staff area")}</Link>}
        <Link className="btn" to="/alerts">{t("Your alerts")}</Link><Link className="btn" to="/guardian">{t("Family guardian")}</Link>
        <button type="button" className="btn quiet" onClick={leave}>{t("Sign out")}</button>
      </p>
      <section className="section">
        <h2>{t("Saved stories")}</h2>
        <p className="muted small">{t("Kept on this device only. We cannot see this list.")}</p>
        {saved.length === 0 ? <p>{t("Nothing saved yet.")} <Link to="/stories">{t("Read some stories")}</Link></p>
          : stories.isPending ? <p>{t("Loading...")}</p>
          : <ul className="lines">{stories.data?.map((s, i) => <li key={saved[i]} className="row">{s ? <Link to={`/stories/${s.id}`}>{s.title}</Link> : <span className="muted">{t("This story was taken down.")}</span>}<button type="button" className="btn quiet small" onClick={() => toggle(saved[i]!)}>{t("Remove")}</button></li>)}</ul>}
      </section>
      <section className="section">
        <h2>{t("Your data")}</h2>
        <p style={{ marginTop: 10 }}>{t("Download everything we hold about you, or delete it. Published stories stay as anonymous warnings unless you withdraw them first.")}</p>
        <div className="row"><button type="button" className="btn" onClick={download}>{t("Download my data")}</button>
          {!closing && <button type="button" className="btn quiet" onClick={() => setClosing(true)}>{t("Delete my account")}</button>}</div>
        {closing && (
          <form onSubmit={remove} style={{ marginTop: 22, maxWidth: 420 }}>
            <Field label={t("Type your password to delete the account for good")} error={error}>{(p) => <input {...p} name="password" type="password" required autoComplete="current-password" />}</Field>
            <div className="row"><button className="btn alarm">{t("Delete my account")}</button><button type="button" className="btn" onClick={() => setClosing(false)}>{t("Keep it")}</button></div>
          </form>
        )}
      </section>
    </div>
  );
}
