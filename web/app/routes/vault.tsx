import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import "~/styles/checker.css";
import "~/styles/pages.css";
import { Field } from "~/components/Field";
import { api, ApiError } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import { shrink } from "~/lib/shrink";
import { type About, changeNote, type Lock, type Locked, lockFile, makeLock, openLock, pack, readAbout, readFile, store, unpack } from "~/lib/vault";
import type { Route } from "./+types/vault";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Evidence Vault: keep your proof locked on your device | ScamGuard", description: "Save screenshots, receipts and voice notes about a scam. They are locked with your passphrase and stay on your device.", path: "/vault" });

const MOST = 25 * 1024 * 1024, IDLE = 10 * 60_000;
type Proof = { item: Locked; about: About };
type Phase = "loading" | "unable" | "new" | "locked" | "open";

const give = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export default function Vault() {
  const t = useT();
  const [phase, setPhase] = useState<Phase>("loading");
  const [lock, setLock] = useState<Lock | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [proofs, setProofs] = useState<Proof[]>([]);
  const shut = useCallback(() => { setKey(null); setProofs([]); setPhase("locked"); }, []);
  const look = useCallback(async () => {
    if (!crypto.subtle || !("indexedDB" in window)) return setPhase("unable");
    try { const l = await store.lock(); setLock(l ?? null); setPhase(l ? "locked" : "new"); } catch { setPhase("unable"); }
  }, []);
  useEffect(() => { void look(); }, [look]);
  // The key lives in memory only. It goes when the page closes, or after ten quiet minutes.
  useEffect(() => {
    if (phase !== "open") return;
    let wait = setTimeout(shut, IDLE);
    const awake = () => { clearTimeout(wait); wait = setTimeout(shut, IDLE); };
    for (const e of ["pointerdown", "keydown", "scroll"]) addEventListener(e, awake, { passive: true });
    return () => { clearTimeout(wait); for (const e of ["pointerdown", "keydown", "scroll"]) removeEventListener(e, awake); };
  }, [phase, shut]);
  const enter = async (k: CryptoKey) => {
    const list: Proof[] = [];
    for (const item of await store.items()) try { list.push({ item, about: await readAbout(k, item) }); } catch { /* locked with another key */ }
    setProofs(list.sort((a, b) => b.about.added.localeCompare(a.about.added)));
    setKey(k); setPhase("open");
  };
  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t("Evidence Vault")}</h1>
        <p className="lede">{t("Chats get deleted and pages disappear. Save your proof here before they do. It is locked with your passphrase and never leaves this device unless you send it.")}</p>
      </header>
      {phase === "loading" && <p>{t("Loading...")}</p>}
      {phase === "unable" && <p className="note warn">{t("This browser cannot keep a vault, for example in private mode. Save your screenshots in a folder of your own instead.")}</p>}
      {(phase === "new" || phase === "locked") && <Door lock={phase === "locked" ? lock : null} made={(l) => setLock(l)} enter={enter} changed={look} />}
      {phase === "open" && key && lock && <Inside {...{ lock, proofs, setProofs, shut }} vaultKey={key} emptied={() => { setKey(null); setProofs([]); setLock(null); setPhase("new"); }} />}
    </div>
  );
}

function Door({ lock, made, enter, changed }: { lock: Lock | null; made: (l: Lock) => void; enter: (k: CryptoKey) => Promise<void>; changed: () => void }) {
  const t = useT();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), first = String(d.get("passphrase") ?? "");
    if (!lock && first.length < 10) return setErrors({ passphrase: t("Use at least 10 letters. Three or four words you will remember work well.") });
    if (!lock && first !== d.get("again")) return setErrors({ again: t("The two are not the same.") });
    setBusy(true); setErrors({});
    try {
      if (lock) {
        const key = await openLock(first, lock);
        if (!key) return setErrors({ passphrase: t("That passphrase does not open it.") });
        await enter(key);
      } else {
        const { lock: l, key } = await makeLock(first);
        await store.setLock(l);
        await navigator.storage?.persist?.().catch(() => false);
        made(l); await enter(key);
      }
    } catch { setErrors({ passphrase: t("This browser would not save it. Check that there is free space and that you are not in private mode.") }); }
    finally { setBusy(false); }
  };
  const restore = async (file?: File) => {
    if (!file) return;
    try { const copy = unpack(new Uint8Array(await file.arrayBuffer())); await store.restore(copy.lock, copy.items); setErrors({}); changed(); }
    catch { setErrors({ copy: t("That file is not a complete vault copy.") }); }
  };
  return (
    <div className="door">
      <form onSubmit={submit} noValidate>
        <h2>{lock ? t("Open your vault") : t("Make your vault")}</h2>
        <Field label={t("Passphrase")} hint={lock ? undefined : t("At least 10 letters. Do not use a password from another place.")} error={errors.passphrase}>{(p) => <input {...p} name="passphrase" type="password" autoComplete={lock ? "current-password" : "new-password"} maxLength={200} required />}</Field>
        {!lock && <Field label={t("Write it once more")} error={errors.again}>{(p) => <input {...p} name="again" type="password" autoComplete="new-password" maxLength={200} required />}</Field>}
        <button className="btn solid" disabled={busy}>{busy ? t("One moment...") : lock ? t("Open it") : t("Make the vault")}</button>
        {!lock && <p className="small muted" style={{ marginTop: 22 }}><label className="btn small">{t("Put back a saved copy")}<input type="file" className="sr" onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ""; }} /></label></p>}
        {errors.copy && <p className="error" role="alert">{errors.copy}</p>}
        {lock && (sure ? <div className="note bad" style={{ marginTop: 22 }}><p>{t("This deletes the vault and everything in it from this device. It cannot be undone.")}</p><div className="row"><button type="button" className="btn alarm small" onClick={async () => { await store.clear(); setSure(false); changed(); }}>{t("Yes, delete it")}</button><button type="button" className="btn small" onClick={() => setSure(false)}>{t("Keep it")}</button></div></div>
          : <p style={{ marginTop: 18 }}><button type="button" className="btn quiet small" onClick={() => setSure(true)}>{t("I forgot it. Start again")}</button></p>)}
      </form>
      <div>
        <h2>{t("Before you use it")}</h2>
        <ul style={{ marginTop: 14 }}>
          <li>{t("We never see your files or your passphrase. If you forget it, nobody can open the vault, not even us.")}</li>
          <li>{t("Keep the original chats and pictures too. Clearing this browser's data also clears the vault, and some phones do that by themselves. Save a locked copy somewhere else.")}</li>
          <li>{t("Each file gets a fingerprint. If anything in it changes later, the fingerprint no longer fits.")}</li>
          <li>{t("On a shared phone, press Lock when you finish. It also locks after ten quiet minutes.")}</li>
        </ul>
      </div>
    </div>
  );
}

