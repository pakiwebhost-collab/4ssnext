"use server";

import fs from "node:fs/promises";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { get, run } from "@/lib/db";
import { requireAdmin, requireBookings } from "@/lib/auth";
import { cleanText } from "@/lib/sanitize";
import { STATUSES, statusLabel } from "@/lib/booking/constants";
import {
  type QuoteItem, addEvent, bookingDir, getBooking, newContractNumber, newQuoteNumber, parseData, quoteTotals,
} from "@/lib/booking/server";
import type { QuoteRow } from "@/lib/booking/server";
import { emailInspection, emailQuotation, emailStatusChange } from "@/lib/booking/email";
import { quotePdf } from "@/lib/booking/pdf";
import type { ActionState } from "./actions";

const s = (fd: FormData, k: string, max = 500) => cleanText(fd.get(k), max);
const n = (fd: FormData, k: string) => (Number.isFinite(Number(fd.get(k))) ? Number(fd.get(k)) : 0);
const on = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "1";
const STATUS_IDS = STATUSES.map((x) => x.id) as string[];
const ORDER = (st: string) => STATUS_IDS.indexOf(st);
const refresh = (id: number) => {
  revalidatePath(`/admin/bookings/${id}/`);
  revalidatePath("/admin", "layout");
};
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Loads the booking and the acting user, or fails. */
async function ctx(fd: FormData) {
  const user = await requireBookings();
  const b = getBooking(n(fd, "booking_id"));
  if (!b) throw new Error("Booking not found");
  return { user: { id: user.id, name: user.name }, b };
}

/** Moves a booking forward to `to` (never backwards automatically) and logs it. */
async function advance(bId: number, current: string, to: string, user: { id: number; name: string }, message: string, notify: boolean, client: { email: string; name: string; ref: string }) {
  if (ORDER(to) <= ORDER(current) || current === "rejected") return false;
  run("UPDATE bookings SET status = ? WHERE id = ?", to, bId);
  addEvent(bId, "status", message, { from: current, to, public: true, user });
  if (notify) {
    const ok = await emailStatusChange(client.email, client.name, client.ref, to, message);
    addEvent(bId, "email", `Status email to client ${ok ? "sent" : "not sent (email not configured or failed)"}.`, { user });
  }
  return true;
}

export async function updateStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  const to = s(fd, "status");
  if (!STATUS_IDS.includes(to)) return { ok: false, message: "Choose a valid status." };
  const message = s(fd, "message", 2000);
  if (to === b.status) return { ok: false, message: "The booking already has this status." };
  run("UPDATE bookings SET status = ? WHERE id = ?", to, b.id);
  addEvent(b.id, "status", message, { from: b.status, to, public: true, user });
  let mail = "";
  if (on(fd, "notify")) {
    const ok = await emailStatusChange(b.email, b.client_name, b.ref, to, message);
    addEvent(b.id, "email", `Status email to client ${ok ? "sent" : "not sent (email not configured or failed)"}.`, { user });
    mail = ok ? " Client notified by email." : " Email could not be sent (check SMTP settings).";
  }
  refresh(b.id);
  return { ok: true, message: `Status changed to ${statusLabel(to)}.${mail}` };
}

export async function addNote(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  const note = s(fd, "note", 4000);
  if (!note) return { ok: false, message: "Write a note first." };
  addEvent(b.id, "note", note, { user });
  refresh(b.id);
  return { ok: true, message: "Internal note added." };
}

export async function assignBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  const uid = n(fd, "assigned_to");
  const target = uid ? get<{ id: number; name: string }>("SELECT id, name FROM users WHERE id = ? AND role IN ('admin','operations')", uid) : null;
  if (uid && !target) return { ok: false, message: "That team member cannot be assigned." };
  const priority = ["low", "normal", "high", "urgent"].includes(s(fd, "priority")) ? s(fd, "priority") : b.priority;
  run("UPDATE bookings SET assigned_to = ?, priority = ? WHERE id = ?", target?.id ?? null, priority, b.id);
  const parts = [];
  if ((target?.id ?? null) !== b.assigned_to) parts.push(target ? `Assigned to ${target.name}.` : "Unassigned.");
  if (priority !== b.priority) parts.push(`Priority set to ${priority}.`);
  if (parts.length) addEvent(b.id, "assign", parts.join(" "), { user });
  refresh(b.id);
  return { ok: true, message: parts.length ? parts.join(" ") : "No changes." };
}

