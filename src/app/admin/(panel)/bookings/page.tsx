import Link from "next/link";
import { ArrowDownUp, CalendarDays, Download, ExternalLink, MapPin, Search, Users } from "lucide-react";
import { all, get } from "@/lib/db";
import { requireBookings } from "@/lib/auth";
import { SERVICES, STATUSES, serviceLabel, statusLabel, statusTone } from "@/lib/booking/constants";
import { formatDate } from "@/lib/util";
import { Badge, Notice, PageHeader, btnSecondary } from "@/components/admin/ui";
import type { BookingRow } from "@/lib/booking/server";

const PER_PAGE = 25;
const SORTS: Record<string, string> = {
  newest: "b.id DESC",
  oldest: "b.id ASC",
  start: "CASE WHEN b.start_date = '' THEN 1 ELSE 0 END, b.start_date ASC",
  priority: "CASE b.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, b.id DESC",
  updated: "b.updated_at DESC",
};
const PRIORITY_TONE = { urgent: "red", high: "amber", normal: "zinc", low: "zinc" } as const;

type SP = { q?: string; status?: string; service?: string; assigned?: string; sort?: string; page?: string; deleted?: string };

export default async function BookingsAdmin({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireBookings();
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 80).trim();
  const status = STATUSES.some((s) => s.id === sp.status) ? sp.status! : "";
  const service = SERVICES.some((s) => s.id === sp.service) ? sp.service! : "";
  const sort = SORTS[sp.sort ?? ""] ? sp.sort! : "newest";
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);

  const where: string[] = [];
  const params: (string | number)[] = [];
  if (q) {
    where.push("(b.ref LIKE ? OR b.client_name LIKE ? OR b.company LIKE ? OR b.email LIKE ? OR b.phone LIKE ? OR b.city LIKE ? OR b.area LIKE ?)");
    params.push(...Array(7).fill(`%${q}%`));
  }
  if (service) { where.push("b.services LIKE ?"); params.push(`%"${service}"%`); }
  if (sp.assigned === "me") { where.push("b.assigned_to = ?"); params.push(me.id); }
  if (sp.assigned === "none") where.push("b.assigned_to IS NULL");
  const baseWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const counts = Object.fromEntries(all<{ status: string; n: number }>(`SELECT b.status, COUNT(*) n FROM bookings b ${baseWhere} GROUP BY b.status`, ...params).map((r) => [r.status, r.n]));
  const totalAll = Object.values(counts).reduce((a, b) => a + b, 0);

  const fullWhere = status ? `${baseWhere ? baseWhere + " AND" : "WHERE"} b.status = ?` : baseWhere;
  const fullParams = status ? [...params, status] : params;
  const total = get<{ n: number }>(`SELECT COUNT(*) n FROM bookings b ${fullWhere}`, ...fullParams)?.n ?? 0;
  const rows = all<BookingRow & { assignee: string | null }>(
    `SELECT b.*, u.name AS assignee FROM bookings b LEFT JOIN users u ON u.id = b.assigned_to ${fullWhere} ORDER BY ${SORTS[sort]} LIMIT ? OFFSET ?`,
    ...fullParams, PER_PAGE, (page - 1) * PER_PAGE,
  );
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const link = (o: Partial<SP>) => {
    const p = new URLSearchParams();
    const m = { q, status, service, assigned: sp.assigned ?? "", sort, ...o };
    Object.entries(m).forEach(([k, v]) => v && !(k === "sort" && v === "newest") && !(k === "page" && v === "1") && p.set(k, String(v)));
    const s = p.toString();
    return `/admin/bookings/${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Booking requests"
        description="Security service requests submitted through the website booking form."
        actions={<>
          <a href="/book-security-services/" target="_blank" className={btnSecondary}><ExternalLink className="size-4" />Booking form</a>
          <a href="/api/admin/bookings/export" download className={btnSecondary}><Download className="size-4" />Export CSV</a>
        </>}
      />
      {sp.deleted && <Notice>Booking deleted.</Notice>}

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-zinc-200">
        <Link href={link({ status: "", page: "1" })} className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium ${!status ? "border-amber-500" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}>All <span className="text-zinc-400">{totalAll}</span></Link>
        {STATUSES.map((s) => (
          <Link key={s.id} href={link({ status: s.id, page: "1" })} className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium ${status === s.id ? "border-amber-500" : "border-transparent text-zinc-500 hover:text-zinc-900"}`}>
            {s.label} <span className={counts[s.id] && s.id === "new" ? "font-bold text-amber-600" : "text-zinc-400"}>{counts[s.id] ?? 0}</span>
          </Link>
        ))}
      </div>

      <form className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto]">
        {status && <input type="hidden" name="status" value={status} />}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
          <input name="q" defaultValue={q} placeholder="Search reference, client, company, email, phone, area…" className="w-full rounded-md border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm" aria-label="Search bookings" />
        </div>
        <select name="service" defaultValue={service} className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" aria-label="Filter by service">
          <option value="">All services</option>{SERVICES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select name="assigned" defaultValue={sp.assigned ?? ""} className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" aria-label="Filter by assignee">
          <option value="">Anyone</option><option value="me">Assigned to me</option><option value="none">Unassigned</option>
        </select>
        <select name="sort" defaultValue={sort} className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" aria-label="Sort">
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="start">Start date</option><option value="priority">Priority</option><option value="updated">Recently updated</option>
        </select>
        <button className="inline-flex items-center justify-center gap-2 rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600"><ArrowDownUp className="size-4" />Apply</button>
      </form>

      <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
        <ul className="divide-y divide-zinc-100">
          {rows.map((b) => {
            const services = JSON.parse(b.services) as string[];
            return (
              <li key={b.id}>
                <Link href={`/admin/bookings/${b.id}/`} className={`grid gap-3 p-4 transition hover:bg-zinc-50 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-center ${b.status === "new" ? "bg-amber-50/40" : ""}`}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-zinc-500">{b.ref}</span>
                      {b.priority !== "normal" && <Badge tone={PRIORITY_TONE[b.priority as keyof typeof PRIORITY_TONE] ?? "zinc"}>{b.priority}</Badge>}
                    </p>
                    <p className="mt-0.5 truncate font-medium">{b.client_name}{b.company && <span className="font-normal text-zinc-500"> · {b.company}</span>}</p>
                    <p className="mt-1 flex flex-wrap gap-1">{services.slice(0, 3).map((s) => <span key={s} className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700">{serviceLabel(s)}</span>)}{services.length > 3 && <span className="text-[11px] text-zinc-500">+{services.length - 3}</span>}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-zinc-600">
                    <span className="flex items-center gap-1.5"><MapPin className="size-3.5 text-zinc-400" />{[b.area, b.city].filter(Boolean).join(", ") || "-"}</span>
                    <span className="flex items-center gap-1.5"><CalendarDays className="size-3.5 text-zinc-400" />{b.start_date ? formatDate(b.start_date) : "-"}</span>
                    <span className="flex items-center gap-1.5"><Users className="size-3.5 text-zinc-400" />{b.guards ? `${b.guards} guards` : "No guards"}</span>
                    <span className="truncate">{b.assignee ? `→ ${b.assignee}` : <span className="text-zinc-400">Unassigned</span>}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 md:flex-col md:items-end">
                    <Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge>
                    <span className="text-xs text-zinc-400">{formatDate(b.created_at)}</span>
                  </div>
                </Link>
              </li>
            );
          })}
          {!rows.length && <li className="p-12 text-center text-sm text-zinc-500">No booking requests match these filters.</li>}
        </ul>
      </div>

      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
          <span className="text-zinc-500">{total} bookings · page {page} of {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={link({ page: String(page - 1) })} className={btnSecondary}>Previous</Link>}
            {page < pages && <Link href={link({ page: String(page + 1) })} className={btnSecondary}>Next</Link>}
          </div>
        </nav>
      )}
    </>
  );
}
