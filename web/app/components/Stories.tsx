import { useState } from "react";
import { Link } from "react-router";
import { Rosette } from "~/components/Rosette";
import { ShareButton } from "~/components/ShareButton";
import { api, type Schemas } from "~/lib/api";
import { useDeviceList } from "~/lib/device";
import { useFormat, useLocale, useT } from "~/lib/i18n";
import { REACTION } from "~/lib/labels";

type Card = Schemas["StoryCard"];
type Kind = "same" | "helped" | "strong";

export function useName() {
  const bn = useLocale() === "bn";
  return (x: { name: string; name_bn?: string }) => (bn && x.name_bn) || x.name;
}

export function Reactions({ id, counts: first, mine }: { id: string; counts: Schemas["ReactionCounts"]; mine?: string[] }) {
  const t = useT();
  const f = useFormat();
  const [counts, setCounts] = useState(first);
  const [on, setOn] = useState(new Set(mine ?? []));
  const [failed, setFailed] = useState(false);
  const press = async (kind: Kind) => {
    const next = !on.has(kind);
    const flip = (add: boolean) => setOn((s) => { const n = new Set(s); if (add) n.add(kind); else n.delete(kind); return n; });
    flip(next);
    setFailed(false);
    try {
      setCounts(await api.post("/api/v1/stories/{public_id}/react/", { path: { public_id: id }, body: { kind, on: next } }));
    } catch { flip(!next); setFailed(true); }
  };
  return (
    <>
      <div className="reactions" role="group" aria-label={t("Support this person")}>
        {(["same", "helped", "strong"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={on.has(k)} onClick={() => press(k)}>{t(REACTION[k]!)} <b className="num">{f.number(counts[k])}</b></button>
        ))}
      </div>
      {failed && <p className="error" role="alert">{t("That did not go through. Try again.")}</p>}
      {on.has("same") && (
        <p className="note">{t("You are not alone in this.")} <Link to={`/stories/new?same=${id}`}>{t("Tell your story too")}</Link> {t("and we will link the two.")}</p>
      )}
    </>
  );
}

/** One post in the feed: a person talking, not a card. */
export function Post({ s }: { s: Card }) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  const [saved, toggle] = useDeviceList("saved");
  return (
    <article className="post">
      <p className="post-meta">
        <strong>{s.name || t("Anonymous")}</strong>
        {s.district && <span>{name(s.district)}</span>}
        {s.published_at && <time dateTime={s.published_at}>{f.date(s.published_at)}</time>}
        {s.is_sample && <span className="tag">{t("Sample")}</span>}
      </p>
      <h2 lang={s.language === "bn" ? "bn" : undefined}><Link to={`/stories/${s.id}`}>{s.title}</Link></h2>
      <p lang={s.language === "bn" ? "bn" : undefined} className="post-text">{s.excerpt}</p>
      {s.image && <img className="post-img" src={s.image} alt={t("Evidence, with private details covered")} loading="lazy" />}
      <p className="post-facts">
        {s.scam_type && <Link to={`/library/${s.scam_type.slug}`}>{name(s.scam_type)}</Link>}
        {!!s.amount_lost && <span>{t("Lost {amount}", { amount: f.taka(s.amount_lost) })}</span>}
      </p>
      {s.cluster && s.cluster_stories > 1 && (
        <Link className="cluster" to={`/stories?cluster=${s.cluster}`}><Rosette seed={s.cluster} size={44} /><span>{t("{n} stories about the same scam", { n: f.number(s.cluster_stories) })}</span></Link>
      )}
      <Reactions id={s.id} counts={s.reactions} />
      <div className="row post-foot">
        <Link to={`/stories/${s.id}#comments`}>{t("Comments: {n}", { n: f.number(s.comments) })}</Link>
        <button type="button" className="btn quiet small" aria-pressed={saved.includes(s.id)} onClick={() => toggle(s.id)}>{saved.includes(s.id) ? t("Saved") : t("Save")}</button>
        <ShareButton path={`/stories/${s.id}`} title={s.title} label={t("Share")} className="btn quiet small" />
      </div>
    </article>
  );
}

/** The scam taken apart along the security thread. Where it could have been stopped, the thread is cut. */
export function Autopsy({ steps, lang }: { steps: Schemas["Step"][]; lang?: string }) {
  const t = useT();
  return (
    <ol className="autopsy" lang={lang === "bn" ? "bn" : undefined}>
      {steps.map((s, i) => (
        <li key={i} data-stop={s.could_stop || undefined}>
          <p className="step-text">{s.text}</p>
          {s.trick !== "none" && <p className="trick" lang="en">{t("The trick:")} <strong>{t(s.trick_name)}</strong></p>}
          {s.could_stop && (
            <div className="stop">
              <h3 lang="en">{t("It could have stopped here")}</h3>
              {s.stop_tip && <p>{s.stop_tip}</p>}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

export const RecordLinks = ({ type, id }: { type: "story" | "case" | "item"; id: string }) => {
  const t = useT();
  return (
    <p className="record-links small">
      <Link to={`/dispute?type=${type}&id=${id}&kind=wrong`}>{t("This is wrong")}</Link>
      <Link to={`/dispute?type=${type}&id=${id}&kind=owner`}>{t("I am the owner")}</Link>
      <Link to={`/dispute?type=${type}&id=${id}&kind=abuse`}>{t("Report abuse")}</Link>
    </p>
  );
};
