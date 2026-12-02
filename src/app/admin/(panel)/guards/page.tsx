import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { all } from "@/lib/db";
import { requireBookings } from "@/lib/auth";
import type { GuardRow } from "@/lib/booking/server";
import { deleteGuard, saveGuard } from "@/app/admin/booking-actions";
import { ActionForm, ConfirmButton, inputCls, SubmitButton } from "@/components/admin/Form";
import { Badge, Card, Notice, PageHeader } from "@/components/admin/ui";

const TONE = { available: "green", deployed: "blue", leave: "amber", inactive: "zinc" } as const;

function GuardFields({ g }: { g?: GuardRow }) {
  return (
    <>
      <div className="sm:col-span-2"><label className="mb-1 block text-xs font-medium text-zinc-600">Full name</label><input name="name" defaultValue={g?.name} required className={inputCls} /></div>
      <div><label className="mb-1 block text-xs font-medium text-zinc-600">CNIC (last 4 digits)</label><input name="cnic_last4" defaultValue={g?.cnic_last4} maxLength={4} inputMode="numeric" pattern="\d{4}" className={inputCls} /></div>
      <div><label className="mb-1 block text-xs font-medium text-zinc-600">Phone</label><input name="phone" defaultValue={g?.phone} className={inputCls} /></div>
      <div><label className="mb-1 block text-xs font-medium text-zinc-600">Type</label><select name="kind" defaultValue={g?.kind ?? "unarmed"} className={inputCls}><option value="unarmed">Unarmed</option><option value="armed">Armed</option></select></div>
      <div><label className="mb-1 block text-xs font-medium text-zinc-600">Gender</label><select name="gender" defaultValue={g?.gender ?? "male"} className={inputCls}><option value="male">Male</option><option value="female">Female</option></select></div>
      {g && g.status !== "deployed" && (
        <div><label className="mb-1 block text-xs font-medium text-zinc-600">Status</label><select name="status" defaultValue={g.status} className={inputCls}><option value="available">Available</option><option value="leave">On leave</option><option value="inactive">Inactive</option></select></div>
      )}
      <div className="sm:col-span-2"><label className="mb-1 block text-xs font-medium text-zinc-600">Notes</label><input name="notes" defaultValue={g?.notes} className={inputCls} placeholder="Licence no., training, experience…" /></div>
    </>
  );
}

export default async function GuardsAdmin({ searchParams }: { searchParams: Promise<{ status?: string; error?: string }> }) {
  await requireBookings();
  const { status = "", error } = await searchParams;
  const guards = all<GuardRow & { assignment: string | null; booking_id: number | null }>(
    `SELECT g.*, (SELECT c.number || ' · ' || COALESCE(NULLIF(d.site,''),'site') FROM deployments d JOIN contracts c ON c.id = d.contract_id WHERE d.guard_id = g.id AND d.status = 'active' LIMIT 1) AS assignment,
       (SELECT c.booking_id FROM deployments d JOIN contracts c ON c.id = d.contract_id WHERE d.guard_id = g.id AND d.status = 'active' LIMIT 1) AS booking_id
     FROM guards g ${status ? "WHERE g.status = ?" : ""} ORDER BY g.name`,
    ...(status ? [status] : []),
  );
  const counts = Object.fromEntries(all<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM guards GROUP BY status").map((r) => [r.status, r.n]));

  return (
    <>
      <PageHeader title="Guards roster" description="Guards available for deployment. Only the last 4 CNIC digits are stored." />
      {error === "deployed" && <Notice tone="red">This guard is currently deployed. Withdraw them from the contract before deleting.</Notice>}
      <Card title="Add a guard" className="mb-6">
        <ActionForm action={saveGuard} resetOnSuccess className="grid gap-3 sm:grid-cols-4">
          <input type="hidden" name="id" value="0" />
          <GuardFields />
          <div className="sm:col-span-4"><SubmitButton><Plus className="size-4" />Add guard</SubmitButton></div>
        </ActionForm>
      </Card>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {[["", "All"], ["available", "Available"], ["deployed", "Deployed"], ["leave", "On leave"], ["inactive", "Inactive"]].map(([k, l]) => (
          <Link key={k} href={`/admin/guards/${k ? `?status=${k}` : ""}`} className={`rounded-full px-3 py-1.5 font-medium ${status === k ? "bg-zinc-900 text-white" : "border border-zinc-200 bg-white"}`}>
            {l} <span className="opacity-60">{k ? counts[k] ?? 0 : Object.values(counts).reduce((a, b) => a + b, 0)}</span>
          </Link>
        ))}
      </div>
      <div className="space-y-2">
        {guards.map((g) => (
          <details key={g.id} className="group rounded-lg border border-zinc-200 bg-white">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
              <span className="font-medium">{g.name}</span>
              <Badge tone={TONE[g.status as keyof typeof TONE] ?? "zinc"}>{g.status === "leave" ? "on leave" : g.status}</Badge>
              <span className="text-xs text-zinc-500">{g.kind}{g.gender === "female" ? " · female" : ""}{g.cnic_last4 && ` · CNIC ••••${g.cnic_last4}`}{g.phone && ` · ${g.phone}`}</span>
              {g.assignment && g.booking_id && <Link href={`/admin/bookings/${g.booking_id}/`} className="text-xs font-medium text-amber-700 hover:underline">{g.assignment}</Link>}
              <span className="ml-auto text-xs text-zinc-400 group-open:hidden">Edit</span>
            </summary>
            <div className="border-t border-zinc-100 p-4">
              <ActionForm action={saveGuard} className="grid gap-3 sm:grid-cols-4">
                <input type="hidden" name="id" value={g.id} />
                <GuardFields g={g} />
                <div className="sm:col-span-4"><SubmitButton>Save</SubmitButton></div>
              </ActionForm>
              <form action={deleteGuard} className="mt-3"><input type="hidden" name="id" value={g.id} /><ConfirmButton message={`Delete ${g.name} from the roster?`}><Trash2 className="size-4" />Delete</ConfirmButton></form>
            </div>
          </details>
        ))}
        {!guards.length && <p className="rounded-lg border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500">No guards in this list yet.</p>}
      </div>
    </>
  );
}
