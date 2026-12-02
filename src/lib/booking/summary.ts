import type { BookingData } from "./schema";
import { DURATIONS, SYSTEM_OPTIONS, TRAVEL_OPTIONS, serviceLabel } from "./constants";
import { needsGuards } from "./schema";

export type SummarySection = { step: string; title: string; rows: [string, string][] };

const yn = (v: string) => (v === "yes" ? "Yes" : v === "no" ? "No" : v);
const fmtDate = (v: string) => {
  if (!v) return "";
  const d = new Date(v + "T00:00:00");
  return isNaN(d.getTime()) ? v : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};
const MAP: Record<string, string> = {
  armed: "Armed", unarmed: "Unarmed", mixed: "Mixed (armed & unarmed)", "no-preference": "No preference",
  any: "No preference", male: "Male", female: "Female",
  indoor: "Indoor", outdoor: "Outdoor", both: "Indoor & outdoor",
  none: "None", onsite: "On-site monitoring", remote: "Remote monitoring",
  daily: "Daily", weekly: "Weekly", monthly: "Monthly",
  new: "New contract", replacement: "Replacing current provider",
};
const m = (v: string) => MAP[v] ?? v;

/** Human-readable summary of a booking, grouped by wizard step. Empty values are dropped. */
export function summarise(d: BookingData): SummarySection[] {
  const has = (id: string) => d.services.includes(id);
  const duration = d.duration === "custom" ? d.customDuration : DURATIONS.find((x) => x.id === d.duration)?.label ?? d.duration;
  const sections: SummarySection[] = [
    {
      step: "services", title: "Services",
      rows: [["Selected services", d.services.map(serviceLabel).join(", ")], ["Other service", has("other") ? d.otherService : ""]],
    },
    {
      step: "requirements", title: "Security requirements",
      rows: needsGuards(d.services)
        ? [
            ["Guards required", d.guards], ["Armed / unarmed", m(d.armedPreference)], ["Duty hours", d.dutyHours ? `${d.dutyHours} hours` : ""],
            ["Shifts per day", d.shifts], ["Start date", fmtDate(d.startDate)], ["Contract duration", duration], ["Gender preference", m(d.gender)],
            ["Special requirements", d.special],
          ]
        : [["Start date", fmtDate(d.startDate)], ["Contract duration", duration], ["Special requirements", d.special]],
    },
  ];
  if (has("event"))
    sections.push({
      step: "requirements", title: "Event details",
      rows: [
        ["Event name", d.eventName], ["Event type", d.eventType], ["Expected visitors", d.expectedVisitors], ["Event date", fmtDate(d.eventDate)],
        ["Time", d.eventStart && d.eventEnd ? `${d.eventStart} – ${d.eventEnd}` : ""], ["Venue", m(d.venueType)],
        ["VIP guests", d.vipGuests === "yes" ? `Yes (${d.vipGuestCount})` : "No"],
      ],
    });
  if (has("vip"))
    sections.push({
      step: "requirements", title: "VIP & executive protection",
      rows: [
        ["Protection duration", d.vipDuration], ["Executives to protect", d.executives],
        ["Travel", d.travel.map((t) => TRAVEL_OPTIONS.find((o) => o.id === t)?.label ?? t).join(", ")],
        ["Armoured vehicle needed", yn(d.armoredVehicle)], ["Other details", d.vipNotes],
      ],
    });
  if (has("cctv"))
    sections.push({
      step: "requirements", title: "CCTV & surveillance",
      rows: [["Cameras (approx.)", d.cameras], ["Monitoring", m(d.monitoring)], ["Areas to cover", d.coverage], ["Existing CCTV system", yn(d.existingCctv)]],
    });
  sections.push(
    {
      step: "location", title: "Location",
      rows: [
        ["Country", d.country], ["City", d.city], ["Area", d.area], ["Address", d.address], ["Site type", d.siteType],
        ["Number of locations", d.locations], ["Google Maps", d.mapsUrl], ["Site inspection required", yn(d.inspection)],
      ],
    },
    {
      step: "additional", title: "Additional requirements",
      rows: [
        ["Existing security team", yn(d.hasTeam)], ["Contract type", m(d.contractType)], ["Current provider", d.currentProvider],
        ["Systems required", d.systems.map((s) => SYSTEM_OPTIONS.find((o) => o.id === s)?.label ?? s).join(", ") || "None"],
        ["Security reporting", m(d.reporting)], ["Security concerns", d.concerns],
      ],
    },
    {
      step: "client", title: "Client information",
      rows: [
        ["Full name", d.fullName], ["Company", d.company], ["Designation", d.designation], ["Email", d.email], ["Contact number", d.phone],
        ["WhatsApp", d.whatsapp], ["Country", d.clientCountry],
      ],
    },
  );
  return sections.map((s) => ({ ...s, rows: s.rows.filter(([, v]) => v && String(v).trim()) as [string, string][] }));
}
