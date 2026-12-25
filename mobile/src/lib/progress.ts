/** Emergency progress. A phone with little memory may close the app during the first call, so it is kept, but only for a day. */
export const DAY = 24 * 60 * 60 * 1000;
export type Kept = Record<string, { at: number; done: string[] }>;

/** Somebody being threatened may share the phone with the person doing it. That list is never written down. */
const mayKeep = (paid: string) => paid !== "threat";

export function fresh(kept: Kept, now: number): Kept {
  return Object.fromEntries(Object.entries(kept).filter(([paid, x]) => mayKeep(paid) && Array.isArray(x?.done) && x.at <= now && now - x.at < DAY));
}
export function mark(kept: Kept, paid: string, done: string[], now: number): Kept {
  const { [paid]: _old, ...rest } = fresh(kept, now);
  return done.length && mayKeep(paid) ? { ...rest, [paid]: { at: now, done } } : rest;
}
