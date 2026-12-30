import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import "~/styles/stories.css";
import { Field } from "~/components/Field";
import { useName } from "~/components/Stories";
import { api, ApiError, orNull, serverApi } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { AGE, CONTACT, PAYMENT } from "~/lib/labels";
import { seo } from "~/lib/seo";
import { shrink } from "~/lib/shrink";
import { kept } from "~/lib/tracker";
import type { Route } from "./+types/story-new";

export async function loader({ request }: Route.LoaderArgs) {
  const client = serverApi(request);
  const [types, districts] = await Promise.all([orNull(client.get("/api/v1/scam-types/")), orNull(client.get("/api/v1/districts/"))]);
  return { types: types ?? [], districts: districts ?? [] };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "Tell your story | ScamGuard", description: "Warn other people about a scam. You can stay anonymous.", path: "/stories/new" });

const PARTS = ["What happened", "The details", "Proof", "About you"] as const;
const WHERE: Record<string, number> = { title: 0, body: 0, scam_type: 0, contact_way: 1, payment_method: 1, amount_lost: 1, district: 1, incident_date: 1, age_group: 1, identifiers: 2, images: 2, video_url: 2, display_name: 3, reporter_contact: 3, agree: 3 };

export default function NewStory({ loaderData: { types, districts } }: Route.ComponentProps) {
  const t = useT();
  const name = useName();
  const [params] = useSearchParams();
  const start = (useLocation().state as { text?: string } | null)?.text ?? "";
  const [part, setPart] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) { head.current?.focus(); head.current?.scrollIntoView({ block: "center" }); } }, [part, token]);
  const go = (n: number) => { moved.current = true; setPart(n); };

  const check = () => {
    const d = new FormData(form.current!), e: Record<string, string> = {};
    if (part === 0) {
      if (String(d.get("title")).trim().length < 6) e.title = t("Give it a short title, at least a few words.");
      if (String(d.get("body")).trim().length < 40) e.body = t("Write a little more, so other people can recognise it.");
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };
  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (part < 3) { if (check()) go(part + 1); return; }
    const d = new FormData(form.current!);
    d.delete("images");
    for (const [k, v] of [...d.entries()]) if (v === "" && k !== "website") d.delete(k);
    if (d.get("agree") !== "true") return setErrors({ agree: t("Please confirm this before you send it.") });
    setBusy(true);
    setErrors({});
    (await shrink(files)).forEach((f) => d.append("images", f));
    try {
      const r = await api.post("/api/v1/stories/", { body: d });
      moved.current = true;
      setToken(r.token);
    } catch (x) {
      const err = x as ApiError;
      const fields = err.status === 429 ? { agree: t("You have sent several stories. Try again in an hour.") } : Object.keys(err.fields ?? {}).some((k) => k in WHERE) ? err.fields : { agree: t("We could not send it. Your words are still here. Try again.") };
      setErrors(fields);
      const first = Math.min(...Object.keys(fields).map((k) => WHERE[k] ?? 3));
      if (first !== part) go(first);
    } finally { setBusy(false); }
  };

  if (token) return <Received token={token} head={head} />;
  const options = (map: Record<string, string>) => <><option value="">{t("Choose, or leave empty")}</option>{Object.entries(map).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</>;
  return (
    <div className="wrap narrow">
      <h1>{t("Tell your story")}</h1>
      <p className="lede">{t("It takes about four minutes. You can stay anonymous. Only what you write in the first part is required.")}</p>
      <form ref={form} onSubmit={submit} noValidate className="guide" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
        <ol className="parts" aria-label={t("Steps")}>{PARTS.map((p, i) => <li key={p} data-done={i < part || undefined} aria-current={i === part ? "step" : undefined}>{t(p)}</li>)}</ol>
        <h2 ref={head} tabIndex={-1}>{t(PARTS[part]!)}</h2>
        <input type="hidden" name="same_as" value={params.get("same") ?? ""} />
        <input className="sr" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        <div hidden={part !== 0}>
          {params.get("same") && <p className="note">{t("We will link this to the story you came from.")}</p>}
          <Field label={t("A short title")} hint={t("For example: They knew my name, so I read out the code")} error={errors.title}>{(p) => <input {...p} name="title" maxLength={140} />}</Field>
          <Field label={t("What happened, from the start?")} hint={t("Write it the way you would tell a friend. Bangla, Banglish or English. We cover names and numbers before anyone sees it.")} error={errors.body}>{(p) => <textarea {...p} name="body" rows={9} maxLength={8000} defaultValue={start} dir="auto" />}</Field>
          <Field label={t("Kind of scam")} error={errors.scam_type}>{(p) => <select {...p} name="scam_type" defaultValue={params.get("type") ?? ""}><option value="">{t("I am not sure")}</option>{types.map((x) => <option key={x.slug} value={x.slug}>{name(x)}</option>)}</select>}</Field>
        </div>
        <div hidden={part !== 1}>
          <div className="two">
            <Field label={t("How did they first reach you?")} error={errors.contact_way}>{(p) => <select {...p} name="contact_way">{options(CONTACT)}</select>}</Field>
            <Field label={t("How did you pay?")} error={errors.payment_method}>{(p) => <select {...p} name="payment_method">{options(PAYMENT)}</select>}</Field>
            <Field label={t("How much did you lose, in taka?")} error={errors.amount_lost}>{(p) => <input {...p} name="amount_lost" type="number" inputMode="numeric" min={0} />}</Field>
            <Field label={t("When was it?")} error={errors.incident_date}>{(p) => <input {...p} name="incident_date" type="date" />}</Field>
            <Field label={t("District")} error={errors.district}>{(p) => <select {...p} name="district"><option value="">{t("Choose, or leave empty")}</option>{districts.map((d) => <option key={d.slug} value={d.slug}>{name(d)}</option>)}</select>}</Field>
            <Field label={t("Your age group")} error={errors.age_group}>{(p) => <select {...p} name="age_group">{options(AGE)}</select>}</Field>
          </div>
          <p className="muted small">{t("We show only the month and district. Your age group is used only in totals.")}</p>
        </div>
        <div hidden={part !== 2}>
          <Field label={t("Numbers, pages or links they used")} hint={t("Nobody can browse these. A number is shown, partly hidden, only after two different people report it and a moderator agrees.")} error={errors.identifiers}>{(p) => <textarea {...p} name="identifiers" rows={3} maxLength={1000} placeholder="01..." />}</Field>
          <Field label={t("Screenshots or photos")} hint={t("Up to 6. We remove location data and cover faces and numbers. A moderator checks each one.")} error={errors.images}>{(p) => <input {...p} type="file" name="images" accept="image/png,image/jpeg,image/webp" multiple onChange={(e) => { const added = Array.from(e.target.files ?? []); e.target.value = ""; setFiles((old) => [...old, ...added].slice(0, 6)); }} />}</Field>
          {files.length > 0 && <ul className="files">{files.map((f, i) => <li key={i}><span>{f.name}</span><button type="button" className="btn quiet small" onClick={() => setFiles(files.filter((_, j) => j !== i))}>{t("Remove")}<span className="sr"> {f.name}</span></button></li>)}</ul>}
          <Field label={t("Link to a video, if there is one")} hint={t("YouTube, Facebook or TikTok.")} error={errors.video_url}>{(p) => <input {...p} type="url" name="video_url" maxLength={400} />}</Field>
        </div>
        <div hidden={part !== 3}>
          <Field label={t("Name to show")} hint={t("A first name or nickname. Leave empty to stay anonymous.")} error={errors.display_name}>{(p) => <input {...p} name="display_name" maxLength={40} autoComplete="off" />}</Field>
          <Field label={t("Phone or email, only for our moderator")} hint={t("Optional. It is encrypted, never published, and deleted after 180 days.")} error={errors.reporter_contact}>{(p) => <input {...p} name="reporter_contact" maxLength={120} autoComplete="off" />}</Field>
          <label className="check"><input type="checkbox" name="agree" value="true" aria-invalid={errors.agree ? true : undefined} aria-describedby="agree-e" /><span>{t("This is true as far as I know. A moderator may shorten it and publish it.")}</span></label>
          <p className="error" id="agree-e" role="alert">{errors.agree}</p>
        </div>
        <div className="row guide-foot">
          {part > 0 && <button type="button" className="btn" onClick={() => go(part - 1)}>{t("Back")}</button>}
          <button className="btn solid" disabled={busy}>{part < 3 ? t("Next") : busy ? t("Sending...") : t("Send my story")}</button>
        </div>
      </form>
    </div>
  );
}

