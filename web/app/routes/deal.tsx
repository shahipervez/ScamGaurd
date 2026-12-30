import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import "~/styles/deal.css";
import { Eyes } from "~/components/Aether";
import { Constellation, Cost, Counts, Findings, Ledger, split } from "~/components/Deal";
import { Passport } from "~/components/Passport";
import { Go } from "~/components/Sky";
import { api, type ApiError, type Schemas } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { PIECE } from "~/lib/labels";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/deal";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "DealTrace AI: check a whole deal before you pay | ScamGuard", description: "Put the post, the chat and the payment request side by side. See what changed: price, delivery, warranty, return and the payment number.", path: "/deal" });

type Kind = "listing" | "chat" | "voice" | "invoice" | "payment" | "qr";
export interface Slip { text: string; name: string; amount: string; payee: string }
const EMPTY: Slip = { text: "", name: "", amount: "", payee: "" };
const KINDS: Kind[] = ["listing", "chat", "payment", "invoice", "voice", "qr"];
const HELP: Record<Kind, string> = {
  listing: "The Facebook post or product page. Copy the text or use a screenshot.", chat: "Paste the conversation. An exported WhatsApp chat works best, because it has names and times.",
  payment: "Where they want the money, and what your wallet app shows before you confirm.", invoice: "If they sent a bill or an order summary.",
  voice: "Type what they said, or upload the voice note.", qr: "Upload a picture of the code. We read it and never open it." };
const EXAMPLE: Partial<Record<Kind, Partial<Slip>>> = {
  listing: { text: "Galaxy A54 5G 8GB/128GB brand new intact\nPrice: 28,500 tk only\nCash on delivery. Free delivery\n1 year warranty, 7 days return", name: "Demo Gadget Shop" },
  chat: { text: "31/12/26, 9:10 pm - Me: price koto?\n31/12/26, 9:11 pm - Demo Gadget: Dam 28500 tk vai. delivery 2-3 din er moddhe paben\n31/12/26, 9:15 pm - Demo Gadget: Stock kom. 64GB ta ache only, warranty 6 month\n31/12/26, 9:20 pm - Demo Gadget: Age 5000 taka advance korte hobe\n31/12/26, 9:25 pm - Demo Gadget: Delivery charge 150 tk lagbe ar delivery 7 din lagbe. return hobe na" },
  payment: { text: "bKash personal", name: "Demo Person", amount: "5300" } };

