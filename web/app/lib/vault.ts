/** Evidence kept on this device only. Everything is locked with a key made from the person's own passphrase; we never see either. */

export const ROUNDS = 600_000;
const text = new TextEncoder(), read = new TextDecoder();
type Bytes = Uint8Array<ArrayBuffer>;

export interface Lock { salt: Bytes; rounds: number; iv: Bytes; proof: Bytes }
export interface About { name: string; type: string; size: number; added: string; sha256: string; note: string }
/** One locked item as it lies on disk. Nothing here can be read without the key, not even the file name. */
export interface Locked { id: string; aboutIv: Bytes; about: Bytes; fileIv: Bytes; file: Bytes }

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export const newId = () => [...random(9)].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 14);
export const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const fingerprint = async (file: BufferSource) => hex(await crypto.subtle.digest("SHA-256", file));

async function derive(passphrase: string, salt: Bytes, rounds: number) {
  const raw = await crypto.subtle.importKey("raw", text.encode(passphrase.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
/** Each piece is sealed together with its place, so one item cannot be swapped for another without the lock noticing. */
async function seal(key: CryptoKey, place: string, data: BufferSource) {
  const iv = random(12);
  return { iv, data: new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: text.encode(place) }, key, data)) };
}
const open = (key: CryptoKey, place: string, iv: Bytes, data: Bytes) => crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: text.encode(place) }, key, data);

export async function makeLock(passphrase: string, rounds = ROUNDS): Promise<{ lock: Lock; key: CryptoKey }> {
  const salt = random(16), key = await derive(passphrase, salt, rounds);
  const { iv, data } = await seal(key, "lock", text.encode("scamguard"));
  return { lock: { salt, rounds, iv, proof: data }, key };
}
/** The key, or null when the passphrase is wrong. */
export async function openLock(passphrase: string, lock: Lock): Promise<CryptoKey | null> {
  const key = await derive(passphrase, lock.salt, lock.rounds);
  try { await open(key, "lock", lock.iv, lock.proof); return key; } catch { return null; }
}

export async function lockFile(key: CryptoKey, file: { name: string; type: string; data: Bytes }, note = "", now = new Date()): Promise<{ item: Locked; about: About }> {
  const id = newId();
  const about: About = { name: file.name, type: file.type, size: file.data.byteLength, added: now.toISOString(), sha256: await fingerprint(file.data), note };
  const [a, f] = await Promise.all([seal(key, `about:${id}`, text.encode(JSON.stringify(about))), seal(key, `file:${id}`, file.data)]);
  return { item: { id, aboutIv: a.iv, about: a.data, fileIv: f.iv, file: f.data }, about };
}
export const readAbout = async (key: CryptoKey, item: Locked): Promise<About> => JSON.parse(read.decode(await open(key, `about:${item.id}`, item.aboutIv, item.about)));
/** The original bytes. Fails when a single one has changed since they were locked. */
export async function readFile(key: CryptoKey, item: Locked, about: About): Promise<Bytes> {
  const data = new Uint8Array(await open(key, `file:${item.id}`, item.fileIv, item.file));
  if (await fingerprint(data) !== about.sha256) throw new Error("changed");
  return data;
}
export async function changeNote(key: CryptoKey, item: Locked, about: About, note: string): Promise<{ item: Locked; about: About }> {
  const next = { ...about, note }, a = await seal(key, `about:${item.id}`, text.encode(JSON.stringify(next)));
  return { item: { ...item, aboutIv: a.iv, about: a.data }, about: next };
}

/* A locked copy to keep somewhere else: a short label, the sizes, then the locked bytes as they are. */
const LABEL = "SCAMGUARD-VAULT-1\n";
export function pack(lock: Lock, items: Locked[]): Blob {
  const parts: Bytes[] = [];
  const put = (b: Bytes) => { parts.push(b); return b.byteLength; };
  const head = { rounds: lock.rounds, salt: put(lock.salt), iv: put(lock.iv), proof: put(lock.proof),
    items: items.map((i) => ({ id: i.id, aboutIv: put(i.aboutIv), about: put(i.about), fileIv: put(i.fileIv), file: put(i.file) })) };
  return new Blob([LABEL, JSON.stringify(head), "\n", ...parts], { type: "application/octet-stream" });
}
export function unpack(data: Bytes): { lock: Lock; items: Locked[] } {
  if (read.decode(data.subarray(0, LABEL.length)) !== LABEL) throw new Error("not a vault");
  const end = data.indexOf(10, LABEL.length);
  const head = JSON.parse(read.decode(data.subarray(LABEL.length, end)));
  let at = end + 1;
  const take = (n: unknown) => {
    if (!Number.isSafeInteger(n) || (n as number) < 0 || at + (n as number) > data.byteLength) throw new Error("cut short");
    return data.slice(at, (at += n as number));
  };
  const lock: Lock = { rounds: head.rounds, salt: take(head.salt), iv: take(head.iv), proof: take(head.proof) };
  if (!Number.isSafeInteger(lock.rounds) || lock.rounds < 1 || lock.rounds > 10_000_000) throw new Error("not a vault");
  return { lock, items: head.items.map((i: Record<string, unknown>) => ({ id: String(i.id), aboutIv: take(i.aboutIv), about: take(i.about), fileIv: take(i.fileIv), file: take(i.file) })) };
}

/* Where it lies: the browser's own database. */
const done = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db: Promise<IDBDatabase> | null = null;
const base = () => (db ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open("scamguard-vault", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("lock"); r.result.createObjectStore("items", { keyPath: "id" }); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { db = null; no(r.error); };
}));
/** Resolves only after the browser says the write is safely down. */
async function write(stores: string[], work: (t: IDBTransaction) => void) {
  const t = (await base()).transaction(stores, "readwrite");
  work(t);
  await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });
}
export const store = {
  lock: async () => (await done((await base()).transaction("lock").objectStore("lock").get("lock"))) as Lock | undefined,
  items: async () => (await done((await base()).transaction("items").objectStore("items").getAll())) as Locked[],
  setLock: (lock: Lock) => write(["lock"], (t) => { t.objectStore("lock").put(lock, "lock"); }),
  put: (item: Locked) => write(["items"], (t) => { t.objectStore("items").put(item); }),
  remove: (id: string) => write(["items"], (t) => { t.objectStore("items").delete(id); }),
  restore: (lock: Lock, items: Locked[]) => write(["lock", "items"], (t) => { t.objectStore("lock").put(lock, "lock"); items.forEach((i) => t.objectStore("items").put(i)); }),
  clear: () => write(["lock", "items"], (t) => { t.objectStore("lock").clear(); t.objectStore("items").clear(); }),
};
