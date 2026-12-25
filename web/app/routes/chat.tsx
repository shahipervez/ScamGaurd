import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import "~/styles/learn.css";
import { useName } from "~/components/Stories";
import { load, type Schemas, serverApi } from "~/lib/api";
import { useDeviceList } from "~/lib/device";
import { useT } from "~/lib/i18n";
import { CONTACT } from "~/lib/labels";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/chat";

export async function loader({ request, params }: Route.LoaderArgs) {
  const api = serverApi(request);
  const [chat, all] = await Promise.all([load(api.get("/api/v1/learn/chats/{slug}/", { path: { slug: params.slug } })), load(api.get("/api/v1/learn/"))]);
  const at = all.chats.findIndex((c) => c.slug === chat.slug);
  return { chat, next: all.chats[(at + 1) % all.chats.length]! };
}
export const meta = ({ matches, loaderData }: Route.MetaArgs) => seo(matches, {
  title: `${loaderData?.chat.title}: practice chat | ScamGuard`, description: `${loaderData?.chat.intro} A made-up chat that shows each trick as it happens.`, path: `/learn/chat/${loaderData?.chat.slug}` });

export default function ChatPage({ loaderData }: Route.ComponentProps) {
  return <Chat key={loaderData.chat.slug} {...loaderData} />;
}

function Chat({ chat, next }: { chat: Schemas["ScenarioPage"]; next: Schemas["ScenarioLine"] }) {
  const t = useT();
  const name = useName();
  const [, played] = useDeviceList("played");
  const [turns, setTurns] = useState<{ step: string; said: string }[]>([]);
  const last = turns.at(-1);
  const now = last ? chat.steps[chat.steps[last.step]!.replies!.find((r) => r.text === last.said)!.to]! : chat.steps.start!;
  const nowKey = last ? chat.steps[last.step]!.replies!.find((r) => r.text === last.said)!.to : "start";
  const ask = useRef<HTMLHeadingElement>(null);
  const over = Boolean(now.end);
  useEffect(() => {
    if (!turns.length) return;
    ask.current?.focus({ preventScroll: true });
    document.getElementById(`turn-${turns.length - 1}`)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (over) played(chat.slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per turn
  }, [turns.length]);
  const tricks = turns.map((x) => chat.steps[x.step]!.trick!).filter((x, i, all) => all.indexOf(x) === i);
  return (
    <div className="wrap chat">
      <p><Link to="/learn">{t("All practice chats")}</Link></p>
      <h1>{chat.title}</h1>
      <p className="lede">{chat.intro}</p>
      <div className="phone">
        <p className="who"><strong>{chat.contact_name}</strong> <span className="muted small">{t(CONTACT[chat.channel ?? "other"] ?? "Another way")}</span> <span className="tag">{t("Made up")}</span></p>
        <ol className="turns">
          {turns.map((x, i) => {
            const step = chat.steps[x.step]!;
            return (
              <li key={i} id={`turn-${i}`}>
                <Says name={chat.contact_name} lines={step.says!} />
                <p className="me"><span className="sr">{t("You:")} </span>{x.said}</p>
                <div className="trick"><strong>{t(step.trick!)}</strong> {step.why}</div>
              </li>
            );
          })}
          {!over && <li key={nowKey}><Says name={chat.contact_name} lines={now.says!} /></li>}
        </ol>
        {over ? (
          <section className="over" data-end={now.end}>
            <h2 ref={ask} tabIndex={-1}>{now.end === "safe" ? t("You stopped it") : t("They got money this time")}</h2>
            <p>{now.result}</p>
            <p><strong>{now.lesson}</strong></p>
            <h3>{t("Tricks they used on you")}</h3>
            <ul className="used">{tricks.map((x) => <li key={x}>{t(x)}</li>)}</ul>
            <div className="row">
              <button type="button" className="btn solid" onClick={() => setTurns([])}>{t("Try other answers")}</button>
              <Link className="btn" to={`/learn/chat/${next.slug}`}>{t("Next: {title}", { title: next.title })}</Link>
            </div>
            <p className="small" style={{ marginTop: 18 }}>
              {chat.scam_type && <Link to={`/library/${chat.scam_type.slug}`}>{t("How \"{name}\" works", { name: name(chat.scam_type) })}</Link>}
              {" · "}<Link to="/emergency">{t("Did this really happen to you? Start here")}</Link></p>
          </section>
        ) : (
          <div className="answer">
            <h2 ref={ask} tabIndex={-1}>{t("What do you say?")}</h2>
            {now.replies!.map((r) => <button type="button" className="btn" key={r.text} onClick={() => setTurns([...turns, { step: nowKey, said: r.text }])}>{r.text}</button>)}
          </div>
        )}
      </div>
    </div>
  );
}

function Says({ name, lines }: { name: string; lines: string[] }) {
  return <div className="them"><span className="sr">{name}: </span>{lines.map((x) => <p key={x}>{x}</p>)}</div>;
}
