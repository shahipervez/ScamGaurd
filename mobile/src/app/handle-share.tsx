import { useURL } from "expo-linking";
import { Redirect } from "expo-router";
import { clearSharedPayloads, getSharedPayloads } from "expo-sharing";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { CheckFlow } from "../components/CheckFlow";
import { Screen, Waiting } from "../components/Ui";
import { fromShare, type ToCheck } from "../lib/shared";

/*
 * Opened by the phone's Share button. The answer appears without another tap.
 *
 * Only the plain payload is read. expo-sharing's useIncomingShare() would open a shared link from this phone to see what is behind it,
 * and that tells a scammer that somebody clicked.
 */
const clear = () => { try { clearSharedPayloads(); } catch { /* a browser preview has nothing to clear */ } };
const read = (): ToCheck => { try { return fromShare(getSharedPayloads()); } catch { return { kind: "empty" }; } };

export default function HandleShare() {
  const [input, setInput] = useState<ToCheck>(read);
  const [late, setLate] = useState(false);
  const url = useURL();
  useEffect(() => {
    // Something else may be shared while this screen is open.
    const look = () => { const got = read(); if (got.kind !== "empty") setInput((old) => (JSON.stringify(old) === JSON.stringify(got) ? old : got)); };
    look();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") look(); });
    return () => sub.remove();
  }, [url]);
  useEffect(() => clear, []); // the copy of a shared picture goes when this screen closes
  useEffect(() => { const wait = setTimeout(() => setLate(true), 1500); return () => clearTimeout(wait); }, []);
  if (input.kind === "empty") return late ? <Redirect href="/" /> : <Screen><Waiting /></Screen>;
  return <CheckFlow key={JSON.stringify(input)} input={input} done={clear} />;
}
