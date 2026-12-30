type Cell = { key: string; count: number | null };
export interface Rise { key: string; now: number; before: number; trend: "up" | "down" | "same" | "few" }

/** The last 30 days against a usual month before them. `quarter` counts the last 90 days, so the 60 days before are what is left, halved.
    Under five cases in all, a change means nothing, and we say so. */
export function rising(month: Cell[], quarter: Cell[]): Rise[] {
  const recent = new Map(month.map((c) => [c.key, c.count ?? 0]));
  const order = { up: 0, same: 1, down: 2, few: 3 };
  return quarter.map(({ key, count }): Rise => {
    const all = count ?? 0, now = Math.min(recent.get(key) ?? 0, all), before = (all - now) / 2;
    const trend = all < 5 ? "few" : now >= before * 1.5 && now - before >= 2 ? "up" : now <= before / 1.5 && before - now >= 2 ? "down" : "same";
    return { key, now, before, trend };
  }).sort((a, b) => order[a.trend] - order[b.trend] || b.now - b.before - (a.now - a.before) || b.now - a.now);
}

/** Rows for a spreadsheet. A cell that starts like a formula is kept as plain text. */
export const csv = (rows: (string | number)[][]) => "\uFEFF" + rows.map((r) => r.map((v) => {
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(",")).join("\r\n") + "\r\n";
