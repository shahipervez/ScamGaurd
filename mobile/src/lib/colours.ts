/** The same tokens as web/app/styles/tokens.css. tests/colours.test.ts fails when the two differ. */
const DAY = { paper: "#E6EFEA", sheet: "#F7FAF8", ink: "#17324D", violet: "#5B3F8C", thread: "#B0246B", high: "#A3201B", careful: "#7A4B00", clear: "#1F5E46", beam: "#fff7c9" };
const LAMP: typeof DAY = { paper: "#1C1446", sheet: "#2A2060", ink: "#E9E6FA", violet: "#F6E27A", thread: "#FF9CCB", high: "#FFA79C", careful: "#F6E27A", clear: "#8DF5B5", beam: "#3d2fb4" };

/** `part` percent of a over b, as CSS color-mix does. */
export function mix(a: string, part: number, b: string) {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round((at(a, i) * part + at(b, i) * (100 - part)) / 100).toString(16).padStart(2, "0")).join("")}`;
}
const complete = (c: typeof DAY, mark: string) => ({
  ...c, muted: mix(c.ink, 80, c.paper), line: mix(c.ink, 22, c.paper), control: mix(c.ink, 62, c.sheet), wash: mix(c.ink, 6, c.sheet), mark: mix(mark, 24, c.sheet),
});
export const colours = { light: complete(DAY, DAY.thread), dark: complete(LAMP, LAMP.clear) };
export type Colours = typeof colours.light;
