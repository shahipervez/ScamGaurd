import { describe, expect, it } from "vitest";
import { changeNote, fingerprint, lockFile, makeLock, openLock, pack, readAbout, readFile, unpack } from "../app/lib/vault";

const bytes = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
const picture = { name: "bkash chat.png", type: "image/png", data: bytes("the words they sent me") };
const setup = () => makeLock("correct horse battery", 1000);

describe("the vault", () => {
  it("opens with the right passphrase only", async () => {
    const { lock } = await setup();
    expect(await openLock("correct horse battery", lock)).not.toBeNull();
    expect(await openLock("correct horse batterz", lock)).toBeNull();
  });
  it("gives the same file back, and hides even its name while locked", async () => {
    const { key } = await setup();
    const { item, about } = await lockFile(key, picture, "from the seller");
    expect(await readAbout(key, item)).toEqual(about);
    expect(new TextDecoder().decode(await readFile(key, item, about))).toBe("the words they sent me");
    expect(about.sha256).toBe(await fingerprint(picture.data));
    const raw = new TextDecoder("latin1").decode(new Uint8Array(await new Blob([item.about, item.file]).arrayBuffer()));
    for (const secret of ["bkash", "seller", "words"]) expect(raw).not.toContain(secret);
  });
  it("notices one changed byte and a swapped item", async () => {
    const { key } = await setup();
    const a = await lockFile(key, picture), b = await lockFile(key, { ...picture, data: bytes("something else") });
    const bad = { ...a.item, file: a.item.file.slice() };
    bad.file[3]! ^= 1;
    await expect(readFile(key, bad, a.about)).rejects.toThrow();
    await expect(readFile(key, { ...a.item, file: b.item.file, fileIv: b.item.fileIv }, a.about)).rejects.toThrow();
  });
  it("keeps the file when a note changes", async () => {
    const { key } = await setup();
    const { item, about } = await lockFile(key, picture);
    const next = await changeNote(key, item, about, "sent on Friday");
    expect((await readAbout(key, next.item)).note).toBe("sent on Friday");
    expect(await readFile(key, next.item, next.about)).toEqual(picture.data);
  });
  it("makes a locked copy that can be put back", async () => {
    const { lock, key } = await setup();
    const { item, about } = await lockFile(key, picture);
    const copy = unpack(new Uint8Array(await pack(lock, [item]).arrayBuffer()));
    const again = await openLock("correct horse battery", copy.lock);
    expect(await readFile(again!, copy.items[0]!, about)).toEqual(picture.data);
    const cut = new Uint8Array(await pack(lock, [item]).slice(0, -5).arrayBuffer());
    expect(() => unpack(cut)).toThrow("cut short");
    expect(() => unpack(bytes("a holiday photo"))).toThrow("not a vault");
  });
});
