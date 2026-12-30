import { type FormEvent, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import "~/styles/emergency.css";
import { InMyLanguage, Tools } from "~/components/Emergency";
import { Field } from "~/components/Field";
import { useName } from "~/components/Stories";
import { api, ApiError, orNull, serverApi } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { CONTACT, PAYMENT } from "~/lib/labels";
import { seo } from "~/lib/seo";
import { shrink } from "~/lib/shrink";
import type { Route } from "./+types/papers";

export const loader = async ({ request }: Route.LoaderArgs) => ({ districts: (await orNull(serverApi(request).get("/api/v1/districts/"))) ?? [] });
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "Write a GD draft and an evidence pack | ScamGuard", description: "Make an editable general diary (GD) draft in Bangla and English, and a PDF with your proof in order.", path: "/emergency/papers" });

export default function PapersPage({ loaderData }: Route.ComponentProps) {
  return <InMyLanguage><Papers districts={loaderData.districts} /></InMyLanguage>;
}

interface Moment { id: number; when: string; text: string }

function Papers({ districts }: Route.ComponentProps["loaderData"]) {
  const t = useT();
  const name = useName();
  const [params] = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  const second = useRef<HTMLHeadingElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [draft, setDraft] = useState<{ en: string; bn: string } | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [moments, setMoments] = useState<Moment[]>([{ id: 0, when: "", text: "" }]);
  const [copied, setCopied] = useState("");
  const facts = () => {
    const d = new FormData(form.current!);
    for (const [k, v] of [...d.entries()]) if (v === "" || v instanceof File) d.delete(k);
    return d;
  };
  const problem = (e: unknown) => {
    const err = e as ApiError;
    setErrors(err.status === 429 ? { form: t("You have made several packs. Try again in an hour.") } : Object.keys(err.fields ?? {}).length && err.status === 400 ? err.fields : { form: t("That did not work. Your words are still here. Try again.") });
  };
  const write = async (e: FormEvent) => {
    e.preventDefault();
    setBusy("draft"); setErrors({});
    try {
      setDraft(await api.post("/api/v1/emergency/draft/", { body: Object.fromEntries(facts()) }));
      requestAnimationFrame(() => { second.current?.focus({ preventScroll: true }); second.current?.scrollIntoView({ block: "start" }); });
    } catch (x) { problem(x); } finally { setBusy(""); }
  };
  const download = async () => {
    const d = facts();
    const rows = moments.filter((m) => m.text.trim()).map(({ when, text }) => ({ when, text }));
    if (rows.length) d.set("timeline", JSON.stringify(rows));
    d.set("draft_en", draft!.en); d.set("draft_bn", draft!.bn);
    setBusy("pack"); setErrors({});
    (await shrink(files)).forEach((f) => d.append("images", f));
    try {
      const blob = (await api.post("/api/v1/emergency/pack/", { body: d })) as unknown as Blob;
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement("a"), { href: url, download: "scamguard-evidence-pack.pdf" }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (x) { problem(x); } finally { setBusy(""); }
  };
  const copy = (which: "en" | "bn") => navigator.clipboard.writeText(draft![which]).then(() => setCopied(which)).catch(() => {});
  const set = (id: number, part: Partial<Moment>) => setMoments(moments.map((m) => (m.id === id ? { ...m, ...part } : m)));
  const input = (key: string, label: string, extra: Record<string, unknown> = {}, hint?: string) => <Field label={label} hint={hint} error={errors[key]}>{(p) => <input {...p} name={key} autoComplete="off" {...extra} />}</Field>;
  const back = params.get("lang") ? `/emergency?lang=${params.get("lang")}` : "/emergency";
  return (
    <div className="wrap narrow em papers">
      <Tools exit={false} />
      <p><Link to={back}>{t("Back to the steps")}</Link></p>
      <h1>{t("Write your GD and pack your proof")}</h1>
      <p className="lede">{t("Fill in what you can. Anything you leave empty becomes a line to fill in by hand.")}</p>
      <p className="note">{t("ScamGuard is not the police. This does not file a case. You take the papers to your police station. We do not keep anything you write or add here.")}</p>
      <form ref={form} onSubmit={write} noValidate>
        <h2>{t("What happened")}</h2>
        <Field label={t("Tell it in your own words, from the start")} hint={t("Bangla or English. We copy it as you wrote it and do not translate it.")} error={errors.what}>{(p) => <textarea {...p} name="what" rows={7} maxLength={6000} dir="auto" />}</Field>
        <div className="two">
          {input("date", t("Date"), { type: "date" })}
          {input("time", t("Time, about"), { type: "time" })}
          <Field label={t("How did they first reach you?")} error={errors.contact_way}>{(p) => <select {...p} name="contact_way"><option value="">{t("Choose, or leave empty")}</option>{Object.entries(CONTACT).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>}</Field>
          <Field label={t("How did you pay?")} error={errors.payment_method}>{(p) => <select {...p} name="payment_method" defaultValue={params.get("paid") ?? ""}><option value="">{t("Choose, or leave empty")}</option>{Object.entries(PAYMENT).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>}</Field>
          {input("amount", t("How much, in taka?"), { type: "number", inputMode: "numeric", min: 0 })}
          {input("transaction_ids", t("Transaction ID"), { maxLength: 300 }, t("It is in the payment SMS or the app."))}
        </div>
        <Field label={t("Numbers, pages or links they used")} error={errors.used}>{(p) => <textarea {...p} name="used" rows={2} maxLength={600} />}</Field>
        <h2>{t("About you")}</h2>
        <p className="hint">{t("The police form asks for these. We do not ask for your NID. Write it on the paper yourself.")}</p>
        <div className="two">
          {input("name", t("Your name"), { maxLength: 100 })}
          {input("phone", t("Your mobile number"), { maxLength: 30, inputMode: "tel" })}
          {input("father", t("Father's name"), { maxLength: 100 })}
          {input("mother", t("Mother's name"), { maxLength: 100 })}
          {input("station", t("Police station (thana)"), { maxLength: 80 })}
          <Field label={t("District")} error={errors.district}>{(p) => <select {...p} name="district"><option value="">{t("Choose, or leave empty")}</option>{districts.map((d) => <option key={d.slug} value={d.slug}>{name(d)}</option>)}</select>}</Field>
        </div>
        {input("address", t("Your address"), { maxLength: 300 })}
        <button className="btn solid" disabled={busy === "draft"}>{busy === "draft" ? t("Writing...") : draft ? t("Write the drafts again") : t("Write my drafts")}</button>
        {draft && <p className="hint">{t("Writing them again replaces your changes below.")}</p>}
      </form>
      {!draft && <p className="error" role="alert">{errors.form}</p>}
      {draft && (
        <section aria-labelledby="drafts">
          <h2 id="drafts" ref={second} tabIndex={-1}>{t("Read them and change anything")}</h2>
          {(["bn", "en"] as const).map((l) => (
            <div key={l} className="em-draft">
              <Field label={l === "bn" ? t("Draft in Bangla") : t("Draft in English")} error={errors[`draft_${l}`]}>{(p) => <textarea {...p} lang={l} rows={18} maxLength={12000} value={draft[l]} onChange={(e) => setDraft({ ...draft, [l]: e.target.value })} />}</Field>
              <button type="button" className="btn small" onClick={() => copy(l)}>{copied === l ? t("Copied") : t("Copy")}</button>
            </div>
          ))}
          <h2>{t("Put it in order")}</h2>
          <p className="hint">{t("One line for each thing that happened. It helps the officer see it fast.")}</p>
          <ol className="em-moments">
            {moments.map((m, i) => (
              <li key={m.id}>
                <label><span className="label">{t("When")}</span><input value={m.when} maxLength={60} placeholder={t("2:30 pm")} onChange={(e) => set(m.id, { when: e.target.value })} /></label>
                <label><span className="label">{t("What happened")}</span><input value={m.text} maxLength={600} onChange={(e) => set(m.id, { text: e.target.value })} /></label>
                {moments.length > 1 && <button type="button" className="btn quiet small" onClick={() => setMoments(moments.filter((x) => x.id !== m.id))}>{t("Remove")}<span className="sr"> {i + 1}</span></button>}
              </li>
            ))}
          </ol>
          {moments.length < 40 && <button type="button" className="btn small" onClick={() => setMoments([...moments, { id: Math.max(...moments.map((m) => m.id)) + 1, when: "", text: "" }])}>{t("Add another line")}</button>}
          {errors.timeline && <p className="error">{errors.timeline}</p>}
          <h2>{t("Add your pictures")}</h2>
          <Field label={t("Screenshots or photos")} hint={t("Up to 8. They go into your PDF and nowhere else.")} error={errors.images}>{(p) => <input {...p} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={(e) => { const added = Array.from(e.target.files ?? []); e.target.value = ""; setFiles((old) => [...old, ...added].slice(0, 8)); }} />}</Field>
          {files.length > 0 && <ul className="files">{files.map((f, i) => <li key={i}><span>{f.name}</span><button type="button" className="btn quiet small" onClick={() => setFiles(files.filter((_, j) => j !== i))}>{t("Remove")}<span className="sr"> {f.name}</span></button></li>)}</ul>}
          <p className="row"><button type="button" className="btn solid" disabled={busy === "pack"} onClick={download}>{busy === "pack" ? t("Making the PDF...") : t("Download my evidence pack (PDF)")}</button></p>
          <p className="error" role="alert">{errors.form ?? (Object.keys(errors).length ? t("Look at the parts marked above.") : "")}</p>
          <p className="muted small">{t("Print two copies. Sign both. Ask the police to write the GD number on yours.")}</p>
        </section>
      )}
    </div>
  );
}
