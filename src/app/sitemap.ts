import type { MetadataRoute } from "next";
import { all } from "@/lib/db";
import { abs, isoDate, siteUrl } from "@/lib/seo";

// Rebuild on every request so new posts and pages appear immediately.
export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const pages = all<{ path: string; updated_at: string; type: string; has_detail: number; hero_image: string }>(
    "SELECT path, updated_at, type, has_detail, hero_image FROM pages WHERE published = 1 ORDER BY sort, id",
  ).filter((p) => p.has_detail || p.type !== "service");
  const posts = all<{ slug: string; updated_at: string; published_at: string; cover: string }>(
    "SELECT slug, updated_at, published_at, cover FROM posts WHERE status = 'published' AND (published_at IS NULL OR published_at <= ?) ORDER BY published_at DESC",
    new Date().toISOString(),
  );
  const date = (d: string) => (isoDate(d) ? new Date(isoDate(d)!) : undefined);
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/book-security-services/`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/track-booking/`, changeFrequency: "yearly", priority: 0.3 },
    ...pages.map((p) => ({
      url: `${base}/${p.path}/`,
      lastModified: date(p.updated_at),
      priority: p.type === "page" ? 0.8 : p.type === "legal" ? 0.3 : 0.7,
      images: p.hero_image ? [abs(p.hero_image)] : undefined,
    })),
    ...posts.map((p) => ({
      url: `${base}/${p.slug}/`,
      lastModified: date(p.updated_at) ?? date(p.published_at),
      priority: 0.6,
      images: p.cover ? [abs(p.cover)] : undefined,
    })),
  ];
}
