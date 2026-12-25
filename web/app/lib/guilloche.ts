/** Original line-work, unique for each ID. Same numbers as backend/core/drawing.py, so shared pictures match the site. */
function random(seed: string) {
  let h = 2166136261;
  for (const b of new TextEncoder().encode(seed)) h = Math.imul(h ^ b, 16777619) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), h | 1);
    t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** SVG path data in a box from 0 to 200. */
export function rosette(seed: string, lines = 11, points = 132): string[] {
  const r = random(seed);
  const k1 = 6 + Math.floor(r() * 9), k2 = 3 + Math.floor(r() * 6);
  const a = 0.13 + r() * 0.09, b = 0.05 + r() * 0.07, base = 0.7 - r() * 0.08;
  const turn = r() * Math.PI * 2;
  return Array.from({ length: lines }, (_, i) => {
    const p = (i / lines) * Math.PI * 2;
    let d = "";
    for (let j = 0; j < points; j++) {
      const t = (j / points) * Math.PI * 2;
      const radius = base + a * Math.sin(k1 * t + p + turn) + b * Math.sin(k2 * t - 2 * p);
      d += `${j ? "L" : "M"}${(100 + 100 * radius * Math.cos(t)).toFixed(1)} ${(100 + 100 * radius * Math.sin(t)).toFixed(1)}`;
    }
    return d + "Z";
  });
}
