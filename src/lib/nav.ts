import type { PageRow } from "./types";
import { pagePath } from "./util";

export type NavLink = { label: string; href: string; note?: string; children?: NavLink[] };

/**
 * Menu order and labels, matching the main menu of the old 4ssecurity.pk site. Labels here only change the menu
 * text; page titles, headings and SEO stay as set in the CMS. Published pages not listed here are still shown,
 * after the listed ones (in CMS order, with their page title), so new pages appear in the menu automatically.
 */
const MENU: Record<"service" | "industry" | "location", [path: string, label: string][]> = {
  service: [
    ["our-services/bulletproof-bombproof-vehicle-services", "Bulletproof & Bombproof Vehicle Services"],
    ["our-services/executive-protection-team-retired-ssg-commandos", "Executive Protection Team (Retired SSG Commandos)"],
    ["our-services/mobile-force-anti-terrorist-squads", "Mobile Force & Anti-Terrorist Squads"],
    ["our-services/mobile-armed-escort-and-bodyguard-service", "Mobile Armed Escort & Bodyguard Service"],
    ["our-services/corporate-functions-security-coverage", "Corporate Functions Security Coverage"],
    ["our-services/cctv-installation-maintenance", "CCTV Installation & Maintenance"],
    ["our-services/lady-searchers-drivers-peons", "Lady Searchers – Drivers & Peons"],
  ],
  industry: [
    ["industries/petrol-pump-security-guards", "Security Guards For Petrol Pumps"],
    ["industries/security-guards-for-supermarkets", "Security Guards For Supermarket"],
    ["industries/security-guards-for-factories", "Security Guards for Factories"],
    ["industries/security-guard-for-banks", "Security Guards For Banks"],
    ["industries/security-guards-for-schools", "Security Guards for Schools Colleges and Universities"],
    ["industries/security-guards-for-offices", "Security Guards For Corporate Offices"],
    ["industries/security-guards-for-hospitals", "Security Guards For Hospitals and Clinics"],
    ["industries/security-guards-for-housing-societies", "Security Guards For Housing Societies"],
  ],
  location: [
    ["locations/security-services-karachi", "Security Services in Karachi"],
    ["locations/security-services-karachi/security-guards-bahria-town-karachi", "Security Guards in Bahria Town Karachi"],
    ["locations/security-services-karachi/security-guards-clifton-karachi", "Security Guards in Clifton Karachi"],
    ["locations/security-services-karachi/security-guards-pechs-karachi", "Security Guards in PECHS Karachi"],
    ["locations/security-services-karachi/security-guards-dha-karachi", "Security Guards in DHA Karachi"],
    ["locations/security-services-hyderabad", "Security Services in Hyderabad"],
    ["locations/security-services-in-peshawar", "Security Services in Peshawar"],
    ["locations/security-guards-quetta", "Security Services in Quetta"],
  ],
};

/** Menu entries for one section. A page whose path sits under another listed page becomes its sub-menu item. */
export function menuFor(type: keyof typeof MENU, pages: PageRow[]): NavLink[] {
  const listed = MENU[type];
  const rank = new Map(listed.map(([p], i) => [p, i]));
  const label = new Map(listed);
  const sorted = [...pages].sort((a, b) => (rank.get(a.path) ?? listed.length + a.sort) - (rank.get(b.path) ?? listed.length + b.sort));
  const paths = new Set(sorted.map((p) => p.path));
  const parentOf = (path: string) => {
    const parts = path.split("/");
    for (let i = parts.length - 1; i > 1; i--) {
      const parent = parts.slice(0, i).join("/");
      if (paths.has(parent)) return parent;
    }
    return null;
  };
  const items = new Map<string, NavLink>();
  const top: NavLink[] = [];
  for (const p of sorted) {
    const link: NavLink = { label: label.get(p.path) ?? p.title, href: pagePath(p.path) };
    items.set(p.path, link);
    const parent = parentOf(p.path);
    const holder = parent ? items.get(parent) : undefined;
    if (holder) (holder.children ??= []).push(link);
    else top.push(link);
  }
  return top;
}
