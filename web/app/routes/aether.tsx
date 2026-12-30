import { type ClipboardEvent, type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import "~/styles/aether.css";
import type { Mood } from "~/aether/scene";
import { Aether, type AetherHandle, type Found } from "~/components/Aether";
import { ShareButton } from "~/components/ShareButton";
import { api, type ApiError, type Schemas } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { segments } from "~/lib/marks";
import { seo } from "~/lib/seo";
import { useSpeech } from "~/lib/speech";
import type { Route } from "./+types/aether";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "AETHER: ask before you pay | ScamGuard", description: "Give AETHER a strange message, link, number or screenshot. It shows you what is hidden in it, in Bangla and English.", path: "/aether" });

type Reply = Schemas["AetherReply"];
type Turn = { id: number; said: string; picture?: boolean; reply?: Reply; error?: string };

const TRIES = [
  { label: "A message about my bKash account", text: "প্রিয় গ্রাহক, আপনার বিকাশ একাউন্ট আজ বন্ধ হয়ে যাবে। চালু রাখতে এখনই ওটিপি কোডটি বলুন অথবা এই লিংকে ক্লিক করুন: bkash-kyc.example.top\nকাউকে বলবেন না।" },
  { label: "How do Telegram job scams work?", text: "How do Telegram job scams work?" },
  { label: "আমি টাকা পাঠিয়ে দিয়েছি", text: "আমি টাকা পাঠিয়ে দিয়েছি" },
];

export default function AetherPage() {
  const t = useT();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [mood, setMood] = useState<Mood>("rest");
  const [lang, setLang] = useState<"" | "en" | "bn">("");
  const [wide, setWide] = useState(true);
  const body = useRef<AetherHandle>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const settle = useRef(0);
  const voice = useSpeech();
  const last = turns.findLast((x) => x.reply)?.reply;
  const busy = mood === "think";
  const found: Found = busy ? "rest" : last?.mood ?? "rest";

  useEffect(() => {
    const q = matchMedia("(min-width: 900px)"), set = () => setWide(q.matches);
    set(); q.addEventListener("change", set);
    return () => { q.removeEventListener("change", set); clearTimeout(settle.current); };
  }, []);
  useEffect(() => { if (voice.speaking) { clearTimeout(settle.current); setMood("speak"); } else setMood((m) => (m === "speak" ? "rest" : m)); }, [voice.speaking]);

  const send = async (said: string, image?: File) => {
    if (busy || (!said.trim() && !image)) return;
    voice.stop();
    const id = Date.now();
    if (said && field.current) body.current?.swallow(field.current, said);
    setTurns((all) => [...all, { id, said, picture: !!image }]);
    setText("");
    setMood("think");
    const answer = (part: Partial<Turn>) => setTurns((all) => all.map((x) => (x.id === id ? { ...x, ...part } : x)));
    try {
      const form = new FormData();
      if (image) form.append("image", image);
      if (lang) form.append("lang", lang);
      const [reply] = await Promise.all([
        api.post("/api/v1/aether/", { body: image ? form : { text: said, lang, topic: last?.topic ?? "" } }),
        new Promise((r) => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1500)), // the words need this long to reach it
      ]);
      answer({ reply, said: said || reply.text });
      setMood("speak");
      if (voice.on) voice.say(reply.say, reply.lang);
      settle.current = window.setTimeout(() => setMood("rest"), 1800 + reply.say.length * 45);
    } catch (e) {
      const err = e as ApiError;
      answer({ error: err.status === 429 ? t("That is a lot of questions. Wait a minute and try again.") : err.fields?.image ?? err.fields?.text ?? t("I cannot reach the server. Look at your connection and try again.") });
      setMood("rest");
    }
    setTimeout(() => document.getElementById(`turn-${id}`)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 80);
  };
  const picture = (file?: File | null) => { if (file && /^image\/(png|jpe?g|webp)$/.test(file.type)) void send("", file); };
  const submit = (e: FormEvent) => { e.preventDefault(); void send(text); };
  const paste = (e: ClipboardEvent) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); picture(f); } };
  const frame = wide ? { x: 0.3, y: 0.64, zoom: 0.98, eyes: false } : { x: 0.5, y: 0.7, zoom: 1.7, eyes: false };

  return (
    <div className="void-page aether-page" data-mood={found} data-busy={busy || undefined} data-talked={turns.length > 0 || undefined}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files[0]) { e.preventDefault(); picture(e.dataTransfer.files[0]); } }}>
      <div className="aether-stage">
        <Aether ref={body} mood={mood === "rest" && text ? "listen" : mood} found={found} frame={frame} />
        {!busy && last && last.signs.length > 0 && (
          <ul className="orbit" key={last.check ?? last.say} aria-hidden="true">
            {last.signs.filter((s) => s.quote).slice(0, 5).map((s, i) => <li key={s.code} data-strong={s.strong || undefined} style={{ "--i": i } as React.CSSProperties}><span>{s.quote.length > 46 ? `${s.quote.slice(0, 44)}…` : s.quote}</span></li>)}
          </ul>
        )}
      </div>
      <div className="aether-talk">
        <header>
          <h1>AETHER</h1>
          <p>{t("Give it what they sent you. It shows you what is hidden inside.")}</p>
        </header>
        <ol className="turns" aria-live="polite">
          {turns.map((x) => <li key={x.id} id={`turn-${x.id}`}><Said turn={x} />{x.reply ? <Answer reply={x.reply} voice={voice} /> : x.error ? <p className="aether-error" role="alert">{x.error}</p> : <p className="thinking">{t("Looking into it...")}</p>}</li>)}
        </ol>
        <form className="aether-ask" onSubmit={submit}>
          <label className="sr" htmlFor="aether-text">{t("Message, link, number or question")}</label>
          <textarea id="aether-text" ref={field} rows={turns.length ? 2 : 4} maxLength={6000} dir="auto" value={text} onChange={(e) => setText(e.target.value)} onPaste={paste}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && wide) submit(e); }} placeholder={t("Paste the message, or ask a question")} />
          <div className="row">
            <button className="btn solid" disabled={busy}>{busy ? t("Looking...") : t("Give it to AETHER")}</button>
            <label className="btn">{t("Use a screenshot")}<input type="file" className="sr" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => { picture(e.target.files?.[0]); e.target.value = ""; }} /></label>
          </div>
        </form>
        {!turns.length && (
          <ul className="tries">{TRIES.map((x) => <li key={x.label}><button type="button" onClick={() => { setText(x.text); requestAnimationFrame(() => void send(x.text)); }}>{t(x.label)}</button></li>)}</ul>
        )}
        <div className="aether-set">
          <fieldset><legend className="sr">{t("Language of the answers")}</legend>
            {([["", t("My language")], ["bn", "বাংলা"], ["en", "English"]] as const).map(([v, label]) => (
              <label key={v}><input type="radio" name="aether-lang" checked={lang === v} onChange={() => setLang(v)} /><span lang={v || undefined}>{label}</span></label>
            ))}
          </fieldset>
          {voice.can && <button type="button" aria-pressed={voice.on} onClick={voice.toggle}>{voice.on ? t("Voice is on") : t("Let it speak")}</button>}
        </div>
        <p className="muted small">{t("AETHER is a program and can be wrong. Fixed rules decide the result. We do not keep what you write.")} <Link to="/pages/privacy">{t("Privacy")}</Link></p>
      </div>
    </div>
  );
}

