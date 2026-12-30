import { type RefObject, useEffect, useImperativeHandle, useRef, useState } from "react";
import map from "~/aether/aether-map.png?url";
import still from "~/aether/aether-still.webp";
import portrait from "~/aether/aether.webp?url";
import type { Frame, Mood, Scene } from "~/aether/scene";

/** What AETHER has found. It colours its light: a pale ember at rest, green, amber or red after a check. */
export type Found = "rest" | "none" | "careful" | "high" | "help";
export interface AetherHandle { swallow(from: HTMLElement, text: string): void }

/** The living portrait. It is decoration: a still picture stands in until it wakes, and for good where WebGL is missing. */
export function Aether({ mood, found, frame, only, ref, className = "" }: { mood: Mood; found: Found; frame: Frame; only?: string; ref?: RefObject<AetherHandle | null>; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const [awake, setAwake] = useState(false);
  const tint = () => getComputedStyle(canvas.current!).getPropertyValue(`--aether-${found}`).trim();
  const strength = found === "rest" ? 0.9 : found === "help" ? 0.45 : found === "high" ? 1 : 0.85;
  const latest = useRef({ mood, found, frame });
  latest.current = { mood, found, frame };

  useEffect(() => {
    const el = canvas.current!;
    if (only && !matchMedia(only).matches) return;
    let gone = false;
    const seer = new IntersectionObserver(([x]) => {
      if (!x?.isIntersecting) return;
      seer.disconnect();
      void import("~/aether/scene")
        .then(({ wake }) => gone ? null : wake(el, portrait, map, { look: { mood: latest.current.mood, tint: tint(), strength }, frame: latest.current.frame }))
        .then((s) => { if (!s) return; if (gone) s.stop(); else { scene.current = s; setAwake(true); } })
        .catch(() => { /* The still picture stays. */ });
    }, { rootMargin: "200px" });
    seer.observe(el);
    const lost = () => setAwake(false);
    el.addEventListener("webglcontextlost", lost);
    return () => { gone = true; seer.disconnect(); el.removeEventListener("webglcontextlost", lost); scene.current?.stop(); scene.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it wakes once
  }, []);
  useEffect(() => { scene.current?.look({ mood, tint: tint(), strength }); }, [mood, found, awake]);
  useEffect(() => { scene.current?.frame(frame); }, [frame.x, frame.y, frame.zoom, frame.eyes, awake]);
  useImperativeHandle(ref, () => ({ swallow: (from, text) => { if (canvas.current) scene.current?.swallow(ink(canvas.current, from, text)); } }), []);

  return (
    <div className={`aether-body ${className}`} data-awake={awake || undefined} data-found={found} aria-hidden="true">
      <img src={still} alt="" width={520} height={493} />
      <canvas ref={canvas} />
    </div>
  );
}

/** The person's own words as points of light, placed where the words are on the screen. */
function ink(canvas: HTMLCanvasElement, from: HTMLElement, text: string) {
  const box = from.getBoundingClientRect(), stage = canvas.getBoundingClientRect();
  const page = document.createElement("canvas");
  const w = page.width = Math.max(40, Math.min(700, Math.round(box.width))), h = page.height = Math.max(24, Math.min(320, Math.round(box.height)));
  const pen = page.getContext("2d", { willReadFrequently: true })!;
  pen.font = `600 17px ${getComputedStyle(from).fontFamily}`;
  pen.textBaseline = "top";
  let line = "", y = 10;
  for (const word of text.replace(/\s+/g, " ").slice(0, 700).split(" ")) {
    if (line && pen.measureText(`${line} ${word}`).width > w - 24) { pen.fillText(line, 12, y); line = word; y += 25; if (y > h - 20) { line = ""; break; } }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) pen.fillText(line, 12, y);
  const px = pen.getImageData(0, 0, w, h).data, all: number[] = [];
  for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) if (px[(j * w + i) * 4 + 3]! > 110) all.push(i, j);
  const keep = Math.min(2600, all.length / 2), out = new Float32Array(keep * 2), step = all.length / 2 / Math.max(1, keep);
  for (let k = 0; k < keep; k++) {
    const at = Math.floor(k * step) * 2;
    out[k * 2] = (box.left - stage.left + all[at]!) / stage.width;
    out[k * 2 + 1] = (box.top - stage.top + all[at + 1]!) / stage.height;
  }
  return out;
}

/** Two eyes in a hood: the small form of AETHER, for buttons and headings. */
export function Eyes({ size = 44 }: { size?: number }) {
  return (
    <svg className="eyes" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <circle cx="24" cy="24" r="23" className="eyes-sky" />
      <path className="eyes-hood" d="M24 5c-9 0-14 8-14 18 0 6-3 10-5 14a23 23 0 0 0 38 0c-2-4-5-8-5-14C38 13 33 5 24 5Z" />
      <path className="eyes-dark" d="M24 11c-6 0-9 6-9 13 0 6 4 12 9 12s9-6 9-12c0-7-3-13-9-13Z" />
      <g className="eyes-lit"><ellipse cx="20" cy="23" rx="2.9" ry="1.7" /><ellipse cx="28" cy="23" rx="2.9" ry="1.7" /></g>
    </svg>
  );
}
