import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Clock, FileSearch, Phone, ShieldCheck } from "lucide-react";
import { getSite } from "@/lib/content";
import { SERVICES } from "@/lib/booking/constants";
import { telHref } from "@/lib/util";
import { PageHero } from "@/components/site/ui";
import BookingWizard from "@/components/booking/BookingWizard";
import JsonLd from "@/components/site/JsonLd";
import { breadcrumbSchema, graph, webPageSchema } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Book Security Services | Request a Quotation | Four Stars Security",
  description: "Request security guards, armed security, event security, VIP protection, CCTV and more. Tell us your requirements and get a tailored quotation from Four Stars Security.",
  alternates: { canonical: "/book-security-services/" },
  openGraph: { url: "/book-security-services/", type: "website", title: "Book Security Services | Four Stars Security", images: ["/images/gallery/WhatsApp-Image-2024-04-22-at-5.29.55-PM.jpeg"] },
};

// Maps existing service page slugs (and short ids) to booking service ids for pre-selection.
const SLUG_TO_SERVICE: Record<string, string> = {
  "cctv-installation-maintenance": "cctv",
  "executive-protection-team-retired-ssg-commandos": "vip",
  "mobile-armed-escort-and-bodyguard-service": "vip",
  "corporate-functions-security-coverage": "event",
  "mobile-force-anti-terrorist-squads": "patrol",
  "bulletproof-bombproof-vehicle-services": "vip",
  "lady-searchers-drivers-peons": "guards",
  "security-guard-for-banks": "corporate",
  "security-guards-for-factories": "industrial",
  "security-guards-for-supermarkets": "corporate",
  "petrol-pump-security-guards": "guards",
};

export default async function BookPage({ searchParams }: { searchParams: Promise<{ service?: string | string[] }> }) {
  const site = getSite();
  const { service } = await searchParams;
  const ids = SERVICES.map((s) => s.id) as string[];
  const initial = [...new Set((Array.isArray(service) ? service : service ? [service] : []).map((s) => SLUG_TO_SERVICE[s] ?? s).filter((s) => ids.includes(s)))];

  const steps = [
    { Icon: FileSearch, title: "We review", text: "Our operations team studies your requirements, usually within 24 hours." },
    { Icon: ShieldCheck, title: "Site inspection", text: "Where needed, an officer visits to assess risks and guard posts." },
    { Icon: BadgeCheck, title: "Quotation & contract", text: "You receive a formal quotation. Service starts after mutual approval." },
  ];

  const path = "/book-security-services/";
  return (
    <>
      <JsonLd data={graph(
        webPageSchema({ path, name: "Book Security Services", description: "Request a quotation for security guards, armed security, event security, VIP protection, CCTV and more.", hasBreadcrumb: true }),
        breadcrumbSchema([{ name: "Home", path: "/" }, { name: "Book Security Services", path }]),
      )} />
      <PageHero
        title="Book Security Services"
        eyebrow="Request a Quotation"
        summary="Tell us what you need to protect. It takes about 3 minutes, and our team will prepare a tailored proposal."
        image="/images/gallery/WhatsApp-Image-2024-04-22-at-5.29.55-PM.jpeg"
        crumbs={[{ label: "Home", href: "/" }, { label: "Book Security Services" }]}
        size="sm"
      />
      <section className="bg-paper py-10 sm:py-14">
        <div className="container-site grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0"><BookingWizard initialServices={initial} /></div>
          <aside className="space-y-5 xl:sticky xl:top-28 xl:self-start">
            <div className="rounded-xl bg-ink p-6 text-white">
              <h2 className="h-display text-xl">What happens next</h2>
              <ol className="mt-5 space-y-5">
                {steps.map(({ Icon, title, text }, i) => (
                  <li key={title} className="flex gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-md bg-gold/15 text-gold"><Icon className="size-4.5" /></span>
                    <div><p className="font-semibold">{i + 1}. {title}</p><p className="mt-0.5 text-sm text-white/60">{text}</p></div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="rounded-xl border border-line bg-white p-6">
              <p className="flex items-center gap-2 text-sm font-semibold"><Clock className="size-4 text-gold-dark" />Need guards urgently?</p>
              <p className="mt-1 text-sm text-steel">We can arrange guards on 24 hours notice in an emergency.</p>
              <a href={telHref(site.phones[0]?.number ?? "")} className="btn btn-dark mt-4 w-full"><Phone className="size-4" />{site.phones[0]?.number}</a>
            </div>
            <p className="px-1 text-xs leading-relaxed text-steel">Already submitted a request? <Link href="/track-booking/" className="font-semibold text-gold-dark underline">Track its status</Link>.</p>
          </aside>
        </div>
      </section>
    </>
  );
}
