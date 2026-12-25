import { Link } from "react-router";
import "~/styles/checker.css";
import { MoreAbout, NextSteps, Verdict } from "~/components/Verdict";
import { load, serverApi } from "~/lib/api";
import { useT } from "~/lib/i18n";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/shared-check";

export const loader = ({ request, params }: Route.LoaderArgs) => load(serverApi(request).get("/api/v1/check/{public_id}/", { path: { public_id: params.id } }));
const WORDS = { high: "High risk", careful: "Be careful", none: "No warning found" };
export const meta = ({ matches, loaderData, params }: Route.MetaArgs) => seo(matches, {
  title: `${loaderData ? WORDS[loaderData.level] : "Result"} | ScamGuard`, description: "Someone checked a message on ScamGuard. See the warning signs, then check your own.",
  path: `/check/${params.id}`, image: `/share/check/${params.id}.png`, noindex: true });

export default function SharedCheck({ loaderData: r }: Route.ComponentProps) {
  const t = useT();
  return (
    <div className="wrap checker">
      <h1 className="sr">{t("A shared result")}</h1>
      <Verdict level={r.level} id={r.id}><Link className="btn solid" to="/check">{t("Check your own message")}</Link></Verdict>
      <div className="held">
        <div className="held-sheet">
          {r.reasons.length > 0 && (
            <section>
              <h2>{t("Reasons")}</h2>
              <ul style={{ marginTop: 12 }}>{r.reasons.map((x) => <li key={x.code}><strong>{t(x.title)}.</strong> {t(x.why)}</li>)}</ul>
            </section>
          )}
        </div>
        <div className="held-side"><MoreAbout result={r} /></div>
        <div className="held-next"><NextSteps result={r} /></div>
      </div>
    </div>
  );
}
