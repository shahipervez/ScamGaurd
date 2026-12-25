import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { colours, mix } from "../src/lib/colours";
import app from "../app.json";
import emergency from "../src/data/emergency.json";

const css = readFileSync("../web/app/styles/tokens.css", "utf8");
const files = (readdirSync("src", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => ({ f, text: readFileSync(`src/${f}`, "utf8") }));

test("the app and the site use the same colours", () => {
  const [day, lamp] = css.split('[data-theme="dark"]') as [string, string];
  for (const [part, c] of [[day, colours.light], [lamp, colours.dark]] as const)
    for (const k of ["paper", "sheet", "ink", "violet", "thread", "high", "careful", "clear", "beam"] as const)
      expect(new RegExp(`--${k}:\\s*(#[0-9a-fA-F]+)`).exec(part)?.[1]?.toLowerCase(), k).toBe(c[k].toLowerCase());
  expect(mix("#000000", 50, "#ffffff")).toBe("#808080");
});

const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };
test("every text colour can be read on every background it is used on", () => {
  for (const c of Object.values(colours)) {
    for (const text of [c.ink, c.muted, c.thread, c.high, c.careful, c.clear]) for (const back of [c.paper, c.sheet]) expect(ratio(text, back), `${text} on ${back}`).toBeGreaterThanOrEqual(4.5);
    for (const back of [c.ink, c.thread]) expect(ratio(c.sheet, back)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.ink, c.mark)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.control, c.paper)).toBeGreaterThanOrEqual(3);
  }
});
test("no colour codes outside colours.ts", () => {
  for (const { f, text } of files) if (!f.endsWith("colours.ts")) expect(text, f).not.toMatch(/#[0-9a-fA-F]{6}\b/);
});
test("no SMS, call log, contacts, microphone or place", () => {
  const asked = app.expo.android.permissions.join(" ");
  expect(asked).not.toMatch(/SMS|CALL|CONTACT|AUDIO|LOCATION|STORAGE|MEDIA|PHONE/);
  for (const p of ["READ_SMS", "RECEIVE_SMS", "READ_CALL_LOG", "READ_CONTACTS", "READ_PHONE_STATE", "RECORD_AUDIO"]) expect(app.expo.android.blockedPermissions).toContain(`android.permission.${p}`);
});
test("the camera still works for QR codes", () => {
  // A plugin told "no camera" removes the permission for the whole app, not only for itself.
  expect(app.expo.android.permissions).toContain("android.permission.CAMERA");
  expect(app.expo.android.blockedPermissions).not.toContain("android.permission.CAMERA");
  for (const p of app.expo.plugins) if (Array.isArray(p) && p[0] !== "expo-camera") expect((p[1] as Record<string, unknown>).cameraPermission, String(p[0])).not.toBe(false);
});
test("a shared link is never opened from the phone", () => {
  for (const { f, text } of files) expect(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ""), f).not.toMatch(/useIncomingShare|getResolvedSharedPayloads/);
});
test("the app never says something is safe", () => {
  for (const { f, text } of files) expect(text, f).not.toMatch(/t\("[^"]*\bsafe\b/i);
});
test("the emergency screens are fully in Bangla", () => {
  const bn: Record<string, string> = { ...JSON.parse(readFileSync("../web/app/locales/bn.json", "utf8")), ...JSON.parse(readFileSync("src/locales/bn.json", "utf8")) };
  for (const { f, text } of files) if (/emergency\.tsx|Help\.tsx|\[paid\]\.tsx/.test(f)) for (const m of text.matchAll(/\bt\("((?:[^"\\]|\\.)+)"/g)) expect(bn[m[1]!], m[1]).toBeTruthy();
});
test("emergency steps are complete without internet", () => {
  for (const c of emergency.choices) for (const s of c.steps) expect(emergency.steps.map((x) => x.slug), c.slug).toContain(s);
  for (const c of emergency.contacts) { expect(c.number).toMatch(/^\+?\d{3,14}$/); if (c.checked) expect(c.source_url).toMatch(/^https:/); }
});
