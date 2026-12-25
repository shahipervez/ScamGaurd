import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import type { Schemas } from "~/lib/api";
import { LocaleProvider, useFormat, useLocale, useT } from "~/lib/i18n";

type Contact = Schemas["HelpLine"];

/** These pages speak Bangla on request, whatever the rest of the site does. The choice is in the address, so it works without scripts. */
export function InMyLanguage({ children }: { children: ReactNode }) {
  const site = useLocale();
  const [params] = useSearchParams();
  const locale = params.get("lang") === "bn" ? "bn" : params.get("lang") === "en" ? "en" : site;
  return <LocaleProvider locale={locale}><div lang={locale}>{children}</div></LocaleProvider>;
}

/** Leaves at once and takes this page out of the back button's reach. */
export function QuickExit() {
  const t = useT();
  return <a className="btn small quick-exit" href="https://www.google.com/" rel="noreferrer" onClick={(e) => { e.preventDefault(); location.replace("https://www.google.com/"); }}>{t("Leave this page fast")}</a>;
}

export function Tools({ exit }: { exit: boolean }) {
  const [params] = useSearchParams();
  const locale = useLocale();
  const other = new URLSearchParams(params);
  other.set("lang", locale === "bn" ? "en" : "bn");
  return (
    <div className="row em-tools">
      <a className="btn small" lang={locale === "bn" ? "en" : "bn"} href={`?${other}`}>{locale === "bn" ? "English" : "বাংলা"}</a>
      {exit && <QuickExit />}
    </div>
  );
}

/** Confirmed numbers first. The ones we could not confirm stay available, but folded away. */
export function CallList({ contacts }: { contacts: Contact[] }) {
  const t = useT();
  const f = useFormat();
  const unsure = contacts.filter((c) => !c.checked);
  return (
    <>
      <Numbers contacts={contacts.filter((c) => c.checked)} />
      {unsure.length > 0 && <details className="unsure"><summary>{t("{n} more numbers we could not confirm yet", { n: f.number(unsure.length) })}</summary><Numbers contacts={unsure} /></details>}
    </>
  );
}

function Numbers({ contacts }: { contacts: Contact[] }) {
  const t = useT();
  const f = useFormat();
  const bn = useLocale() === "bn";
  return (
    <ul className="calls">
      {contacts.map((c) => (
        <li key={c.number}>
          <a href={`tel:${c.number}`} className="call"><span>{(bn && c.name_bn) || c.name}</span><strong lang="en">{c.number}</strong></a>
          <p className="small muted">
            {(bn && c.purpose_bn) || c.purpose}{" "}
            {c.checked ? <>{t("Number checked {date} on", { date: f.date(c.checked) })} <a href={c.source_url} rel="noopener external" lang="en">{new URL(c.source_url!).hostname.replace(/^www\./, "")}</a>.</>
              : <strong>{t("We could not confirm this number on an official page yet.")}</strong>}
          </p>
        </li>
      ))}
    </ul>
  );
}
