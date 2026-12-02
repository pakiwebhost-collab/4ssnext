import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, Mail, Phone, Search } from "lucide-react";
import { getSite } from "@/lib/content";
import { telHref } from "@/lib/util";
import CopyRef from "@/components/booking/CopyRef";

export const metadata: Metadata = { title: "Booking Request Received | Four Stars Security", robots: { index: false } };

export default async function Confirmation({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const site = getSite();
  const { ref = "" } = await searchParams;
  // Only echo something that looks like one of our references; no booking data is shown here.
  const safeRef = /^4SS-\d{6}-[A-Z0-9]{5}$/.test(ref) ? ref : "";

  return (
    <section className="bg-paper py-16 sm:py-24">
      <div className="container-site max-w-2xl">
        <div className="overflow-hidden rounded-xl border border-line bg-white text-center shadow-[0_30px_80px_-40px_rgba(10,12,16,.35)]">
          <div className="bg-ink px-6 py-10 text-white">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-gold text-ink"><CircleCheck className="size-9" /></span>
            <h1 className="h-display mt-5 text-3xl sm:text-4xl">Request received</h1>
            <p className="mx-auto mt-3 max-w-md text-white/70">Thank you. Your security service request has been submitted to our operations team.</p>
          </div>
          <div className="p-6 sm:p-10">
            {safeRef && (
              <>
                <p className="text-xs font-bold uppercase tracking-[.2em] text-steel">Your booking reference</p>
                <CopyRef value={safeRef} />
                <p className="mt-2 text-sm text-steel">Keep this reference to track your request.</p>
              </>
            )}
            <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
              <div className="rounded-lg bg-paper p-4"><Mail className="size-5 text-gold-dark" /><p className="mt-2 text-sm font-semibold">Check your inbox</p><p className="text-sm text-steel">A confirmation email with your request summary is on its way.</p></div>
              <div className="rounded-lg bg-paper p-4"><Phone className="size-5 text-gold-dark" /><p className="mt-2 text-sm font-semibold">We will call you</p><p className="text-sm text-steel">Our team usually responds within 24 hours ({site.hours}).</p></div>
            </div>
            <p className="mt-6 rounded-md border border-gold/40 bg-gold/[.06] p-4 text-left text-sm leading-relaxed">
              This confirms we received your request. It is <strong>not yet a confirmed booking</strong>. Service availability, pricing and start date are confirmed after review and a signed agreement.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href={`/track-booking/${safeRef ? `?ref=${safeRef}` : ""}`} className="btn btn-dark"><Search className="size-4" />Track request</Link>
              <a href={telHref(site.phones[0]?.number ?? "")} className="btn btn-outline">Call {site.phones[0]?.number}</a>
              <Link href="/" className="btn btn-outline">Back to home</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