export default function DealPage() {
  const t = useT();
  const [slips, setSlips] = useState<Partial<Record<Kind, Slip>>>({});
  const [me, setMe] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Schemas["DealResult"] | null>(null);
  const [chosen, setChosen] = useState("");
  const [copied, setCopied] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const put = (kind: Kind, part: Partial<Slip>) => setSlips((all) => ({ ...all, [kind]: { ...EMPTY, ...all[kind], ...part } }));
  const pieces = (from = slips) => KINDS.flatMap((kind) => {
    const s = from[kind];
    return s && (s.text.trim() || s.name.trim() || s.amount || s.payee.trim()) ? [{ kind, text: s.text, name: s.name, payee: s.payee, ...(+s.amount > 0 ? { amount: s.amount } : {}) }] : [];
  });
  const compare = async (from = slips, name = me) => {
    if (!pieces(from).length) return setError(t("Add at least one piece first. The post and the chat are a good start."));
    setBusy(true); setError("");
    try {
      const data = await api.post("/api/v1/deals/compare/", { body: { pieces: pieces(from), me: name } });
      setResult(data); setChosen(""); setCopied(false);
      requestAnimationFrame(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); });
    } catch (e) {
      setError((e as ApiError).status === 429 ? t("That is a lot of checks. Wait a minute and try again.") : t("We could not compare it. Look at your connection and try again."));
    } finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); void compare(); };
  const example = () => { const all = Object.fromEntries(Object.entries(EXAMPLE).map(([k, v]) => [k, { ...EMPTY, ...v }])) as typeof slips; setSlips(all); void compare(all); };
  const asks = result ? [...split(result.findings).wrong, ...split(result.findings).open].filter((f) => f.ask).slice(0, 8) : [];
  const [bnAsk, setBnAsk] = useState(true);
  const copy = async () => { try { await navigator.clipboard.writeText(asks.map((f) => (bnAsk ? f.ask_bn : f.ask)).join("\n")); setCopied(true); } catch { setCopied(false); } };
  const extra = result?.findings.filter((f) => ["extra_fee", "delivery_fee"].includes(f.field)).flatMap((f) => f.seen).reduce((n, s) => Math.max(n, Number(s.shown.replace(/[^\d.]/g, "")) || 0), 0) ?? 0;
  const asked = Number(slips.payment?.amount) || Number(result?.ledger.find((r) => r.field === "advance")?.moments.at(-1)?.shown.replace(/[^\d.]/g, "")) || Number(result?.ledger.find((r) => r.field === "price")?.moments.at(-1)?.shown.replace(/[^\d.]/g, "")) || 0;

  return (
    <div className="wrap deal">
      <header className="hero-words">
        <p className="eyebrow">{t("Lay the whole deal on the table")}</p>
        <h1>DealTrace AI</h1>
        <p className="lede">{t("Each message can look fine alone. Put the post, the chat and the payment request side by side, and see where they disagree.")}</p>
      </header>
      <form onSubmit={submit} noValidate>
        <div className="slips">
          {KINDS.map((kind) => <SlipCard key={kind} kind={kind} slip={slips[kind] ?? EMPTY} put={(p) => put(kind, p)} />)}
        </div>
        <p className="error" role="alert">{error}</p>
        <div className="row"><button className="btn solid big" disabled={busy}>{busy ? t("Comparing...") : t("Compare everything")}<Go /></button>
          {!pieces().length && <button type="button" className="btn quiet" onClick={example} disabled={busy}>{t("Try an example")}</button>}
          {pieces().length > 0 && <button type="button" className="btn quiet" onClick={() => { setSlips({}); setResult(null); setMe(""); }}>{t("Clear the table")}</button>}</div>
        <p className="muted small" style={{ marginTop: 12 }}>{t("Free, no sign-in. We do not keep the post, the chat, the pictures or the voice note.")}</p>
      </form>

      {result && (
        <div className="deal-result">
          <div className="deal-top"><Eyes size={76} /><div><h2 id="result" ref={top} tabIndex={-1}>{t("This is what the pieces say about each other")}</h2><Counts findings={result.findings} /></div></div>
          {result.speakers.length > 1 && (
            <fieldset className="who"><legend>{t("Which one is you?")}</legend>
              {result.speakers.map((s) => <label key={s.name}><input type="radio" name="me" checked={s.buyer} onChange={() => { setMe(s.name); void compare(slips, s.name); }} /> {s.name}</label>)}
              <span className="muted small">{t("Your own questions are not promises, so we leave them out.")}</span></fieldset>
          )}
          <Constellation deal={result} chosen={chosen} choose={setChosen} />
          <Findings deal={result} chosen={chosen} />
          {result.tricks.length > 0 && (
            <section className="tricks" aria-labelledby="tricks"><h2 id="tricks">{t("Pressure in the words")}</h2>
              <ul>{result.tricks.map((x) => <li key={x.code}><q dir="auto">{x.quote}</q><strong>{t(x.title)}</strong> <span className="muted">{t(x.why)}</span></li>)}</ul></section>
          )}
          <Ledger deal={result} />
          {asks.length > 0 && (
            <section className="asks" aria-labelledby="asks">
              <div className="section-head"><h2 id="asks">{t("Ask this before you pay")}</h2><button type="button" className="btn small" lang={bnAsk ? "en" : "bn"} onClick={() => { setBnAsk(!bnAsk); setCopied(false); }}>{bnAsk ? "English" : "বাংলা"}</button></div>
              <ol className="sheet" lang={bnAsk ? "bn" : "en"}>{asks.map((f) => <li key={f.code + f.field}>{bnAsk ? f.ask_bn : f.ask}</li>)}</ol>
              <button type="button" className="btn solid" onClick={copy}>{copied ? t("Copied") : t("Copy the questions")}</button>
              <p className="muted small">{t("An honest seller can answer these. If the answer is anger or a new deadline, stop.")}</p>
            </section>
          )}
          <Cost key={`${asked}-${extra}`} now={asked} fees={extra} />
          <Passport pieces={pieces()} me={me} />
          <p className="row deal-more"><Link className="btn" to="/lookalike">{t("Is this page a copy?")}</Link><Link className="btn alarm" to="/emergency">{t("I already paid")}</Link></p>
        </div>
      )}
    </div>
  );
}

