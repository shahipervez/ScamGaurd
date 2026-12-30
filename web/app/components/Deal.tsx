import { useId, useMemo, useState } from "react";
import { type Schemas } from "~/lib/api";
import { sky } from "~/lib/constellation";
import { costSteps } from "~/lib/cost";
import { useFormat, useT } from "~/lib/i18n";
import { OPINION, PIECE, PROMISE } from "~/lib/labels";
import still from "~/aether/aether-still.webp";

export type Finding = Schemas["Finding"];
export type Deal = Pick<Schemas["DealResult"], "pieces" | "findings" | "ledger" | "tricks">;

/** Findings a person should act on come first; what agrees is counted, and listed at the end. */
export const split = (all: Finding[]) => ({ wrong: all.filter((f) => f.status === "mismatched"), open: all.filter((f) => f.status === "unknown"), good: all.filter((f) => f.status === "matched") });

export function Counts({ findings }: { findings: Finding[] }) {
  const t = useT();
  const f = useFormat();
  const { wrong, open, good } = split(findings);
  return (
    <ul className="counts">
      <li data-status="mismatched"><strong>{f.number(wrong.length)}</strong> {wrong.length === 1 ? t("thing does not match") : t("things do not match")}</li>
      <li data-status="unknown"><strong>{f.number(open.length)}</strong> {t("not said yet")}</li>
      <li data-status="matched"><strong>{f.number(good.length)}</strong> {good.length === 1 ? t("agrees") : t("agree")}</li>
    </ul>
  );
}

/** The whole deal as one picture. Lines and marks also differ in shape, so colour is never the only sign. The list below says the same in words. */
export function Constellation({ deal, chosen, choose }: { deal: Deal; chosen: string; choose: (id: string) => void }) {
  const t = useT();
  const shown = [...split(deal.findings).wrong, ...split(deal.findings).open, ...split(deal.findings).good].slice(0, 18);
  return (
    <div className="void constellation">
      <img src={still} alt="" loading="lazy" />
      {([["wide", 1040, 560], ["tall", 380, 560]] as const).map(([name, w, h]) => <Chart key={name} {...{ name, w, h, deal, shown, chosen, choose }} />)}
      <ul className="legend"><li data-status="mismatched">{t("Does not match")}</li><li data-status="unknown">{t("Not said yet")}</li><li data-status="matched">{t("Agrees")}</li></ul>
    </div>
  );
}

function Chart({ name, w, h, deal, shown, chosen, choose }: { name: string; w: number; h: number; deal: Deal; shown: Finding[]; chosen: string; choose: (id: string) => void }) {
  const t = useT();
  const place = useMemo(() => sky(deal.pieces, shown.map((f) => f.seen.map((s) => s.piece)), w, h), [deal, w, h]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <svg className={`sky ${name}`} viewBox={`0 0 ${w} ${h}`} role="group" aria-label={t("How the pieces of this deal fit together")}>
      {shown.map((f, i) => [...new Set(f.seen.map((s) => s.piece))].map((p) => {
        const a = place.pieces[p], b = place.findings[i]!;
        return a && <line key={f.code + f.field + p} className="tie" data-status={f.status} data-on={chosen === f.code + f.field || undefined} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
      }))}
      {deal.pieces.map((p) => {
        const s = place.pieces[p]!;
        return <g key={p} className="piece-star" transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`}><path d="M0-15 3-3 15 0 3 3 0 15-3 3-15 0-3-3Z" /><text y={s.y > h / 2 ? 33 : -22} textAnchor="middle">{t(PIECE[p] ?? p)}</text></g>;
      })}
      {shown.map((f, i) => {
        const s = place.findings[i]!, id = f.code + f.field;
        return (
          <g key={id} transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`}><a href={`#f-${id}`} className="finding-star" data-status={f.status} data-on={chosen === id || undefined}
            onClick={() => choose(id)} aria-label={`${PROMISE[f.field] ?? f.field}: ${t(f.title)}`}>
            <circle r="17" />
            {f.status === "mismatched" && <path d="M-5-5 5 5M5-5-5 5" />}{f.status === "matched" && <path d="M-6 0-2 5 6-5" />}{f.status === "unknown" && <path d="M-4-3a4 4 0 1 1 5.5 3.7C0 1.5 0 2.5 0 3.5M0 7v.5" />}
            {name === "wide" && <text y="33" textAnchor="middle">{t(PROMISE[f.field] ?? f.field)}</text>}
          </a></g>
        );
      })}
    </svg>
  );
}

