import { type FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Field } from "~/components/Field";
import { api, ApiError } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/dispute";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "Correct a record | ScamGuard", description: "Tell us if something here is wrong, or if a number, page or website belongs to you.", path: "/dispute" });

export default function Dispute() {
  const t = useT();
  const [params] = useSearchParams();
  const type = params.get("type") ?? "identifier";
  const [kind, setKind] = useState(params.get("kind") ?? "wrong");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [days, setDays] = useState(0);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try { setDays((await api.post("/api/v1/disputes/", { body: { ...Object.fromEntries(new FormData(e.currentTarget)), target_type: type, kind } })).days); }
    catch (x) {
      const err = x as ApiError;
      setErrors(err.status === 429 ? { form: t("You have sent several requests. Try again in an hour.") } : Object.keys(err.fields ?? {}).length ? err.fields : { form: t("We could not send it. Try again.") });
    } finally { setBusy(false); }
  };
  if (days) {
    return (
      <div className="wrap narrow stack">
        <h1>{t("We have your request")}</h1>
        <p className="lede">{t("A person will look at it within {n} days. If it looks right, we hide the record while we check.", { n: days })}</p>
        <p><Link to="/pages/corrections">{t("How corrections work")}</Link></p>
      </div>
    );
  }
  const choices = { wrong: t("This is wrong"), owner: t("I am the owner"), takedown: t("Please take it down"), appeal: t("I disagree with a decision"), abuse: t("This is abuse") };
  return (
    <div className="wrap narrow">
      <h1>{t("Correct a record")}</h1>
      <p className="lede">{t("Mistakes happen, and numbers change hands. Tell us and a person will check.")}</p>
      <form onSubmit={submit} style={{ marginTop: 28 }}>
        <fieldset className="field"><legend>{t("What is this about?")}</legend>{Object.entries(choices).map(([k, v]) => <label className="check" key={k}><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} /><span>{v}</span></label>)}</fieldset>
        {params.get("id") ? <input type="hidden" name="target_id" value={params.get("id")!} />
          : <Field label={t("The number, page or website")} error={errors.target_id}>{(p) => <input {...p} name="target_id" required maxLength={300} />}</Field>}
        <Field label={kind === "owner" ? t("How is it yours, and since when?") : t("What is wrong, and how do you know?")} error={errors.message}>{(p) => <textarea {...p} name="message" required maxLength={3000} rows={5} />}</Field>
        {kind === "owner" && <Field label={t("A public reply, if you want one")} hint={t("Shown next to the record after review. Leave out private details.")} error={errors.reply}>{(p) => <textarea {...p} name="reply" maxLength={600} rows={3} />}</Field>}
        <Field label={t("Phone or email, so we can answer")} hint={t("Optional. It is encrypted and never published.")} error={errors.contact}>{(p) => <input {...p} name="contact" maxLength={120} />}</Field>
        <input className="sr" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
        {errors.form && <p className="error" role="alert">{errors.form}</p>}
        <button className="btn solid" disabled={busy}>{busy ? t("Sending...") : t("Send request")}</button>
      </form>
    </div>
  );
}