/** The person's own words, with the parts AETHER pointed at marked. */
function Said({ turn }: { turn: Turn }) {
  const t = useT();
  if (!turn.said) return <p className="me">{t("A screenshot")}</p>;
  const parts = segments(turn.said, turn.reply?.text === turn.said ? turn.reply.signs : []);
  return <p className="me" dir="auto"><span className="sr">{t("You:")} </span>{parts.map((p) => (p.reasons.length ? <mark key={p.start}>{p.text}</mark> : <span key={p.start}>{p.text}</span>))}</p>;
}

function Answer({ reply, voice }: { reply: Reply; voice: ReturnType<typeof useSpeech> }) {
  const t = useT();
  const [lang, setLang] = useState(reply.lang);
  const bn = lang === "bn";
  return (
    <div className="answer void" data-mood={reply.mood}>
      {reply.level && <p className="level" lang={reply.lang}>{reply.lang === "bn" ? { high: "উচ্চ ঝুঁকি", careful: "সাবধান হন", none: "কোনো সতর্কচিহ্ন পাইনি" }[reply.level] : { high: t("High risk"), careful: t("Be careful"), none: t("No warning found") }[reply.level]}</p>}
      <p className="say" lang={reply.lang}>{reply.say}</p>
      {reply.kind === "about" && reply.text && <p lang="en">{reply.text}</p>}
      {reply.signs.length > 0 && (
        <>
          <div className="signs-head"><h2 lang={lang}>{bn ? "যেসব কথায় ধরা পড়েছে" : t("What gave it away")}</h2>
            <button type="button" lang={bn ? "en" : "bn"} onClick={() => setLang(bn ? "en" : "bn")}>{bn ? "In English" : "বাংলায় দেখুন"}</button></div>
          <ul className="signs" lang={lang}>
            {reply.signs.slice(0, 6).map((s) => (
              <li key={s.code} data-strong={s.strong || undefined}>
                {s.quote && <q dir="auto">{s.quote}</q>}
                <strong>{(bn && s.title_bn) || s.title}</strong>
                <span>{(bn && s.why_bn) || s.why}</span>
                {s.next && <em>{(bn && s.next_bn) || s.next}</em>}
              </li>
            ))}
          </ul>
        </>
      )}
      {reply.steps.length > 0 && <><h2 lang={reply.lang}>{reply.lang === "bn" ? "এখন যা করবেন" : t("What to do now")}</h2><ol className="do" lang={reply.lang}>{reply.steps.map((s) => <li key={s}>{s}</li>)}</ol></>}
      {reply.facts?.map((x) => <p className="muted" key={x}>{x}</p>)}
      <div className="row">
        {reply.links.map((l, i) => <Link key={l.to} className={`btn small ${i === 0 && ["help", "high"].includes(reply.mood) ? "alarm" : ""}`} to={l.to} lang={reply.lang}>{l.label}</Link>)}
        {reply.check && <ShareButton path={`/check/${reply.check}`} title={t("Check this before you pay")} label={t("Share this result")} />}
        {voice.can && <button type="button" className="btn small quiet" onClick={() => (voice.speaking ? voice.stop() : voice.say(reply.say, reply.lang))}>{voice.speaking ? t("Stop the voice") : t("Hear it")}</button>}
      </div>
      {reply.written_by === "ai" && <p className="muted small">{t("An AI model worded this answer from our library.")}</p>}
    </div>
  );
}
