"use server";

import { clientIp } from "@/lib/auth";
import { normaliseBooking, validateBooking, STEPS } from "@/lib/booking/schema";
import { summarise } from "@/lib/booking/summary";
import { STATUS_HELP, serviceLabel, statusLabel } from "@/lib/booking/constants";
import { addEvent, bookingEvents, checkFiles, createBooking, getBookingByRef, hashIp, parseData, rateLimited } from "@/lib/booking/server";
import { emailAdminNewBooking, emailClientReceived } from "@/lib/booking/email";

export type SubmitResult = { ok: boolean; ref?: string; message: string; errors?: Record<string, string>; step?: number };

export async function submitBooking(fd: FormData): Promise<SubmitResult> {
  // Honeypot field: bots fill it, people never see it.
  if (String(fd.get("website") ?? "")) return { ok: false, message: "Your request could not be submitted." };

  const token = String(fd.get("token") ?? "");
  if (!/^[a-f0-9-]{20,64}$/i.test(token)) return { ok: false, message: "Your session expired. Please refresh the page and try again." };

  let raw: unknown;
  try {
    raw = JSON.parse(String(fd.get("payload") ?? "{}"));
  } catch {
    return { ok: false, message: "We could not read the form. Please try again." };
  }
  const data = normaliseBooking(raw);
  const errors = validateBooking(data, "all");
  if (Object.keys(errors).length) {
    // Send the visitor back to the first step that has a problem.
    const order = ["services", "requirements", "location", "additional", "client", "review"] as const;
    const fieldStep = (field: string) => order.findIndex((s) => Object.keys(validateBooking(data, s)).includes(field));
    const step = Math.min(...Object.keys(errors).map(fieldStep).filter((i) => i >= 0));
    return { ok: false, message: "Some details need attention. Please check the highlighted fields.", errors, step: Number.isFinite(step) ? step : STEPS.length - 1 };
  }

  const { files, error: fileError } = await checkFiles(fd.getAll("files").filter((f): f is File => f instanceof File));
  if (fileError) return { ok: false, message: fileError, errors: { files: fileError }, step: 3 };

  const ip = await clientIp();
  const ipHash = hashIp(ip);
  if (rateLimited(`booking:${ipHash}`, 5, 60 * 60 * 1000)) {
    return { ok: false, message: "You have sent several requests recently. Please wait a while or call us directly." };
  }

  try {
    const { ref, id, duplicate } = await createBooking(data, token, files, ipHash);
    if (!duplicate) {
      const sections = summarise(data);
      const [client, admin] = await Promise.all([
        emailClientReceived(data.email, data.fullName, ref, sections),
        emailAdminNewBooking(ref, id, sections, data.email),
      ]);
      addEvent(id, "email", `Confirmation email to client ${client ? "sent" : "not sent (email not configured or failed)"}; admin notification ${admin ? "sent" : "not sent"}.`);
    }
    return { ok: true, ref, message: "Your booking request has been submitted." };
  } catch (e) {
    console.error("[booking] submit failed", e);
    return { ok: false, message: "Something went wrong on our side. Please try again or call us directly." };
  }
}

export type TrackResult =
  | { ok: false; message: string }
  | {
      ok: true;
      booking: {
        ref: string; status: string; statusLabel: string; help: string; services: string[]; submitted: string; startDate: string; city: string;
        inspectionAt: string | null; timeline: { at: string; title: string; message: string }[];
      };
    };

export async function trackBooking(_: TrackResult | null, fd: FormData): Promise<TrackResult> {
  const ref = String(fd.get("ref") ?? "").trim().toUpperCase().slice(0, 40);
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 160);
  if (!ref || !email) return { ok: false, message: "Enter your booking reference and the email address used on the request." };

  const ip = await clientIp();
  if (rateLimited(`track:${hashIp(ip)}`, 15, 15 * 60 * 1000)) return { ok: false, message: "Too many attempts. Please try again in 15 minutes." };

  const b = getBookingByRef(ref);
  // Same message for "no such ref" and "wrong email" so references cannot be probed.
  if (!b || b.email !== email) return { ok: false, message: "We could not find a request with that reference and email address." };

  const d = parseData(b);
  const timeline = bookingEvents(b.id)
    .filter((e) => e.public)
    .map((e) => ({ at: e.created_at, title: e.to_status ? statusLabel(e.to_status) : e.kind === "inspection" ? "Site inspection scheduled" : "Update", message: e.message }));

  return {
    ok: true,
    booking: {
      ref: b.ref, status: b.status, statusLabel: statusLabel(b.status), help: STATUS_HELP[b.status] ?? "",
      services: d.services.map(serviceLabel), submitted: b.created_at, startDate: b.start_date, city: b.city,
      inspectionAt: b.inspection_at, timeline,
    },
  };
}
