import { expect, test } from "vitest";
import { rosette } from "../app/lib/guilloche";
import { arrange, segments } from "../app/lib/marks";

test("overlapping marks are cut without losing or repeating a letter", () => {
  const text = "send your OTP now";
  const s = segments(text, [{ spans: [[0, 13]] }, { spans: [[10, 17]] }]);
  expect(s.map((x) => x.text).join("")).toBe(text);
  expect(s.map((x) => x.reasons)).toEqual([[0], [0, 1], [1]]);
  expect(s.map((x) => x.ends)).toEqual([[], [0], [1]]);
});
test("no reasons gives one plain piece, and bad positions are ignored", () => {
  expect(segments("hi", [])).toHaveLength(1);
  expect(segments("hi", [{ spans: [[5, 9], [1, 1]] }])).toHaveLength(1);
});
test("each case has its own pattern, and always the same one", () => {
  expect(rosette("abc")).toEqual(rosette("abc"));
  expect(rosette("abc")).not.toEqual(rosette("abd"));
});
test("reasons are numbered in reading order and weak ones are folded away", () => {
  const r = [{ spans: [[30, 32]], c: "a" }, { spans: [[2, 4]], c: "b" }, { spans: [], c: "c" }];
  expect(arrange(r, 2)).toEqual({ main: [r[1], r[0]], rest: [r[2]] });
  expect(arrange(r).main.at(-1)).toBe(r[2]);
});
