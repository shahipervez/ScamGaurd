import { useT } from "~/lib/i18n";

export default function Home() {
  const t = useT();
  return (
    <div className="wrap">
      <title>ScamGuard</title>
      <h1>{t("Check it before you pay")}</h1>
      <p className="lede">{t("Paste a message, link or number.")}</p>
    </div>
  );
}
