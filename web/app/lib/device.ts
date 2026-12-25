import { useEffect, useState } from "react";

/** A small list kept only on this device: saved stories. We never learn what someone saves. */
export function useDeviceList(name: string): [string[], (id: string) => void] {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    try { setList(JSON.parse(localStorage.getItem(name) ?? "[]")); } catch { /* private mode */ }
  }, [name]);
  const toggle = (id: string) => setList((old) => {
    const next = old.includes(id) ? old.filter((x) => x !== id) : [id, ...old].slice(0, 100);
    try { localStorage.setItem(name, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  return [list, toggle];
}
