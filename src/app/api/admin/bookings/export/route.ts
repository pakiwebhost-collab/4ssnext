import { currentUser } from "@/lib/auth";
import { canBookings } from "@/lib/roles";
import { all } from "@/lib/db";
import { serviceLabel, statusLabel } from "@/lib/booking/constants";

const cell = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s; // prevent spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
};

export async function GET() {
  const user = await currentUser();
  if (!user || !canBookings(user.role)) return new Response("Forbidden", { status: 403 });
  const rows = all<Record<string, string | number>>(
    `SELECT b.ref, b.status, b.priority, b.services, b.client_name, b.company, b.email, b.phone, b.whatsapp, b.city, b.area, b.start_date, b.guards,
            u.name AS assigned, b.created_at FROM bookings b LEFT JOIN users u ON u.id = b.assigned_to ORDER BY b.id DESC`,
  );
  const head = ["Reference", "Status", "Priority", "Services", "Client", "Company", "Email", "Phone", "WhatsApp", "City", "Area", "Start date", "Guards", "Assigned to", "Submitted (UTC)"];
  const lines = rows.map((r) =>
    [r.ref, statusLabel(String(r.status)), r.priority, (JSON.parse(String(r.services)) as string[]).map(serviceLabel).join("; "), r.client_name, r.company, r.email, r.phone, r.whatsapp, r.city, r.area, r.start_date, r.guards, r.assigned ?? "", r.created_at]
      .map(cell).join(","),
  );
  return new Response("﻿" + [head.map(cell).join(","), ...lines].join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="4ss-bookings-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