function Inside({ vaultKey: key, lock, proofs, setProofs, shut, emptied }: { vaultKey: CryptoKey; lock: Lock; proofs: Proof[]; setProofs: (f: (old: Proof[]) => Proof[]) => void; shut: () => void; emptied: () => void }) {
  const t = useT();
  const f = useFormat();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [sure, setSure] = useState(false);
  const pictures = proofs.filter((p) => /^image\/(png|jpeg|webp)$/.test(p.about.type));
  const [chosen, setChosen] = useState<string[]>([]);
  const add = async (files: File[]) => {
    setBusy("add"); setError("");
    for (const file of files) {
      if (file.size > MOST) { setError(t("{name} is over 25 MB. Keep it in a folder of your own.", { name: file.name })); continue; }
      try {
        const made = await lockFile(key, { name: file.name, type: file.type, data: new Uint8Array(await file.arrayBuffer()) });
        await store.put(made.item);
        setProofs((old) => [made, ...old]);
      } catch { setError(t("There is no room left on this device for {name}.", { name: file.name })); }
    }
    setBusy("");
  };
  const pdf = async () => {
    setBusy("pdf"); setError("");
    try {
      const picked = pictures.filter((p) => chosen.includes(p.item.id)).sort((a, b) => a.about.added.localeCompare(b.about.added));
      const body = new FormData(), files: File[] = [];
      for (const p of picked) files.push(new File([await readFile(key, p.item, p.about)], p.about.name, { type: p.about.type }));
      (await shrink(files)).forEach((x) => body.append("images", x));
      const rows = picked.map((p) => ({ when: t("Saved {date}", { date: f.date(p.about.added, true) }), text: p.about.note || p.about.name }));
      body.append("timeline", JSON.stringify(rows));
      give((await api.post("/api/v1/emergency/pack/", { body: body as never })) as unknown as Blob, "scamguard-evidence-pack.pdf");
    } catch (e) {
      setError((e as ApiError).status === 429 ? t("You have made several packs. Try again in an hour.") : (e as ApiError).fields?.images ?? t("That did not go through. Try again."));
    } finally { setBusy(""); }
  };
  return (
    <>
      <div className="vault-bar">
        <p>{proofs.length === 1 ? t("1 file, locked on this device") : t("{n} files, locked on this device", { n: f.number(proofs.length) })}</p>
        <button type="button" className="btn small" onClick={shut}>{t("Lock")}</button>
      </div>
      <div className="scan-box" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add([...e.dataTransfer.files]); }}>
        <label className="scan-drop"><strong>{busy === "add" ? t("Locking...") : t("Add your proof")}</strong><span>{t("Screenshots, receipts, voice notes or PDFs, up to 25 MB each. Choose them or drop them here.")}</span>
          <input type="file" className="sr" multiple disabled={!!busy} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void add(l); }} /></label>
      </div>
      <p className="error" role="alert">{error}</p>
      <ul className="proofs">{proofs.map((p) => <Row key={p.item.id} p={p} vaultKey={key} picked={pictures.includes(p) ? chosen.includes(p.item.id) : null} pick={(on) => setChosen((c) => (on ? [...c, p.item.id] : c.filter((x) => x !== p.item.id)))} full={chosen.length >= 8}
        change={(next) => setProofs((old) => old.map((x) => (x.item.id === next.item.id ? next : x)))} remove={() => { setChosen((c) => c.filter((x) => x !== p.item.id)); setProofs((old) => old.filter((x) => x.item.id !== p.item.id)); }} />)}</ul>
      {proofs.length > 0 && (
        <section className="last-words">
          <h2>{t("Take it with you")}</h2>
          <ul className="ways">
            <li><div><h3>{t("One PDF for the police")}</h3><p>{t("Tick up to 8 pictures above. To make the PDF they are sent to our server, put in order and forgotten. We keep no copy.")}</p></div><button type="button" className="btn solid" disabled={!chosen.length || !!busy} onClick={pdf}>{busy === "pdf" ? t("Making the PDF...") : t("Make a PDF ({n})", { n: f.number(chosen.length) })}</button></li>
            <li><div><h3>{t("A locked copy")}</h3><p>{t("One file with everything, still locked. Keep it on a computer or a memory card. It opens here with the same passphrase.")}</p></div><button type="button" className="btn" onClick={() => give(pack(lock, proofs.map((p) => p.item)), "my-evidence.vault")}>{t("Save a locked copy")}</button></li>
          </ul>
          <p>{t("You also need words for the police.")} <Link to="/emergency/papers">{t("Write my GD draft")}</Link></p>
        </section>
      )}
      <div className="last-words">{sure ? <div className="note bad"><p>{t("This deletes the vault and everything in it from this device. It cannot be undone.")}</p><div className="row"><button type="button" className="btn alarm" onClick={async () => { await store.clear(); emptied(); }}>{t("Yes, delete it")}</button><button type="button" className="btn" onClick={() => setSure(false)}>{t("Keep it")}</button></div></div>
        : <button type="button" className="btn quiet" onClick={() => setSure(true)}>{t("Delete the whole vault")}</button>}</div>
    </>
  );
}

