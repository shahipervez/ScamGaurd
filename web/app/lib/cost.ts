/** What a deal could cost if the requests go on. Plain addition: no chances, no prediction. */
export interface CostStep { kind: "now" | "fees" | "again"; amount: number; total: number }

export function costSteps({ now, fees, again, times }: { now: number; fees: number; again: number; times: number }): CostStep[] {
  const clean = (n: number) => (Number.isFinite(n) && n > 0 ? Math.min(n, 1e10) : 0);
  const out: CostStep[] = [];
  let total = 0;
  const add = (kind: CostStep["kind"], amount: number) => { if (amount) out.push({ kind, amount, total: (total += amount) }); };
  add("now", clean(now));
  add("fees", clean(fees));
  for (let i = 0; i < Math.min(8, Math.max(0, Math.floor(times))); i++) add("again", clean(again));
  return out;
}
