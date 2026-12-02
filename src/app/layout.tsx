import type { Metadata, Viewport } from "next";
import { Inter, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { ROBOTS_INDEX, ROBOTS_NOINDEX, isIndexable, siteUrl } from "@/lib/seo";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const barlow = Barlow_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: ["500", "600", "700"], display: "swap" });

// Content comes from the CMS database, so render on each request to show edits immediately.
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: "Best Security Company in Karachi Pakistan | Four Stars Security", template: "%s" },
    // Production: full snippet/image preview directives. Staging & preview hosts: noindex everywhere.
    robots: isIndexable() ? ROBOTS_INDEX : ROBOTS_NOINDEX,
    openGraph: { siteName: "Four Stars Security Services", locale: "en_PK", type: "website" },
  };
}

export const viewport: Viewport = { themeColor: "#0a0c10" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${barlow.variable} h-full`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
