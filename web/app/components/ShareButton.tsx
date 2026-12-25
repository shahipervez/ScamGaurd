import { useState } from "react";
import { useT } from "~/lib/i18n";
import { useRoot } from "~/root";

export function ShareButton({ path, title, label, className = "btn solid" }: { path: string; title: string; label: string; className?: string }) {
  const t = useT();
  const root = useRoot();
  const [state, setState] = useState("");
  const url = (root?.publicUrl ?? "") + path;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setState(t("Link copied"));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setState(url);
    }
  };
  return <><button type="button" className={className} onClick={share}>{label}</button><span role="status" className="small">{state}</span></>;
}
