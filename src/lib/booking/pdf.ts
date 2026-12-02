import "server-only";
import path from "node:path";
import sharp from "sharp";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { getSite } from "@/lib/content";
import { serviceLabel } from "./constants";
import { type BookingRow, type QuoteItem, type QuoteRow, parseData } from "./server";

const INK = rgb(0.04, 0.05, 0.06);
const GOLD = rgb(0.835, 0.588, 0.157);
const STEEL = rgb(0.42, 0.44, 0.5);
const PAPER = rgb(0.96, 0.95, 0.93);
const LINE = rgb(0.9, 0.89, 0.85);

// Standard PDF fonts only support WinAnsi; replace anything else so generation never fails.
const safe = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
const money = (n: number) => "PKR " + n.toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const para of safe(text).split(/\n/)) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) > width && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

let logoCache: Buffer | null = null;
async function logoPng() {
  if (!logoCache) logoCache = await sharp(path.join(process.cwd(), "public", "brand", "logo-dark.webp")).png().toBuffer();
  return logoCache;
}

export async function quotePdf(q: QuoteRow, b: BookingRow): Promise<Buffer> {
  const site = getSite();
  const d = parseData(b);
  const items = JSON.parse(q.items || "[]") as QuoteItem[];
  const doc = await PDFDocument.create();
  doc.setTitle(`Quotation ${q.number}`);
  doc.setAuthor(site.companyName);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(await logoPng());

  const W = 595.28, H = 841.89, M = 48;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const text = (t: string, x: number, yy: number, o: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb> } = {}) =>
    page.drawText(safe(t), { x, y: yy, size: o.size ?? 10, font: o.f ?? font, color: o.color ?? INK });
  const right = (t: string, xr: number, yy: number, o: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb> } = {}) =>
    text(t, xr - (o.f ?? font).widthOfTextAtSize(safe(t), o.size ?? 10), yy, o);
  const ensure = (h: number) => {
    if (y - h < M + 40) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
  };

  // Header
  const lw = 190, lh = (logo.height / logo.width) * lw;
  page.drawImage(logo, { x: M, y: y - lh + 6, width: lw, height: lh });
  right("QUOTATION", W - M, y - 12, { size: 22, f: bold });
  right(q.number, W - M, y - 30, { size: 11, f: bold, color: GOLD });
  const created = new Date(q.created_at.replace(" ", "T") + "Z");
  const valid = new Date(created.getTime() + q.valid_days * 86400000);
  const df = (x: Date) => x.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Karachi" });
  right(`Date: ${df(created)}`, W - M, y - 46, { size: 9, color: STEEL });
  right(`Valid until: ${df(valid)}`, W - M, y - 58, { size: 9, color: STEEL });
  right(`Booking ref: ${b.ref}`, W - M, y - 70, { size: 9, color: STEEL });
  y -= Math.max(lh, 78) + 14;
  page.drawRectangle({ x: M, y, width: W - 2 * M, height: 3, color: GOLD });
  y -= 24;

  // From / To
  const colW = (W - 2 * M - 20) / 2;
  text("FROM", M, y, { size: 8, f: bold, color: STEEL });
  text("PREPARED FOR", M + colW + 20, y, { size: 8, f: bold, color: STEEL });
  y -= 14;
  const from = [site.companyName, site.address, `Tel: ${site.phones[0]?.number ?? ""}`, site.email];
  const to = [d.fullName, d.designation && d.company ? `${d.designation}, ${d.company}` : d.company || d.designation, `${d.area}, ${d.city}`, d.phone, d.email].filter(Boolean);
  const fromL = from.flatMap((l) => wrap(l, font, 9.5, colW));
  const toL = to.flatMap((l) => wrap(l, font, 9.5, colW));
  for (let i = 0; i < Math.max(fromL.length, toL.length); i++) {
    if (fromL[i]) text(fromL[i], M, y, { size: 9.5, f: i === 0 ? bold : font });
    if (toL[i]) text(toL[i], M + colW + 20, y, { size: 9.5, f: i === 0 ? bold : font });
    y -= 13;
  }
  y -= 10;
  const svc = wrap(`Services requested: ${d.services.map(serviceLabel).join(", ")}`, font, 9.5, W - 2 * M);
  svc.forEach((l) => { text(l, M, y, { size: 9.5, color: STEEL }); y -= 13; });
  y -= 12;

  // Items table
  // Column x positions (rate and amount are right-aligned at these x values)
  const cols = { desc: M + 10, qty: M + 222, unit: M + 260, rate: W - M - 92, amt: W - M - 10 };
  const DESC_W = 200;
  const header = () => {
    page.drawRectangle({ x: M, y: y - 8, width: W - 2 * M, height: 24, color: INK });
    text("DESCRIPTION", cols.desc, y, { size: 8.5, f: bold, color: rgb(1, 1, 1) });
    text("QTY", cols.qty, y, { size: 8.5, f: bold, color: rgb(1, 1, 1) });
    text("UNIT", cols.unit, y, { size: 8.5, f: bold, color: rgb(1, 1, 1) });
    right("RATE", cols.rate, y, { size: 8.5, f: bold, color: rgb(1, 1, 1) });
    right("AMOUNT", cols.amt, y, { size: 8.5, f: bold, color: rgb(1, 1, 1) });
    y -= 26;
  };
  header();
  items.forEach((it, i) => {
    const lines = wrap(it.description, font, 9.5, DESC_W);
    const unitLines = wrap(it.unit, font, 9, 78);
    const h = Math.max(lines.length, unitLines.length) * 12 + 10;
    ensure(h);
    if (i % 2 === 0) page.drawRectangle({ x: M, y: y - h + 14, width: W - 2 * M, height: h, color: PAPER });
    lines.forEach((l, j) => text(l, cols.desc, y - j * 12, { size: 9.5 }));
    text(String(it.qty), cols.qty, y, { size: 9.5 });
    unitLines.forEach((l, j) => text(l, cols.unit, y - j * 12, { size: 9 }));
    right(money(it.rate), cols.rate, y, { size: 9.5 });
    right(money(it.qty * it.rate), cols.amt, y, { size: 9.5, f: bold });
    y -= h;
  });
  y -= 6;
  page.drawLine({ start: { x: M, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 1, color: LINE });

  // Totals
  ensure(80);
  const tx = W - M - 220;
  const row = (label: string, value: string, strong = false) => {
    text(label, tx, y, { size: strong ? 11 : 9.5, f: strong ? bold : font });
    right(value, cols.amt, y, { size: strong ? 11 : 9.5, f: strong ? bold : font });
    y -= strong ? 20 : 15;
  };
  row("Subtotal", money(q.subtotal));
  row(`${q.tax_label} (${q.tax_rate}%)`, money(q.tax));
  y -= 8; // breathing room so the total band never covers the tax line
  page.drawRectangle({ x: tx - 10, y: y - 7, width: cols.amt - tx + 20, height: 23, color: GOLD });
  row("TOTAL", money(q.total), true);
  y -= 14;

  // Notes & terms
  const block = (title: string, body: string) => {
    if (!body.trim()) return;
    const lines = wrap(body, font, 9, W - 2 * M);
    ensure(lines.length * 12 + 26);
    text(title, M, y, { size: 8.5, f: bold, color: GOLD });
    y -= 14;
    lines.forEach((l) => { ensure(12); text(l, M, y, { size: 9, color: STEEL }); y -= 12; });
    y -= 10;
  };
  block("NOTES", q.notes);
  block(
    "TERMS",
    `This quotation is valid for ${q.valid_days} days from the date of issue. Prices are in Pakistani Rupees. Service is confirmed only after mutual written approval and a signed service agreement. Deployment dates are subject to availability at the time of contract signing. Payment terms will be set out in the service agreement.`,
  );

  // Footer on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: 0.5, color: LINE });
    p.drawText(safe(`${site.companyName}  |  Govt. approved since 1994  |  ${site.email}`), { x: M, y: 26, size: 7.5, font, color: STEEL });
    const pg = `Page ${i + 1} of ${pages.length}`;
    p.drawText(pg, { x: W - M - font.widthOfTextAtSize(pg, 7.5), y: 26, size: 7.5, font, color: STEEL });
  });

  return Buffer.from(await doc.save());
}
