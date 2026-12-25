import { type CSSProperties, type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Schemas } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { arrange, type Segment, segments } from "~/lib/marks";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function Words({ parts, numbers }: { parts: Segment[]; numbers?: boolean }) {
  return (
    <>
      {parts.map((p) => (
        <span key={p.start}>
          {p.reasons.length ? <span className="mark" data-r={p.reasons.join(" ")} data-group={p.reasons[0]}>{p.text}</span> : p.text}
          {numbers && p.ends.map((i) => <sup key={i}>{i + 1}</sup>)}
        </span>
      ))}
    </>
  );
}

/** The message on security paper, with a band of light the reader can move. */
export function LightSheet({ text, reasons: all, note, aside, children }: { text: string; reasons: Schemas["Reason"][]; note?: string; aside?: ReactNode; children?: ReactNode }) {
  const t = useT();
  const { main: reasons, rest } = useMemo(() => arrange(all), [all]);
  const parts = useMemo(() => segments(text, reasons), [text, reasons]);
  const paper = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [light, setLight] = useState(0);
  const [phase, setPhase] = useState<"start" | "sweep" | "free">("start");
  const [lit, setLit] = useState<number | null>(null);

  /** Where a reason's first mark is, as a percentage across the sheet. */
  const place = (i: number) => {
    const mark = paper.current?.querySelector(`.base [data-r~="${i}"]`);
    if (!mark || !paper.current) return 50;
    const box = paper.current.getBoundingClientRect(), m = mark.getClientRects()[0] ?? mark.getBoundingClientRect();
    return Math.round(((m.left + Math.min(m.width, 160) / 2 - box.left) / box.width) * 100);
  };

  useEffect(() => {
    if (calm()) { setLight(reasons.length ? place(0) : 50); setPhase("free"); return; }
    const a = requestAnimationFrame(() => requestAnimationFrame(() => { setPhase("sweep"); setLight(108); }));
    const b = setTimeout(() => { setPhase("free"); setLight(reasons.length ? place(0) : 50); }, 1750);
    return () => { cancelAnimationFrame(a); clearTimeout(b); };
  }, [text, reasons]);

  // On wide screens each reason starts level with its words. Numbers do the same job on a phone.
  useIsoLayoutEffect(() => {
    const line = () => {
      const top = paper.current?.getBoundingClientRect().top ?? 0;
      let used = 0;
      list.current?.querySelectorAll<HTMLElement>(":scope > li").forEach((li, i) => {
        const mark = paper.current?.querySelector(`.base [data-r~="${i}"]`)?.getClientRects()[0];
        const push = mark ? Math.max(0, mark.top - top - 14 - used) : 0;
        li.style.setProperty("--push", `${Math.min(push, 260)}px`);
        used += Math.min(push, 260) + li.offsetHeight + 10;
      });
    };
    line();
    const watch = new ResizeObserver(line);
    if (paper.current) watch.observe(paper.current);
    return () => watch.disconnect();
  }, [parts]);

  const drag = (e: PointerEvent) => {
    if (phase !== "free" || (e.type === "pointermove" && !e.buttons && e.pointerType !== "touch")) return;
    const box = paper.current!.getBoundingClientRect();
    setLit(null);
    setLight(Math.round(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100))));
  };
  const show = (i: number) => { setLit(i); setLight(place(i)); };

  return (
    <div className="held" data-plain={!reasons.length || undefined}>
      <div className="held-sheet">
        <div className={`paper is-${phase}`} ref={paper} style={{ "--x": `${light}%` } as CSSProperties} data-lit={lit ?? undefined}
          onPointerDown={drag} onPointerMove={drag}>
          <i className="strip" aria-hidden="true" />
          {note && <p className="muted small paper-note">{note}</p>}
          <div className="layers" dir="auto">
            <p className="base"><Words parts={parts} numbers /></p>
            <p className="seen" aria-hidden="true"><Words parts={parts} numbers /></p>
            <p className="glow" aria-hidden="true"><Words parts={parts} numbers /></p>
          </div>
          <i className="beam" aria-hidden="true" />
        </div>
        {reasons.length > 0 && (
          <label className="lamp">
            <span>{t("Move the light")}</span>
            <input type="range" min={0} max={100} value={Math.min(100, light)} onChange={(e) => { setPhase("free"); setLit(null); setLight(+e.target.value); }} />
          </label>
        )}
      </div>
      <div className="held-side">
        {reasons.length > 0 && (
          <ol className="reasons" ref={list} aria-label={t("Reasons")}>
            {reasons.map((r, i) => (
              <li key={r.code} data-on={lit === i || undefined}>
                <button type="button" onClick={() => show(i)} disabled={!r.spans.length} aria-pressed={r.spans.length ? lit === i : undefined}>
                  <b className="n" aria-hidden="true">{i + 1}</b>
                  <span><strong>{t(r.title)}</strong><span className="why">{t(r.why)}</span></span>
                </button>
              </li>
            ))}
          </ol>
        )}
        {rest.length > 0 && (
          <details className="smaller">
            <summary>{t("Smaller signs: {n}", { n: rest.length })}</summary>
            <ul>{rest.map((r) => <li key={r.code}><strong>{t(r.title)}.</strong> {t(r.why)}</li>)}</ul>
          </details>
        )}
        {aside}
      </div>
      <div className="held-next">{children}</div>
    </div>
  );
}
