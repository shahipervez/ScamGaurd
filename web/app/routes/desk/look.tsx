import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type CSSProperties, useEffect, useState } from "react";
import { useRevalidator } from "react-router";
import { Field } from "~/components/Field";
import { api, type ApiError } from "~/lib/api";
import { HEX, pairs } from "~/lib/contrast";
import { useT } from "~/lib/i18n";
import { useAbilities } from "./layout";

export default function Look() {
  const t = useT();
  const admin = useAbilities().includes("theme");
  return <div><h1>{t("Homepage and colours")}</h1><Homepage />{admin && <Colours />}</div>;
}

function Homepage() {
  const t = useT();
  const again = useRevalidator();
  const client = useQueryClient();
  const q = useQuery({ queryKey: ["homepage"], queryFn: () => api.get("/api/v1/desk/homepage/") });
  const [notice, setNotice] = useState("");
  const [story, setStory] = useState("");
  useEffect(() => { if (q.data) { setNotice(q.data.notice ?? ""); setStory(q.data.featured_story ?? ""); } }, [q.data]);
  const save = useMutation({ mutationFn: () => api.patch("/api/v1/desk/homepage/", { body: { notice, featured_story: story.trim().split("/").pop() || null } }),
    onSuccess: async (data) => { client.setQueryData(["homepage"], data); await again.revalidate(); } });
  const errors = (save.error as ApiError | null)?.fields ?? {};
  return (
    <section>
      <h2>{t("Homepage")}</h2>
      <form className="decide" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label={t("Line at the top of every page")} hint={t("Leave it empty to hide it.")} error={errors.notice}>{(p) => <input {...p} value={notice} maxLength={300} onChange={(e) => setNotice(e.target.value)} />}</Field>
        <Field label={t("Story to show on the homepage")} hint={t("Paste the story's address. Leave it empty to let the site choose the one that helped most.")} error={errors.featured_story && t("We cannot find a public story with that address.")}>{(p) => <input {...p} value={story} onChange={(e) => setStory(e.target.value)} />}</Field>
        <div className="row"><button className="btn small solid" disabled={save.isPending || q.isPending}>{t("Save")}</button><span role="status">{save.isSuccess && t("Saved.")}</span></div>
      </form>
    </section>
  );
}

const USE: Record<string, string> = { paper: "Page background", sheet: "Sheets and boxes", ink: "Text and main buttons", violet: "Focus and accents", thread: "Security thread and emergency button", high: "High risk", careful: "Be careful", clear: "No warning found" };

function Colours() {
  const t = useT();
  const again = useRevalidator();
  const client = useQueryClient();
  const q = useQuery({ queryKey: ["look"], queryFn: () => api.get("/api/v1/desk/look/") });
  const [draft, setDraft] = useState<Record<string, Record<string, string>> | null>(null);
  const [mode, setMode] = useState("dark");
  const theme = draft ?? q.data?.theme;
  const save = useMutation({ mutationFn: () => api.post("/api/v1/desk/look/", { body: { theme: theme! } }), onSuccess: async (data) => { client.setQueryData(["look"], data); setDraft(null); await again.revalidate(); } });
  if (!theme || !q.data) return <p>{t("Loading...")}</p>;
  const now = theme[mode]!;
  const set = (name: string, value: string) => { save.reset(); setDraft({ ...theme, [mode]: { ...now, [name]: value } }); };
  const failing = ["light", "dark"].flatMap((m) => pairs(theme[m]!).filter((p) => !p.ok).map((p) => ({ ...p, mode: m })));
  const vars = Object.fromEntries(Object.entries(now).filter(([, v]) => HEX.test(v)).map(([k, v]) => [`--${k}`, v])) as CSSProperties;
  return (
    <section>
      <h2>{t("Colours")}</h2>
      <p className="muted">{t("A pair of colours that is hard to read cannot be saved. Text needs a contrast of 4.5 to 1.")}</p>
      <fieldset className="row" style={{ marginBottom: 18 }}><legend className="sr">{t("Which set")}</legend>
        {[["dark", "On screen"], ["light", "On printed paper"]].map(([m, label]) => <label key={m} className="row"><input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m!)} /> {t(label!)}</label>)}</fieldset>
      <div className="desk-two">
        <div className="swatches">
          {Object.keys(q.data.original.light!).map((name) => (
            <div key={name}><input type="color" aria-label={t(USE[name] ?? name)} value={HEX.test(now[name] ?? "") ? now[name] : "#000000"} onChange={(e) => set(name, e.target.value.toUpperCase())} />
              <label htmlFor={`c-${name}`}>{t(USE[name] ?? name)}</label><input id={`c-${name}`} className="num" value={now[name]} maxLength={7} spellCheck={false} onChange={(e) => set(name, e.target.value)} aria-invalid={!HEX.test(now[name] ?? "") || undefined} /></div>
          ))}
        </div>
        <div className="look-preview" style={vars} data-mode={mode}>
          <h3>{t("Hold it to the light before you pay")}</h3>
          <p>{t("Text on the page, with")} <span className="linkish">{t("a link")}</span> {t("and")} <span className="muted">{t("quiet words")}</span>.</p>
          <div className="sheet"><p style={{ color: "var(--high)" }}><strong>{t("High risk")}</strong></p><p style={{ color: "var(--careful)" }}><strong>{t("Be careful")}</strong></p><p style={{ color: "var(--clear)" }}><strong>{t("No warning found")}</strong></p><p style={{ color: "var(--violet)" }}>{t("Accent text")}</p></div>
          <p className="row"><span className="btn solid small">{t("Check it")}</span><span className="btn alarm small">{t("I was just scammed")}</span></p>
        </div>
      </div>
      <div role="status">{failing.length > 0 && <div className="note bad"><p><strong>{t("Too hard to read:")}</strong></p><ul>{failing.map((p) => <li key={p.mode + p.text + p.ground}>{t(p.mode === "light" ? "On printed paper" : "On screen")}: {t(USE[p.text]!)} / {t(USE[p.ground]!)}: {p.ratio ? `${p.ratio} : 1` : t("not a colour code")}</li>)}</ul></div>}</div>
      <div className="row" style={{ marginTop: 18 }}>
        <button type="button" className="btn small solid" disabled={!draft || failing.length > 0 || save.isPending} onClick={() => save.mutate()}>{t("Use these colours")}</button>
        <button type="button" className="btn small" onClick={() => { save.reset(); setDraft(q.data.original); }}>{t("Bring back the original")}</button>
        {draft && <button type="button" className="btn small quiet" onClick={() => setDraft(null)}>{t("Undo")}</button>}
        <span role="status">{save.isSuccess && t("Saved. The site uses them now.")}</span>{save.isError && <span className="error" role="alert">{(save.error as ApiError).fields?.theme || t("That did not go through. Try again.")}</span>}
      </div>
    </section>
  );
}
