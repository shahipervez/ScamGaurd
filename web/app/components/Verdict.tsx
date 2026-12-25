import { Link } from "react-router";
import { AskFamily } from "~/components/AskFamily";
import { Rosette } from "~/components/Rosette";
import { ShareButton } from "~/components/ShareButton";
import type { Schemas } from "~/lib/api";
import { useFormat, useLocale, useT } from "~/lib/i18n";

export type Level = Schemas["SharedResult"]["level"];

/** Shape and words carry the verdict. Colour only repeats it. */
function Sign({ level }: { level: Level }) {
  return (
    <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true" className="sign">
      {level === "high" && <><path d="M12 3h16l9 9v16l-9 9H12l-9-9V12z" fill="currentColor" /><path d="M20 10v13M20 28v2.5" stroke="var(--sheet)" strokeWidth="4" /></>}
      {level === "careful" && <><path d="M20 3 38 36H2z" fill="currentColor" /><path d="M20 14v11M20 29v2.5" stroke="var(--sheet)" strokeWidth="3.6" /></>}
      {level === "none" && <><circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeWidth="3.5" strokeDasharray="6 4" /><path d="M13 20h14" stroke="currentColor" strokeWidth="3.5" /></>}
    </svg>
  );
}

export function Verdict({ level, id, children }: { level: Level; id: string; children?: React.ReactNode }) {
  const t = useT();
  const [title, line] = {
    high: [t("High risk"), t("There are strong warning signs here. Do not pay or share a code.")],
    careful: [t("Be careful"), t("Some things here do not look right. Check before you pay.")],
    none: [t("No warning found"), t("We found no reports. That does not prove it is genuine.")],
  }[level] as [string, string];
  return (
    <div className="verdict" data-level={level}>
      <Rosette seed={id} size={148} />
      <div>
        <h2 id="verdict" tabIndex={-1}><Sign level={level} />{title}</h2>
        <p>{line}</p>
        {children}
      </div>
    </div>
  );
}

const FOUND = { phone: "Phone or wallet number", link: "Website", facebook: "Facebook page" } as const;

export function NextSteps({ result, text }: { result: Schemas["SharedResult"]; text?: string }) {
  const t = useT();
  return (
    <section>
      <h2>{t("What to do now")}</h2>
      <ol className="steps">{result.what_to_do.slice(result.level === "none" ? 1 : 0).map((s) => <li key={s}>{t(s)}</li>)}</ol>
      <div className="row">
        <ShareButton path={`/check/${result.id}`} title={t("Check this before you pay")} label={t("Share this result")} />
        {text && <AskFamily text={text} />}
        <Link className="btn" to="/stories/new" state={text ? { text } : undefined}>{t("Report it")}</Link>
      </div>
      <p className="muted small" style={{ marginTop: 10 }}>{t("The shared page shows the reasons, not your message.")}</p>
    </section>
  );
}

export function MoreAbout({ result, full }: { result: Schemas["SharedResult"]; full?: Schemas["CheckOutput"] }) {
  const t = useT();
  const f = useFormat();
  const bn = useLocale() === "bn";
  const type = result.scam_types[0];
  return (
      <div className="more">
        {type && (
          <section>
            <h3>{t("This looks like: {name}", { name: bn && type.name_bn ? type.name_bn : type.name })}</h3>
            <p>{type.summary}</p>
            <Link to={`/library/${type.slug}`}>{t("See how this scam works")}</Link>
          </section>
        )}
        {full && full.found.length > 0 && (
          <section>
            <h3>{t("What we picked out")}</h3>
            <ul className="found">
              {full.found.map((x) => (
                <li key={x.kind + x.shown}>
                  <span className="muted small">{t(FOUND[x.kind])}</span>
                  <strong className="num">{x.shown}</strong>
                  <span>{x.reports ? t("Reported by {n} people", { n: f.number(x.reports) }) : t("No approved reports")}</span>
                  {x.owner_reply && <span className="note small">{t("Reply from the owner:")} {x.owner_reply}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {full?.explanation && <section className="note"><p>{full.explanation}</p><p className="muted small">{t("Written by an AI model from the reasons above. It does not decide the result.")}</p></section>}
        {full?.facts.map((x) => <p className="note" key={x}>{x}</p>)}
        {result.similar.length > 0 && (
          <section>
            <h3>{t("People this happened to")}</h3>
            <ul>{result.similar.map((s) => <li key={s.id}><Link to={`/stories/${s.id}`}>{s.title}</Link>{s.is_sample && <> <span className="tag">{t("Sample")}</span></>}</li>)}</ul>
          </section>
        )}
        {full && (
          <details>
            <summary>{t("What we checked")}</summary>
            <ul className="checked">
              {full.checks.map((c, i) => (
                <li key={i}><span>{t(c.name)}{c.about && <span className="muted"> {c.about}</span>}</span>
                  <span className="muted">{c.state === "done" ? t("Checked") : t(c.note || "Not checked")}</span></li>
              ))}
            </ul>
          </details>
        )}
      </div>
  );
}