export async function scheduleInspection(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  const when = s(fd, "inspection_at", 20);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) return { ok: false, message: "Choose a date and time for the inspection." };
  // Entered in Pakistan time (UTC+5); stored as UTC ISO.
  const iso = new Date(`${when}:00+05:00`).toISOString();
  const by = s(fd, "inspection_by", 120);
  const notes = s(fd, "inspection_notes", 2000);
  run("UPDATE bookings SET inspection_at = ?, inspection_by = ?, inspection_notes = ? WHERE id = ?", iso, by, notes, b.id);
  const pretty = new Date(iso).toLocaleString("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Karachi" });
  addEvent(b.id, "inspection", `Site inspection scheduled for ${pretty} (PKT)${by ? ` with ${by}` : ""}.`, { public: true, user });
  if (notes) addEvent(b.id, "note", `Inspection notes: ${notes}`, { user });
  const notify = on(fd, "notify");
  await advance(b.id, b.status, "inspection", user, "", false, { email: b.email, name: b.client_name, ref: b.ref });
  let mail = "";
  if (notify) {
    const ok = await emailInspection(b.email, b.client_name, b.ref, pretty, "");
    addEvent(b.id, "email", `Inspection email to client ${ok ? "sent" : "not sent"}.`, { user });
    mail = ok ? " Client notified." : " Email could not be sent.";
  }
  refresh(b.id);
  return { ok: true, message: `Inspection scheduled.${mail}` };
}

export async function editBooking(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  const d = parseData(b);
  const next = {
    fullName: s(fd, "fullName", 120), company: s(fd, "company", 150), designation: s(fd, "designation", 100), email: s(fd, "email", 160).toLowerCase(),
    phone: s(fd, "phone", 40), whatsapp: s(fd, "whatsapp", 40), city: s(fd, "city", 80), area: s(fd, "area", 120), address: s(fd, "address", 400),
    startDate: s(fd, "startDate", 10), guards: s(fd, "guards", 6),
  };
  if (next.fullName.length < 2) return { ok: false, message: "Client name is required." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(next.email)) return { ok: false, message: "Enter a valid email address." };
  if (!/^\+?[0-9][0-9\s\-()]{6,18}$/.test(next.phone)) return { ok: false, message: "Enter a valid phone number." };
  if (next.startDate && !isDate(next.startDate)) return { ok: false, message: "Invalid start date." };
  if (next.guards && !/^\d{1,3}$/.test(next.guards)) return { ok: false, message: "Guards must be a number." };
  const changed = (Object.keys(next) as (keyof typeof next)[]).filter((k) => String(d[k] ?? "") !== next[k]);
  if (!changed.length) return { ok: true, message: "No changes." };
  const merged = { ...d, ...next };
  run(
    "UPDATE bookings SET data = ?, client_name = ?, company = ?, email = ?, phone = ?, whatsapp = ?, city = ?, area = ?, start_date = ?, guards = ? WHERE id = ?",
    JSON.stringify(merged), next.fullName, next.company, next.email, next.phone, next.whatsapp, next.city, next.area, next.startDate, Number(next.guards) || 0, b.id,
  );
  addEvent(b.id, "edit", `Booking details edited: ${changed.join(", ")}.`, { user });
  refresh(b.id);
  return { ok: true, message: "Booking details updated." };
}

/* ---------- Quotations ---------- */

function parseItems(raw: string): QuoteItem[] | null {
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return null;
    const items = arr
      .map((i) => ({
        description: cleanText(i?.description, 300),
        qty: Math.max(0, Number(i?.qty) || 0),
        unit: cleanText(i?.unit, 30) || "Month",
        rate: Math.max(0, Math.round((Number(i?.rate) || 0) * 100) / 100),
      }))
      .filter((i) => i.description && i.qty > 0);
    return items.length && items.length <= 40 ? items : null;
  } catch {
    return null;
  }
}

