import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";

/** CrowdSignal: reports that look like one campaign. For the moderator's eyes only. */
export default function Patterns() {
  const t = useT();
  const f = useFormat();
  const q = useQuery({ queryKey: ["patterns"], queryFn: () => api.get("/api/v1/desk/patterns/") });
  return (
    <div>
      <h1>{t("Early patterns")}</h1>
      <p className="muted">{t("Reports from different people that use the same words, numbers or sites. A pattern is a reason to look closer. It says nothing about any person, and nothing here is public.")}</p>
      {q.isPending && <p>{t("Loading...")}</p>}
      {q.isError && <p className="error" role="alert">{t("The list did not load.")} <button type="button" className="btn small" onClick={() => q.refetch()}>{t("Try again")}</button></p>}
      {q.data?.patterns.length === 0 && <p className="empty">{t("No two reports from the last {n} days look alike yet.", { n: q.data.days })}</p>}
      {q.data?.patterns.map((p) => (
        <section key={p.stories[0]!.id} className="pattern">
          <h2>{p.scam_type || t("Not sorted yet")} <span className="count">{t("{n} people", { n: f.number(p.people) })}</span>{p.this_week > 1 && <span className="tag state">{t("{n} this week", { n: f.number(p.this_week) })}</span>}</h2>
          <p className="muted small">{f.date(p.first)} - {f.date(p.last)}{p.districts > 1 && `, ${t("{n} districts", { n: f.number(p.districts) })}`}</p>
          <dl>
            {p.shared.length > 0 && <div><dt>{t("In more than one report")}</dt><dd className="num">{p.shared.join(", ")}</dd></div>}
            {p.tricks.length > 0 && <div><dt>{t("Same tricks")}</dt><dd>{p.tricks.join(", ")}</dd></div>}
            {p.words.length > 0 && <div><dt>{t("Same words")}</dt><dd>{p.words.join(", ")}</dd></div>}
          </dl>
          <ul>{p.stories.map((s) => <li key={s.id}><Link to={`/desk/stories/${s.id}`}>{s.title}</Link>{s.is_sample && <> <span className="tag">{t("Sample")}</span></>}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
