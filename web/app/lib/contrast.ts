/** The same rule as backend/core/contrast.py. The server has the last word; this one answers while you drag. */
export const HEX = /^#[0-9a-f]{6}$/i;
export const TEXT = ["ink", "violet", "thread", "high", "careful", "clear"] as const;
export const GROUNDS = ["paper", "sheet"] as const;

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const part = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * part(n >> 16) + 0.7152 * part((n >> 8) & 255) + 0.0722 * part(n & 255);
}
export function ratio(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)];
  return Math.floor(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100;
}
export function pairs(colours: Record<string, string>) {
  return TEXT.flatMap((text) => GROUNDS.map((ground) => {
    const [a, b] = [colours[text] ?? "", colours[ground] ?? ""];
    const r = HEX.test(a) && HEX.test(b) ? ratio(a, b) : 0;
    return { text, ground, ratio: r, ok: r >= 4.5 };
  }));
}