export async function saveQuote(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  const items = parseItems(String(fd.get("items") ?? "[]"));
  if (!items) return { ok: false, message: "Add at least one line item with a description and quantity." };
  const taxRate = Math.min(100, Math.max(0, Number(fd.get("tax_rate")) || 0));
  const validDays = Math.min(365, Math.max(1, n(fd, "valid_days") || 30));
  const { subtotal, tax, total } = quoteTotals(items, taxRate);
  const qid = n(fd, "quote_id");
  const vals = [JSON.stringify(items), s(fd, "tax_label", 60) || "Sindh Sales Tax", taxRate, subtotal, tax, total, validDays, s(fd, "notes", 3000)] as const;
  if (qid) {
    const q = get<QuoteRow>("SELECT * FROM quotes WHERE id = ? AND booking_id = ?", qid, b.id);
    if (!q) return { ok: false, message: "Quotation not found." };
    if (q.status === "sent") return { ok: false, message: "This quotation was already sent. Create a revised quotation instead." };
    run("UPDATE quotes SET items=?, tax_label=?, tax_rate=?, subtotal=?, tax=?, total=?, valid_days=?, notes=? WHERE id = ?", ...vals, qid);
    addEvent(b.id, "quote", `Quotation ${q.number} updated (total PKR ${total.toLocaleString()}).`, { user });
  } else {
    const number = newQuoteNumber();
    run("INSERT INTO quotes (booking_id, number, items, tax_label, tax_rate, subtotal, tax, total, valid_days, notes, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)", b.id, number, ...vals, user.name);
    addEvent(b.id, "quote", `Quotation ${number} created (total PKR ${total.toLocaleString()}).`, { user });
  }
  refresh(b.id);
  return { ok: true, message: "Quotation saved. Download the PDF to check it, then send it to the client." };
}

export async function sendQuote(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  const q = get<QuoteRow>("SELECT * FROM quotes WHERE id = ? AND booking_id = ?", n(fd, "quote_id"), b.id);
  if (!q) return { ok: false, message: "Quotation not found." };
  const manual = s(fd, "mode") === "manual";
  if (!manual) {
    const pdf = await quotePdf(q, b);
    const ok = await emailQuotation(b.email, b.client_name, b.ref, q.number, pdf, s(fd, "message", 2000));
    if (!ok) return { ok: false, message: "Email could not be sent (SMTP not configured or failed). Download the PDF and use “Mark as sent manually”." };
  }
  run("UPDATE quotes SET status = 'sent', sent_at = datetime('now') WHERE id = ?", q.id);
  addEvent(b.id, "quote", `Quotation ${q.number} ${manual ? "marked as sent manually" : "emailed to client"}.`, { user });
  await advance(b.id, b.status, "quoted", user, `Quotation ${q.number} has been sent to you.`, false, { email: b.email, name: b.client_name, ref: b.ref });
  refresh(b.id);
  return { ok: true, message: manual ? "Quotation marked as sent." : "Quotation emailed to the client with the PDF attached." };
}

export async function deleteQuote(fd: FormData) {
  const { user, b } = await ctx(fd);
  const q = get<QuoteRow>("SELECT * FROM quotes WHERE id = ? AND booking_id = ? AND status = 'draft'", n(fd, "quote_id"), b.id);
  if (q) {
    run("DELETE FROM quotes WHERE id = ?", q.id);
    addEvent(b.id, "quote", `Draft quotation ${q.number} deleted.`, { user });
  }
  refresh(b.id);
}

/* ---------- Contracts & deployments ---------- */

