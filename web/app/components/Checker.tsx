import { type ClipboardEvent, type FormEvent, useEffect, useId, useRef, useState } from "react";
import "~/styles/checker.css";
import { LightSheet } from "~/components/LightSheet";
import { MoreAbout, NextSteps, Verdict } from "~/components/Verdict";
import { api, ApiError, type Schemas } from "~/lib/api";
import { shrink } from "~/lib/shrink";
import { useT } from "~/lib/i18n";

const EXAMPLE = "প্রিয় গ্রাহক, আপনার বিকাশ একাউন্ট আজ বন্ধ হয়ে যাবে। চালু রাখতে এখনই ওটিপি কোডটি বলুন অথবা এই লিংকে ক্লিক করুন: bkash-kyc.example.top\nকাউকে বলবেন না।";

export function Checker({ heading = true }: { heading?: boolean }) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Schemas["CheckOutput"] | null>(null);
  const [fromImage, setFromImage] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const top = useRef<HTMLDivElement>(null);

  const send = async (body: FormData | { text: string }) => {
    setBusy(true);
    setError("");
    try {
      const data = await api.post("/api/v1/check/", { body });
      setFromImage(body instanceof FormData);
      setResult(data);
    } catch (e) {
      const err = e as ApiError;
      setError(err.status === 429 ? t("That is a lot of checks. Wait a minute and try again.")
        : err.fields?.text ?? err.fields?.image ?? t("We could not reach the checker. Look at your connection and try again."));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!result) return;
    document.getElementById("verdict")?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [result]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send({ text });
    else { setError(t("Paste a message, number or link first.")); field.current?.focus(); }
  };
  const image = async (file?: File | null) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return setError(t("Use a screenshot in JPG, PNG or WebP."));
    const form = new FormData();
    form.append("image", (await shrink([file]))[0]!);
    send(form);
  };
  const paste = (e: ClipboardEvent) => {
    const file = [...e.clipboardData.files].find((x) => x.type.startsWith("image/"));
    if (file) { e.preventDefault(); image(file); }
  };
  const again = () => { setResult(null); setText(""); setTimeout(() => field.current?.focus()); };

  if (result) {
    return (
      <div className="checker" ref={top}>
        <Verdict level={result.level} id={result.id}>
          <button type="button" className="btn small" onClick={again}>{t("Check something else")}</button>
        </Verdict>
        <LightSheet text={result.text} reasons={result.reasons} note={fromImage ? t("This is what we could read in your picture.") : undefined}
          aside={<MoreAbout result={result} full={result} />}>
          <NextSteps result={result} text={result.text} />
        </LightSheet>
      </div>
    );
  }
  return (
    <div className="checker" ref={top}>
      {heading && (
        <div className="hero-words">
          <h1>{t("Hold it to the light before you pay")}</h1>
          <p className="lede">{t("Got a strange message, link or number? Put it on the paper. We show you what is hidden in it.")}</p>
        </div>
      )}
      <form onSubmit={submit} noValidate>
        <div className="paper blank" data-busy={busy || undefined} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files[0]) { e.preventDefault(); image(e.dataTransfer.files[0]); } }}>
          <i className="strip" aria-hidden="true" />
          <label className="label" htmlFor={id}>{t("Message, link, phone or wallet number")}</label>
          <textarea ref={field} id={id} value={text} rows={5} maxLength={6000} dir="auto" disabled={busy} onChange={(e) => setText(e.target.value)} onPaste={paste}
            aria-invalid={!!error} aria-describedby={`${id}-e ${id}-p`} placeholder={t("Paste it here")} />
          <i className="beam" aria-hidden="true" />
        </div>
        <p className="error" id={`${id}-e`} role="alert">{error}</p>
        <div className="row actions">
          <button className="btn solid big" disabled={busy}>{busy ? t("Holding it to the light...") : t("Check it")}</button>
          <label className="btn">{t("Use a screenshot")}<input type="file" className="sr" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => { image(e.target.files?.[0]); e.target.value = ""; }} /></label>
          {!text && <button type="button" className="btn quiet" onClick={() => { setText(EXAMPLE); send({ text: EXAMPLE }); }} disabled={busy}>{t("Try an example")}</button>}
        </div>
        <p className="muted small" id={`${id}-p`}>{t("Free, no sign-in. We do not keep your message.")}</p>
      </form>
    </div>
  );
}
