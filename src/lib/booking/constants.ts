// Shared (client + server) booking constants.

export const SERVICES = [
  { id: "guards", label: "Security Guards", desc: "Trained static guards for any site" },
  { id: "armed", label: "Armed Security", desc: "Licensed armed guards & ex-servicemen" },
  { id: "unarmed", label: "Unarmed Security", desc: "Uniformed guards for access & patrol" },
  { id: "corporate", label: "Corporate Security", desc: "Offices, banks and business premises" },
  { id: "residential", label: "Residential Security", desc: "Homes, societies and compounds" },
  { id: "event", label: "Event Security", desc: "Functions, conferences & gatherings" },
  { id: "vip", label: "VIP & Executive Protection", desc: "Close protection by retired SSG" },
  { id: "industrial", label: "Industrial Security", desc: "Factories, warehouses & plants" },
  { id: "patrol", label: "Mobile Patrol", desc: "Vehicle & motorcycle patrol teams" },
  { id: "cctv", label: "CCTV & Surveillance", desc: "Installation, monitoring & upkeep" },
  { id: "other", label: "Other Security Services", desc: "Tell us what you need" },
] as const;
export type ServiceId = (typeof SERVICES)[number]["id"];
export const serviceLabel = (id: string) => SERVICES.find((s) => s.id === id)?.label ?? id;

export const STATUSES = [
  { id: "new", label: "New Request", tone: "amber" },
  { id: "review", label: "Under Review", tone: "blue" },
  { id: "inspection", label: "Site Inspection", tone: "blue" },
  { id: "quoted", label: "Quotation Sent", tone: "blue" },
  { id: "negotiation", label: "Negotiation", tone: "blue" },
  { id: "approved", label: "Approved", tone: "green" },
  { id: "contract", label: "Contract Signed", tone: "green" },
  { id: "deployment", label: "Deployment", tone: "green" },
  { id: "completed", label: "Completed", tone: "zinc" },
  { id: "rejected", label: "Rejected", tone: "red" },
] as const;
export type StatusId = (typeof STATUSES)[number]["id"];
export const statusLabel = (id: string) => STATUSES.find((s) => s.id === id)?.label ?? id;
export const statusTone = (id: string) => (STATUSES.find((s) => s.id === id)?.tone ?? "zinc") as "amber" | "blue" | "green" | "zinc" | "red";

/** Client-facing description of each status for the tracking page and emails. */
export const STATUS_HELP: Record<string, string> = {
  new: "We have received your request. Our team will review it shortly.",
  review: "Our operations team is reviewing your requirements.",
  inspection: "A site inspection is being arranged to assess your premises.",
  quoted: "A quotation has been sent to your email address.",
  negotiation: "We are finalising the details of your quotation with you.",
  approved: "Your request has been approved. A contract will follow.",
  contract: "Your contract has been signed. We are preparing deployment.",
  deployment: "Guards are being deployed to your site.",
  completed: "This service request has been completed. Thank you for choosing Four Stars.",
  rejected: "Unfortunately we are unable to proceed with this request. Our team will contact you with details.",
};

export const DUTY_HOURS = ["8", "10", "12", "24"] as const;
export const DURATIONS = [
  { id: "one-day", label: "One day" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
  { id: "custom", label: "Custom" },
] as const;
export const SITE_TYPES = [
  "Office / Corporate", "Residence / House", "Housing Society", "Factory / Industrial", "Warehouse", "Bank / Financial",
  "Retail / Shopping", "Hospital / Clinic", "School / University", "Construction Site", "Event Venue", "Petrol Pump", "Other",
] as const;
export const EVENT_TYPES = ["Corporate function", "Wedding", "Conference / Seminar", "Concert / Show", "Exhibition", "Sports event", "Religious gathering", "Other"] as const;
export const TRAVEL_OPTIONS = [
  { id: "local", label: "Within city" },
  { id: "intercity", label: "Intercity travel" },
  { id: "airport", label: "Airport pickup / drop" },
  { id: "international", label: "International delegation" },
] as const;
export const SYSTEM_OPTIONS = [
  { id: "cctv", label: "CCTV cameras" },
  { id: "access", label: "Access control" },
  { id: "alarm", label: "Alarm system" },
  { id: "walkthrough", label: "Walk-through gates / scanners" },
] as const;

export const MAX_FILES = 3;
export const MAX_FILE_MB = 10;
export const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
