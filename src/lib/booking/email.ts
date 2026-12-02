import "server-only";
import { esc, sendMail } from "@/lib/mail";
import { getSite } from "@/lib/content";
import type { SummarySection } from "./summary";
import { STATUS_HELP, statusLabel } from "./constants";

const SITE_URL = () => (process.env.SITE_URL || "https://4ssecurity.pk").replace(/\/$/, "");

/** Branded HTML email layout (inline styles for email clients). */
function layout(title: string, bodyHtml: string) {
  const site = getSite();
  return `<!doctype html><html><body style="margin:0;background:#f2f1ed;font-family:Arial,Helvetica,sans-serif;color:#1b1f27">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f1ed;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border-radius:8px;overflow:hidden">
<tr><td style="background:#0a0c10;padding:22px 28px;border-bottom:4px solid #d59628">
<div style="font-size:20px;font-weight:bold;color:#ffffff;letter-spacing:.5px">FOUR STARS SECURITY</div>
<div style="font-size:11px;color:#d59628;letter-spacing:2px;text-transform:uppercase;margin-top:4px">${esc(site.tagline)}</div></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;color:#0a0c10">${esc(title)}</h1>
${bodyHtml}
</td></tr>
<tr><td style="background:#f7f6f2;padding:18px 28px;font-size:12px;color:#6b7080;line-height:1.6">
${esc(site.companyName)} · ${esc(site.address)}<br>${esc(site.phones[0]?.number ?? "")} · <a href="mailto:${esc(site.email)}" style="color:#b57d17">${esc(site.email)}</a></td></tr>
</table></td></tr></table></body></html>`;
}

const p = (t: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6">${t}</p>`;
const refBox = (ref: string) =>
  `<div style="margin:18px 0;padding:16px;border:1px dashed #d59628;background:#fdf8ee;border-radius:6px;text-align:center"><div style="font-size:11px;letter-spacing:2px;color:#6b7080;text-transform:uppercase">Booking reference</div><div style="font-size:24px;font-weight:bold;letter-spacing:1px;color:#0a0c10;margin-top:4px">${esc(ref)}</div></div>`;
const button = (href: string, label: string) =>
  `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#d59628;color:#0a0c10;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:4px;font-size:14px">${esc(label)}</a></p>`;

function sectionsHtml(sections: SummarySection[]) {
  return sections
    .map(
      (s) => `<h3 style="margin:22px 0 8px;font-size:13px;letter-spacing:1.5px;text-transform:uppercase;color:#b57d17">${esc(s.title)}</h3>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px">${s.rows
        .map(([k, v]) => `<tr><td style="padding:7px 10px;background:#f7f6f2;width:38%;vertical-align:top;font-weight:bold;border-bottom:1px solid #fff">${esc(k)}</td><td style="padding:7px 10px;vertical-align:top;white-space:pre-wrap;border-bottom:1px solid #f2f1ed">${esc(v)}</td></tr>`)
        .join("")}</table>`,
    )
    .join("");
}
const sectionsText = (sections: SummarySection[]) =>
  sections.map((s) => `\n${s.title.toUpperCase()}\n${s.rows.map(([k, v]) => `${k}: ${v}`).join("\n")}`).join("\n");

export async function emailClientReceived(to: string, name: string, ref: string, sections: SummarySection[]) {
  const track = `${SITE_URL()}/track-booking/?ref=${encodeURIComponent(ref)}`;
  const html = layout(
    "We have received your booking request",
    p(`Dear ${esc(name)},`) +
      p("Thank you for contacting Four Stars Security Services. Your security service request has been received and our operations team will review it shortly.") +
      refBox(ref) +
      p("<strong>Please note:</strong> this email confirms that we received your request only. It is not a confirmation of service or availability. A member of our team will contact you to discuss your requirements, arrange a site inspection if needed and share a formal quotation.") +
      button(track, "Track your request") +
      sectionsHtml(sections),
  );
  return sendMail({
    to,
    subject: `Booking request received – ${ref} | Four Stars Security`,
    html,
    text: `Dear ${name},\n\nWe have received your security service request. Reference: ${ref}\n\nThis confirms receipt only, not service availability. Our team will contact you shortly.\n\nTrack your request: ${track}\n${sectionsText(sections)}`,
  });
}

export async function emailAdminNewBooking(ref: string, bookingId: number, sections: SummarySection[], replyTo: string) {
  const site = getSite();
  const link = `${SITE_URL()}/admin/bookings/${bookingId}/`;
  const html = layout(`New booking request ${ref}`, p("A new security service booking request was submitted on the website.") + button(link, "Open in admin") + sectionsHtml(sections));
  return sendMail({
    to: site.notifyEmail || site.email,
    replyTo,
    subject: `New booking request ${ref}`,
    html,
    text: `New booking request ${ref}\n${link}\n${sectionsText(sections)}`,
  });
}

export async function emailStatusChange(to: string, name: string, ref: string, status: string, message: string) {
  const track = `${SITE_URL()}/track-booking/?ref=${encodeURIComponent(ref)}`;
  const html = layout(
    `Update on your request ${ref}`,
    p(`Dear ${esc(name)},`) +
      p(`The status of your security service request has been updated to <strong>${esc(statusLabel(status))}</strong>.`) +
      p(esc(STATUS_HELP[status] ?? "")) +
      (message ? `<div style="margin:0 0 14px;padding:14px 16px;background:#f7f6f2;border-left:3px solid #d59628;font-size:14px;line-height:1.6;white-space:pre-wrap">${esc(message)}</div>` : "") +
      refBox(ref) +
      button(track, "View request status"),
  );
  return sendMail({
    to,
    subject: `${statusLabel(status)} – ${ref} | Four Stars Security`,
    html,
    text: `Dear ${name},\n\nYour request ${ref} is now: ${statusLabel(status)}.\n${STATUS_HELP[status] ?? ""}\n${message ? `\n${message}\n` : ""}\nTrack: ${track}`,
  });
}

export async function emailInspection(to: string, name: string, ref: string, when: string, notes: string) {
  const html = layout(
    `Site inspection scheduled – ${ref}`,
    p(`Dear ${esc(name)},`) +
      p(`We have scheduled a site inspection for your premises on <strong>${esc(when)}</strong> (Pakistan time). Our officer will assess the site and your security requirements.`) +
      (notes ? p(esc(notes)) : "") +
      p("If this time does not suit you, please reply to this email or call us to reschedule.") +
      refBox(ref),
  );
  return sendMail({ to, subject: `Site inspection scheduled – ${ref}`, html, text: `Site inspection for ${ref} scheduled on ${when} (PKT).\n${notes}` });
}

export async function emailQuotation(to: string, name: string, ref: string, quoteNo: string, pdf: Buffer, message: string) {
  const html = layout(
    `Your security services quotation ${quoteNo}`,
    p(`Dear ${esc(name)},`) +
      p(`Please find attached our quotation <strong>${esc(quoteNo)}</strong> for your request ${esc(ref)}.`) +
      (message ? p(esc(message)) : "") +
      p("The quotation is subject to final agreement and a signed contract. Services are confirmed only after written approval by both parties.") +
      refBox(ref),
  );
  return sendMail({
    to,
    subject: `Quotation ${quoteNo} – Four Stars Security`,
    html,
    text: `Dear ${name},\n\nPlease find attached quotation ${quoteNo} for request ${ref}.\n${message}`,
    attachments: [{ filename: `${quoteNo}.pdf`, content: pdf, contentType: "application/pdf" }],
  });
}
