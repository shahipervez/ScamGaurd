import { redirect } from "react-router";

const NOW: Record<string, string> = { "/numbers": "/research", "/admin": "/desk" };
/** Old and easy addresses. The question part comes along, so a saved filter still works. */
export const loader = ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  return redirect((NOW[url.pathname.replace(/\/$/, "")] ?? "/") + url.search, url.pathname.startsWith("/admin") ? 302 : 301);
};
