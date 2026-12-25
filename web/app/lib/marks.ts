export interface Marked { spans: number[][] }
export interface Segment { text: string; start: number; reasons: number[]; ends: number[] }

/** Cut a text at every mark's edge. `reasons` are the marks covering a piece; `ends` are those whose number is printed after it. */
export function segments(text: string, reasons: Marked[]): Segment[] {
  const spans = reasons.flatMap((r, i) => r.spans.map(([a, b]) => ({ a: Math.max(0, a!), b: Math.min(text.length, b!), i }))).filter((s) => s.b > s.a);
  const edges = [...new Set([0, text.length, ...spans.flatMap((s) => [s.a, s.b])])].sort((x, y) => x - y);
  const out: Segment[] = [];
  for (let k = 0; k + 1 < edges.length; k++) {
    const [a, b] = [edges[k]!, edges[k + 1]!];
    out.push({
      text: text.slice(a, b), start: a,
      reasons: [...new Set(spans.filter((s) => s.a <= a && s.b >= b).map((s) => s.i))],
      ends: [...new Set(spans.filter((s) => s.b === b).map((s) => s.i))].sort((x, y) => x - y),
    });
  }
  return out;
}

/** Show the strongest few, in the order they appear in the text, so numbers run 1, 2, 3 as you read. */
export function arrange<R extends Marked>(reasons: R[], most = 5): { main: R[]; rest: R[] } {
  const first = (r: R) => Math.min(...r.spans.map((s) => s[0]!), Number.MAX_SAFE_INTEGER);
  return { main: reasons.slice(0, most).sort((a, b) => first(a) - first(b)), rest: reasons.slice(most) };
}
