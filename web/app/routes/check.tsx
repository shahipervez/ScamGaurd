import { Checker } from "~/components/Checker";
import { useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/check";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Check a message, link or number | ScamGuard", description: "See the warning signs hidden in a message, link, number or screenshot.", path: "/check" });

export default function Check() {
  const t = useT();
  return (
    <div className="wrap">
      <Checker />
      <section className="section two" style={{ gap: "0 48px" }}>
        <div>
          <h2>{t("What we look at")}</h2>
          <ul style={{ marginTop: 14 }}>
            <li>{t("Words and tricks that scams use, in Bangla, Banglish and English.")}</li>
            <li>{t("The real address behind a link, how old the website is, and whether it copies a known company.")}</li>
            <li>{t("Reports that at least two different people sent and a moderator approved.")}</li>
          </ul>
        </div>
        <div>
          <h2>{t("What we cannot tell you")}</h2>
          <ul style={{ marginTop: 14 }}>
            <li>{t("That something is genuine. A new scam has no reports yet.")}</li>
            <li>{t("Who is behind a number. Numbers are stolen, sold and used again.")}</li>
            <li>{t("Whether a caller is real. The number on your screen can be faked.")}</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
