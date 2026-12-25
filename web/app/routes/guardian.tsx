import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useState } from "react";
import { Link } from "react-router";
import "~/styles/guardian.css";
import { Field } from "~/components/Field";
import { api, ApiError, load, type Schemas, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { ANSWER, VERDICT } from "~/lib/labels";
import { canPush, followHere } from "~/lib/push";
import { seo } from "~/lib/seo";
import { useRoot } from "~/root";
import type { Route } from "./+types/guardian";

export async function loader({ request }: Route.LoaderArgs) {
  const s = serverApi(request);
  const { user } = await load(s.get("/api/v1/auth/session/"));
  return { family: user ? await load(s.get("/api/v1/family/")) : null };
}
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, { title: "Family guardian: one button to ask \"Is this real?\" | ScamGuard", description: "Your parent sends you a strange message with one tap. You answer fake, genuine or call me. Both of you have to agree first.", path: "/guardian" });

type Family = Schemas["Family"];
const KEY = ["family"];

export default function Guardian({ loaderData }: Route.ComponentProps) {
  const t = useT();
  const [code, setCode] = useState("");
  useEffect(() => {
    // The invitation travels after the #, so it never reaches a server log. Keep it while the person signs in.
    try {
      const fresh = new URLSearchParams(location.hash.slice(1)).get("join");
      if (fresh) { sessionStorage.setItem("join", fresh); history.replaceState(history.state, "", "/guardian"); }
      setCode(fresh ?? sessionStorage.getItem("join") ?? "");
    } catch { /* private mode */ }
  }, []);
  const done = () => { try { sessionStorage.removeItem("join"); } catch { /* private mode */ } setCode(""); };
  return (
    <div className="wrap guardian">
      <h1>{t("One button to ask: is this real?")}</h1>
      {loaderData.family ? <Home first={loaderData.family} code={code} done={done} /> : <Welcome invited={Boolean(code)} />}
    </div>
  );
}

function Welcome({ invited }: { invited: boolean }) {
  const t = useT();
  return (
    <>
      <p className="lede">{invited ? t("Someone in your family wants to ask you before they pay. Sign in to see who, then say yes or no.") : t("Your mother gets a strange message. She taps once. You see it on your phone and answer: fake, genuine, or call me.")}</p>
      <p className="row" style={{ marginTop: 22 }}><Link className="btn solid" to="/sign-in?new&next=/guardian">{t("Create an account")}</Link><Link className="btn" to="/sign-in?next=/guardian">{t("Sign in")}</Link></p>
      <ol className="how">
        <li><strong>{t("The person who wants help sends an invitation.")}</strong> {t("It is a link that works once, for two days.")}</li>
        <li><strong>{t("The person they trust says yes.")}</strong> {t("Nothing is shared before both agree.")}</li>
        <li><strong>{t("From then on, one tap asks.")}</strong> {t("Only messages sent this way are seen. Never the phone, contacts or anything else.")}</li>
      </ol>
      <p className="muted">{t("Either of you can end it at any time. Questions are kept encrypted and deleted after 30 days.")}</p>
    </>
  );
}

function Home({ first, code, done }: { first: Family; code: string; done: () => void }) {
  const t = useT();
  const { data: d } = useQuery({ queryKey: KEY, queryFn: () => api.get("/api/v1/family/"), initialData: first, refetchInterval: 20_000 });
  const waiting = d.to_answer.filter((q) => !q.answer);
  const answered = d.to_answer.filter((q) => q.answer);
  return (
    <>
      {code && <Join code={code} done={done} />}
      {waiting.length > 0 && <section aria-labelledby="todo"><h2 id="todo">{t("Waiting for your answer")}</h2>{waiting.map((q) => <Answer key={q.id} q={q} />)}</section>}
      {d.guardians.length > 0 && <Ask names={d.guardians.map((g) => g.name)} />}
      {d.asked.length > 0 && <section aria-labelledby="mine"><h2 id="mine">{t("What you asked")}</h2>{d.asked.map((q) => <Asked key={q.id} q={q} />)}</section>}
      <People d={d} />
      {(d.guardians.length > 0 || d.wards.length > 0) && !d.notified && <Notify />}
      {answered.length > 0 && <details className="section"><summary>{t("Questions you answered")}</summary>{answered.map((q) => <Answer key={q.id} q={q} />)}</details>}
    </>
  );
}

