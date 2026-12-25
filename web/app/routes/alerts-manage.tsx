import { useEffect, useState } from "react";
import { Link } from "react-router";
import "~/styles/alerts.css";
import { ChooseAlerts } from "~/components/Follow";
import { api, orNull, type Schemas, serverApi } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { forgetToken, savedToken } from "~/lib/push";
import type { Route } from "./+types/alerts-manage";

export async function loader({ request }: Route.LoaderArgs) {
  const s = serverApi(request);
  const [types, districts] = await Promise.all([orNull(s.get("/api/v1/scam-types/")), orNull(s.get("/api/v1/districts/"))]);
  return { types: types ?? [], districts: districts ?? [] };
}
export const meta = () => [{ title: "Your alerts | ScamGuard" }, { name: "robots", content: "noindex" }];

type State = Schemas["SubscriptionState"];
export default function Manage({ loaderData: lists }: Route.ComponentProps) {
  const t = useT();
  const [token, setToken] = useState("");
  const [now, setNow] = useState<State | null>(null);
  const [problem, setProblem] = useState("");
  const [said, setSaid] = useState("");
  const act = async (action: "read" | "confirm" | "save" | "stop", key = token) => {
    setSaid("");
    try {
      const { scam_types, districts, keywords } = now ?? {};
      const state = await api.post("/api/v1/alerts/manage/", { body: { token: key, action, ...(action === "save" ? { scam_types, districts, keywords } : {}) } });
      setNow(state);
      if (action === "save") setSaid(t("Saved."));
      if (action === "stop" && key === savedToken()) forgetToken();
    } catch { if (action === "read") { setProblem(t("This link does not work any more. The alerts may be stopped already.")); if (key === savedToken()) forgetToken(); } else setSaid(t("That did not go through. Try again.")); }
  };
  useEffect(() => {
    const key = location.hash.slice(1) || savedToken();
    setToken(key);
    if (key) void act("read", key);
    else setProblem(t("Open this page from the link in your email, or from a device that gets alerts."));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);
  return (
    <div className="wrap narrow">
      <h1>{t("Your alerts")}</h1>
      {problem ? <p className="lede">{problem} <Link to="/alerts">{t("Get alerts")}</Link></p>
        : !now ? <p>{t("Loading...")}</p>
        : now.stopped ? <p className="lede" role="status">{t("Stopped. We deleted your address and your choices.")}</p>
        : !now.confirmed ? <><p className="lede">{t("One more step: say yes, and the alerts start.")}</p><p className="row"><button type="button" className="btn solid" onClick={() => act("confirm")}>{t("Yes, send me alerts")}</button><button type="button" className="btn" onClick={() => act("stop")}>{t("No, delete my address")}</button></p></>
        : (
          <div style={{ marginTop: 26 }}>
            <p className="note">{now.channel === "email" ? t("Alerts go to your email.") : t("Alerts go to this device.")}</p>
            <ChooseAlerts value={now} onChange={(v) => setNow({ ...now, ...v })} types={lists.types} districts={lists.districts} />
            <p className="row"><button type="button" className="btn solid" onClick={() => act("save")}>{t("Save")}</button><button type="button" className="btn" onClick={() => act("stop")}>{t("Stop and delete my address")}</button><span role="status">{said}</span></p>
          </div>
        )}
    </div>
  );
}
