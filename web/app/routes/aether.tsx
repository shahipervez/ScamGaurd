import { type ClipboardEvent, type FormEvent, useState } from "react";
import { Link } from "react-router";
import "~/styles/aether.css";
import { ShareButton } from "~/components/ShareButton";
import { api, type ApiError, type Schemas } from "~/lib/api";
import { useLocale, useT } from "~/lib/i18n";
import { segments } from "~/lib/marks";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/aether";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "AETHER: is this link or message fake? | ScamGuard", description: "Paste a link or a message. AETHER tells you if it looks fake, and why, in Bangla and English.", path: "/aether" });

type Reply = Schemas["AetherReply"];
type Turn = { id: number; said: string; reply?: Reply; error?: string };

/** One box and one answer. The newest answer is on top, under the box. */
export default function AetherPage() {
  const t = useT();
  const locale = useLocale();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (said: string, image?: File) => {
    if (busy || (!said.trim() && !image)) return;
    const id = Date.now(), lang = locale === "bn" ? "bn" : "";
    setBusy(true);
    let turn: Turn;
    try {
      const form = new FormData();
      if (image) form.append("image", image);
      if (lang) form.append("lang", lang);
      const reply = await api.post("/api/v1/aether/", { body: image ? form : { text: said, lang, topic: turns.find((x) => x.reply)?.reply?.topic ?? "" } });
      turn = { id, said: said || reply.text, reply };
      setText("");
    } catch (e) {
      const err = e as ApiError;
      turn = { id, said, error: err.status === 429 ? t("That is a lot of questions. Wait a minute and try again.") : err.fields?.image ?? err.fields?.text ?? t("I cannot reach the server. Look at your connection and try again.") };
    }
    setTurns((all) => [turn, ...all]);
    setBusy(false);
  };
  const picture = (file?: File | null) => { if (file && /^image\/(png|jpe?g|webp)$/.test(file.type)) void send("", file); };
  const submit = (e: FormEvent) => { e.preventDefault(); void send(text); };
  const paste = (e: ClipboardEvent) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); picture(f); } };

  return (
    <div className="wrap aether-page">
      <header>
        <h1>AETHER</h1>
        <p className="lede">{t("Paste a link or a message. I will tell you if it looks fake.")}</p>
      </header>
      <form className="aether-ask" onSubmit={submit}>
        <label className="sr" htmlFor="aether-text">{t("Link, message, number or question")}</label>
        <textarea id="aether-text" rows={3} maxLength={6000} dir="auto" value={text} onChange={(e) => setText(e.target.value)} onPaste={paste}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(min-width: 900px)").matches) submit(e); }} placeholder={t("Paste the link or message here")} />
        <div className="row">
          <button className="btn solid" disabled={busy}>{busy ? t("Checking...") : t("Check it")}</button>
          <label className="btn quiet">{t("Use a screenshot")}<input type="file" className="sr" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => { picture(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </div>
      </form>
      <ol className="told-all" aria-live="polite">
        {turns.map((x) => <li key={x.id}><Said turn={x} />{x.reply ? <Answer reply={x.reply} /> : <p className="error" role="alert">{x.error}</p>}</li>)}
      </ol>
      <p className="muted small">{t("AETHER is a program and can be wrong. Fixed rules decide the result. We do not keep what you write.")} <Link to="/pages/privacy">{t("Privacy")}</Link></p>
    </div>
  );
}

/** The person's own words, with the parts AETHER pointed at marked. */
function Said({ turn }: { turn: Turn }) {
  const t = useT();
  if (!turn.said) return <p className="asked">{t("A screenshot")}</p>;
  const parts = segments(turn.said, turn.reply?.text === turn.said ? turn.reply.signs : []);
  return <p className="asked" dir="auto"><span className="sr">{t("You:")} </span>{parts.map((p) => (p.reasons.length ? <mark key={p.start}>{p.text}</mark> : <span key={p.start}>{p.text}</span>))}</p>;
}

function Answer({ reply }: { reply: Reply }) {
  const t = useT();
  const bn = reply.lang === "bn";
  return (
    <div className="told" data-mood={reply.mood} lang={reply.lang}>
      {reply.level && <p className="level">{bn ? { high: "উচ্চ ঝুঁকি", careful: "সাবধান হন", none: "কোনো সতর্কচিহ্ন পাইনি" }[reply.level] : { high: t("High risk"), careful: t("Be careful"), none: t("No warning found") }[reply.level]}</p>}
      <p className="say">{reply.say}</p>
      {reply.kind === "about" && reply.text && <p lang="en">{reply.text}</p>}
      {reply.signs.length > 0 && (
        <>
          <h2>{bn ? "কেন" : t("Why")}</h2>
          <ul className="whys">{reply.signs.slice(0, 4).map((s) => <li key={s.code} data-strong={s.strong || undefined}><strong>{(bn && s.title_bn) || s.title}</strong> <span>{(bn && s.why_bn) || s.why}</span></li>)}</ul>
        </>
      )}
      {reply.facts?.map((x) => <p className="muted" key={x}>{x}</p>)}
      {reply.steps.length > 0 && <><h2>{bn ? "এখন যা করবেন" : t("What to do now")}</h2><ol>{reply.steps.slice(0, 3).map((s) => <li key={s}>{s}</li>)}</ol></>}
      <div className="row">
        {reply.links.slice(0, 2).map((l, i) => <Link key={l.to} className={`btn small ${i === 0 && ["help", "high"].includes(reply.mood) ? "alarm" : ""}`} to={l.to}>{l.label}</Link>)}
        {reply.check && <ShareButton path={`/check/${reply.check}`} title={t("Check this before you pay")} label={t("Share this result")} />}
      </div>
      {reply.written_by === "ai" && <p className="muted small">{t("An AI model worded this answer from our library.")}</p>}
    </div>
  );
}