export async function createContract(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  if (get("SELECT 1 FROM contracts WHERE booking_id = ?", b.id)) return { ok: false, message: "This booking already has a contract." };
  if (ORDER(b.status) < ORDER("approved") || b.status === "rejected") return { ok: false, message: "Set the booking to Approved before creating a contract." };
  const start = s(fd, "start_date", 10);
  const end = s(fd, "end_date", 10);
  if (!isDate(start)) return { ok: false, message: "Enter the contract start date." };
  if (end && (!isDate(end) || end < start)) return { ok: false, message: "End date must be after the start date." };
  const number = newContractNumber();
  const signed = on(fd, "signed");
  run(
    "INSERT INTO contracts (booking_id, number, start_date, end_date, monthly_value, guards, terms, signed_at) VALUES (?,?,?,?,?,?,?,?)",
    b.id, number, start, end, Math.max(0, Number(fd.get("monthly_value")) || 0), Math.max(0, n(fd, "guards")), s(fd, "terms", 4000), signed ? new Date().toISOString() : null,
  );
  addEvent(b.id, "contract", `Contract ${number} created${signed ? " and marked signed" : ""}.`, { user });
  if (signed) await advance(b.id, b.status, "contract", user, `Contract ${number} has been signed. Deployment is being prepared.`, on(fd, "notify"), { email: b.email, name: b.client_name, ref: b.ref });
  refresh(b.id);
  revalidatePath("/admin/contracts/");
  return { ok: true, message: `Contract ${number} created.` };
}

export async function updateContract(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  const c = get<{ id: number; number: string; signed_at: string | null; status: string }>("SELECT * FROM contracts WHERE booking_id = ?", b.id);
  if (!c) return { ok: false, message: "Contract not found." };
  const status = ["active", "completed", "terminated"].includes(s(fd, "status")) ? s(fd, "status") : c.status;
  const end = s(fd, "end_date", 10);
  if (end && !isDate(end)) return { ok: false, message: "Invalid end date." };
  const signNow = on(fd, "signed") && !c.signed_at;
  run("UPDATE contracts SET status = ?, end_date = ?, monthly_value = ?, guards = ?, terms = ?, signed_at = COALESCE(signed_at, ?) WHERE id = ?",
    status, end, Math.max(0, Number(fd.get("monthly_value")) || 0), Math.max(0, n(fd, "guards")), s(fd, "terms", 4000), signNow ? new Date().toISOString() : null, c.id);
  addEvent(b.id, "contract", `Contract ${c.number} updated${signNow ? " and marked signed" : ""}${status !== c.status ? `; status ${status}` : ""}.`, { user });
  if (signNow) await advance(b.id, b.status, "contract", user, `Contract ${c.number} has been signed.`, false, { email: b.email, name: b.client_name, ref: b.ref });
  if (status !== "active") {
    // Release any guards still deployed on this contract.
    run("UPDATE guards SET status = 'available' WHERE id IN (SELECT guard_id FROM deployments WHERE contract_id = ? AND status = 'active')", c.id);
    run("UPDATE deployments SET status = 'ended', end_date = CASE WHEN end_date = '' THEN date('now') ELSE end_date END WHERE contract_id = ? AND status = 'active'", c.id);
    if (status === "completed") await advance(b.id, b.status, "completed", user, "The service contract has been completed.", false, { email: b.email, name: b.client_name, ref: b.ref });
  }
  refresh(b.id);
  revalidatePath("/admin/contracts/");
  return { ok: true, message: "Contract updated." };
}

export async function addDeployment(_: ActionState, fd: FormData): Promise<ActionState> {
  const { user, b } = await ctx(fd);
  const c = get<{ id: number; number: string; status: string }>("SELECT * FROM contracts WHERE booking_id = ?", b.id);
  if (!c) return { ok: false, message: "Create the contract first." };
  if (c.status !== "active") return { ok: false, message: "The contract is not active." };
  const guard = get<{ id: number; name: string; status: string }>("SELECT * FROM guards WHERE id = ?", n(fd, "guard_id"));
  if (!guard) return { ok: false, message: "Choose a guard." };
  if (guard.status !== "available") return { ok: false, message: `${guard.name} is not available (${guard.status}).` };
  const start = s(fd, "start_date", 10);
  if (!isDate(start)) return { ok: false, message: "Enter the deployment start date." };
  run("INSERT INTO deployments (contract_id, guard_id, site, shift, start_date) VALUES (?,?,?,?,?)", c.id, guard.id, s(fd, "site", 200), s(fd, "shift", 60), start);
  run("UPDATE guards SET status = 'deployed' WHERE id = ?", guard.id);
  addEvent(b.id, "deployment", `${guard.name} deployed (${s(fd, "shift", 60) || "shift not set"}) from ${start}.`, { user });
  await advance(b.id, b.status, "deployment", user, "Guards are being deployed to your site.", on(fd, "notify"), { email: b.email, name: b.client_name, ref: b.ref });
  refresh(b.id);
  revalidatePath("/admin/guards/");
  return { ok: true, message: `${guard.name} deployed.` };
}

