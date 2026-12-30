import { describe, expect, it } from "vitest";
import { csv, rising } from "../app/lib/rising";
import { addDays, move, next, parse, start } from "../app/lib/tracker";

const today = "2026-12-31";
const fresh = () => start("a", "Telegram job", "5000", today);

describe("the case tracker", () => {
  it("starts with the wallet, because money moves first", () => expect(next(fresh(), today)).toEqual({ kind: "do", place: "wallet" }));
  it("sets a day to ask again, across the new year", () => {
    const c = move(fresh(), "wallet", "waiting", today);
    expect(c.steps.wallet).toMatchObject({ date: today, due: "2027-01-03" });
    expect(next(c, today)).toEqual({ kind: "do", place: "gd" });
    expect(next(c, "2027-01-03")).toEqual({ kind: "ask", place: "wallet", due: "2027-01-03", late: false });
    expect(next(c, "2027-01-04")).toMatchObject({ kind: "ask", late: true });
  });
  it("waits when everything is sent, and ends with an answer", () => {
    let c = fresh();
    for (const p of ["wallet", "gd", "cyber"] as const) c = move(c, p, "waiting", today);
    expect(next(c, today)).toMatchObject({ kind: "wait", place: "wallet" });
    for (const p of ["wallet", "gd", "cyber"] as const) c = move(c, p, "done", today);
    expect(next(c, today)).toEqual({ kind: "do", place: "answer" });
    expect(next(move(c, "answer", "done", today), today)).toEqual({ kind: "finished" });
  });
  it("clears the dates when a step is undone", () => expect(move(move(fresh(), "gd", "waiting", today), "gd", "todo", today).steps.gd).toMatchObject({ date: "", due: "" }));
  it("reads old or damaged data without breaking", () => {
    expect(parse("{oops")).toEqual([]);
    expect(parse('{"a":1}')).toEqual([]);
    expect(parse('[null,{"id":"x","title":"T","steps":{"gd":{"state":"strange","ref":7}}}]')[0]!.steps.gd).toMatchObject({ state: "todo", ref: "7" });
    expect(parse(JSON.stringify([fresh()]))).toEqual([fresh()]);
  });
  it("counts days", () => expect(addDays("2028-02-28", 1)).toBe("2028-02-29"));
});

describe("what is rising", () => {
  const cell = (key: string, count: number) => ({ key, count });
  it("compares a month with the usual month before it", () => {
    const r = rising([cell("job", 9), cell("loan", 1), cell("ticket", 2)], [cell("job", 13), cell("loan", 13), cell("ticket", 3), cell("otp", 6)]);
    expect(r.map((x) => [x.key, x.now, x.before, x.trend])).toEqual([["job", 9, 2, "up"], ["otp", 0, 3, "down"], ["loan", 1, 6, "down"], ["ticket", 2, 0.5, "few"]]);
  });
  it("does not call one more case a trend", () => expect(rising([cell("a", 3)], [cell("a", 7)])[0]!.trend).toBe("same"));
  it("writes a spreadsheet nobody can plant a formula in", () => expect(csv([["a", 1], ['say "hi", now', "=SUM(A1)"]])).toBe('\uFEFFa,1\r\n"say ""hi"", now",\'=SUM(A1)\r\n'));
});
