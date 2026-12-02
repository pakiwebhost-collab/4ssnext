// Booking form data + validation shared by the browser (inline errors) and the server (authoritative check).
import { z } from "zod";
import { DURATIONS, DUTY_HOURS, SERVICES, SITE_TYPES } from "./constants";

export type BookingData = {
  services: string[];
  otherService: string;
  // Requirements
  guards: string;
  armedPreference: string;
  dutyHours: string;
  shifts: string;
  startDate: string;
  duration: string;
  customDuration: string;
  gender: string;
  special: string;
  // Event
  eventName: string;
  eventType: string;
  expectedVisitors: string;
  eventDate: string;
  eventStart: string;
  eventEnd: string;
  venueType: string;
  vipGuests: string;
  vipGuestCount: string;
  // VIP
  vipDuration: string;
  executives: string;
  travel: string[];
  armoredVehicle: string;
  vipNotes: string;
  // CCTV
  cameras: string;
  monitoring: string;
  coverage: string;
  existingCctv: string;
  // Location
  country: string;
  city: string;
  area: string;
  address: string;
  siteType: string;
  locations: string;
  mapsUrl: string;
  inspection: string;
  // Additional
  hasTeam: string;
  contractType: string;
  currentProvider: string;
  systems: string[];
  reporting: string;
  concerns: string;
  // Client
  fullName: string;
  company: string;
  designation: string;
  email: string;
  phone: string;
  whatsapp: string;
  clientCountry: string;
  acceptTerms: boolean;
};

export const emptyBooking = (): BookingData => ({
  services: [], otherService: "",
  guards: "", armedPreference: "", dutyHours: "12", shifts: "1", startDate: "", duration: "monthly", customDuration: "", gender: "any", special: "",
  eventName: "", eventType: "", expectedVisitors: "", eventDate: "", eventStart: "", eventEnd: "", venueType: "", vipGuests: "no", vipGuestCount: "",
  vipDuration: "", executives: "1", travel: [], armoredVehicle: "no", vipNotes: "",
  cameras: "", monitoring: "", coverage: "", existingCctv: "no",
  country: "Pakistan", city: "Karachi", area: "", address: "", siteType: "", locations: "1", mapsUrl: "", inspection: "yes",
  hasTeam: "no", contractType: "new", currentProvider: "", systems: [], reporting: "monthly", concerns: "",
  fullName: "", company: "", designation: "", email: "", phone: "", whatsapp: "", clientCountry: "Pakistan",
  acceptTerms: false,
});

export const STEPS = [
  { id: "services", title: "Services", hint: "What do you need?" },
  { id: "requirements", title: "Requirements", hint: "Guards, hours & duration" },
  { id: "location", title: "Location", hint: "Where is the site?" },
  { id: "additional", title: "Additional", hint: "Current setup & concerns" },
  { id: "client", title: "Your Details", hint: "How we reach you" },
  { id: "review", title: "Review", hint: "Check & submit" },
] as const;

const PHONE = /^\+?[0-9][0-9\s\-()]{6,18}$/;
const txt = (max: number) => z.string().trim().max(max, { error: `Keep this under ${max} characters.` });
const req = (msg: string, max = 200) => z.string().trim().min(1, { error: msg }).max(max, { error: `Keep this under ${max} characters.` });
const int = (min: number, max: number, msg: string) =>
  z.string().trim().regex(/^\d+$/, { error: msg }).refine((v) => +v >= min && +v <= max, { error: `Enter a number between ${min} and ${max}.` });
