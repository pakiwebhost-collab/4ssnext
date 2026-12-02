// Role-based access rules shared by the admin UI (menu) and the server (pages + actions).
export const ROLES = [
  { id: "admin", label: "Administrator", desc: "Everything, including users" },
  { id: "editor", label: "Editor", desc: "Website content and inbox" },
  { id: "operations", label: "Operations", desc: "Bookings, quotations, contracts, guards and inbox" },
] as const;
export type Role = (typeof ROLES)[number]["id"];

export const canContent = (role: string) => role === "admin" || role === "editor";
export const canBookings = (role: string) => role === "admin" || role === "operations";

const CONTENT_PATHS = ["homepage", "pages", "posts", "team", "about", "clients", "gallery", "faqs", "media", "settings"];
const BOOKING_PATHS = ["bookings", "contracts", "guards"];

/** Returns true if the role may open the given /admin/... path. */
export function canAccessPath(role: string, pathname: string) {
  const seg = pathname.replace(/^\/admin\/?/, "").split("/")[0];
  if (CONTENT_PATHS.includes(seg)) return canContent(role);
  if (BOOKING_PATHS.includes(seg)) return canBookings(role);
  return true; // dashboard, inbox, users/account
}
