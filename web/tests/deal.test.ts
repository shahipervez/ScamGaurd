import { describe, expect, it } from "vitest";
import { sky } from "../app/lib/constellation";
import { costSteps } from "../app/lib/cost";

describe("what it could cost", () => {
  it("only adds what was typed in", () => {
    expect(costSteps({ now: 5000, fees: 450, again: 1000, times: 2 }).map((s) => s.total)).toEqual([5000, 5450, 6450, 7450]);
  });
  it("ignores empty and strange numbers", () => {
    expect(costSteps({ now: NaN, fees: -5, again: 0, times: 3 })).toEqual([]);
    expect(costSteps({ now: 1, fees: 0, again: 1, times: 99 })).toHaveLength(9);
  });
});

describe("the constellation", () => {
  it("keeps every star apart and inside", () => {
    const links = Array.from({ length: 14 }, (_, i) => (i % 3 ? ["listing", "chat"] : i % 2 ? ["chat", "payment"] : []));
    for (const [w, h] of [[1000, 560], [360, 520]] as const) {
      const s = sky(["listing", "chat", "invoice", "payment"], links, w, h).findings;
      for (const [i, a] of s.entries()) {
        expect(a.x).toBeGreaterThan(20); expect(a.x).toBeLessThan(w - 20);
        for (const b of s.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(24);
      }
    }
  });
});
