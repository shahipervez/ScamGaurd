import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CaseLines } from "~/components/Cases";
import { api, type ApiError, type Schemas } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";

export default function Trends() {
  const t = useT();
  const q = useQuery({ queryKey: ["trends"], queryFn: () => api.get("/api/v1/desk/trends/") });
  return (
    <div>
      <h1>{t("Weekly notes")}</h1>
      <p className="muted">{t("Every Saturday a draft is written for each scam with at least two news cases that week. Nobody sees it until you approve it. Read the cases first.")}</p>
      {q.isPending && <p>{t("Loading...")}</p>}
      {q.isError && <p className="error" role="alert">{t("The list did not load.")} <button type="button" className="btn small" onClick={() => q.refetch()}>{t("Try again")}</button></p>}
      {q.data?.results.map((x) => <Note key={x.id} note={x} />)}
      {q.data?.count === 0 && <p className="empty">{t("No drafts yet.")}</p>}
    </div>
  );
}

function Note({ note }: { note: Schemas["DeskTrend"] }) {
  const t = useT();
  const f = useFormat();
  const client = useQueryClient();
  const [text, setText] = useState(note.text);
  const save = useMutation({ mutationFn: (approved: boolean) => api.patch("/api/v1/desk/trends/{id}/", { path: { id: note.id }, body: { text, approved } }), onSuccess: () => client.invalidateQueries({ queryKey: ["trends"] }) });
  return (
    <section aria-label={note.scam_type.name}>
      <h2>{note.scam_type.name} <span className="count">{f.date(note.week)}</span> <span className="tag state">{note.approved ? t("Public") : t("Draft")}</span></h2>
      <div className="desk-two">
        <div>
          <textarea aria-label={t("Note")} rows={5} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row" style={{ marginTop: 10 }}>
            <button type="button" className="btn small solid" disabled={save.isPending} onClick={() => save.mutate(true)}>{note.approved ? t("Save") : t("Approve and publish")}</button>
            <button type="button" className="btn small quiet" disabled={save.isPending} onClick={() => save.mutate(false)}>{note.approved ? t("Take down") : t("Save draft")}</button>
          </div>
          {save.isError && <p className="error" role="alert">{(save.error as ApiError).fields?.text || t("That did not go through. Try again.")}</p>}
        </div>
        <CaseLines cases={note.cases} />
      </div>
    </section>
  );
}
