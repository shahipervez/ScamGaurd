/** Reads what a QR code holds. A payment code (EMV, as Bangla QR and wallet shops use) is a list of tag, length, value. */
export type Scanned = { kind: "payment"; name: string; city: string; valid: boolean } | { kind: "text"; text: string };

export function crc16(text: string) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = ((crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff);
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function tags(text: string) {
  const out: Record<string, string> = {};
  for (let i = 0; i < text.length;) {
    const head = /^(\d\d)(\d\d)$/.exec(text.slice(i, i + 4));
    if (!head) return null;
    const value = text.slice(i + 4, i + 4 + Number(head[2]));
    if (value.length !== Number(head[2])) return null;
    out[head[1]!] = value;
    i += 4 + value.length;
  }
  return out;
}

export function read(raw: string): Scanned {
  const text = raw.trim();
  if (text.startsWith("0002")) {
    const t = tags(text);
    if (t && (t["59"] || t["63"])) return { kind: "payment", name: (t["59"] ?? "").trim().slice(0, 60), city: (t["60"] ?? "").trim().slice(0, 40), valid: !!t["63"] && crc16(text.slice(0, -4)) === t["63"].toUpperCase() };
  }
  return { kind: "text", text: text.slice(0, 6000) };
}
