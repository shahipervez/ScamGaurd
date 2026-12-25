import { useState } from "react";
import { Link } from "react-router";
import "~/styles/learn.css";
import { ShareButton } from "~/components/ShareButton";
import { load, serverApi } from "~/lib/api";
import { useDeviceList } from "~/lib/device";
import { useFormat, useT } from "~/lib/i18n";
import { CONTACT, PLACE } from "~/lib/labels";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/learn";

export const loader = ({ request }: Route.LoaderArgs) => load(serverApi(request).get("/api/v1/learn/"));
export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "Practise on a fake scammer | ScamGuard", description: "Chat with a made-up scammer and see each trick as it happens. Two-minute lessons, and a poster to print for your shop, school or mosque.", path: "/learn" });

export default function Learn({ loaderData: d }: Route.ComponentProps) {
  const t = useT();
  const f = useFormat();
  const [played] = useDeviceList("played");
  return (
    <div className="wrap learn">
      <h1>{t("Practise on a fake scammer")}</h1>
      <p className="lede">{t("Pick a chat and answer the way you really would. After each reply we show you the trick. No money, no real people.")}</p>
      <ul className="inbox" aria-label={t("Practice chats")}>
        {d.chats.map((c) => (
          <li key={c.slug}><Link to={`/learn/chat/${c.slug}`}>
            <span className="muted small">{t(CONTACT[c.channel ?? "other"] ?? "Another way")}{played.includes(c.slug) && <> · {t("Played")}</>}</span>
            <strong>{c.title}</strong>
            <span>{c.intro}</span>
          </Link></li>
        ))}
      </ul>

      <section className="section" aria-labelledby="lessons">
        <h2 id="lessons">{t("Lessons you can finish while the tea cools")}</h2>
        <ol className="lessons">
          {d.lessons.map((x, i) => (
            <li key={x.slug}><Link to={`/learn/lesson/${x.slug}`}><b aria-hidden="true">{f.number(i + 1)}</b><span><strong>{x.title}</strong> {x.intro}</span></Link></li>
          ))}
        </ol>
      </section>

      <Poster places={d.posters} />

      <section className="section pause" aria-labelledby="pause">
        <img src="/share/pause.png" width={1200} height={630} alt={t("A card that says: Check this before you pay.")} loading="lazy" />
        <div>
          <h2 id="pause">{t("Someone you know is about to pay?")}</h2>
          <p>{t("Send them this card. It asks them to stop and check first, so you do not have to argue.")}</p>
          <div className="row"><ShareButton path="/check" title={t("Check this before you pay")} label={t("Share the card")} picture="/share/pause.png" />
            <a className="btn" href="/share/pause.png" download="check-before-you-pay.png">{t("Save the picture")}</a></div>
        </div>
      </section>

      <section className="section note" aria-labelledby="fam">
        <h2 id="fam">{t("Do your parents ask you about every strange message?")}</h2>
        <p style={{ marginTop: 10 }}>{t("Family guardian gives them one button: \"Is this real?\" You answer when you can.")} <Link to="/guardian">{t("Set it up together")}</Link></p>
      </section>
    </div>
  );
}

function Poster({ places }: { places: string[] }) {
  const t = useT();
  const [place, setPlace] = useState(places[0] ?? "shop");
  const [lang, setLang] = useState("bn");
  const file = `/share/poster/${place}-${lang}`;
  return (
    <section className="section poster" aria-labelledby="poster">
      <div>
        <h2 id="poster">{t("Put a warning where people pay")}</h2>
        <p>{t("One A4 page with three rules and a code that opens the checker. Print it and hang it by the counter.")}</p>
        <fieldset className="pick"><legend className="label">{t("Where will it hang?")}</legend>
          {places.map((p) => <label key={p}><input type="radio" name="place" checked={p === place} onChange={() => setPlace(p)} /> {t(PLACE[p] ?? p)}</label>)}</fieldset>
        <fieldset className="pick"><legend className="label">{t("Language")}</legend>
          <label><input type="radio" name="lang" checked={lang === "bn"} onChange={() => setLang("bn")} /> <span lang="bn">বাংলা</span></label>
          <label><input type="radio" name="lang" checked={lang === "en"} onChange={() => setLang("en")} /> English</label></fieldset>
        <a className="btn solid" href={`${file}.pdf`} download={`scamguard-${place}-${lang}.pdf`}>{t("Download to print (PDF)")}</a>
      </div>
      <img src={`${file}.png`} width={655} height={926} alt={t("The poster you chose")} loading="lazy" />
    </section>
  );
}
