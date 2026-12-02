import type { MetadataRoute } from "next";
import { isIndexable, siteUrl } from "@/lib/seo";

// Evaluated per request so the same build behaves correctly on staging and production.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  if (!isIndexable()) {
    // Staging / preview: keep every crawler out.
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  const privatePaths = ["/admin/", "/api/", "/book-security-services/confirmation/"];
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: privatePaths },
      // Explicitly welcome search and AI answer engines (GEO) so the site can be cited.
      {
        userAgent: ["Googlebot", "Bingbot", "GPTBot", "ChatGPT-User", "OAI-SearchBot", "PerplexityBot", "ClaudeBot", "Claude-SearchBot", "anthropic-ai", "Google-Extended", "Applebot", "DuckDuckBot"],
        allow: "/",
        disallow: privatePaths,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
