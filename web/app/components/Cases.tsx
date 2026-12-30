import { Link } from "react-router";
import "~/styles/library.css";
import { useName } from "~/components/Stories";
import type { Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { LEGAL } from "~/lib/labels";

/** One ruled line per event: when, what, who reported it. */
export function CaseLines({ cases, as: Title = "h3" }: { cases: Schemas["CaseCard"][]; as?: "h2" | "h3" | "h4" }) {
  const t = useT();
  const f = useFormat();
  const name = useName();
  return (
    <ul className="case-lines">
      {cases.map((c) => (
        <li key={c.id}>
          {c.event_date ? <time dateTime={c.event_date}>{f.date(c.event_date)}</time> : <span />}
          <div>
            <Title><Link to={`/cases/${c.id}`}>{c.title}</Link></Title>
            <p className="small muted">{[c.outlets.join(", "), c.district && name(c.district), c.legal_status && c.legal_status !== "none" && t("Status: {status}", { status: t(LEGAL[c.legal_status] ?? "").toLowerCase() })].filter(Boolean).join(". ")}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
