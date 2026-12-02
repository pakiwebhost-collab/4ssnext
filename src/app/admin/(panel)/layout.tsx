import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { canAccessPath, canBookings } from "@/lib/roles";
import AdminShell from "@/components/admin/AdminShell";

export const metadata: Metadata = { title: "Four Stars CMS", robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const path = (await headers()).get("x-admin-path") ?? "/admin/";
  if (!canAccessPath(user.role, path)) redirect("/admin/?error=forbidden");
  const unread = get<{ n: number }>("SELECT COUNT(*) AS n FROM submissions WHERE is_read = 0")?.n ?? 0;
  const newBookings = canBookings(user.role) ? (get<{ n: number }>("SELECT COUNT(*) AS n FROM bookings WHERE status = 'new'")?.n ?? 0) : 0;
  return (
    <AdminShell user={{ name: user.name, email: user.email, role: user.role }} unread={unread} newBookings={newBookings}>
      {children}
    </AdminShell>
  );
}
