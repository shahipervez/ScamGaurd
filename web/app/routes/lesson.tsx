import { useState } from "react";
import { Link } from "react-router";
import "~/styles/learn.css";
import { load, type Schemas, serverApi } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/lesson";

export const loader = ({ request, params }: Route.LoaderArgs) => load(serverApi(request).get("/api/v1/learn/lessons/{slug}/", { path: { slug: params.slug } }));
export const meta = ({ matches, loaderData: d }: Route.MetaArgs) => seo(matches, { title: `${d?.title} | ScamGuard`, description: `${d?.intro} A two-minute lesson with three questions.`, path: `/learn/lesson/${d?.slug}`, article: true });

export default function LessonPage({ loaderData: d }: Route.ComponentProps) {
  const t = useT();
  return (
    <article className="wrap narrow lesson" key={d.slug}>
      <p><Link to="/learn">{t("All lessons")}</Link></p>
      <h1>{d.title}</h1>
      <p className="lede">{d.intro}</p>
      <div className="read">{d.body.map((p) => <p key={p}>{p}</p>)}</div>
      <section className="section">
        <h2>{t("Would it fool you?")}</h2>
        {d.quiz.map((q, i) => <Question key={q.q} q={q} n={i + 1} />)}
      </section>
      <p className="row section">
        {d.next && <Link className="btn solid" to={`/learn/lesson/${d.next.slug}`}>{t("Next: {title}", { title: d.next.title })}</Link>}
        <Link className="btn" to="/learn">{t("Practise on a fake scammer")}</Link>
      </p>
    </article>
  );
}

function Question({ q, n }: { q: Schemas["Quiz"]; n: number }) {
  const t = useT();
  const f = useFormat();
  const [pick, setPick] = useState<number | null>(null);
  return (
    <fieldset className="quiz">
      <legend><b aria-hidden="true">{f.number(n)}</b> {q.q}</legend>
      {q.options.map((o, i) => (
        <label key={o} className="check" data-mark={pick === null ? undefined : i === q.answer ? "right" : i === pick ? "wrong" : undefined}>
          <input type="radio" name={`q${n}`} checked={pick === i} onChange={() => setPick(i)} /> {o}
        </label>
      ))}
      <p role="status">{pick !== null && <><strong>{pick === q.answer ? t("Right.") : t("Not this time.")}</strong> {q.why}</>}</p>
    </fieldset>
  );
}
