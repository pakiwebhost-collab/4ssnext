import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarClock, Download, FileSignature, FileText, History, Mail, MapPin, MessageSquare, Paperclip, Phone, Send, Trash2, UserPlus, Users,
} from "lucide-react";
import { all } from "@/lib/db";
import { currentUser, requireBookings } from "@/lib/auth";
import { STATUSES, serviceLabel, statusLabel, statusTone } from "@/lib/booking/constants";
import { summarise } from "@/lib/booking/summary";
import { needsGuards } from "@/lib/booking/schema";
import {
  type DeploymentRow, type GuardRow, type QuoteItem, bookingContract, bookingEvents, bookingFiles, bookingQuotes, getBooking, parseData, staffUsers,
} from "@/lib/booking/server";
import { telHref, waHref } from "@/lib/util";
import {
  addDeployment, addNote, assignBooking, createContract, deleteBooking, deleteQuote, editBooking, endDeployment, scheduleInspection, sendQuote, updateContract, updateStatus,
} from "@/app/admin/booking-actions";
import { ActionForm, ConfirmButton, Field, inputCls, Label, SubmitButton, TextArea, Toggle } from "@/components/admin/Form";
import { Badge, Card, PageHeader, btnSecondary } from "@/components/admin/ui";
import QuoteBuilder from "@/components/admin/booking/QuoteBuilder";
import { WhatsappIcon } from "@/components/site/Icon";

const pkt = (s: string | null) => {
  if (!s) return "";
  const d = new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z");
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" });
};
const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5 * 3600 * 1000).toISOString().slice(0, 16) : "");
const money = (n: number) => "PKR " + n.toLocaleString("en-PK", { maximumFractionDigits: 2 });
const EVENT_LABEL: Record<string, string> = { created: "Submitted", status: "Status", note: "Internal note", assign: "Assignment", inspection: "Inspection", quote: "Quotation", contract: "Contract", deployment: "Deployment", edit: "Edited", email: "Email", files: "Files" };

