import "./styles/fonts.css";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/600.css";
import "./styles/tokens.css";
import "./styles/base.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation, useRouteLoaderData, type ShouldRevalidateFunctionArgs } from "react-router";
import type { Route } from "./+types/root";
import { AskAether, Footer, Header } from "./components/Shell";
import { askCsrf, orNull, serverApi } from "./lib/api";
import { type Locale, LocaleProvider, translate } from "./lib/i18n";
import { useNonce } from "./lib/nonce";

const cookie = (request: Request, name: string) =>
  request.headers.get("cookie")?.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1];

/** A new ?choice on the same page changes nothing here. */
export const shouldRevalidate = ({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) =>
  currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;
export async function loader({ request }: Route.LoaderArgs) {
  const api = serverApi(request);
  const signedIn = Boolean(cookie(request, "sessionid"));
  const [site, session] = await Promise.all([orNull(api.get("/api/v1/site/")), signedIn ? orNull(api.get("/api/v1/auth/session/")) : null]);
  const banglaReady = process.env.BANGLA_UI === "1";
  return {
    site,
    user: session?.user ?? null,
    banglaReady,
    locale: (banglaReady && cookie(request, "lang") === "bn" ? "bn" : "en") as Locale,
    theme: cookie(request, "lamp") === "on" ? "dark" : cookie(request, "lamp") === "off" ? "light" : null,
    publicUrl: (process.env.PUBLIC_URL ?? new URL(request.url).origin).replace(/\/$/, ""),
  };
}
export type RootData = Awaited<ReturnType<typeof loader>>;
export const useRoot = () => useRouteLoaderData<typeof loader>("root");

/** Admin-chosen colours. Values are checked as hex by the API and again here before they become CSS. */
function themeCss(theme?: Record<string, Record<string, string>>) {
  const rules = (mode?: Record<string, string>) =>
    Object.entries(mode ?? {}).filter(([k, v]) => /^[a-z]+$/.test(k) && /^#[0-9a-f]{6}$/i.test(v)).map(([k, v]) => `--${k}:${v}`).join(";");
  return `:root{${rules(theme?.light)}}:root[data-theme="dark"]{${rules(theme?.dark)}}`;
}
// Runs before first paint, so a dark-mode phone never flashes white.
const PICK_THEME = `(function(d){if(!d.dataset.theme&&matchMedia("(prefers-color-scheme: dark)").matches)d.dataset.theme="dark"})(document.documentElement)`;

export function Layout({ children }: { children: ReactNode }) {
  const data = useRoot();
  const nonce = useNonce();
  return (
    <html lang={data?.locale ?? "en"} data-theme={data?.theme ?? undefined} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <Meta />
        <Links />
        <style nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: themeCss(data?.site?.theme) }} />
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: PICK_THEME }} />
      </head>
      <body>
        <LocaleProvider locale={data?.locale ?? "en"}>{children}</LocaleProvider>
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

export default function App({ loaderData }: Route.ComponentProps) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  const { pathname } = useLocation();
  const [first, setFirst] = useState(true);
  useEffect(() => {
    void askCsrf();
  }, [loaderData.user?.username]);
  useEffect(() => {
    if (first) setFirst(false);
    else document.getElementById("main")?.focus({ preventScroll: true });
  }, [pathname]);
  return (
    <QueryClientProvider client={client}>
      <Header />
      <main id="main" tabIndex={-1}><Outlet /></main>
      <AskAether />
      <Footer />
    </QueryClientProvider>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const status = isRouteErrorResponse(error) ? error.status : 500;
  const t = (s: string) => translate("en", s);
  const [title, text] =
    status === 404 ? [t("We cannot find that page"), t("The link may be old, or the record was taken down after a correction.")]
    : status === 403 ? [t("You do not have access to this page"), t("Sign in with an account that has the right role.")]
    : [t("This page did not load"), t("The problem is on our side. Wait a minute and try again.")];
  return (
    <>
      <Header />
      <main id="main" className="wrap narrow">
        <title>{`${title} | ScamGuard`}</title>
        <h1>{title}</h1>
        <p className="lede">{text}</p>
        <p className="row" style={{ marginTop: 24 }}><a className="btn solid" href="/">{t("Check a message")}</a><a className="btn" href="/emergency">{t("I was just scammed")}</a></p>
      </main>
      <Footer />
    </>
  );
}
