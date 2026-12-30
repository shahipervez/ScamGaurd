/** Places a deal in the sky: the pieces stand around the edge, and each finding hangs between the pieces it connects. */
export interface Star { x: number; y: number }
export interface Sky { pieces: Record<string, Star>; findings: Star[] }

export function sky(pieces: string[], findings: string[][], w: number, h: number): Sky {
  const cx = w / 2, cy = h / 2, rx = w / 2 - 84, ry = h / 2 - 48;
  const at: Record<string, Star> = {};
  pieces.forEach((p, i) => {
    const a = (i / pieces.length) * Math.PI * 2 - Math.PI / 2 - (pieces.length === 2 ? Math.PI / 2 : 0);
    at[p] = { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
  });
  // Three pieces make a triangle that leaves the bottom empty, so the shape is stretched to fill the sky.
  const ys = Object.values(at).map((p) => p.y), low = Math.min(...ys), high = Math.max(...ys);
  if (high - low > 1) for (const p of Object.values(at)) p.y = 56 + ((p.y - low) / (high - low)) * (h - 112);
  const home = findings.map((links, i) => {
    const near = [...new Set(links)].map((p) => at[p]).filter((p): p is Star => !!p);
    const turn = i * 2.399963; // the golden angle spreads those that share the same pieces
    if (!near.length) return { x: cx + Math.cos(turn) * rx * 0.62, y: cy + Math.sin(turn) * ry * 0.62 };
    const mx = near.reduce((s, p) => s + p.x, 0) / near.length, my = near.reduce((s, p) => s + p.y, 0) / near.length;
    const pull = near.length === 1 ? 0.5 : 0.86;
    return { x: cx + (mx - cx) * pull + Math.cos(turn) * rx * 0.22, y: cy + (my - cy) * pull + Math.sin(turn) * ry * 0.26 };
  });
  const stars = home.map((p) => ({ ...p }));
  // Push apart until no two touch, and keep the centre and the pieces free.
  const flat = w > h ? 0.58 : 1; // on a wide sky each star carries a name, so neighbours need more room sideways
  const gap = Math.min(68, Math.sqrt((w * h) / Math.max(6, findings.length * 3.4)));
  for (let round = 0; round < 160; round++) {
    stars.forEach((s, i) => {
      s.x += (home[i]!.x - s.x) * 0.03; s.y += (home[i]!.y - s.y) * 0.03;
      const others = [...stars.filter((_, j) => j !== i).map((o) => ({ ...o, d: gap })), ...Object.values(at).map((o) => ({ ...o, d: gap + 14 })), { x: cx, y: cy, d: Math.min(74, h * 0.17) }];
      for (const o of others) {
        const dx = (s.x - o.x || 0.01 * (i + 1)) * flat, dy = s.y - o.y || 0.01, d = Math.hypot(dx, dy);
        if (d < o.d) { s.x += ((dx / d) * (o.d - d) * 0.5) / flat; s.y += (dy / d) * (o.d - d) * 0.5; }
      }
      s.x = Math.min(w - 26, Math.max(26, s.x)); s.y = Math.min(h - 26, Math.max(26, s.y));
    });
  }
  return { pieces: at, findings: stars };
}
