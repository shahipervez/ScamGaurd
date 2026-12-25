import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { useRoot } from "~/root";

/** On a check result: one tap sends the message to the person they trust. */
export function AskFamily({ text }: { text: string }) {
  const t = useT();
  const signedIn = Boolean(useRoot()?.user);
  const family = useQuery({ queryKey: ["family"], queryFn: () => api.get("/api/v1/family/"), enabled: signedIn });
  const [state, setState] = useState<"" | "busy" | "sent" | "failed">("");
  const names = family.data?.guardians.map((g) => g.name).join(", ");
  if (!names) return <Link className="btn" to="/guardian">{t("Ask someone I trust")}</Link>;
  if (state === "sent") return <span role="status"><strong>{t("Sent to {name}.", { name: names })}</strong> <Link to="/guardian">{t("See the answer here")}</Link></span>;
  const ask = async () => { setState("busy"); try { await api.post("/api/v1/family/ask/", { body: { text } }); setState("sent"); } catch { setState("failed"); } };
  return <><button type="button" className="btn" disabled={state === "busy"} onClick={ask}>{t("Ask {name}: is this real?", { name: names })}</button>{state === "failed" && <span className="error" role="alert">{t("That did not go through. Try again.")}</span>}</>;
}
