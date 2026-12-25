import { type FormEvent, useState } from "react";
import { Link, useNavigate, useRevalidator, useSearchParams } from "react-router";
import { Field } from "~/components/Field";
import { api, ApiError, setCsrf } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/sign-in";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "Sign in | ScamGuard", description: "An account is optional. It is only needed for alerts and the family guardian.", path: "/sign-in", noindex: true });

export default function SignIn() {
  const t = useT();
  const go = useNavigate();
  const again = useRevalidator();
  const [params] = useSearchParams();
  const [fresh, setFresh] = useState(params.has("new"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries([...new FormData(e.currentTarget)].filter(([, v]) => v !== ""));
    setBusy(true);
    setErrors({});
    try {
      const s = fresh ? await api.post("/api/v1/auth/register/", { body }) : await api.post("/api/v1/auth/login/", { body });
      setCsrf(s.csrf);
      await again.revalidate();
      const next = params.get("next") ?? "";
      go(/^\/(?!\/)/.test(next) ? next : s.user?.abilities.includes("moderate") ? "/desk" : "/account");
    } catch (x) {
      const err = x as ApiError;
      setErrors(err.status === 429 ? { detail: t("Too many tries. Wait an hour, then try again.") } : Object.keys(err.fields ?? {}).length ? err.fields : { detail: t("We could not reach the server. Try again.") });
    } finally { setBusy(false); }
  };
  return (
    <div className="wrap narrow">
      <h1>{fresh ? t("Create an account") : t("Sign in")}</h1>
      <p className="lede">{t("You do not need an account to check a message or tell a story. It is for alerts and the family guardian.")}</p>
      <form onSubmit={submit} style={{ marginTop: 26, maxWidth: 420 }} key={String(fresh)}>
        <Field label={t("Username")} hint={fresh ? t("It does not have to be your real name.") : undefined} error={errors.username}>{(p) => <input {...p} name="username" required maxLength={60} autoComplete="username" autoCapitalize="none" />}</Field>
        <Field label={t("Password")} hint={fresh ? t("At least 10 characters.") : undefined} error={errors.password}>{(p) => <input {...p} name="password" type="password" required maxLength={128} autoComplete={fresh ? "new-password" : "current-password"} />}</Field>
        {fresh && <Field label={t("Email")} hint={t("Optional. Only for the weekly digest, if you ask for it.")} error={errors.email}>{(p) => <input {...p} name="email" type="email" autoComplete="email" />}</Field>}
        {errors.detail && <p className="error" role="alert">{errors.detail}</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn solid" disabled={busy}>{busy ? t("One moment...") : fresh ? t("Create account") : t("Sign in")}</button>
          <button type="button" className="btn quiet" onClick={() => { setFresh(!fresh); setErrors({}); }}>{fresh ? t("I already have one") : t("Create an account")}</button>
        </div>
      </form>
      <p className="small muted" style={{ marginTop: 26 }}><Link to="/pages/privacy">{t("What we keep about you")}</Link></p>
    </div>
  );
}
