import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPage, getPost, getSite } from "@/lib/content";
import { currentUser } from "@/lib/auth";
import { excerpt, pagePath } from "@/lib/util";
import type { PageRow } from "@/lib/types";
import DetailTemplate from "@/components/templates/DetailTemplate";
import ServicesTemplate from "@/components/templates/ServicesTemplate";
import ListingTemplate from "@/components/templates/ListingTemplate";
import ClientsTemplate from "@/components/templates/ClientsTemplate";
import AboutTemplate from "@/components/templates/AboutTemplate";
import TeamTemplate from "@/components/templates/TeamTemplate";
import BlogTemplate from "@/components/templates/BlogTemplate";
import GalleryTemplate from "@/components/templates/GalleryTemplate";
import ContactTemplate from "@/components/templates/ContactTemplate";
import FaqsTemplate from "@/components/templates/FaqsTemplate";
import PostView from "@/components/templates/PostView";
import JsonLd from "@/components/site/JsonLd";
import { type Crumb, breadcrumbSchema, graph, isoDate, serviceSchema, webPageSchema } from "@/lib/seo";

type Props = { params: Promise<{ slug: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function resolve(slug: string[], preview: boolean) {
  const path = slug.map(decodeURIComponent).join("/");
  const drafts = preview && !!(await currentUser());
  const page = getPage(path, drafts);
  if (page) return { page } as const;
  if (slug.length === 1) {
    const post = getPost(path, drafts);
    if (post) return { post } as const;
  }
  return null;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const sp = await searchParams;
  const r = await resolve(slug, sp.preview === "1");
  if (!r) return { title: "Page not found | Four Stars Security" };
  const site = getSite();
  if ("page" in r && r.page) {
    const p = r.page;
    const title = p.meta_title || `${p.title} | ${site.shortName}`;
    const description = p.meta_description || p.summary || excerpt(p.body);
    const images = p.hero_image ? [{ url: p.hero_image, alt: p.heading || p.title }] : undefined;
    return {
      title, description,
      alternates: { canonical: pagePath(p.path) },
      openGraph: { title, description, images, type: "website", url: pagePath(p.path) },
      twitter: { card: "summary_large_image", title, description, images: p.hero_image ? [p.hero_image] : undefined },
    };
  }
  const post = r.post!;
  const title = post.meta_title || `${post.title} | ${site.shortName}`;
  const description = post.meta_description || post.excerpt || excerpt(post.body);
  return {
    title, description,
    alternates: { canonical: `/${post.slug}/` },
    openGraph: {
      title, description, type: "article", url: `/${post.slug}/`,
      images: post.cover ? [{ url: post.cover, alt: post.cover_alt || post.title }] : undefined,
      publishedTime: isoDate(post.published_at),
      modifiedTime: isoDate(post.updated_at) ?? isoDate(post.published_at),
      section: post.category,
    },
    twitter: { card: "summary_large_image", title, description, images: post.cover ? [post.cover] : undefined },
  };
}

const SECTION: Record<string, { name: string; path: string; serviceType: string }> = {
  service: { name: "Our Services", path: "/our-services/", serviceType: "Security service" },
  industry: { name: "Industries", path: "/industries/", serviceType: "Security guard services" },
  location: { name: "Locations", path: "/locations/", serviceType: "Security guard services" },
};
const PAGE_TYPE: Record<string, string> = { about: "AboutPage", contact: "ContactPage", blog: "CollectionPage", gallery: "CollectionPage", faqs: "FAQPage" };

/** Breadcrumb trail matching the visible breadcrumbs on each template. */
function pageCrumbs(p: PageRow): Crumb[] {
  const self = { name: p.title, path: pagePath(p.path) };
  const sec = SECTION[p.type];
  if (sec) {
    const trail: Crumb[] = [{ name: "Home", path: "/" }, { name: sec.name, path: sec.path }];
    if (p.type === "location" && p.path.split("/").length > 2) trail.push({ name: "Karachi", path: "/locations/security-services-karachi/" });
    return [...trail, self];
  }
  if (p.template === "team") return [{ name: "Home", path: "/" }, { name: "About Us", path: "/about-us/" }, self];
  return [{ name: "Home", path: "/" }, self];
}

/** Structured data for any CMS page, generated at template level so new pages get it automatically. */
function pageSchema(p: PageRow) {
  const crumbs = pageCrumbs(p);
  const path = pagePath(p.path);
  const description = p.meta_description || p.summary || excerpt(p.body);
  const sec = SECTION[p.type];
  // The FAQs template already emits its own FAQPage item, so describe it as a plain WebPage here.
  const type = p.template === "faqs" ? "WebPage" : PAGE_TYPE[p.template];
  return graph(
    webPageSchema({ path, name: p.heading || p.title, description, image: p.hero_image, hasBreadcrumb: true, type }),
    breadcrumbSchema(crumbs),
    sec && p.has_detail
      ? serviceSchema({
          path, name: p.title, description, image: p.hero_image,
          serviceType: p.type === "service" ? p.title : sec.serviceType,
          area: p.type === "location" ? (p.title.match(/in (.+)$/)?.[1] ?? "Karachi") : undefined,
        })
      : null,
  );
}

function renderPage(page: PageRow, sp: Record<string, string | string[] | undefined>) {
  switch (page.template) {
    case "services": return <ServicesTemplate page={page} />;
    case "industries": return <ListingTemplate page={page} type="industry" />;
    case "locations": return <ListingTemplate page={page} type="location" />;
    case "clients": return <ClientsTemplate page={page} />;
    case "about": return <AboutTemplate page={page} />;
    case "team": return <TeamTemplate page={page} />;
    case "blog": return <BlogTemplate page={page} searchParams={sp} />;
    case "gallery": return <GalleryTemplate page={page} />;
    case "contact": return <ContactTemplate page={page} service={typeof sp.service === "string" ? sp.service : ""} />;
    case "faqs": return <FaqsTemplate page={page} />;
    default: return <DetailTemplate page={page} />;
  }
}

export default async function CatchAll({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const r = await resolve(slug, sp.preview === "1");
  if (!r) notFound();
  if ("page" in r && r.page) {
    if (!r.page.has_detail && r.page.type === "service") notFound();
    return (
      <>
        <JsonLd data={pageSchema(r.page)} />
        {renderPage(r.page, sp)}
      </>
    );
  }
  return <PostView post={r.post!} />;
}
