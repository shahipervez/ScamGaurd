import type { Choices } from "~/lib/push";
import type { Schemas } from "~/lib/api";
import { useName } from "~/components/Stories";
import { useLocale, useT } from "~/lib/i18n";

export const EVERYTHING: Choices = { scam_types: [], districts: [], keywords: [] };
interface Props { value: Choices; onChange: (v: Choices) => void; types: Schemas["TypeOption"][]; districts: Schemas["District"][] }

/** Which alerts someone wants. Nothing ticked means all of them. */
export function ChooseAlerts({ value, onChange, types, districts }: Props) {
  const t = useT();
  const name = useName();
  const bn = useLocale() === "bn";
  const flip = (slug: string) => onChange({ ...value, scam_types: value.scam_types.includes(slug) ? value.scam_types.filter((x) => x !== slug) : [...value.scam_types, slug] });
  return (
    <>
      <div className="field"><label htmlFor="f-district">{t("Your district")}</label>
        <select id="f-district" value={value.districts[0] ?? ""} onChange={(e) => onChange({ ...value, districts: e.target.value ? [e.target.value] : [] })}>
          <option value="">{t("No district")}</option>
          {districts.map((d) => <option key={d.slug} value={d.slug}>{bn ? d.name_bn : d.name}</option>)}
        </select></div>
      <div className="field"><label htmlFor="f-words">{t("Words to watch for")}</label>
        <p className="hint" id="f-words-h">{t("Up to ten, with commas between. For example: courier, visa, Daraz")}</p>
        <input id="f-words" aria-describedby="f-words-h" defaultValue={value.keywords.join(", ")} maxLength={400}
          onChange={(e) => onChange({ ...value, keywords: e.target.value.split(/[,،]/).map((x) => x.trim()).filter((x) => x.length > 1).slice(0, 10) })} /></div>
      <details className="field" open={value.scam_types.length > 0 || undefined}><summary>{t("Choose kinds of scam")}{value.scam_types.length > 0 && ` (${value.scam_types.length})`}</summary>
        <fieldset className="types"><legend className="sr">{t("Kinds of scam")}</legend>
          {types.map((x) => <label className="check" key={x.slug}><input type="checkbox" checked={value.scam_types.includes(x.slug)} onChange={() => flip(x.slug)} /> {name(x)}</label>)}</fieldset></details>
      <p className="muted small">{value.scam_types.length + value.districts.length + value.keywords.length ? t("You get an alert when any one of these fits, and every urgent alert for the whole country.") : t("Nothing chosen: you get every alert.")}</p>
    </>
  );
}
