import type { ReactNode } from "react";
import "~/styles/sky.css";

/** The same stars on the server and in the browser, so nothing jumps when the page wakes. */
function scatter(seed: number, n: number) {
  let s = seed;
  const next = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, (_, i) => ({ x: +(next() * 100).toFixed(2), y: +(next() * 100).toFixed(2), size: +(0.6 + next() * 1.1).toFixed(2), cross: next() > 0.62, blink: next() > 0.6, i }));
}
const STARS = scatter(4711, 64);

/** A red sky over a black planet. `below` turns it over: the planet hangs above and the light is under it. */
export function Sky({ children, below = false, className = "" }: { children: ReactNode; below?: boolean; className?: string }) {
  return (
    <div className={`sky ${className}`} data-below={below || undefined}>
      <div className="sky-back" aria-hidden="true">
        <i className="sky-rays" />
        <svg className="sky-stars" width="100%" height="100%">
          {STARS.map((s) => (
            <svg key={s.i} x={`${s.x}%`} y={`${s.y}%`} overflow="visible" className={s.blink ? "blink" : undefined} style={s.blink ? { animationDelay: `${-(s.i % 7) * 0.9}s` } : undefined}>
              {s.cross ? <path d={`M${-3 * s.size} 0H${3 * s.size}M0 ${-3 * s.size}V${3 * s.size}`} /> : <circle r={s.size * 0.75} />}
            </svg>
          ))}
        </svg>
        <i className="planet" />
      </div>
      {children}
    </div>
  );
}

/** The small dark square with an arrow at the end of a main button. */
export const Go = () => (
  <i className="go" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M2.5 8h10M8.5 3.8 12.8 8l-4.3 4.2" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg></i>
);
