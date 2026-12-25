import type { RootData } from "~/root";

interface Page { title: string; description: string; path: string; image?: string; noindex?: boolean; article?: boolean; jsonLd?: object }

/** Title, description, canonical link and preview picture for Google, Facebook and WhatsApp. */
export function seo(matches: readonly unknown[], page: Page) {
  const root = matches.find((m) => (m as { id?: string } | undefined)?.id === "root") as { loaderData?: RootData; data?: RootData } | undefined;
  const base = (root?.loaderData ?? root?.data)?.publicUrl ?? "";
  const image = base + (page.image ?? "/share/pause.png");
  return [
    { title: page.title },
    { name: "description", content: page.description },
    { tagName: "link" as const, rel: "canonical", href: base + page.path },
    ...(page.noindex ? [{ name: "robots", content: "noindex" }] : []),
    { property: "og:site_name", content: "ScamGuard" },
    { property: "og:type", content: page.article ? "article" : "website" },
    { property: "og:title", content: page.title },
    { property: "og:description", content: page.description },
    { property: "og:url", content: base + page.path },
    { property: "og:image", content: image },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { name: "twitter:card", content: "summary_large_image" },
    ...(page.jsonLd ? [{ "script:ld+json": page.jsonLd as Record<string, string> }] : []),
  ];
}
