import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useT } from "~/lib/i18n";
import { Eyes } from "~/components/Aether";
import { useRoot } from "~/root";

/** The shield with one corner folded back: something looked at from behind. */
const Mark = () => <svg viewBox="0 0 24 28" width="22" height="26" aria-hidden="true"><path d="M2 3.5 12 0v10l10 3.6C21.4 20.4 17.6 25.4 12 28 5.8 25 2 19.6 2 12.5Z" fill="currentColor" /><path d="M14.5 1 22 3.5v7.3l-7.5-2.7Z" fill="currentColor" opacity=".45" /></svg>;

const TOOLS = [["/detector", "AI Detector"], ["/deal", "DealTrace"], ["/videos", "Videos"], ["/database", "Database"], ["/map", "Scam Map"], ["/research", "Research"], ["/report", "Report"], ["/vault", "Vault"], ["/tracker", "Case Tracker"]] as const;

export function Header() {
  const t = useT();
  const root = useRoot();
  const [open, setOpen] = useState(false);
  const top = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const look = () => top.current?.toggleAttribute("data-scrolled", scrollY > 12);
    look();
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, []);
  const [me, mine] = root?.user ? ["/account", t("Account")] : ["/sign-in", t("Sign in")];
  return (
    <>
      <a className="skip" href="#main">{t("Skip to content")}</a>
      {root?.site?.notice && <div className="site-note"><div className="wrap"><p>{root.site.notice}</p></div></div>}
      {root?.site?.urgent && <div className="site-note urgent"><div className="wrap"><p>{t("Urgent alert:")} <Link to={`/alerts#${root.site.urgent.id}`}>{root.site.urgent.title}</Link></p></div></div>}
      <header className="top" ref={top} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
        <div className="wrap">
          <Link className="brand" to="/" aria-label={t("ScamGuard home")}><Mark />ScamGuard</Link>
          <button className="btn small quiet menu-btn" type="button" aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}>
            {open ? t("Close") : t("Menu")}
          </button>
          <nav className="nav" id="nav" data-open={open} aria-label={t("Main")}>
            {TOOLS.map(([to, label]) => <NavLink key={to} to={to}>{t(label)}</NavLink>)}
            <NavLink className="in-menu" to="/aether">AETHER</NavLink>
            <NavLink className="in-menu" to="/stories">{t("Stories")}</NavLink>
            <NavLink className="in-menu" to="/latest">{t("Latest news")}</NavLink>
            <NavLink className="in-menu" to="/learn">{t("Learn")}</NavLink>
            <NavLink className="in-menu" to={me!}>{mine}</NavLink>
          </nav>
          <Link className="sign" to={me!}>{mine}</Link>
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

const LINKS: [string, [string, string][]][] = [
  ["Check", [["/detector", "AI Scam Detector"], ["/deal", "DealTrace AI"], ["/lookalike", "Is this page a copy?"], ["/aether", "Ask AETHER"], ["/passport", "Deals you asked about"]]],
  ["Look up", [["/database", "Scam Database"], ["/library", "Scam library"], ["/map", "Scam Map"], ["/research", "Research Dashboard"], ["/videos", "Scam videos and posts"], ["/latest", "Latest news"], ["/stories", "Stories"]]],
  ["Act", [["/report", "Report Center"], ["/vault", "Evidence Vault"], ["/tracker", "Case Tracker"], ["/recover", "Outside Bangladesh"], ["/alerts", "Get alerts"], ["/guardian", "Family guardian"], ["/learn", "Learn"]]],
  ["ScamGuard", [["/pages/about", "About"], ["/pages/moderation", "How we review"], ["/pages/corrections", "Corrections"], ["/pages/privacy", "Privacy"], ["/pages/terms", "Terms"], ["/admin", "Staff"]]],
];

export function Footer() {
  const t = useT();
  const root = useRoot();
  return (
    <footer className="foot">
      <div className="wrap foot-grid">
        <div>
          <Link className="brand" to="/" aria-label={t("ScamGuard home")}><Mark />ScamGuard</Link>
          <p>{t("ScamGuard is not the police, a bank or a government service. A report here does not file a case.")}</p>
          {root?.banglaReady && (
            <button type="button" className="btn small" lang={root.locale === "bn" ? "en" : "bn"} onClick={() => { setCookie("lang", root.locale === "bn" ? "en" : "bn"); location.reload(); }}>
              {root.locale === "bn" ? "English" : "বাংলা"}
            </button>
          )}
        </div>
        <nav aria-label={t("Footer")}>
          {LINKS.map(([head, links]) => <div key={head}><h2>{t(head)}</h2><ul>{links.map(([to, label]) => <li key={to}><Link to={to}>{t(label)}</Link></li>)}</ul></div>)}
        </nav>
      </div>
    </footer>
  );
}