function Join({ code, done }: { code: string; done: () => void }) {
  const t = useT();
  const client = useQueryClient();
  const who = useQuery({ queryKey: ["join", code], queryFn: () => api.post("/api/v1/family/join/", { body: { code } }), retry: false, staleTime: Infinity });
  const [error, setError] = useState("");
  const yes = async () => {
    try { await api.post("/api/v1/family/join/", { body: { code, agree: true } }); await client.invalidateQueries({ queryKey: KEY }); done(); }
    catch (e) { setError((e as ApiError).fields?.code ?? t("That did not go through. Try again.")); }
  };
  if (who.isPending) return <p>{t("Loading...")}</p>;
  if (who.isError) return <p className="note bad" role="alert">{(who.error as ApiError).fields?.code ?? t("That did not go through. Try again.")} <button type="button" className="btn small quiet" onClick={done}>{t("Close")}</button></p>;
  return (
    <section className="sheet invite">
      <h2>{t("{name} wants to ask you before they pay", { name: who.data.name })}</h2>
      <p>{t("If you say yes, they can send you a message and ask if it is real. You see only what they send. You can stop at any time.")}</p>
      <p className="row"><button type="button" className="btn solid" onClick={yes}>{t("Yes, they can ask me")}</button><button type="button" className="btn" onClick={done}>{t("Not now")}</button></p>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

function Ask({ names }: { names: string[] }) {
  const t = useT();
  const client = useQueryClient();
  const [state, setState] = useState<"" | "busy" | "sent">("");
  const [error, setError] = useState("");
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setState("busy"); setError("");
    try { client.setQueryData(KEY, await api.post("/api/v1/family/ask/", { body: { text: String(new FormData(form).get("text")) } })); form.reset(); setState("sent"); }
    catch (x) { setState(""); setError((x as ApiError).fields?.text ?? (x as ApiError).fields?.detail ?? t("That did not go through. Try again.")); }
  };
  return (
    <form onSubmit={send} className="sheet ask">
      <Field label={t("Message, link or number")} error={error}>{(p) => <textarea {...p} name="text" required maxLength={6000} rows={3} dir="auto" onChange={() => setState("")} />}</Field>
      <button className="btn solid big" disabled={state === "busy"}>{t("Ask {name}: is this real?", { name: names.join(", ") })}</button>
      <p role="status">{state === "sent" && t("Sent. Do not pay until you have an answer.")}</p>
    </form>
  );
}

function Asked({ q }: { q: Schemas["Question"] }) {
  const t = useT();
  const f = useFormat();
  return (
    <article className="question">
      <p className="msg" dir="auto">{q.text}</p>
      {q.answer ? <p className="reply" data-answer={q.answer}><strong>{t(ANSWER[q.answer]!, { name: q.name })}</strong> {q.note}</p> : <p className="reply"><strong>{t("Waiting for {name}. Do not pay yet.", { name: q.name })}</strong></p>}
      <p className="muted small">{f.date(q.created_at, true)} · {t("Our check says: {verdict}", { verdict: t(VERDICT[q.level ?? "none"] ?? VERDICT.none!) })}</p>
    </article>
  );
}

function Answer({ q }: { q: Schemas["Question"] }) {
  const t = useT();
  const f = useFormat();
  const client = useQueryClient();
  const [note, setNote] = useState(q.note ?? "");
  const [error, setError] = useState("");
  const reply = async (answer: "fake" | "genuine" | "call") => {
    try { client.setQueryData(KEY, await api.post("/api/v1/family/answer/{id}/", { path: { id: q.id }, body: { answer, note } })); }
    catch { setError(t("That did not go through. Try again.")); }
  };
  return (
    <article className="question">
      <p><strong>{t("{name} asks: is this real?", { name: q.name })}</strong> <span className="muted small">{f.date(q.created_at, true)}</span></p>
      <p className="msg" dir="auto">{q.text}</p>
      <p className="muted small">{t("Our check says: {verdict}", { verdict: t(VERDICT[q.level ?? "none"] ?? VERDICT.none!) })}. {t("You know them better than we do. If you are not sure, call.")}</p>
      {q.answer ? <p className="reply"><strong>{t("You said:")} {t(ANSWER[q.answer]!, { name: t("me") })}</strong> {q.note}</p> : (
        <>
          <Field label={t("Add a few words (optional)")}>{(p) => <input {...p} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}</Field>
          <div className="row"><button type="button" className="btn alarm" onClick={() => reply("fake")}>{t("It is fake. Do not pay.")}</button><button type="button" className="btn solid" onClick={() => reply("call")}>{t("Call me first")}</button><button type="button" className="btn" onClick={() => reply("genuine")}>{t("I know this one, it is genuine")}</button></div>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </article>
  );
}

function People({ d }: { d: Family }) {
  const t = useT();
  const f = useFormat();
  const root = useRoot();
  const client = useQueryClient();
  const [invite, setInvite] = useState<Schemas["Invitation"] | null>(null);
  const [said, setSaid] = useState("");
  const link = invite ? `${root?.publicUrl}/guardian#join=${invite.code}` : "";
  const make = async () => {
    try { setInvite(await api.post("/api/v1/family/invite/")); setSaid(""); }
    catch (e) { setSaid((e as ApiError).fields?.detail ?? t("That did not go through. Try again.")); }
  };
  const share = async () => {
    try { if (navigator.share) await navigator.share({ text: t("Can I ask you when a message looks strange? Tap to say yes:"), url: link }); else { await navigator.clipboard.writeText(link); setSaid(t("Link copied")); } }
    catch (e) { if ((e as Error).name !== "AbortError") setSaid(t("Copy the link by hand.")); }
  };
  const end = async (id: number) => { await api.del("/api/v1/family/{id}/", { path: { id } }).catch(() => {}); await client.invalidateQueries({ queryKey: KEY }); };
  const list = (people: Schemas["Member"][]) => <ul className="people">{people.map((p) => <li key={p.id}><strong>{p.name}</strong><button type="button" className="btn small quiet" onClick={() => end(p.id)}>{t("End this")}<span className="sr"> {p.name}</span></button></li>)}</ul>;
  return (
    <section aria-labelledby="people">
      <h2 id="people">{t("Your people")}</h2>
      {d.guardians.length > 0 && <><h3>{t("You can ask")}</h3>{list(d.guardians)}</>}
      {d.wards.length > 0 && <><h3>{t("They can ask you")}</h3>{list(d.wards)}</>}
      {d.guardians.length === 0 && <p>{t("Send an invitation to someone you trust. When they say yes, you can ask them with one tap.")}</p>}
      {invite ? (
        <div className="note">
          <p className="num link">{link}</p>
          <div className="row"><button type="button" className="btn solid" onClick={share}>{t("Send the invitation")}</button><span role="status">{said}</span></div>
          <p className="muted small" style={{ marginTop: 10 }}>{t("Works once, until {date}.", { date: f.date(invite.until, true) })}</p>
        </div>
      ) : d.guardians.length < 3 && <p className="row"><button type="button" className={d.guardians.length ? "btn" : "btn solid"} onClick={make}>{t("Invite someone I trust")}</button><span role="alert" className="error">{said}</span></p>}
      {!invite && d.waiting > 0 && <p className="muted small">{t("One invitation is still open. A new one replaces it.")}</p>}
    </section>
  );
}

function Notify() {
  const t = useT();
  const key = useRoot()?.site?.push_key ?? "";
  const client = useQueryClient();
  const [able, setAble] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setAble(canPush()), []);
  if (!key || !able) return <p className="note">{t("Keep this page open to see new questions and answers. It looks for them by itself.")}</p>;
  const on = async () => {
    try { await followHere(key); await client.invalidateQueries({ queryKey: KEY }); }
    catch (e) { setError((e as Error).message === "denied" ? t("Your browser is blocking alerts from this site. Allow them in the site settings, then try again.") : t("This device could not switch alerts on. Try again, or use another way.")); }
  };
  return <div className="note"><p>{t("Get told on this device when there is a question or an answer. The message itself is never shown on the lock screen.")}</p><button type="button" className="btn" onClick={on}>{t("Tell me on this device")}</button>{error && <p className="error" role="alert">{error}</p>}</div>;
}
