/** Complaints a person follows. Kept only on this device: ScamGuard cannot see them, and no office reports back to us. */
export const PLACES = ["wallet", "gd", "cyber", "answer"] as const;
export type Place = (typeof PLACES)[number];
export type State = "todo" | "waiting" | "done";
export interface Step { state: State; date: string; ref: string; due: string; note: string }
export interface Complaint { id: string; title: string; lost: string; started: string; steps: Record<Place, Step>; closed: boolean }

const EMPTY: Step = { state: "todo", date: "", ref: "", due: "", note: "" };
export const start = (id: string, title: string, lost: string, today: string): Complaint =>
  ({ id, title, lost, started: today, closed: false, steps: Object.fromEntries(PLACES.map((p) => [p, { ...EMPTY }])) as Complaint["steps"] });

/** A calendar day on this device, not in London. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function addDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return dayOf(new Date(y!, m! - 1, d! + n));
}
/** Asking again after a few days is normal. These are our suggestion, not an office's promise. */
export const ASK_AGAIN: Record<Place, number> = { wallet: 3, gd: 7, cyber: 7, answer: 14 };

export function move(c: Complaint, place: Place, state: State, today: string): Complaint {
  const old = c.steps[place];
  const step = { ...old, state, date: state === "todo" ? "" : old.date || today, due: state === "waiting" ? old.due || addDays(today, ASK_AGAIN[place]) : "" };
  return { ...c, steps: { ...c.steps, [place]: step } };
}

export type Next = { kind: "ask"; place: Place; due: string; late: boolean } | { kind: "do"; place: Place } | { kind: "wait"; place: Place; due: string } | { kind: "finished" };
/** What to do now: first what is due, then what has not been started, then wait. */
export function next(c: Complaint, today: string): Next {
  if (c.closed) return { kind: "finished" };
  const waiting = PLACES.filter((p) => c.steps[p].state === "waiting" && c.steps[p].due).sort((a, b) => c.steps[a].due.localeCompare(c.steps[b].due));
  const first = waiting[0];
  if (first && c.steps[first].due <= today) return { kind: "ask", place: first, due: c.steps[first].due, late: c.steps[first].due < today };
  const todo = PLACES.find((p) => p !== "answer" && c.steps[p].state === "todo");
  if (todo) return { kind: "do", place: todo };
  if (first) return { kind: "wait", place: first, due: c.steps[first].due };
  return c.steps.answer.state === "done" ? { kind: "finished" } : { kind: "do", place: "answer" };
}

/** Whatever is on the device, however old or damaged, becomes a list we can draw. */
export function parse(raw: string | null): Complaint[] {
  try {
    const list = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.filter((c) => c && typeof c.id === "string" && typeof c.title === "string").map((c) => {
      const base = start(c.id, c.title, String(c.lost ?? ""), String(c.started ?? ""));
      for (const p of PLACES) for (const k of ["date", "ref", "due", "note"] as const) base.steps[p][k] = String(c.steps?.[p]?.[k] ?? "");
      for (const p of PLACES) if (["waiting", "done"].includes(c.steps?.[p]?.state)) base.steps[p].state = c.steps[p].state;
      return { ...base, closed: c.closed === true };
    });
  } catch { return []; }
}

const COMPLAINTS = "complaints", CODES = "story-codes";
export interface Kept { code: string; title: string }
export const kept = {
  complaints: () => { try { return parse(localStorage.getItem(COMPLAINTS)); } catch { return []; } },
  save: (list: Complaint[]) => { try { localStorage.setItem(COMPLAINTS, JSON.stringify(list)); return true; } catch { return false; } },
  codes: (): Kept[] => { try { const l = JSON.parse(localStorage.getItem(CODES) ?? "[]"); return Array.isArray(l) ? l.filter((x) => typeof x?.code === "string") : []; } catch { return []; } },
  saveCodes: (list: Kept[]) => { try { localStorage.setItem(CODES, JSON.stringify(list.slice(0, 50))); return true; } catch { return false; } },
};