export async function endDeployment(fd: FormData) {
  const { user, b } = await ctx(fd);
  const dep = get<{ id: number; guard_id: number; name: string }>(
    "SELECT d.id, d.guard_id, g.name FROM deployments d JOIN guards g ON g.id = d.guard_id JOIN contracts c ON c.id = d.contract_id WHERE d.id = ? AND c.booking_id = ? AND d.status = 'active'",
    n(fd, "deployment_id"), b.id,
  );
  if (dep) {
    run("UPDATE deployments SET status = 'ended', end_date = date('now') WHERE id = ?", dep.id);
    run("UPDATE guards SET status = 'available' WHERE id = ?", dep.guard_id);
    addEvent(b.id, "deployment", `${dep.name} withdrawn from deployment.`, { user });
  }
  refresh(b.id);
  revalidatePath("/admin/guards/");
}

/* ---------- Guards roster ---------- */

export async function saveGuard(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireBookings();
  const id = n(fd, "id");
  const name = s(fd, "name", 120);
  if (name.length < 2) return { ok: false, message: "Enter the guard's name." };
  const cnic = s(fd, "cnic_last4", 4);
  if (cnic && !/^\d{4}$/.test(cnic)) return { ok: false, message: "CNIC: enter only the last 4 digits." };
  const phone = s(fd, "phone", 30);
  if (phone && !/^\+?[0-9][0-9\s\-()]{6,18}$/.test(phone)) return { ok: false, message: "Enter a valid phone number." };
  const kind = s(fd, "kind") === "armed" ? "armed" : "unarmed";
  const gender = s(fd, "gender") === "female" ? "female" : "male";
  const notes = s(fd, "notes", 500);
  if (id) {
    const g = get<{ status: string }>("SELECT status FROM guards WHERE id = ?", id);
    if (!g) return { ok: false, message: "Guard not found." };
    // "deployed" is managed by deployments; staff can switch between available / on leave / inactive.
    const status = g.status === "deployed" ? "deployed" : ["available", "leave", "inactive"].includes(s(fd, "status")) ? s(fd, "status") : g.status;
    run("UPDATE guards SET name=?, cnic_last4=?, phone=?, kind=?, gender=?, status=?, notes=? WHERE id=?", name, cnic, phone, kind, gender, status, notes, id);
  } else {
    run("INSERT INTO guards (name, cnic_last4, phone, kind, gender, notes) VALUES (?,?,?,?,?,?)", name, cnic, phone, kind, gender, notes);
  }
  revalidatePath("/admin/guards/");
  return { ok: true, message: id ? "Guard updated." : "Guard added to the roster." };
}

export async function deleteGuard(fd: FormData) {
  await requireBookings();
  const id = n(fd, "id");
  if (get("SELECT 1 FROM deployments WHERE guard_id = ? AND status = 'active'", id)) redirect("/admin/guards/?error=deployed");
  run("DELETE FROM guards WHERE id = ?", id);
  revalidatePath("/admin/guards/");
}

/* ---------- Delete (administrators only) ---------- */

export async function deleteBooking(fd: FormData) {
  await requireAdmin();
  const b = getBooking(n(fd, "booking_id"));
  if (b) {
    run("UPDATE guards SET status = 'available' WHERE id IN (SELECT d.guard_id FROM deployments d JOIN contracts c ON c.id = d.contract_id WHERE c.booking_id = ? AND d.status = 'active')", b.id);
    run("DELETE FROM bookings WHERE id = ?", b.id);
    await fs.rm(bookingDir(b.id), { recursive: true, force: true });
  }
  revalidatePath("/admin", "layout");
  redirect("/admin/bookings/?deleted=1");
}
