import { type FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router";
import "~/styles/latest.css";
import { Field } from "~/components/Field";
import { ByDay } from "~/components/Latest";
import { api, ApiError, load, serverApi } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/latest";

export async function loader({ request }: Route.LoaderArgs) {
  const p = new URL(request.url).searchParams;
  const kind = p.get("kind");
  const page = Math.max(1, Number(p.get("page")) || 1);
  const items = await load(serverApi(request).get("/api/v1/latest/", { query: {
    region: p.get("region") === "world" ? "world" : "bd", kind: kind === "news" || kind === "video" || kind === "post" ? kind : undefined, type: p.get("type") ?? undefined, page } }));
  return { items, page };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Latest scam news in Bangladesh | ScamGuard", description: "Scam news from Bangladeshi newspapers, TV and official alerts, collected every hour with a link to each source.", path: "/latest" });

export default function Latest({ loaderData: { items, page } }: Route.ComponentProps) {
  const t = useT();
  const [params] = useSearchParams();
  const at = (change: Record<string, string>) => {
    const p = new URLSearchParams(params);
    if (!("page" in change)) p.delete("page");
    for (const [k, v] of Object.entries(change)) if (v) p.set(k, v); else p.delete(k);
    return `/latest${p.size ? `?${p}` : ""}`;
  };
  const region = params.get("region") === "world" ? "world" : "", kind = params.get("kind") ?? "";
  const tab = (label: string, to: string, on: boolean) => <Link key={label} to={to} aria-current={on ? "page" : undefined}>{label}</Link>;
  return (
    <div className="wrap">
      <h1>{t("Latest scam news")}</h1>
      <p className="lede">{t("Collected every hour from newspapers, TV and official alerts. We show the headline and link. The story stays with the people who wrote it.")}</p>
      <nav className="tabs" aria-label={t("Filter")}>
        <span>{tab(t("Bangladesh"), at({ region: "" }), !region)}{tab(t("World"), at({ region: "world" }), !!region)}</span>
        <span>{tab(t("Everything"), at({ kind: "" }), !kind)}{tab(t("News"), at({ kind: "news" }), kind === "news")}{tab(t("Videos"), at({ kind: "video" }), kind === "video")}{tab(t("Posts"), at({ kind: "post" }), kind === "post")}</span>
      </nav>
      <ByDay items={items.results} />
      {items.results.length === 0 && (
        <div className="empty"><h2>{t("Nothing here yet")}</h2><p>{t("New items appear when a source reports a scam. Items that may name a person wait for a moderator.")}</p>
          {(kind || region) && <Link to="/latest">{t("See everything from Bangladesh")}</Link>}</div>
      )}
      {(items.next || page > 1) && (
        <nav className="row pages" aria-label={t("Pages")}>
          {page > 1 && <Link className="btn" to={at({ page: String(page - 1) })}>{t("Newer")}</Link>}
          {items.next && <Link className="btn" to={at({ page: String(page + 1) })}>{t("Older")}</Link>}
        </nav>
      )}
      <PasteLink />
    </div>
  );
}

function PasteLink() {
  const t = useT();
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setState("busy");
    setErrors({});
    try {
      await api.post("/api/v1/latest/links/", { body: { url: String(d.get("url")), about: String(d.get("about")), website: String(d.get("website")) } });
      setState("sent");
    } catch (x) {
      const err = x as ApiError;
      setState("idle");
      setErrors(err.status === 429 ? { form: t("You have sent several requests. Try again in an hour.") } : Object.keys(err.fields ?? {}).length ? err.fields : { form: t("We could not send it. Try again.") });
    }
  };
  return (
    <section className="section paste" id="send">
      <div><h2>{t("Seen a scam post?")}</h2><p>{t("Paste the link of a public Facebook post or YouTube video. A moderator looks at it first. We keep the link, not the post.")}</p></div>
      {state === "sent" ? <p className="note" role="status">{t("Thank you. A moderator will look at it.")}</p> : (
        <form onSubmit={submit}>
          <Field label={t("Link")} error={errors.url}>{(p) => <input {...p} name="url" type="url" inputMode="url" required maxLength={800} placeholder="https://" />}</Field>
          <Field label={t("What is it about, in one line?")} hint={t("Leave out names and phone numbers.")} error={errors.about}>{(p) => <input {...p} name="about" required minLength={8} maxLength={160} />}</Field>
          <input className="sr" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          {errors.form && <p className="error" role="alert">{errors.form}</p>}
          <button className="btn solid" disabled={state === "busy"}>{state === "busy" ? t("Sending...") : t("Send link")}</button>
        </form>
      )}
    </section>
  );
}