function Received({ token, head }: { token: string; head: React.Ref<HTMLHeadingElement> }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [followed, setFollowed] = useState(false);
  const url = `${location.origin}/track#${token}`;
  return (
    <div className="wrap narrow stack">
      <h1 ref={head} tabIndex={-1}>{t("We have your story. Thank you.")}</h1>
      <p className="lede">{t("A moderator will read it, usually within two days. Save this private link to see what happens to it.")}</p>
      <div className="sheet">
        <label className="label" htmlFor="tracking">{t("Your private link")}</label>
        <input id="tracking" readOnly value={url} onFocus={(e) => e.target.select()} />
        <div className="row" style={{ marginTop: 14 }}>
          <button type="button" className="btn solid" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}>{copied ? t("Copied") : t("Copy the link")}</button>
          <a className="btn" href={url}>{t("Open it")}</a>
          {followed ? <Link to="/tracker">{t("Kept. Open the Case Tracker")}</Link> : <button type="button" className="btn" onClick={() => setFollowed(kept.saveCodes([{ code: token, title: "" }, ...kept.codes()]))}>{t("Keep it on this device")}</button>}
        </div>
      </div>
      <p className="note warn">{t("We show it only once and cannot send it again. Anyone with the link can see the status and withdraw the story, so keep it to yourself.")}</p>
      <p>{t("If you paid in the last day, act now:")} <Link to="/emergency">{t("steps for the first hour")}</Link></p>
    </div>
  );
}
