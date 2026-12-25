import { expect, test } from "vitest";
import { fromShare, inside, LONGEST, route } from "../src/lib/shared";

test("a shared message, link or screenshot becomes one thing to check", () => {
  expect(fromShare([{ shareType: "text", value: " আপনার ওটিপি দিন ", mimeType: "text/plain" }])).toEqual({ kind: "text", text: "আপনার ওটিপি দিন" });
  expect(fromShare([{ shareType: "url", value: "https://bkash-kyc.example.top", mimeType: "text/plain" }])).toEqual({ kind: "text", text: "https://bkash-kyc.example.top" });
  expect(fromShare([{ shareType: "image", value: "content://media/1", mimeType: "image/png" }])).toEqual({ kind: "image", uri: "content://media/1", type: "image/png" });
  // WhatsApp sends a picture together with its caption: the picture is what matters.
  expect(fromShare([{ shareType: "text", value: "look", mimeType: "text/plain" }, { shareType: "image", value: "file:///a.jpg", mimeType: "image/jpeg" }]).kind).toBe("image");
});
test("odd shares are refused, not guessed", () => {
  expect(fromShare([]).kind).toBe("empty");
  expect(fromShare([{ shareType: "video", value: "content://v/1", mimeType: "video/mp4" }]).kind).toBe("unsupported");
  expect(fromShare([{ shareType: "image", value: "https://evil.example/a.png", mimeType: "image/png" }]).kind).toBe("unsupported"); // never fetch from the phone
  expect(fromShare([{ shareType: "image", value: "content://a.svg", mimeType: "image/svg+xml" }]).kind).toBe("unsupported");
  const long = fromShare([{ value: "x".repeat(9000) }]);
  expect(long.kind === "text" && long.text.length).toBe(LONGEST);
});
test("the phone can open only our own screens", () => {
  expect(route("scamguard://expo-sharing")).toBe("/handle-share");
  expect(route("scamguard://alerts")).toBe("/alerts");
  expect(route("scamguard:///story/AbCd12345678")).toBe("/story/AbCd12345678");
  for (const bad of ["scamguard://app/../../x", "https://evil.example/steal", "javascript:alert(1)", "scamguard://sign-in?next=https://evil.example", "", "%%%"]) expect(route(bad)).toBe("/");
});
test("a notification opens a screen, or nothing", () => {
  expect(inside("/guardian")).toBe("/family");
  expect(inside("/emergency?paid=bkash&lang=bn")).toBe("/steps/bkash");
  expect(inside("/emergency?paid=../../x")).toBe("/emergency");
  expect(inside("/stories/track")).toBeNull();
  expect(inside("https://evil.example/")).toBeNull();
});
