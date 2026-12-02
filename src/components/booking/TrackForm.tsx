"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CalendarClock, Check, Loader2, Search, TriangleAlert } from "lucide-react";
import { trackBooking, type TrackResult } from "@/app/booking-actions";
import { STATUSES } from "@/lib/booking/constants";

const fmt = (s: string) => {
  const d = new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z");
  return isNaN(d.getTime()) ? s : d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" });
};
// Main path shown as a progress line (rejected is shown separately)
const PATH = STATUSES.filter((s) => s.id !== "rejected");

export default function TrackForm({ initialRef }: { initialRef: string }) {
  const [res, setRes] = useState<TrackResult | null>(null);
  const [pending, start] = useTransition();

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => setRes(await trackBooking(null, fd)));
  };
  const b = res?.ok ? res.booking : null;
  const idx = b ? PATH.findIndex((s) => s.id === b.status) : -1;

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="grid gap-4 rounded-xl border border-line bg-white p-5 shadow-sm sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6">
        <div>
          <label htmlFor="t-ref" className="mb-1.5 block text-sm font-semibold">Booking reference</label>
          <input id="t-ref" name="ref" required defaultValue={initialRef} placeholder="4SS-261114-XXXXX" className="field uppercase" autoComplete="off" />
        </div>
        <div>
          <label htmlFor="t-email" className="mb-1.5 block text-sm font-semibold">Email address</label>
          <input id="t-email" name="email" type="email" required className="field" autoComplete="email" />
        </div>
        <button type="submit" disabled={pending} className="btn btn-dark disabled:opacity-60">{pending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}Track</button>
      </form>

      {res && !res.ok && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{res.message}</div>
      )}

      {b && (
        <div className="overflow-hidden rounded-xl border border-line bg-white shadow-sm" aria-live="polite">
          <div className="flex flex-col gap-2 bg-ink px-6 py-5 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[.2em] text-white/50">Reference</p>
              <p className="font-display text-2xl font-bold tracking-wider">{b.ref}</p>
            </div>
            <span className={`w-fit rounded-full px-4 py-1.5 text-sm font-bold ${b.status === "rejected" ? "bg-red-500 text-white" : "bg-gold text-ink"}`}>{b.statusLabel}</span>
          </div>
          <div className="space-y-6 p-6">
            <p className="text-steel">{b.help}</p>
            {b.status !== "rejected" && (
              <ol className="grid grid-cols-3 gap-2 sm:grid-cols-9">
                {PATH.map((s, i) => (
                  <li key={s.id} className="flex flex-col items-start gap-1.5">
                    <span className={`h-1.5 w-full rounded-full ${i <= idx ? "bg-gold" : "bg-line"}`} />
                    <span className={`flex items-center gap-1 text-[11px] font-semibold leading-tight ${i === idx ? "text-ink" : i < idx ? "text-steel" : "text-steel/60"}`}>{i < idx && <Check className="size-3 shrink-0 text-gold-dark" />}{s.label}</span>
                  </li>
                ))}
              </ol>
            )}
            <dl className="grid gap-4 rounded-lg bg-paper p-4 text-sm sm:grid-cols-2">
              <div><dt className="text-steel">Services</dt><dd className="font-medium">{b.services.join(", ")}</dd></div>
              <div><dt className="text-steel">Submitted</dt><dd className="font-medium">{fmt(b.submitted)}</dd></div>
              {b.startDate && <div><dt className="text-steel">Requested start</dt><dd className="font-medium">{new Date(b.startDate + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</dd></div>}
              {b.city && <div><dt className="text-steel">City</dt><dd className="font-medium">{b.city}</dd></div>}
              {b.inspectionAt && <div className="sm:col-span-2"><dt className="flex items-center gap-1 text-steel"><CalendarClock className="size-4" />Site inspection</dt><dd className="font-medium">{fmt(b.inspectionAt)} (PKT)</dd></div>}
            </dl>
            {b.timeline.length > 0 && (
              <div>
                <h2 className="font-display text-lg font-bold uppercase">History</h2>
                <ol className="mt-3 space-y-4 border-l-2 border-line pl-5">
                  {b.timeline.map((t, i) => (
                    <li key={i} className="relative">
                      <span className="absolute -left-[27px] top-1 size-3 rounded-full border-2 border-white bg-gold ring-2 ring-gold/30" />
                      <p className="text-sm font-semibold">{t.title}</p>
                      <p className="text-xs text-steel">{fmt(t.at)}</p>
                      {t.message && <p className="mt-1 whitespace-pre-wrap text-sm text-ink/80">{t.message}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <p className="text-sm text-steel">Questions? <Link href="/contact-us/" className="font-semibold text-gold-dark underline">Contact our team</Link> and quote your reference.</p>
          </div>
        </div>
      )}
    </div>
  );
}
