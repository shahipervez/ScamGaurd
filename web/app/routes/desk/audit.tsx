import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";

export default function Audit() {
  const t = useT();
  const f = useFormat();
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["audit", page], queryFn: () => api.get("/api/v1/desk/audit/", { query: { page, page_size: 50 } }) });
  if (q.isError) return <p className="error">{t("Only admins can read the audit log.")}</p>;
  return (
    <>
      <h1>{t("Audit log")}</h1>
      <p className="muted">{t("Every staff decision. It cannot be edited or deleted.")}</p>
      <div className="scroll" role="region" tabIndex={0} aria-label={t("Record of actions")}><table><thead><tr><th>{t("When")}</th><th>{t("Who")}</th><th>{t("What")}</th><th>{t("Record")}</th><th>{t("Note")}</th></tr></thead>
        <tbody>{q.data?.results.map((r) => <tr key={r.id}><td className="num">{f.date(r.created_at)}</td><td>{r.actor || t("System")}</td><td>{r.action}</td><td>{r.target_type} {r.target_id}</td><td>{r.note}</td></tr>)}</tbody></table></div>
      <div className="row" style={{ marginTop: 16 }}>{page > 1 && <button type="button" className="btn small" onClick={() => setPage(page - 1)}>{t("Newer")}</button>}{q.data?.next && <button type="button" className="btn small" onClick={() => setPage(page + 1)}>{t("Older")}</button>}</div>
    </>
  );
}
