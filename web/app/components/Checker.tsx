import { type ClipboardEvent, type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import "~/styles/checker.css";
import { LightSheet } from "~/components/LightSheet";
import { MoreAbout, NextSteps, Verdict } from "~/components/Verdict";
import { api, ApiError, type Schemas } from "~/lib/api";
import { shrink } from "~/lib/shrink";
import { useT } from "~/lib/i18n";
import { Go, Sky } from "~/components/Sky";

const EXAMPLE = "প্রিয় গ্রাহক, আপনার বিকাশ একাউন্ট আজ বন্ধ হয়ে যাবে। চালু রাখতে এখনই ওটিপি কোডটি বলুন অথবা এই লিংকে ক্লিক করুন: bkash-kyc.example.top\nকাউকে বলবেন না।";

export type Mode = "text" | "url" | "image" | "qr";
type Code = Schemas["QrOutput"];

/** One checker, four ways in. `hero` puts it on the sky at the top of the home page. `start` is text that came from another page. */
export function Checker({ mode = "text", hero = false, start = "", children }: { mode?: Mode; hero?: boolean; start?: string; children?: ReactNode }) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Schemas["CheckOutput"] | null>(null);
  const [fromImage, setFromImage] = useState(false);
  const [code, setCode] = useState<Code | null>(null);
  const field = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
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
  const sent = useRef(false);
  useEffect(() => {
    if (!start || sent.current) return;
    sent.current = true; // once, even when React runs effects twice
    const wait = setTimeout(() => void send({ text: start }), 300); // after the CSRF token arrives
    return () => { clearTimeout(wait); sent.current = false; };
  }, []);
  useEffect(() => {
    if (!result) return;
    document.getElementById("verdict")?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [result]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send({ text });
    else { setError(mode === "url" ? t("Paste a link first.") : t("Paste a message, number or link first.")); field.current?.focus(); }
  };
  const image = async (file?: File | null) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return setError(t("Use a screenshot in JPG, PNG or WebP."));
    const form = new FormData();
    form.append("image", (await shrink([file]))[0]!);
    if (mode === "qr") return read(form);
    send(form);
  };
  /** Read the code first, then check what is inside it. It is never opened. */
  const read = async (form: FormData) => {
    setBusy(true);
    setError("");
    setCode(null);
    try {
      const q = await api.post("/api/v1/deals/qr/", { body: form });
      setCode(q);
      const inside = q.kind === "payment" ? q.payee : q.text;
      if (inside) await send({ text: inside });
    } catch (e) {
      const err = e as ApiError;
      setError(err.status === 429 ? t("That is a lot of checks. Wait a minute and try again.") : err.fields?.image ?? t("We could not reach the checker. Look at your connection and try again."));
    } finally { setBusy(false); }
  };
  const paste = (e: ClipboardEvent) => {
    const file = [...e.clipboardData.files].find((x) => x.type.startsWith("image/"));
    if (file) { e.preventDefault(); image(file); }
  };
  const again = () => { setResult(null); setCode(null); setText(""); setTimeout(() => field.current?.focus()); };

  if (result) {
    return (
      <div className={hero ? "wrap checker after-hero" : "checker"} ref={top}>
        <Verdict level={result.level} id={result.id}>
          <button type="button" className="btn small" onClick={again}>{t("Check something else")}</button>
        </Verdict>
        {code && <CodeInside code={code} />}
        <LightSheet text={result.text} reasons={result.reasons} note={fromImage ? t("This is what we could read in your picture.") : undefined}
          aside={<MoreAbout result={result} full={result} />}>
          <NextSteps result={result} text={result.text} />
        </LightSheet>
      </div>
    );
  }
  const picture = mode === "image" || mode === "qr";
  const file = <input type="file" className="sr" accept="image/png,image/jpeg,image/webp" disabled={busy} aria-describedby={`${id}-e`} onChange={(e) => { image(e.target.files?.[0]); e.target.value = ""; }} />;
  const form = (
    <form className="scan" onSubmit={submit} noValidate>
      <div className="scan-box" data-busy={busy || undefined} data-mode={mode} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files[0]) { e.preventDefault(); image(e.dataTransfer.files[0]); } }}>
        {picture ? (
          <label className="scan-drop">
            <strong>{busy ? t("Reading...") : mode === "qr" ? t("Choose a picture of the QR code") : t("Choose a screenshot")}</strong>
            <span>{mode === "qr" ? t("Or drop it here. We read what is inside and never open it or pay.") : t("Or drop it here. JPG, PNG or WebP. We read the words in it.")}</span>
            {file}
          </label>
        ) : (
          <>
            <label className={hero ? "sr" : "label"} htmlFor={id}>{mode === "url" ? t("The link they sent you") : t("Message, link, phone or wallet number")}</label>
            {mode === "url"
              ? <input ref={field} id={id} type="text" inputMode="url" autoComplete="off" spellCheck={false} value={text} maxLength={2000} disabled={busy} onChange={(e) => setText(e.target.value)} aria-invalid={!!error} aria-describedby={`${id}-e ${id}-p`} placeholder="https://" />
              : <textarea ref={field} id={id} value={text} rows={hero ? 3 : 6} maxLength={6000} dir="auto" disabled={busy} onChange={(e) => setText(e.target.value)} onPaste={paste}
                  aria-invalid={!!error} aria-describedby={`${id}-e ${id}-p`} placeholder={hero ? t("Paste the message, link, phone or wallet number") : t("Paste it here")} />}
            <div className="row actions">
              {mode === "text" && <label className="btn">{t("Use a screenshot")}{file}</label>}
              <button className="btn solid" disabled={busy}>{busy ? t("Checking...") : t("Check it")}<Go /></button>
              {!text && mode === "text" && <button type="button" className="btn quiet" onClick={() => { setText(EXAMPLE); send({ text: EXAMPLE }); }} disabled={busy}>{t("Try an example")}</button>}
            </div>
          </>
        )}
        <i className="scan-line" aria-hidden="true" />
      </div>
      <p className="error" id={`${id}-e`} role="alert">{error}</p>
      <p className="muted small" id={`${id}-p`}>{t("Free, no sign-in. We do not keep your message.")}</p>
      {code && !busy && <><CodeInside code={code} /><p><Link className="btn" to="/deal">{t("Compare it with the rest of the deal")}</Link></p></>}
    </form>
  );
  if (!hero) return <div className="checker" ref={top}>{form}</div>;
  return (
    <Sky className="on-sky">
      <div className="wrap hero checker" ref={top}>
        <h1>{t("Detect a scam")} <span>{t("before it costs you")}</span></h1>
        <p className="lede">{t("Paste what they sent you. See what is wrong with it, in Bangla, Banglish and English.")}</p>
        {form}
      </div>
      {children}
    </Sky>
  );
}

/** What a QR code holds, in plain words. */
function CodeInside({ code: q }: { code: Code }) {
  const t = useT();
  return (
    <div className="note code-inside" role="status">
      <p><strong>{q.kind === "payment" ? t("This code pays:") : q.kind === "link" ? t("This code opens a website:") : t("This code holds text:")}</strong> <span className="num">{q.kind === "payment" ? [q.name, q.city, q.payee, q.amount && `৳${q.amount}`].filter(Boolean).join(", ") || t("No name inside") : q.text.slice(0, 200)}</span></p>
      {q.checksum && <p className="small muted">{t("Its own check adds up. That shows it is not damaged, not whose it is.")}</p>}
      {q.warnings.map((w) => <p key={w.title}><strong>{t(w.title)}.</strong> {t(w.why)}</p>)}
    </div>
  );
}