function Row({ p: { item, about }, vaultKey: key, picked, pick, full, change, remove }: { p: Proof; vaultKey: CryptoKey; picked: boolean | null; pick: (on: boolean) => void; full: boolean; change: (p: Proof) => void; remove: () => void }) {
  const t = useT();
  const f = useFormat();
  const [url, setUrl] = useState("");
  const [note, setNote] = useState(about.note);
  const [state, setState] = useState<"" | "good" | "bad" | "saved">("");
  const [sure, setSure] = useState(false);
  const saved = useRef(about.note);
  const picture = /^image\/(png|jpeg|webp|gif)$/.test(about.type);
  useEffect(() => {
    if (!picture) return;
    let gone = false, made = "";
    readFile(key, item, about).then((d) => { if (!gone) setUrl((made = URL.createObjectURL(new Blob([d], { type: about.type })))); }).catch(() => setState("bad"));
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = async () => {
    if (note === saved.current) return;
    try { const next = await changeNote(key, item, about, note); await store.put(next.item); saved.current = note; change(next); setState("saved"); } catch { setState("bad"); }
  };
  const size = about.size > 1e6 ? `${f.number(Math.round(about.size / 1e5) / 10)} MB` : `${f.number(Math.max(1, Math.round(about.size / 1000)))} KB`;
  return (
    <li>
      {url ? <img className="thumb" src={url} alt="" /> : <span className="thumb" aria-hidden="true">{about.name.split(".").pop()?.slice(0, 5).toUpperCase()}</span>}
      <div>
        <h2>{about.name}</h2>
        <p className="small muted">{t("Added {date}", { date: f.date(about.added, true) })}, {size}</p>
        <p><code title={t("Fingerprint (SHA-256)")}><span className="sr">{t("Fingerprint (SHA-256)")} </span>{about.sha256}</code></p>
        <textarea aria-label={t("Your note about {name}", { name: about.name })} rows={2} maxLength={500} placeholder={t("What does this show? Who sent it, and when?")} value={note} onChange={(e) => { setNote(e.target.value); setState(""); }} onBlur={keep} />
        <div className="row">
          {picked !== null && <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={picked} disabled={!picked && full} onChange={(e) => pick(e.target.checked)} /><span>{t("Put in the PDF")}</span></label>}
          <button type="button" className="btn small" onClick={() => readFile(key, item, about).then((d) => give(new Blob([d], { type: about.type }), about.name)).catch(() => setState("bad"))}>{t("Download")}</button>
          <button type="button" className="btn small" onClick={() => readFile(key, item, about).then(() => setState("good")).catch(() => setState("bad"))}>{t("Check it is unchanged")}</button>
          {sure ? <><button type="button" className="btn alarm small" onClick={async () => { await store.remove(item.id); remove(); }}>{t("Yes, delete it")}</button><button type="button" className="btn small" onClick={() => setSure(false)}>{t("Keep it")}</button></> : <button type="button" className="btn quiet small" onClick={() => setSure(true)}>{t("Delete")}<span className="sr"> {about.name}</span></button>}
        </div>
        <p role="status" className={state === "bad" ? "error" : "small"}>{state === "good" ? t("It is exactly the file you added.") : state === "bad" ? t("This file no longer opens or has changed.") : state === "saved" ? t("Note saved.") : ""}</p>
      </div>
    </li>
  );
}