/** Both sides of each difference, word for word. */
export function Findings({ deal, chosen, notes = [] }: { deal: Deal; chosen?: string; notes?: Schemas["SharedDeal"]["notes"] }) {
  const t = useT();
  const [bn, setBn] = useState(false);
  const { wrong, open, good } = split(deal.findings);
  const Row = ({ f }: { f: Finding }) => {
    const id = f.code + f.field;
    return (
      <li id={`f-${id}`} data-status={f.status} data-on={chosen === id || undefined}>
        <h3 lang={bn ? "bn" : undefined}><span className="what">{t(PROMISE[f.field] ?? f.field)}</span>{bn ? f.title_bn : t(f.title)}</h3>
        {f.seen.length > 0 && <div className="sides">{f.seen.map((s, i) => <div key={i}><span className="muted small">{t(PIECE[s.piece] ?? s.piece)}{s.when && `, ${s.when}`}</span><strong>{t(s.shown)}</strong>{s.quote && <q dir="auto">{s.quote}</q>}</div>)}</div>}
        {f.status !== "matched" && <p lang={bn ? "bn" : undefined}>{bn ? f.why_bn : t(f.why)}</p>}
        <Notes notes={notes.filter((n) => n.about === id)} />
      </li>
    );
  };
  return (
    <section className="findings" aria-labelledby="findings">
      <div className="section-head"><h2 id="findings">{wrong.length ? t("What does not match") : t("Nothing contradicts itself so far")}</h2>
        <button type="button" className="btn small" lang={bn ? "en" : "bn"} onClick={() => setBn(!bn)}>{bn ? "English" : "বাংলা"}</button></div>
      <p className="muted">{wrong.length ? t("A difference is not proof of a scam. Prices and plans change. It is a reason to ask before you pay.") : t("That does not prove the seller is genuine. Look at what nobody has said yet.")}</p>
      {wrong.length > 0 && <ol>{wrong.map((f) => <Row key={f.code + f.field} f={f} />)}</ol>}
      {open.length > 0 && <><h2 className="sub">{t("Nobody has said this yet")}</h2><ul>{open.map((f) => <Row key={f.code + f.field} f={f} />)}</ul></>}
      {good.length > 0 && <details><summary>{t("What agrees")}</summary><ul>{good.map((f) => <Row key={f.code + f.field} f={f} />)}</ul></details>}
    </section>
  );
}

export function Notes({ notes }: { notes: Schemas["SharedDeal"]["notes"] }) {
  const t = useT();
  return notes.map((n) => <p key={n.created_at} className="opinion" data-mark={n.mark}><strong>{n.name || t("Someone you asked")}: {t(OPINION[n.mark]!)}</strong>{n.text && <> {n.text}</>}</p>);
}

/** PromiseLedger: each promise as a thread, with a knot where it changed. */
export function Ledger({ deal }: { deal: Deal }) {
  const t = useT();
  const rows = [...deal.ledger].sort((a, b) => Number(b.moments.some((m) => m.changed)) - Number(a.moments.some((m) => m.changed)));
  if (!rows.length) return null;
  return (
    <section aria-labelledby="ledger" className="ledger">
      <h2 id="ledger">{t("What was promised, in order")}</h2>
      <dl>
        {rows.map((r) => (
          <div key={r.field} data-changed={r.moments.some((m) => m.changed) || undefined}>
            <dt>{t(PROMISE[r.field] ?? r.field)}</dt>
            <dd><ol>{r.moments.map((m, i) => (
              <li key={i} data-worse={m.worse || undefined}><strong>{t(m.shown)}</strong>{m.changed && <span className="tag">{m.worse ? t("Worse for you") : t("Changed")}</span>}
                <span className="muted small">{t(PIECE[m.piece] ?? m.piece)}{m.when && `, ${m.when}`}</span>{m.quote && <q dir="auto">{m.quote}</q>}</li>))}</ol></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** ScamCost: adds up what was asked, and what it becomes if they ask again. */
export function Cost({ now: first, fees: named }: { now: number; fees: number }) {
  const t = useT();
  const f = useFormat();
  const id = useId();
  const [now, setNow] = useState(String(first || ""));
  const [fees, setFees] = useState(String(named || ""));
  const [again, setAgain] = useState(String(named || Math.round((first || 0) * 0.1) || ""));
  const [times, setTimes] = useState(2);
  const steps = costSteps({ now: +now, fees: +fees, again: +again, times });
  const most = steps.at(-1)?.total ?? 1;
  const name = { now: t("You pay now"), fees: t("Charges they already named"), again: t("They ask once more") };
  return (
    <section aria-labelledby={`${id}h`} className="cost">
      <h2 id={`${id}h`}>{t("What this could become")}</h2>
      <p className="muted">{t("One small payment often leads to another: a release charge, a courier fee, a tax. This only adds up the numbers you see here. It is an example, not a prediction.")}</p>
      <div className="cost-in">
        {([["n", t("They ask now (taka)"), now, setNow], ["f", t("Other charges they named"), fees, setFees], ["a", t("If each new request is"), again, setAgain]] as const).map(([k, label, value, set]) => (
          <div className="field" key={k}><label htmlFor={id + k}>{label}</label><input id={id + k} inputMode="numeric" value={value} onChange={(e) => set(e.target.value.replace(/[^\d.]/g, ""))} /></div>
        ))}
        <div className="field"><label htmlFor={`${id}t`}>{t("and it comes {n} more times", { n: f.number(times) })}</label><input id={`${id}t`} type="range" min={0} max={6} value={times} onChange={(e) => setTimes(+e.target.value)} /></div>
      </div>
      {steps.length > 0 && (
        <>
          <ol className="climb">
            {steps.map((s, i) => <li key={i} data-kind={s.kind} style={{ "--from": `${((s.total - s.amount) / most) * 100}%`, "--size": `${(s.amount / most) * 100}%` } as React.CSSProperties}><span>{name[s.kind]}</span><i aria-hidden="true" /><strong className="num">{f.taka(s.total)}</strong></li>)}
          </ol>
          <p className="cost-end">{t("You would have paid {amount}, and you would still be waiting.", { amount: f.taka(most) })}</p>
        </>
      )}
    </section>
  );
}