function Hidden({ id }: { id: number }) {
  return <input type="hidden" name="booking_id" value={id} />;
}

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireBookings();
  const me = (await currentUser())!;
  const { id } = await params;
  const b = getBooking(Number(id));
  if (!b) notFound();
  const d = parseData(b);
  const events = bookingEvents(b.id);
  const files = bookingFiles(b.id);
  const quotes = bookingQuotes(b.id);
  const contract = bookingContract(b.id);
  const staff = staffUsers();
  const deployments = contract
    ? all<DeploymentRow & { guard_name: string; guard_kind: string }>("SELECT d.*, g.name AS guard_name, g.kind AS guard_kind FROM deployments d JOIN guards g ON g.id = d.guard_id WHERE d.contract_id = ? ORDER BY d.status, d.id DESC", contract.id)
    : [];
  const available = all<GuardRow>("SELECT * FROM guards WHERE status = 'available' ORDER BY name");
  const statusIdx = STATUSES.findIndex((s) => s.id === b.status);
  const canContract = !contract && statusIdx >= STATUSES.findIndex((s) => s.id === "approved") && b.status !== "rejected";

  // Pre-fill the first quote line from the request.
  const suggested: QuoteItem[] = needsGuards(d.services) && d.guards
    ? [{ description: `${d.armedPreference === "armed" ? "Armed" : d.armedPreference === "unarmed" ? "Unarmed" : ""} security guard, ${d.dutyHours}-hour duty`.trim().replace(/^,/, ""), qty: Number(d.guards) || 1, unit: "Guard / month", rate: 0 }]
    : [];
  if (d.services.includes("cctv") && d.cameras) suggested.push({ description: "CCTV camera supply & installation", qty: Number(d.cameras) || 1, unit: "Camera", rate: 0 });

  return (
    <>
      <PageHeader
        title={b.client_name + (b.company ? ` · ${b.company}` : "")}
        description={`${b.ref} · submitted ${pkt(b.created_at)} PKT`}
        back="/admin/bookings/"
        actions={<Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge>}
      />

      {/* Workflow progress */}
      <div className="mb-6 overflow-x-auto rounded-lg border border-zinc-200 bg-white p-4">
        <ol className="flex min-w-[720px] gap-1">
          {STATUSES.filter((s) => s.id !== "rejected").map((s, i) => (
            <li key={s.id} className="flex-1">
              <div className={`h-1.5 rounded-full ${b.status === "rejected" ? "bg-red-200" : i <= statusIdx ? "bg-amber-500" : "bg-zinc-200"}`} />
              <p className={`mt-1.5 text-[11px] font-medium ${s.id === b.status ? "text-zinc-900" : "text-zinc-400"}`}>{s.label}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {/* Contact quick actions */}
          <Card>
            <div className="flex flex-wrap gap-2">
              <a href={telHref(b.phone)} className={btnSecondary}><Phone className="size-4" />{b.phone}</a>
              {(b.whatsapp || b.phone) && <a href={waHref((b.whatsapp || b.phone).replace(/^0/, "92"), `Assalam o Alaikum ${b.client_name}, this is Four Stars Security regarding your request ${b.ref}.`)} target="_blank" className={btnSecondary}><WhatsappIcon className="size-4" />WhatsApp</a>}
              <a href={`mailto:${b.email}?subject=${encodeURIComponent(`Your security request ${b.ref}`)}`} className={btnSecondary}><Mail className="size-4" />{b.email}</a>
              {d.mapsUrl && <a href={d.mapsUrl} target="_blank" rel="noopener noreferrer" className={btnSecondary}><MapPin className="size-4" />Open map</a>}
            </div>
          </Card>

          {/* Submitted information */}
          <Card title="Request details">
            <div className="grid gap-6 lg:grid-cols-2">
              {summarise(d).map((s) => (
                <section key={s.title} className="min-w-0">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-700">{s.title}</h3>
                  <dl className="divide-y divide-zinc-100 rounded-md border border-zinc-100 text-sm">
                    {s.rows.map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 px-3 py-2 sm:grid-cols-[130px_minmax(0,1fr)]"><dt className="text-zinc-500">{k}</dt><dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{v}</dd></div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
            {files.length > 0 && (
              <div className="mt-6">
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700"><Paperclip className="size-3.5" />Attachments (private)</h3>
                <ul className="flex flex-wrap gap-2">
                  {files.map((f) => (
                    <li key={f.id}><a href={`/api/admin/bookings/${b.id}/files/${f.id}`} target="_blank" className={btnSecondary}><FileText className="size-4" />{f.original_name} <span className="text-xs text-zinc-400">{(f.size / 1048576).toFixed(1)} MB</span></a></li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          {/* Quotations */}
          <Card title="Quotations" description="Create a quotation, check the PDF, then email it to the client.">
            {quotes.length > 0 && (
              <ul className="mb-6 space-y-3">
                {quotes.map((q) => (
                  <li key={q.id} className="rounded-md border border-zinc-200">
                    <div className="flex flex-wrap items-center gap-3 p-3">
                      <span className="font-mono text-sm font-semibold">{q.number}</span>
                      <Badge tone={q.status === "sent" ? "green" : "amber"}>{q.status === "sent" ? `sent ${pkt(q.sent_at)}` : "draft"}</Badge>
                      <span className="ml-auto text-sm font-semibold">{money(q.total)}</span>
                      <a href={`/api/admin/quotes/${q.id}/pdf`} target="_blank" className={btnSecondary}><Download className="size-4" />PDF</a>
                    </div>
                    {q.status === "draft" && (
                      <div className="space-y-3 border-t border-zinc-100 bg-zinc-50/60 p-3">
                        <details>
                          <summary className="cursor-pointer text-sm font-medium text-amber-700">Edit this quotation</summary>
                          <div className="mt-3">
                            <QuoteBuilder bookingId={b.id} quoteId={q.id} initial={JSON.parse(q.items)} taxLabel={q.tax_label} taxRate={q.tax_rate} validDays={q.valid_days} notes={q.notes} />
                          </div>
                        </details>
                        <ActionForm action={sendQuote} className="space-y-2">
                          <Hidden id={b.id} />
                          <input type="hidden" name="quote_id" value={q.id} />
                          <TextArea label="Message to client (optional)" name="message" rows={2} />
                          <div className="flex flex-wrap gap-2">
                            <button name="mode" value="email" className="inline-flex items-center gap-2 rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600"><Send className="size-4" />Email to client</button>
                            <button name="mode" value="manual" className={btnSecondary}>Mark as sent manually</button>
                          </div>
                        </ActionForm>
                        <form action={deleteQuote}><Hidden id={b.id} /><input type="hidden" name="quote_id" value={q.id} /><ConfirmButton message={`Delete draft ${q.number}?`}><Trash2 className="size-4" />Delete draft</ConfirmButton></form>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <details open={!quotes.length}>
              <summary className="cursor-pointer text-sm font-semibold text-zinc-900">{quotes.length ? "+ New / revised quotation" : "Create quotation"}</summary>
              <div className="mt-4"><QuoteBuilder bookingId={b.id} initial={suggested} /></div>
            </details>
          </Card>

          {/* Contract & deployment */}
          <Card title="Contract & deployment">
            {contract ? (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-3">
                  <FileSignature className="size-5 text-amber-600" />
                  <span className="font-mono font-semibold">{contract.number}</span>
                  <Badge tone={contract.status === "active" ? "green" : contract.status === "terminated" ? "red" : "zinc"}>{contract.status}</Badge>
                  {contract.signed_at ? <Badge tone="green">signed {pkt(contract.signed_at)}</Badge> : <Badge tone="amber">not signed</Badge>}
                </div>
                <ActionForm action={updateContract} className="grid gap-4 sm:grid-cols-2">
                  <Hidden id={b.id} />
                  <Field label="Start date" name="start_ro" defaultValue={contract.start_date} disabled />
                  <Field label="End date" name="end_date" type="date" defaultValue={contract.end_date} />
                  <Field label="Monthly value (PKR)" name="monthly_value" type="number" min={0} step="any" defaultValue={contract.monthly_value} />
                  <Field label="Guards in contract" name="guards" type="number" min={0} defaultValue={contract.guards} />
                  <div>
                    <Label htmlFor="c-status">Contract status</Label>
                    <select id="c-status" name="status" defaultValue={contract.status} className={inputCls}><option value="active">Active</option><option value="completed">Completed</option><option value="terminated">Terminated</option></select>
                  </div>
                  <div className="self-end">{!contract.signed_at && <Toggle label="Mark contract as signed" name="signed" />}</div>
                  <div className="sm:col-span-2"><TextArea label="Terms / notes" name="terms" defaultValue={contract.terms} rows={3} /></div>
                  <div><SubmitButton>Save contract</SubmitButton></div>
                </ActionForm>

                <div>
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Users className="size-4 text-amber-600" />Guard deployments ({deployments.filter((x) => x.status === "active").length} active)</h3>
                  {deployments.length > 0 && (
                    <div className="mb-4 overflow-x-auto rounded-md border border-zinc-200">
                      <table className="w-full min-w-[560px] text-sm">
                        <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wider text-zinc-500"><tr><th className="p-2">Guard</th><th className="p-2">Site</th><th className="p-2">Shift</th><th className="p-2">Dates</th><th className="p-2" /></tr></thead>
                        <tbody className="divide-y divide-zinc-100">
                          {deployments.map((x) => (
                            <tr key={x.id} className={x.status === "active" ? "" : "text-zinc-400"}>
                              <td className="p-2 font-medium">{x.guard_name} <span className="text-xs text-zinc-400">{x.guard_kind}</span></td>
                              <td className="p-2">{x.site || "-"}</td>
                              <td className="p-2">{x.shift || "-"}</td>
                              <td className="p-2 text-xs">{x.start_date} → {x.end_date || "ongoing"}</td>
                              <td className="p-2 text-right">{x.status === "active" && <form action={endDeployment}><Hidden id={b.id} /><input type="hidden" name="deployment_id" value={x.id} /><ConfirmButton message={`Withdraw ${x.guard_name}?`} className="text-xs font-medium text-red-600 hover:underline">Withdraw</ConfirmButton></form>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {contract.status === "active" && (
                    available.length ? (
                      <ActionForm action={addDeployment} className="grid gap-3 rounded-md bg-zinc-50 p-4 sm:grid-cols-2">
                        <Hidden id={b.id} />
                        <div>
                          <Label htmlFor="dep-guard">Guard</Label>
                          <select id="dep-guard" name="guard_id" required className={inputCls}>{available.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.kind}{g.gender === "female" ? ", female" : ""})</option>)}</select>
                        </div>
                        <Field label="Start date" name="start_date" type="date" defaultValue={contract.start_date} required />
                        <Field label="Site / post" name="site" defaultValue={`${d.area}, ${d.city}`} />
                        <Field label="Shift" name="shift" placeholder={`e.g. Day ${d.dutyHours}h, 08:00–20:00`} />
                        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3"><Toggle label="Email client that deployment has started" name="notify" /><SubmitButton><UserPlus className="size-4" />Deploy guard</SubmitButton></div>
                      </ActionForm>
                    ) : <p className="rounded-md bg-zinc-50 p-4 text-sm text-zinc-500">No available guards. Add guards in the <Link href="/admin/guards/" className="font-medium text-amber-700 underline">Guards Roster</Link>.</p>
                  )}
                </div>
              </div>
            ) : canContract ? (
              <ActionForm action={createContract} className="grid gap-4 sm:grid-cols-2">
                <Hidden id={b.id} />
                <p className="text-sm text-zinc-600 sm:col-span-2">This request is approved. Convert it into a contract to start deployment.</p>
                <Field label="Contract start date" name="start_date" type="date" defaultValue={d.startDate} required />
                <Field label="End date (optional)" name="end_date" type="date" />
                <Field label="Monthly value (PKR)" name="monthly_value" type="number" min={0} step="any" defaultValue={quotes.find((q) => q.status === "sent")?.total ?? 0} />
                <Field label="Number of guards" name="guards" type="number" min={0} defaultValue={b.guards} />
                <div className="sm:col-span-2"><TextArea label="Terms / notes" name="terms" rows={3} /></div>
                <Toggle label="Contract is signed" name="signed" hint="Moves the booking to Contract Signed" />
                <Toggle label="Email client" name="notify" />
                <div className="sm:col-span-2"><SubmitButton><FileSignature className="size-4" />Create contract</SubmitButton></div>
              </ActionForm>
            ) : (
              <p className="text-sm text-zinc-500">{b.status === "rejected" ? "This request was rejected." : "A contract can be created once the booking is set to Approved."}</p>
            )}
          </Card>

          {/* History */}
          <Card title="Booking history">
            <ol className="space-y-4 border-l-2 border-zinc-100 pl-5">
              {events.map((e) => (
                <li key={e.id} className="relative">
                  <span className={`absolute -left-[27px] top-1 size-3 rounded-full border-2 border-white ${e.kind === "note" ? "bg-sky-500" : e.kind === "status" ? "bg-amber-500" : "bg-zinc-300"}`} />
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">{e.kind === "status" && e.to_status ? `${e.from_status ? statusLabel(e.from_status) + " → " : ""}${statusLabel(e.to_status)}` : EVENT_LABEL[e.kind] ?? e.kind}</span>
                    {e.public ? <Badge tone="green">visible to client</Badge> : null}
                  </p>
                  <p className="text-xs text-zinc-400">{pkt(e.created_at)} · {e.user_name}</p>
                  {e.message && <p className={`mt-1 whitespace-pre-wrap text-sm ${e.kind === "note" ? "rounded-md bg-sky-50 p-2 text-sky-900" : "text-zinc-700"}`}>{e.message}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>

        {/* Sidebar actions */}
        <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
          <Card title="Update status">
            <ActionForm action={updateStatus} resetOnSuccess className="space-y-3">
              <Hidden id={b.id} />
              <select name="status" defaultValue={b.status} className={inputCls} aria-label="New status">{STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
              <TextArea label="Message to client" name="message" rows={3} hint="shown on tracking page & email" />
              <Toggle label="Email the client" name="notify" defaultChecked />
              <SubmitButton className="w-full">Update status</SubmitButton>
            </ActionForm>
          </Card>

          <Card title="Assignment">
            <ActionForm action={assignBooking} className="space-y-3">
              <Hidden id={b.id} />
              <div>
                <Label htmlFor="as-to">Assigned to</Label>
                <select id="as-to" name="assigned_to" defaultValue={b.assigned_to ?? 0} className={inputCls}>
                  <option value={0}>Unassigned</option>
                  {staff.map((u) => <option key={u.id} value={u.id}>{u.name}{u.id === me.id ? " (me)" : ""} – {u.role}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="as-pr">Priority</Label>
                <select id="as-pr" name="priority" defaultValue={b.priority} className={inputCls}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select>
              </div>
              <SubmitButton className="w-full">Save</SubmitButton>
            </ActionForm>
          </Card>

          <Card title="Site inspection">
            {b.inspection_at && <p className="mb-3 flex items-center gap-2 rounded-md bg-sky-50 p-3 text-sm text-sky-900"><CalendarClock className="size-4" />{pkt(b.inspection_at)} PKT{b.inspection_by && ` · ${b.inspection_by}`}</p>}
            <ActionForm action={scheduleInspection} className="space-y-3">
              <Hidden id={b.id} />
              <Field label="Date & time (PKT)" name="inspection_at" type="datetime-local" defaultValue={toLocalInput(b.inspection_at)} required />
              <Field label="Inspecting officer" name="inspection_by" defaultValue={b.inspection_by} />
              <TextArea label="Internal notes" name="inspection_notes" rows={2} defaultValue={b.inspection_notes} />
              <Toggle label="Email the client" name="notify" defaultChecked />
              <SubmitButton className="w-full"><CalendarClock className="size-4" />{b.inspection_at ? "Reschedule" : "Schedule inspection"}</SubmitButton>
            </ActionForm>
          </Card>

          <Card title="Internal note">
            <ActionForm action={addNote} resetOnSuccess className="space-y-3">
              <Hidden id={b.id} />
              <textarea name="note" rows={3} className={inputCls} placeholder="Only visible to staff" aria-label="Internal note" />
              <SubmitButton className="w-full"><MessageSquare className="size-4" />Add note</SubmitButton>
            </ActionForm>
          </Card>

          <Card>
            <details>
              <summary className="cursor-pointer text-sm font-semibold">Edit client & site details</summary>
              <ActionForm action={editBooking} className="mt-4 space-y-3">
                <Hidden id={b.id} />
                <Field label="Full name" name="fullName" defaultValue={d.fullName} required />
                <Field label="Company" name="company" defaultValue={d.company} />
                <Field label="Designation" name="designation" defaultValue={d.designation} />
                <Field label="Email" name="email" type="email" defaultValue={d.email} required />
                <Field label="Phone" name="phone" defaultValue={d.phone} required />
                <Field label="WhatsApp" name="whatsapp" defaultValue={d.whatsapp} />
                <Field label="City" name="city" defaultValue={d.city} />
                <Field label="Area" name="area" defaultValue={d.area} />
                <TextArea label="Address" name="address" defaultValue={d.address} rows={2} />
                <Field label="Start date" name="startDate" type="date" defaultValue={d.startDate} />
                <Field label="Guards" name="guards" type="number" min={0} defaultValue={d.guards} />
                <SubmitButton className="w-full">Save details</SubmitButton>
              </ActionForm>
            </details>
          </Card>

          {me.role === "admin" && (
            <form action={deleteBooking}>
              <Hidden id={b.id} />
              <ConfirmButton message={`Permanently delete booking ${b.ref}, its quotations, contract and attachments? This cannot be undone.`}><Trash2 className="size-4" />Delete booking</ConfirmButton>
            </form>
          )}
          <p className="flex items-center gap-1.5 text-xs text-zinc-400"><History className="size-3.5" />Services: {d.services.map(serviceLabel).join(", ")}</p>
        </div>
      </div>
    </>
  );
}
