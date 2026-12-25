import { type PointerEvent, type ReactNode, useState } from "react";
import "~/styles/charts.css";
import { useFormat, useLocale, useT } from "~/lib/i18n";
import map from "~/lib/districts-map.json";

/** Community reports are always violet, news cases always ink, so the two are never mistaken for each other. */
type Source = "told" | "news";
export type Cell = { key: string; count: number | null };
const DISTRICTS = Object.entries(map.districts);
export const DISTRICT_NAMES: Record<string, { name: string; name_bn: string }> = map.districts;
const STEPS = [5, 10, 25, 100];
const level = (n: number) => STEPS.filter((s) => n >= s).length;

/** The same numbers in words, for screen readers, keyboards and anyone who prefers a list. */
function Table({ head, rows }: { head: [string, string]; rows: [ReactNode, ReactNode][] }) {
  const t = useT();
  return (
    <details className="as-table"><summary>{t("Show these numbers as a table")}</summary>
      <table><thead><tr><th scope="col">{head[0]}</th><th scope="col">{head[1]}</th></tr></thead>
        <tbody>{rows.map(([a, b], i) => <tr key={i}><th scope="row">{a}</th><td className="num">{b}</td></tr>)}</tbody></table>
    </details>
  );
}

/** Bangladesh by district. A district with fewer than 5 is drawn empty and says so. So is one that would give away a smaller district. */
export function DistrictMap({ cells, label }: { cells: Cell[]; label: string }) {
  const t = useT();
  const f = useFormat();
  const bn = useLocale() === "bn";
  const [at, setAt] = useState<string | null>(null);
  const counts = new Map(cells.map((c) => [c.key, c.count ?? 0]));
  const name = (k: string) => (bn ? DISTRICT_NAMES[k]?.name_bn : DISTRICT_NAMES[k]?.name) ?? k;
  const find = (e: PointerEvent) => setAt((e.target as Element).getAttribute("data-k"));
  const n = at ? counts.get(at) : undefined;
  return (
    <figure className="map">
      <div className="map-read" aria-hidden="true">
        {at ? <><strong>{name(at)}</strong><span>{n ? t("{n} reports", { n: f.number(n) }) : t("Too few reports to show a number safely.")}</span></>
          : <span>{t("Point at a district to read it.")}</span>}
      </div>
      <svg viewBox={`-6 -6 ${map.width + 12} ${map.height + 12}`} role="img" aria-label={label} onPointerMove={find} onPointerDown={find} onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}>
        {DISTRICTS.map(([k, d]) => <path key={k} data-k={k} data-level={level(counts.get(k) ?? 0) || undefined} data-at={at === k || undefined} d={d.d} />)}
      </svg>
      <ul className="map-key" aria-label={t("Reports in a district")}>
        <li><i />{t("Too few to show")}</li>
        {STEPS.map((s, i) => <li key={s}><i data-level={i + 1} />{STEPS[i + 1] ? `${f.number(s)}–${f.number(STEPS[i + 1]! - 1)}` : t("{n} or more", { n: f.number(s) })}</li>)}
      </ul>
      {cells.length > 0 && <Table head={[t("District"), t("Reports")]} rows={cells.map((c) => [name(c.key), f.number(c.count ?? 0)])} />}
      <figcaption className="small muted">{t("District shapes:")} <a href="https://www.geoboundaries.org" rel="noopener external">geoBoundaries</a>, CC BY 4.0.</figcaption>
    </figure>
  );
}

const clean = (max: number) => {
  const p = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  return [1, 2, 4, 5, 10].map((m) => m * p).find((x) => x >= max && x % 2 === 0) ?? 10 * p;
};

/** Twelve months of one measure. A month with too few people keeps its place but shows no bar. */
export function Months({ cells, title, value, kind = "number", source = "told" }: { cells: Cell[]; title: string; value: string; kind?: "number" | "taka"; source?: Source }) {
  const t = useT();
  const f = useFormat();
  const locale = useLocale() === "bn" ? "bn-BD" : "en-GB";
  const [at, setAt] = useState<number | null>(null);
  const top = clean(Math.max(...cells.map((c) => c.count ?? 0), 1));
  const show = (n: number) => (kind === "taka" ? f.taka(n) : f.number(n));
  const short = (n: number) => (kind === "taka" ? "৳" : "") + new Intl.NumberFormat(locale === "bn-BD" ? locale : "en-IN", { notation: "compact" }).format(n);
  const month = (key: string, style: "short" | "long") => new Intl.DateTimeFormat(locale, { month: style, ...(style === "long" ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));
  const words = (c: Cell) => (c.count === null ? t("too few to show") : show(c.count));
  const now = at === null ? null : cells[at];
  return (
    <figure className="months" data-source={source}>
      <figcaption><h4>{title}</h4><p className="small" aria-hidden="true">{now ? <><strong>{words(now)}</strong> {month(now.key, "long")}</> : <span className="muted">{value}</span>}</p></figcaption>
      <div className="plot" aria-hidden="true" onPointerLeave={() => setAt(null)}>
        <span className="tick" style={{ bottom: "100%" }}>{short(top)}</span><span className="tick" style={{ bottom: "50%" }}>{short(top / 2)}</span><span className="tick" style={{ bottom: 0 }}>{short(0)}</span>
        {cells.map((c, i) => (
          <div key={c.key} className="slot" data-at={at === i || undefined} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
            {c.count === null ? <b className="few" /> : <b style={{ height: `${(c.count / top) * 100}%` }} />}
          </div>
        ))}
      </div>
      <div className="axis" aria-hidden="true">{cells.map((c, i) => <span key={c.key} data-odd={i % 2 || undefined}>{month(c.key, "short")}</span>)}</div>
      <Table head={[t("Month"), value]} rows={cells.map((c) => [month(c.key, "long"), words(c)])} />
    </figure>
  );
}

/** Ranked bars. Every bar carries its own number, so there is nothing to hover for. */
export function Ranked({ rows: all, title, source = "told" }: { rows: { key: string; label: ReactNode; count: number }[]; title: string; source?: Source }) {
  const t = useT();
  const f = useFormat();
  const rows = all.length > 7 ? [...all.slice(0, 6), { key: "rest", label: t("{n} other kinds", { n: f.number(all.length - 6) }), count: all.slice(6).reduce((n, r) => n + r.count, 0) }] : all;
  const top = Math.max(...rows.map((r) => r.count), 1);
  return (
    <figure className="ranked" data-source={source}>
      <figcaption><h4>{title}</h4></figcaption>
      <ul>{rows.map((r) => <li key={r.key}><span>{r.label}</span><b className="num">{f.number(r.count)}</b><i style={{ width: `${(r.count / top) * 100}%` }} /></li>)}</ul>
    </figure>
  );
}
