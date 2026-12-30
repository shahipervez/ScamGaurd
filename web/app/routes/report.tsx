import { Link } from "react-router";
import "~/styles/emergency.css";
import "~/styles/pages.css";
import { CallList } from "~/components/Emergency";
import { Go } from "~/components/Sky";
import { orNull, serverApi } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/report";

export const loader = async ({ request }: Route.LoaderArgs) => ({ contacts: (await orNull(serverApi(request).get("/api/v1/emergency/")))?.contacts ?? [] });
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Report Center: report a scam in Bangladesh | ScamGuard", description: "Tell ScamGuard about a scam, write a GD draft for the police, make an evidence pack, or ask us to correct a record.", path: "/report" });

export default function Report({ loaderData: { contacts } }: Route.ComponentProps) {
  const t = useT();
  const way = (to: string, title: string, text: string, label: string) => <li><div><h2>{title}</h2><p>{text}</p></div><Link className="btn" to={to}>{label}</Link></li>;
  return (
    <div className="wrap">
      <header className="page-head">
        <h1>{t("Report Center")}</h1>
        <p className="lede">{t("Warn other people, prepare papers for the police, or fix something we got wrong.")}</p>
      </header>
      <section className="now" aria-labelledby="now">
        <div><h2 id="now">{t("Did money leave in the last day?")}</h2><p>{t("Call the wallet or bank before you write anything. The first hour matters most, and we show you who to call and what to say.")}</p></div>
        <Link className="btn alarm" to="/emergency">{t("I was just scammed")}</Link>
      </section>
      <ul className="ways">
        <li><div><h2>{t("Report a scam to ScamGuard")}</h2><p>{t("Tell what happened, add screenshots, numbers and links. It takes about four minutes and you can stay anonymous.")}</p></div><Link className="btn solid" to="/stories/new">{t("Tell your story")}<Go /></Link></li>
        {way("/emergency/papers", t("Write a GD draft and an evidence pack"), t("A draft for the police station in Bangla and English, and one PDF with your proof in order."), t("Write my papers"))}
        {way("/vault", t("Keep your proof safe first"), t("Save the screenshots before a chat is deleted. They stay locked on this device."), t("Open the Evidence Vault"))}
        {way("/tracker", t("Follow a complaint you already made"), t("Reference numbers, dates and who to ask again, for every office you wrote to."), t("Open the Case Tracker"))}
        {way("/dispute", t("Something here is wrong, or it is about you"), t("Ask us to correct or take down a record. A moderator answers."), t("Ask for a correction"))}
        {way("/recover", t("You are not in Bangladesh"), t("Where to report in other countries, and where to ask for your money back."), t("Find your country"))}
      </ul>
      <section className="section" aria-labelledby="after">
        <h2 id="after">{t("What happens to your report")}</h2>
        <ol className="path">
          <li><strong>{t("It arrives")}</strong><span>{t("Nothing is public. You get a private link to follow it.")}</span></li>
          <li><strong>{t("We cover it")}</strong><span>{t("Names, numbers and faces are covered, and location data is removed from pictures.")}</span></li>
          <li><strong>{t("A person reads it")}</strong><span>{t("A moderator checks it and may ask you a question.")}</span></li>
          <li><strong>{t("It warns others")}</strong><span>{t("It joins the Scam Database. You can withdraw and delete it at any time.")}</span></li>
        </ol>
        <p className="note" style={{ marginTop: 34 }}>{t("ScamGuard is not the police, a bank or a government service. A report here does not file a case.")}</p>
      </section>
      {contacts.length > 0 && <section className="section" aria-labelledby="official"><h2 id="official">{t("Offices that can act")}</h2><div className="offices-grid"><CallList contacts={contacts} /></div></section>}
    </div>
  );
}
