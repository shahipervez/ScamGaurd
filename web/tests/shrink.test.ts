import { expect, it } from "vitest";
import { shrink } from "../app/lib/shrink";

const file = (size: number) => new File([new Uint8Array(size)], "a.png", { type: "image/png" });

it("sends pictures that fit exactly as they are", async () => {
  const files = [file(60), file(40)];
  expect(await shrink(files, 100)).toBe(files);
});

it("still sends a picture the browser cannot redraw, so the server can explain", async () => {
  const [small, large] = [file(10), file(500)];
  expect(await shrink([small, large], 100)).toEqual([small, large]);
});