function SlipCard({ kind, slip, put }: { kind: Kind; slip: Slip; put: (p: Partial<Slip>) => void }) {
  const t = useT();
  const [state, setState] = useState<{ busy?: boolean; error?: string; note?: ReactNode }>({});
  const id = `slip-${kind}`;
  const full = !!(slip.text.trim() || slip.name || slip.amount || slip.payee);
  useEffect(() => { if (!full) setState({}); }, [full]);
  const read = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return setState({ error: t("Use a screenshot in JPG, PNG or WebP.") });
    setState({ busy: true });
    const body = new FormData();
    body.append("image", file);
    try {
      if (kind === "qr") {
        const q = await api.post("/api/v1/deals/qr/", { body });
        put({ text: q.kind === "payment" ? "" : q.text, name: q.kind === "payment" ? q.name : "", amount: q.amount ? String(q.amount) : "", payee: q.payee });
        setState({ note: <><strong>{q.kind === "payment" ? t("This code pays:") : q.kind === "link" ? t("This code opens a website:") : t("This code holds text:")}</strong> {q.kind === "payment" ? [q.name, q.city].filter(Boolean).join(", ") || t("No name inside") : q.text.slice(0, 160)}.
          {q.checksum && <> {t("Its own check adds up. That shows it is not damaged, not whose it is.")}</>}{q.warnings.map((w) => <span className="qr-warn" key={w.title}><b>{t(w.title)}.</b> {t(w.why)}</span>)}</> });
      } else {
        const r = await api.post("/api/v1/deals/read/", { body });
        put({ text: slip.text ? `${slip.text}\n${r.text}` : r.text });
        setState({ note: t("This is what we could read. Correct any mistake before you compare.") });
      }
    } catch (e) { const err = e as ApiError; setState({ error: err.fields?.image ?? t("That did not go through. Try again.") }); }
  };
  return (
    <section className="slip" data-kind={kind} data-full={full || undefined} aria-labelledby={`${id}-h`} data-busy={state.busy || undefined}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files[0]) { e.preventDefault(); void read(e.dataTransfer.files[0]); } }}>
      <h2 id={`${id}-h`}>{t(PIECE[kind]!)}</h2>
      <p className="hint" id={`${id}-p`}>{t(HELP[kind])}</p>
      {kind !== "qr" && <textarea aria-labelledby={`${id}-h`} aria-describedby={`${id}-p`} rows={kind === "chat" || kind === "listing" ? 5 : 3} maxLength={12000} dir="auto" value={slip.text} disabled={state.busy} onChange={(e) => put({ text: e.target.value })} />}
      {(kind === "listing" || kind === "payment") && <div className="field"><label htmlFor={`${id}-n`}>{kind === "listing" ? t("Name of the page or shop") : t("Name your wallet app shows")}</label><input id={`${id}-n`} value={slip.name} maxLength={80} onChange={(e) => put({ name: e.target.value })} /></div>}
      {kind === "payment" && <div className="two"><div className="field"><label htmlFor={`${id}-a`}>{t("Amount they ask (taka)")}</label><input id={`${id}-a`} inputMode="decimal" value={slip.amount} onChange={(e) => put({ amount: e.target.value.replace(/[^\d.]/g, "") })} /></div>
        <div className="field"><label htmlFor={`${id}-x`}>{t("Number they gave")}</label><input id={`${id}-x`} inputMode="tel" value={slip.payee} maxLength={20} onChange={(e) => put({ payee: e.target.value })} /></div></div>}
      {kind === "voice" ? <VoiceNote put={(text) => put({ text })} /> : <label className="btn small">{state.busy ? t("Reading...") : kind === "qr" ? t("Choose the picture") : t("Use a screenshot")}<input type="file" className="sr" accept="image/png,image/jpeg,image/webp" disabled={state.busy} onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} /></label>}
      {state.note && <p className="slip-note small" role="status">{state.note}</p>}
      {state.error && <p className="error small" role="alert">{state.error}</p>}
    </section>
  );
}

/** Voice notes are read on our own server, only after the person says they may use the recording. */
function VoiceNote({ put }: { put: (text: string) => void }) {
  const t = useT();
  const [ready, setReady] = useState(false);
  const [agree, setAgree] = useState(false);
  const [state, setState] = useState<{ busy?: boolean; error?: string; heard?: { text: string; unsure: number[][] } }>({});
  useEffect(() => { api.get("/api/v1/deals/voice/").then((x) => setReady(x.connected)).catch(() => {}); }, []);
  if (!ready) return <p className="muted small">{t("Uploading a voice note is not connected on this server yet. Typing works.")}</p>;
  const send = async (file?: File) => {
    if (!file) return;
    setState({ busy: true });
    const body = new FormData();
    body.append("sound", file); body.append("agree", "true");
    try { const heard = await api.post("/api/v1/deals/voice/", { body }); put(heard.text); setState({ heard }); }
    catch (e) { const err = e as ApiError; setState({ error: err.fields?.sound ?? err.fields?.agree ?? t("That did not go through. Try again.") }); }
  };
  const unsure = state.heard?.unsure.map(([a, b]) => state.heard!.text.slice(a, b)) ?? [];
  return (
    <>
      <label className="check small"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{t("This voice note was sent to me, and I may use it here.")}</span></label>
      <label className="btn small" aria-disabled={!agree || undefined}>{state.busy ? t("Listening...") : t("Upload the voice note")}<input type="file" className="sr" accept="audio/*,.ogg,.opus,.m4a" disabled={!agree || state.busy} onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {state.heard && <p className="slip-note small" role="status">{t("Listen again and correct mistakes.")} {unsure.length > 0 && <>{t("Not sure about:")} <b>{unsure.slice(0, 8).join(", ")}</b></>}</p>}
      {state.error && <p className="error small" role="alert">{state.error}</p>}
    </>
  );
}
