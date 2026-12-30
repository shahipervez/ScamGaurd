import { useState } from "react";
import { Link } from "react-router";
import { Field } from "~/components/Field";
import { api, type ApiError } from "~/lib/api";
import { useFormat, useT } from "~/lib/i18n";
import { useRoot } from "~/root";

export interface Kept { owner: string; code: string; until: string; title: string }
const KEY = "passports";
/** The owner's codes stay on this device. */
export const kept = (): Kept[] => { try { return (JSON.parse(localStorage.getItem(KEY) ?? "[]") as Kept[]).filter((x) => new Date(x.until) > new Date()); } catch { return []; } };
export const keep = (all: Kept[]) => { try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, 20))); } catch { /* private mode */ } };

/** Evidence passport: a covered copy behind a private link, for one person you trust. */
export function Passport({ pieces, me }: { pieces: object[]; me: string }) {
  const t = useT();
  const f = useFormat();
  const base = useRoot()?.publicUrl ?? "";
  const [form, setForm] = useState({ title: "", note: "", quotes: true, hours: 24 });
  const [state, setState] = useState<{ busy?: boolean; error?: string; made?: Kept; copied?: boolean }>({});
  const make = async () => {
    setState({ busy: true });
    try {
      const x = await api.post("/api/v1/deals/share/", { body: { pieces, me, ...form } });
      const made = { owner: x.owner, code: x.code, until: x.expires_at, title: form.title };
      keep([made, ...kept()]);
      setState({ made });
    } catch (e) { setState({ error: (e as ApiError).status === 429 ? t("You have made many links. Try again in an hour.") : t("The link was not made. Try again.") }); }
  };
  const url = state.made && `${base || location.origin}/passport#${state.made.code}`;
  const send = async () => {
    const data = { title: t("Can you look at this before I pay?"), url: url! };
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(url!); setState((s) => ({ ...s, copied: true })); } } catch { /* closed */ }
  };
  return (
    <section className="passport-make" aria-labelledby="second">
      <h2 id="second">{t("Ask someone you trust")}</h2>
      {!state.made ? (
        <>
          <p>{t("Make a private link for your brother, your mother or a friend. They see what does not match and can answer, without an account. You can close it at any time.")}</p>
          <div className="two">
            <Field label={t("What are you buying?")}>{(p) => <input {...p} maxLength={100} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />}</Field>
            <Field label={t("The link ends after")}>{(p) => <select {...p} value={form.hours} onChange={(e) => setForm({ ...form, hours: +e.target.value })}>{([[1, "1 hour"], [24, "1 day"], [72, "3 days"], [168, "7 days"]] as const).map(([h, label]) => <option key={h} value={h}>{t(label)}</option>)}</select>}</Field>
          </div>
          <Field label={t("A question for them")}>{(p) => <input {...p} maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />}</Field>
          <label className="check"><input type="checkbox" checked={form.quotes} onChange={(e) => setForm({ ...form, quotes: e.target.checked })} /><span>{t("Show them the exact lines from the chat. Phone numbers, names and addresses are covered first.")}</span></label>
          <button type="button" className="btn solid" disabled={state.busy} onClick={make}>{state.busy ? t("Covering private details...") : t("Make the link")}</button>
          {state.error && <p className="error" role="alert">{state.error}</p>}
        </>
      ) : (
        <div className="sheet" role="status">
          <p><strong>{t("The link is ready. It ends on {date}.", { date: f.date(state.made.until, true) })}</strong></p>
          <p className="link">{url}</p>
          <div className="row"><button type="button" className="btn solid" onClick={send}>{state.copied ? t("Copied") : t("Send it")}</button><Link className="btn" to="/passport">{t("See answers or close it")}</Link></div>
        </div>
      )}
    </section>
  );
}
