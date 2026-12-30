import { Link, useLocation, useSearchParams } from "react-router";
import "~/styles/pages.css";
import { Checker, type Mode } from "~/components/Checker";
import { useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/detector";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "AI Scam Detector: check a message, link, screenshot or QR code | ScamGuard", description: "See the warning signs hidden in a message, link, number, screenshot or QR code. Free, in Bangla, Banglish and English.", path: "/detector" });

const MODES: [Mode, string][] = [["text", "Message or number"], ["url", "Link"], ["image", "Screenshot"], ["qr", "QR code"]];

/** Also answers at /check, the address printed on posters and shared cards. */
export default function Detector() {
  const t = useT();
  const [params] = useSearchParams();
  const state = useLocation().state as { text?: string } | null;
  const mode = MODES.find(([m]) => m === params.get("mode"))?.[0] ?? "text";
  const start = typeof state?.text === "string" ? state.text : "";
  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t("AI Scam Detector")}</h1>
        <p className="lede">{t("Give it what they sent you. It marks the words that give a scam away and tells you what to do next.")}</p>
      </header>
      <nav aria-label={t("What do you want to check?")}>
        <ul className="modes">{MODES.map(([m, label]) => <li key={m}><Link to={m === "text" ? "/detector" : `/detector?mode=${m}`} aria-current={m === mode ? "page" : undefined} preventScrollReset replace>{t(label)}</Link></li>)}</ul>
      </nav>
      <Checker key={mode + start} mode={mode} start={start} />
      <section className="know">
        <div>
          <h2>{t("How it decides")}</h2>
          <ul>
            <li>{t("Fixed rules set the result: words and tricks that scams use, in Bangla, Banglish and English.")}</li>
            <li>{t("It looks at the real address behind a link, how old the website is, and whether it copies a known company.")}</li>
            <li>{t("It compares numbers and links with reports that at least two different people sent and a moderator approved.")}</li>
            <li>{t("AI can explain a result in easier words. It can never raise it to “High risk” by itself.")}</li>
          </ul>
        </div>
        <div>
          <h2>{t("What we cannot tell you")}</h2>
          <ul>
            <li>{t("That something is genuine. A new scam has no reports yet.")}</li>
            <li>{t("Who is behind a number. Numbers are stolen, sold and used again.")}</li>
            <li>{t("Whether a caller is real. The number on your screen can be faked.")}</li>
          </ul>
          <p className="row"><Link className="btn" to="/lookalike">{t("Is this page a copy?")}</Link><Link className="btn" to="/deal">{t("Check a whole deal")}</Link></p>
        </div>
      </section>
    </div>
  );
}
