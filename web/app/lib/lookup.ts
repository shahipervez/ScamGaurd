/** A phone number, a wallet, a link or an address: something to check, not words to search for. It must never end up in our address bar or logs. */
export function isLookup(q: string) {
  const s = q.trim().replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
  return /^\+?[\d\s().-]{6,}$/.test(s) || /^(https?:\/\/|www\.)\S+$/i.test(s) || /^\S+@\S+\.\S+$/.test(s) || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(s);
}
