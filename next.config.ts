import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.CPANEL_BUILD === "1" && {
    output: "standalone" as const,
    outputFileTracingExcludes: { "/*": ["./data/**/*", "./database/**/*"] },
  }),
  // Keep WordPress-style URLs (e.g. /about-us/) so existing links and SEO rankings carry over.
  trailingSlash: true,
  serverExternalPackages: ["sanitize-html", "nodemailer"],
  images: {
    localPatterns: [{ pathname: "/images/**" }, { pathname: "/uploads/**" }, { pathname: "/brand/**" }],
    formats: ["image/avif", "image/webp"],
    qualities: [70, 75, 85],
  },
  experimental: {
    // Booking requests may carry up to 3 x 10 MB attachments.
    serverActions: { bodySizeLimit: "32mb" },
  },
  async redirects() {
    // 301 (not Next's default 308) to match the migration plan; search engines treat both as permanent.
    const loc = "/locations/security-services-karachi";
    return [
      { source: "/services", destination: "/our-services/", statusCode: 301 },
      { source: "/our-clients", destination: "/client/", statusCode: 301 },
      { source: "/blog", destination: "/blogs/", statusCode: 301 },
      { source: "/mobile-armed-escort-and-bodyguard-service", destination: "/our-services/mobile-armed-escort-and-bodyguard-service/", statusCode: 301 },
      // Short location URLs that WordPress used to resolve (fix list item 3)
      { source: "/security-guards-dha-karachi", destination: `${loc}/security-guards-dha-karachi/`, statusCode: 301 },
      { source: "/security-guards-clifton-karachi", destination: `${loc}/security-guards-clifton-karachi/`, statusCode: 301 },
      { source: "/security-guards-pechs-karachi", destination: `${loc}/security-guards-pechs-karachi/`, statusCode: 301 },
      { source: "/security-guards-bahria-town-karachi", destination: `${loc}/security-guards-bahria-town-karachi/`, statusCode: 301 },
      { source: "/security-services-karachi", destination: `${loc}/`, statusCode: 301 },
      // Old WordPress / Yoast URLs (launch checklist)
      { source: "/sitemap_index.xml", destination: "/sitemap.xml", statusCode: 301 },
      { source: "/:type(post|page|author|category|location)-sitemap.xml", destination: "/sitemap.xml", statusCode: 301 },
      { source: "/blogs/page/:n", destination: "/blogs/", statusCode: 301 },
      { source: "/page/:n", destination: "/", statusCode: 301 },
      { source: "/feed", destination: "/blogs/", statusCode: 301 },
      { source: "/:path*/feed", destination: "/:path*/", statusCode: 301 },
      { source: "/comments/feed", destination: "/blogs/", statusCode: 301 },
      { source: "/author/:path*", destination: "/about-us/", statusCode: 301 },
      { source: "/category/:path*", destination: "/blogs/", statusCode: 301 },
      { source: "/tag/:path*", destination: "/blogs/", statusCode: 301 },
      { source: "/status", destination: "/blogs/", statusCode: 301 },
      { source: "/home", destination: "/", statusCode: 301 },
      { source: "/wp-login.php", destination: "/admin/login/", permanent: false },
      { source: "/wp-admin", destination: "/admin/", permanent: false },
      { source: "/wp-admin/:path*", destination: "/admin/", permanent: false },
    ];
  },
};

export default nextConfig;
