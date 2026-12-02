import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { all, db, get, run } from "@/lib/db";
import { PRIVATE_DIR } from "@/lib/paths";
import { FILE_TYPES, MAX_FILE_MB, MAX_FILES } from "./constants";
import { type BookingData, needsGuards } from "./schema";

export type BookingRow = {
  id: number; ref: string; token: string; status: string; priority: string; services: string; data: string;
  client_name: string; company: string; email: string; phone: string; whatsapp: string; city: string; area: string;
  start_date: string; guards: number; assigned_to: number | null; inspection_at: string | null; inspection_by: string;
  inspection_notes: string; ip_hash: string; created_at: string; updated_at: string;
};
export type BookingEvent = {
  id: number; booking_id: number; kind: string; message: string; from_status: string | null; to_status: string | null;
  public: number; user_id: number | null; user_name: string; created_at: string;
};
export type QuoteItem = { description: string; qty: number; unit: string; rate: number };
export type QuoteRow = {
  id: number; booking_id: number; number: string; items: string; tax_label: string; tax_rate: number; subtotal: number; tax: number;
  total: number; valid_days: number; notes: string; status: string; sent_at: string | null; created_by: string; created_at: string;
};
export type ContractRow = {
  id: number; booking_id: number; number: string; start_date: string; end_date: string; monthly_value: number; guards: number;
  terms: string; status: string; signed_at: string | null; created_at: string;
};
export type GuardRow = { id: number; name: string; cnic_last4: string; phone: string; kind: string; gender: string; status: string; notes: string; created_at: string };
export type DeploymentRow = { id: number; contract_id: number; guard_id: number; site: string; shift: string; start_date: string; end_date: string; status: string; created_at: string };

export const parseData = (b: Pick<BookingRow, "data">) => JSON.parse(b.data || "{}") as BookingData;

/* ---------- Reference numbers ---------- */

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L
function randomCode(len: number) {
  const bytes = crypto.randomBytes(len);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
function pkDateStamp() {
  const d = new Date(Date.now() + 5 * 3600 * 1000);
  return d.toISOString().slice(2, 10).replace(/-/g, "");
}
function uniqueNumber(prefix: string, table: "bookings" | "quotes" | "contracts", col: "ref" | "number") {
  for (;;) {
    const v = `${prefix}-${pkDateStamp()}-${randomCode(5)}`;
    if (!get(`SELECT 1 FROM ${table} WHERE ${col} = ?`, v)) return v;
  }
}
export const newBookingRef = () => uniqueNumber("4SS", "bookings", "ref");
export const newQuoteNumber = () => uniqueNumber("QT", "quotes", "number");
export const newContractNumber = () => uniqueNumber("CT", "contracts", "number");

/* ---------- Rate limiting (persists across restarts) ---------- */

export function rateLimited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  run("DELETE FROM rate_limits WHERE at < ?", now - 24 * 3600 * 1000);
  const n = get<{ n: number }>("SELECT COUNT(*) AS n FROM rate_limits WHERE key = ? AND at > ?", key, now - windowMs)?.n ?? 0;
  if (n >= max) return true;
  run("INSERT INTO rate_limits (key, at) VALUES (?, ?)", key, now);
  return false;
}
export const hashIp = (ip: string) => crypto.createHash("sha256").update(`4ss:${ip}`).digest("hex").slice(0, 32);

/* ---------- Attachments ---------- */

const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: "application/pdf", ext: ".pdf", test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { mime: "image/png", ext: ".png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/jpeg", ext: ".jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/webp", ext: ".webp", test: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
];

export type CheckedFile = { name: string; mime: string; ext: string; data: Buffer };

/** Validates uploads by size, declared type and real file signature (magic bytes). */
export async function checkFiles(files: File[]): Promise<{ files: CheckedFile[]; error?: string }> {
  const real = files.filter((f) => f && f.size > 0);
  if (real.length > MAX_FILES) return { files: [], error: `You can attach up to ${MAX_FILES} files.` };
  const out: CheckedFile[] = [];
  for (const f of real) {
    if (f.size > MAX_FILE_MB * 1024 * 1024) return { files: [], error: `${f.name} is larger than ${MAX_FILE_MB} MB.` };
    if (!(FILE_TYPES as readonly string[]).includes(f.type)) return { files: [], error: `${f.name}: only PDF, JPG, PNG or WebP files are allowed.` };
    const data = Buffer.from(await f.arrayBuffer());
    const sig = SIGNATURES.find((s) => s.test(data));
    if (!sig) return { files: [], error: `${f.name} does not look like a valid PDF or image.` };
    out.push({ name: path.basename(f.name).replace(/[^\w.\- ()]/g, "_").slice(0, 120) || `file${sig.ext}`, mime: sig.mime, ext: sig.ext, data });
  }
  return { files: out };
}

