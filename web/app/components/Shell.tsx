import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useT } from "~/lib/i18n";
import { Eyes } from "~/components/Aether";
import { useRoot } from "~/root";

export function Header() {
  const t = useT();
  const root = useRoot();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <>
      <a className="skip" href="#main">{t("Skip to content")}</a>
      {root?.site?.notice && <div className="site-note"><div className="wrap"><p>{root.site.notice}</p></div></div>}
      {root?.site?.urgent && <div className="site-note urgent"><div className="wrap"><p>{t("Urgent alert:")} <Link to={`/alerts#${root.site.urgent.id}`}>{root.site.urgent.title}</Link></p></div></div>}
      <header className="top" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
        <div className="wrap">
          <Link className="brand" to="/" aria-label={t("ScamGuard home")}>Scam<i aria-hidden="true" />Guard</Link>
          <button className="btn small quiet menu-btn" type="button" aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}>
            {open ? t("Close") : t("Menu")}
          </button>
          <nav className="nav" id="nav" data-open={open} aria-label={t("Main")}>
            <NavLink to="/" end>{t("Check")}</NavLink>
            <NavLink to="/deal">{t("Check a deal")}</NavLink>
            <NavLink to="/aether" className="nav-aether"><Eyes size={26} />AETHER</NavLink>
            <NavLink to="/stories">{t("Stories")}</NavLink>
            <NavLink to="/library">{t("Library")}</NavLink>
            <NavLink to="/latest">{t("Latest")}</NavLink>
            <NavLink to="/numbers">{t("Map")}</NavLink>
            <NavLink to="/learn">{t("Learn")}</NavLink>
            <NavLink to={root?.user ? "/account" : "/sign-in"}>{root?.user ? t("Account") : t("Sign in")}</NavLink>
          </nav>
          <Link className="btn alarm small sos" to="/emergency">{t("I was just scammed")}</Link>
        </div>
      </header>
      {!pathname.startsWith("/emergency") && (
        <nav className="sos-bar" aria-label={t("Urgent help")}><Link className="btn alarm" to="/emergency">{t("I was just scammed")}</Link></nav>
      )}
    </>
  );
}

/** AETHER waits in the corner of every page, except its own, the emergency steps and the staff area. */
export function AskAether() {
  const t = useT();
  const { pathname } = useLocation();
  if (/^\/(aether|emergency|desk|sign-in|recover)/.test(pathname)) return null;
  return <Link className="ask-aether" to="/aether"><Eyes size={60} /><span>{t("Ask AETHER")}</span></Link>;
}

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export function Footer() {
  const t = useT();
  const root = useRoot();
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const flip = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    setCookie("lamp", next ? "on" : "off");
  };
  return (
    <footer className="foot">
      <div className="wrap">
        <nav aria-label={t("Footer")}>
          <Link to="/search">{t("Search")}</Link>
          <Link to="/alerts">{t("Get alerts")}</Link>
          <Link to="/guardian">{t("Family guardian")}</Link>
          <Link to="/lookalike">{t("Is this page a copy?")}</Link>
          <Link to="/passport">{t("Deals you asked about")}</Link>
          <Link to="/recover">{t("Outside Bangladesh")}</Link>
          <Link to="/pages/about">{t("About")}</Link>
          <Link to="/pages/moderation">{t("How we review")}</Link>
          <Link to="/pages/corrections">{t("Corrections")}</Link>
          <Link to="/pages/privacy">{t("Privacy")}</Link>
          <Link to="/pages/terms">{t("Terms")}</Link>
        </nav>
        <p className="muted small">{t("ScamGuard is not the police, a bank or a government service. A report here does not file a case.")}</p>
        <div className="row">
          <button type="button" className="btn small" aria-pressed={dark ?? false} onClick={flip}>{dark ? t("Turn off the UV lamp") : t("Turn on the UV lamp")}</button>
          {root?.banglaReady && (
            <button type="button" className="btn small" lang={root.locale === "bn" ? "en" : "bn"} onClick={() => { setCookie("lang", root.locale === "bn" ? "en" : "bn"); location.reload(); }}>
              {root.locale === "bn" ? "English" : "বাংলা"}
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
