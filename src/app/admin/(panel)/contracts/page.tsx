import Link from "next/link";
import { FileSignature } from "lucide-react";
import { all } from "@/lib/db";
import { requireBookings } from "@/lib/auth";
import { formatDate } from "@/lib/util";
import { Badge, PageHeader } from "@/components/admin/ui";

type Row = {
  id: number; number: string; booking_id: number; ref: string; client_name: string; company: string; city: string; start_date: string; end_date: string;
  monthly_value: number; guards: number; status: string; signed_at: string | null; deployed: number;
};

export default async function ContractsAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireBookings();
  const { status = "active" } = await searchParams;
  const st = ["active", "completed", "terminated", "all"].includes(status) ? status : "active";
  const rows = all<Row>(
    `SELECT c.*, b.ref, b.client_name, b.company, b.city,
       (SELECT COUNT(*) FROM deployments d WHERE d.contract_id = c.id AND d.status = 'active') AS deployed
     FROM contracts c JOIN bookings b ON b.id = c.booking_id ${st === "all" ? "" : "WHERE c.status = ?"} ORDER BY c.id DESC`,
    ...(st === "all" ? [] : [st]),
  );
  const monthly = rows.filter((r) => r.status === "active").reduce((s, r) => s + r.monthly_value, 0);

  return (
    <>
      <PageHeader title="Contracts & deployments" description="Contracts created from approved booking requests, with guards currently deployed." />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        {["active", "completed", "terminated", "all"].map((s) => (
          <Link key={s} href={`/admin/contracts/?status=${s}`} className={`rounded-full px-3 py-1.5 font-medium capitalize ${st === s ? "bg-zinc-900 text-white" : "border border-zinc-200 bg-white"}`}>{s}</Link>
        ))}
        {st === "active" && rows.length > 0 && <span className="ml-auto text-zinc-500">Active monthly value: <strong className="text-zinc-900">PKR {monthly.toLocaleString("en-PK")}</strong></span>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wider text-zinc-500">
            <tr><th className="p-3">Contract</th><th className="p-3">Client</th><th className="p-3">Period</th><th className="p-3">Guards</th><th className="p-3 text-right">Monthly</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-zinc-50">
                <td className="p-3"><Link href={`/admin/bookings/${r.booking_id}/`} className="flex items-center gap-2 font-mono font-semibold hover:text-amber-700"><FileSignature className="size-4 text-amber-600" />{r.number}</Link><span className="text-xs text-zinc-400">{r.ref}</span></td>
                <td className="p-3"><p className="font-medium">{r.client_name}</p><p className="text-xs text-zinc-500">{[r.company, r.city].filter(Boolean).join(" · ")}</p></td>
                <td className="p-3 text-xs">{formatDate(r.start_date)} → {r.end_date ? formatDate(r.end_date) : "ongoing"}</td>
                <td className="p-3"><span className={r.deployed < r.guards ? "font-semibold text-amber-700" : ""}>{r.deployed}</span> / {r.guards} deployed</td>
                <td className="p-3 text-right">PKR {r.monthly_value.toLocaleString("en-PK")}</td>
                <td className="p-3"><div className="flex flex-wrap gap-1"><Badge tone={r.status === "active" ? "green" : r.status === "terminated" ? "red" : "zinc"}>{r.status}</Badge>{!r.signed_at && <Badge tone="amber">unsigned</Badge>}</div></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="p-10 text-center text-zinc-500">No contracts yet. Approve a booking request and create its contract from the booking page.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