export const bookingDir = (id: number) => path.join(PRIVATE_DIR, "bookings", String(id));

async function storeFiles(bookingId: number, files: CheckedFile[]) {
  if (!files.length) return;
  const dir = bookingDir(bookingId);
  await fs.mkdir(dir, { recursive: true });
  for (const f of files) {
    const stored = crypto.randomBytes(16).toString("hex") + f.ext;
    await fs.writeFile(path.join(dir, stored), f.data, { mode: 0o600 });
    run("INSERT INTO booking_files (booking_id, stored_name, original_name, mime, size) VALUES (?, ?, ?, ?, ?)", bookingId, stored, f.name, f.mime, f.data.length);
  }
}

/* ---------- Events / audit log ---------- */

export function addEvent(bookingId: number, kind: string, message: string, opts: { from?: string | null; to?: string | null; public?: boolean; user?: { id: number; name: string } | null } = {}) {
  run(
    "INSERT INTO booking_events (booking_id, kind, message, from_status, to_status, public, user_id, user_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    bookingId, kind, message.slice(0, 4000), opts.from ?? null, opts.to ?? null, opts.public ? 1 : 0, opts.user?.id ?? null, opts.user?.name ?? "System",
  );
  run("UPDATE bookings SET updated_at = datetime('now') WHERE id = ?", bookingId);
}

/* ---------- Create ---------- */

/**
 * Saves a validated booking. Idempotent: the same submission token (double click, retry, refresh)
 * returns the original reference, and an identical request from the same email within 10 minutes is merged.
 */
export async function createBooking(d: BookingData, token: string, files: CheckedFile[], ipHash: string): Promise<{ ref: string; id: number; duplicate: boolean }> {
  const byToken = get<{ id: number; ref: string }>("SELECT id, ref FROM bookings WHERE token = ?", token);
  if (byToken) return { ...byToken, duplicate: true };

  const services = JSON.stringify([...d.services].sort());
  const recent = get<{ id: number; ref: string }>(
    "SELECT id, ref FROM bookings WHERE email = ? AND services = ? AND start_date = ? AND created_at > datetime('now', '-10 minutes')",
    d.email.toLowerCase(), services, d.startDate,
  );
  if (recent) return { ...recent, duplicate: true };

  const ref = newBookingRef();
  const conn = db();
  conn.exec("BEGIN IMMEDIATE");
  let id = 0;
  try {
    const r = run(
      `INSERT INTO bookings (ref, token, services, data, client_name, company, email, phone, whatsapp, city, area, start_date, guards, ip_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ref, token, services, JSON.stringify(d), d.fullName, d.company, d.email.toLowerCase(), d.phone, d.whatsapp, d.city, d.area, d.startDate,
      needsGuards(d.services) ? Number(d.guards) || 0 : 0, ipHash,
    );
    id = Number(r.lastInsertRowid);
    addEvent(id, "created", "Booking request submitted on the website.", { to: "new", public: true });
    conn.exec("COMMIT");
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  }
  try {
    await storeFiles(id, files);
    if (files.length) addEvent(id, "files", `${files.length} attachment(s) uploaded by client.`);
  } catch (e) {
    console.error("[booking] attachment save failed", e);
    addEvent(id, "files", "Attachment upload failed on the server.");
  }
  return { ref, id, duplicate: false };
}

/* ---------- Queries ---------- */

export const getBooking = (id: number) => get<BookingRow>("SELECT * FROM bookings WHERE id = ?", id);
export const getBookingByRef = (ref: string) => get<BookingRow>("SELECT * FROM bookings WHERE ref = ?", ref.toUpperCase().trim());
export const bookingEvents = (id: number) => all<BookingEvent>("SELECT * FROM booking_events WHERE booking_id = ? ORDER BY id DESC", id);
export const bookingFiles = (id: number) => all<{ id: number; stored_name: string; original_name: string; mime: string; size: number }>("SELECT * FROM booking_files WHERE booking_id = ?", id);
export const bookingQuotes = (id: number) => all<QuoteRow>("SELECT * FROM quotes WHERE booking_id = ? ORDER BY id DESC", id);
export const bookingContract = (id: number) => get<ContractRow>("SELECT * FROM contracts WHERE booking_id = ?", id);
export const staffUsers = () => all<{ id: number; name: string; role: string }>("SELECT id, name, role FROM users WHERE role IN ('admin', 'operations') ORDER BY name");

export function quoteTotals(items: QuoteItem[], taxRate: number) {
  const subtotal = Math.round(items.reduce((s, i) => s + i.qty * i.rate, 0) * 100) / 100;
  const tax = Math.round(subtotal * (taxRate / 100) * 100) / 100;
  return { subtotal, tax, total: Math.round((subtotal + tax) * 100) / 100 };
}
