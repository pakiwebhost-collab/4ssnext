import type { Metadata } from "next";
import { PageHero } from "@/components/site/ui";
import TrackForm from "@/components/booking/TrackForm";
import JsonLd from "@/components/site/JsonLd";
import { breadcrumbSchema, graph, webPageSchema } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Track Your Booking Request | Four Stars Security",
  description: "Check the status of your Four Stars Security service request with your booking reference.",
  alternates: { canonical: "/track-booking/" },
  openGraph: { url: "/track-booking/", type: "website", title: "Track Your Booking Request | Four Stars Security" },
};

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref = "" } = await searchParams;
  return (
    <>
      <JsonLd data={graph(
        webPageSchema({ path: "/track-booking/", name: "Track Your Request", hasBreadcrumb: true }),
        breadcrumbSchema([{ name: "Home", path: "/" }, { name: "Track Booking", path: "/track-booking/" }]),
      )} />
      <PageHero title="Track Your Request" eyebrow="Booking Status" summary="Enter your booking reference and the email address you used to see the latest status." image="/images/site/cropped-view-of-policeman-typing-on-laptop-keyboard.jpg" crumbs={[{ label: "Home", href: "/" }, { label: "Track Booking" }]} size="sm" />
      <section className="bg-paper py-12 sm:py-16">
        <div className="container-site max-w-3xl"><TrackForm initialRef={ref.slice(0, 40)} /></div>
      </section>
    </>
  );
}
