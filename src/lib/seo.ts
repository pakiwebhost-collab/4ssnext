import "server-only";
import type { SiteSettings } from "./types";

/** Public base URL without trailing slash (from SITE_URL), used for canonicals, og:url, sitemap and schema. */
export function siteUrl() {
  return (process.env.SITE_URL || "https://4ssecurity.pk").replace(/\/+$/, "");
}
export const abs = (p: string) => (/^https?:\/\//.test(p) ? p : `${siteUrl()}${p.startsWith("/") ? "" : "/"}${p}`);

/**
 * Only the production domain may be indexed. Staging/preview hosts (e.g. 4ss.spydermesh.com) and localhost are
 * automatically noindex. Override with ALLOW_INDEXING=1 (another production domain) or NOINDEX=1 (force off).
 */
export function isIndexable() {
  if (process.env.NOINDEX === "1") return false;
  if (process.env.ALLOW_INDEXING === "1") return true;
  try {
    return /^(www\.)?4ssecurity\.pk$/i.test(new URL(siteUrl()).hostname);
  } catch {
    return false;
  }
}

export const ROBOTS_INDEX = { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } as const;
export const ROBOTS_NOINDEX = { index: false, follow: false } as const;

/** Normalises "YYYY-MM-DD HH:MM:SS" (SQLite UTC) or ISO strings to ISO 8601. */
export function isoDate(d: string | null | undefined) {
  if (!d) return undefined;
  const x = new Date(d.includes("T") ? d : d.replace(" ", "T") + "Z");
  return isNaN(x.getTime()) ? undefined : x.toISOString();
}

/* ---------------- JSON-LD builders ---------------- */

export const ORG_ID = () => `${siteUrl()}/#organization`;
export const WEBSITE_ID = () => `${siteUrl()}/#website`;

export function businessSchema(site: SiteSettings) {
  const url = siteUrl();
  return {
    "@type": "LocalBusiness",
    "@id": ORG_ID(),
    name: site.companyName,
    alternateName: site.shortName,
    description: site.defaultMetaDescription,
    url: `${url}/`,
    logo: { "@type": "ImageObject", url: `${url}/brand/logo-dark.webp` },
    image: `${url}/images/site/1-4.webp`,
    telephone: site.phones[0]?.number,
    email: site.email,
    foundingDate: "1994-03-07",
    address: { "@type": "PostalAddress", streetAddress: site.address, addressLocality: "Karachi", addressRegion: "Sindh", addressCountry: "PK" },
    openingHours: "Mo-Sa 09:00-18:00",
    sameAs: Object.values(site.social).filter(Boolean),
    areaServed: ["Sindh", "Balochistan", "Khyber Pakhtunkhwa", "Islamabad"].map((name) => ({ "@type": "AdministrativeArea", name })),
    knowsAbout: ["Security guards", "Armed security", "Executive protection", "CCTV installation", "Bulletproof vehicles", "Event security"],
  };
}

export function websiteSchema(site: SiteSettings) {
  return { "@type": "WebSite", "@id": WEBSITE_ID(), url: `${siteUrl()}/`, name: site.shortName, alternateName: site.companyName, publisher: { "@id": ORG_ID() }, inLanguage: "en-PK" };
}

export type Crumb = { name: string; path: string };
export function breadcrumbSchema(crumbs: Crumb[]) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${abs(crumbs[crumbs.length - 1].path)}#breadcrumb`,
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(c.path) })),
  };
}

export function webPageSchema(o: { path: string; name: string; description?: string; image?: string; hasBreadcrumb?: boolean; type?: string }) {
  const url = abs(o.path);
  return {
    "@type": o.type ?? "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: o.name,
    description: o.description || undefined,
    isPartOf: { "@id": WEBSITE_ID() },
    about: { "@id": ORG_ID() },
    primaryImageOfPage: o.image ? { "@type": "ImageObject", url: abs(o.image) } : undefined,
    breadcrumb: o.hasBreadcrumb ? { "@id": `${url}#breadcrumb` } : undefined,
    inLanguage: "en-PK",
  };
}

export function serviceSchema(o: { path: string; name: string; description: string; serviceType: string; image?: string; area?: string }) {
  return {
    "@type": "Service",
    "@id": `${abs(o.path)}#service`,
    name: o.name,
    serviceType: o.serviceType,
    description: o.description,
    url: abs(o.path),
    image: o.image ? abs(o.image) : undefined,
    provider: { "@id": ORG_ID() },
    areaServed: o.area ? { "@type": "City", name: o.area } : { "@type": "Country", name: "Pakistan" },
  };
}

const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "’").replace(/\s+/g, " ").trim();

/**
 * Extracts visible FAQ pairs from rich-text HTML: a heading containing "FAQ"/"Frequently asked", followed by
 * questions (h3/h4, or a paragraph/list item that is entirely bold) and answer paragraphs.
 */
export function extractFaqs(html: string) {
  const start = html.search(/<h[234][^>]*>[^<]*(FAQ|Frequently Asked)/i);
  if (start < 0) return [];
  const blocks = [...html.slice(start).matchAll(/<(h2|h3|h4|p|ol|ul)[^>]*>([\s\S]*?)<\/\1>/g)].slice(1);
  const out: { q: string; a: string[] }[] = [];
  for (const [, tag, inner] of blocks) {
    if (tag === "h2") break; // next section
    const text = strip(inner);
    if (!text) continue;
    const allBold = /^\s*(<li[^>]*>\s*)?<(strong|b)>[\s\S]*<\/(strong|b)>\s*(<\/li>)?\s*$/.test(inner.trim());
    if (tag === "h3" || tag === "h4" || (allBold && text.length < 220)) {
      out.push({ q: text.replace(/^Q[:.]\s*/i, "").replace(/^\d+[.)]\s*/, ""), a: [] });
    } else if (out.length) {
      out[out.length - 1].a.push(text.replace(/^A[:.]\s*/i, ""));
    }
  }
  return out.filter((f) => f.q && f.a.length).map((f) => ({ q: f.q.trim(), a: f.a.join(" ").trim() }));
}

export function faqSchema(path: string, faqs: { q: string; a: string }[]) {
  return {
    "@type": "FAQPage",
    "@id": `${abs(path)}#faq`,
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

/** Wraps items into one JSON-LD document. */
export const graph = (...items: (object | null | undefined | false)[]) => ({ "@context": "https://schema.org", "@graph": items.filter(Boolean) });
