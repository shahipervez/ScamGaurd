import { expect, test } from "vitest";
import emergency from "../src/data/emergency.json";
import { DAY, fresh, mark } from "../src/lib/progress";

test("emergency progress is kept for a day, then dropped", () => {
  const kept = mark({}, "nagad", ["wallet"], 1000);
  expect(fresh(kept, 1000 + DAY - 1).nagad?.done).toEqual(["wallet"]);
  expect(fresh(kept, 1000 + DAY)).toEqual({});
  expect(mark(kept, "nagad", [], 2000)).toEqual({}); // cleared
});
test("nothing is written down for somebody who is being threatened", () => {
  expect(emergency.choices.map((c) => c.slug)).toContain("threat");
  expect(mark({}, "threat", ["safe"], 1000)).toEqual({});
});