const date = (msg: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: msg });
const todayIso = () => {
  // Compare in Pakistan time so evening submissions are not rejected
  const d = new Date(Date.now() + 5 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
};

export const needsGuards = (s: string[]) => s.some((x) => x !== "cctv");

/** Validates one step (or everything with step = "all"). Returns field -> message. */
export function validateBooking(d: BookingData, step: (typeof STEPS)[number]["id"] | "all"): Record<string, string> {
  const errors: Record<string, string> = {};
  const add = (schema: z.ZodType, value: unknown, key: string) => {
    const r = schema.safeParse(value);
    if (!r.success && !errors[key]) errors[key] = r.error.issues[0]?.message ?? "Invalid value";
  };
  const has = (id: string) => d.services.includes(id);
  const run = (s: string) => step === "all" || step === s;

  if (run("services")) {
    const ids = SERVICES.map((s) => s.id) as string[];
    if (!d.services.length) errors.services = "Select at least one service.";
    else if (d.services.some((s) => !ids.includes(s))) errors.services = "Unknown service selected.";
    if (has("other")) add(req("Tell us which service you need.", 300), d.otherService, "otherService");
  }

  if (run("requirements")) {
    if (needsGuards(d.services)) {
      add(int(1, 500, "Enter the number of guards."), d.guards, "guards");
      add(z.enum(["armed", "unarmed", "mixed", "no-preference"], { error: "Choose armed or unarmed." }), d.armedPreference, "armedPreference");
      add(z.enum(DUTY_HOURS, { error: "Choose duty hours." }), d.dutyHours, "dutyHours");
      add(int(1, 4, "Enter the number of shifts."), d.shifts, "shifts");
      add(z.enum(["any", "male", "female", "mixed"], { error: "Choose a preference." }), d.gender, "gender");
    }
    add(date("Choose a start date."), d.startDate, "startDate");
    if (!errors.startDate && d.startDate < todayIso()) errors.startDate = "Start date cannot be in the past.";
    add(z.enum(DURATIONS.map((x) => x.id) as [string, ...string[]], { error: "Choose a contract duration." }), d.duration, "duration");
    if (d.duration === "custom") add(req("Describe the duration (e.g. 3 months).", 100), d.customDuration, "customDuration");
    add(txt(2000), d.special, "special");

    if (has("event")) {
      add(req("Enter the event name."), d.eventName, "eventName");
      add(req("Choose the event type."), d.eventType, "eventType");
      add(int(1, 1000000, "Enter expected visitors."), d.expectedVisitors, "expectedVisitors");
      add(date("Choose the event date."), d.eventDate, "eventDate");
      if (!errors.eventDate && d.eventDate < todayIso()) errors.eventDate = "Event date cannot be in the past.";
      add(z.string().regex(/^\d{2}:\d{2}$/, { error: "Start time required." }), d.eventStart, "eventStart");
      add(z.string().regex(/^\d{2}:\d{2}$/, { error: "End time required." }), d.eventEnd, "eventEnd");
      add(z.enum(["indoor", "outdoor", "both"], { error: "Choose the venue type." }), d.venueType, "venueType");
      if (d.vipGuests === "yes") add(int(1, 1000, "How many VIP guests?"), d.vipGuestCount, "vipGuestCount");
    }
    if (has("vip")) {
      add(req("How long is protection needed?", 120), d.vipDuration, "vipDuration");
      add(int(1, 50, "Enter the number of executives."), d.executives, "executives");
      add(txt(1000), d.vipNotes, "vipNotes");
    }
    if (has("cctv")) {
      add(int(1, 2000, "Enter approximate number of cameras."), d.cameras, "cameras");
      add(z.enum(["none", "onsite", "remote", "both"], { error: "Choose monitoring requirements." }), d.monitoring, "monitoring");
      add(req("Describe the areas to cover.", 1000), d.coverage, "coverage");
    }
  }

  if (run("location")) {
    add(req("Enter the country.", 60), d.country, "country");
    add(req("Enter the city.", 80), d.city, "city");
    add(req("Enter the area / locality.", 120), d.area, "area");
    add(req("Enter the complete address.", 400).refine((v) => v.length >= 8, { error: "Please enter the full address." }), d.address, "address");
    add(z.enum(SITE_TYPES, { error: "Choose the site type." }), d.siteType, "siteType");
    add(int(1, 100, "Enter number of locations."), d.locations, "locations");
    if (d.mapsUrl.trim()) {
      add(z.url({ error: "Paste a valid link." }).refine((u) => /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(u), { error: "Paste a Google Maps link." }), d.mapsUrl.trim(), "mapsUrl");
    }
    add(z.enum(["yes", "no"]), d.inspection, "inspection");
  }

  if (run("additional")) {
    add(z.enum(["yes", "no"], { error: "Choose yes or no." }), d.hasTeam, "hasTeam");
    add(z.enum(["new", "replacement"], { error: "Choose new or replacement." }), d.contractType, "contractType");
    add(txt(150), d.currentProvider, "currentProvider");
    add(z.enum(["none", "daily", "weekly", "monthly"], { error: "Choose reporting frequency." }), d.reporting, "reporting");
    add(txt(2000), d.concerns, "concerns");
  }

  if (run("client")) {
    add(req("Enter your full name.", 120).refine((v) => v.length >= 3, { error: "Enter your full name." }), d.fullName, "fullName");
    add(txt(150), d.company, "company");
    add(txt(100), d.designation, "designation");
    add(z.email({ error: "Enter a valid email address." }).max(160), d.email.trim(), "email");
    add(z.string().trim().regex(PHONE, { error: "Enter a valid contact number." }), d.phone, "phone");
    if (d.whatsapp.trim()) add(z.string().trim().regex(PHONE, { error: "Enter a valid WhatsApp number." }), d.whatsapp, "whatsapp");
    add(req("Enter your country.", 60), d.clientCountry, "clientCountry");
  }

  if (run("review")) {
    if (d.acceptTerms !== true) errors.acceptTerms = "Please accept the Terms & Conditions and Privacy Policy.";
  }
  return errors;
}

/** Keep only known keys with the right types, trimmed and length-capped (server side). */
export function normaliseBooking(input: unknown): BookingData {
  const base = emptyBooking();
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out = { ...base } as Record<string, unknown>;
  for (const [k, v] of Object.entries(base)) {
    const raw = src[k];
    if (Array.isArray(v)) out[k] = Array.isArray(raw) ? raw.filter((x) => typeof x === "string").map((x) => x.slice(0, 40)).slice(0, 20) : [];
    else if (typeof v === "boolean") out[k] = raw === true;
    else out[k] = typeof raw === "string" ? raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, 2000) : String(v);
  }
  return out as BookingData;
}
