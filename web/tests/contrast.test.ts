import { expect, test } from "vitest";
import { pairs, ratio } from "../app/lib/contrast";

test("contrast matches the known values", () => {
  expect(ratio("#000000", "#FFFFFF")).toBe(21);
  expect(ratio("#777777", "#FFFFFF")).toBe(4.47); // the classic near miss
});
test("a faint text colour fails and a broken code is never accepted", () => {
  const good = { paper: "#E6EFEA", sheet: "#F7FAF8", ink: "#17324D", violet: "#5B3F8C", thread: "#B0246B", high: "#A3201B", careful: "#7A4B00", clear: "#1F5E46" };
  expect(pairs(good).every((p) => p.ok)).toBe(true);
  expect(pairs({ ...good, ink: "#C9D6CF" }).filter((p) => !p.ok)).toHaveLength(2);
  expect(pairs({ ...good, high: "red" }).filter((p) => !p.ok)).toHaveLength(2);
});
