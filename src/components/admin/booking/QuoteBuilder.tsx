"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { saveQuote } from "@/app/admin/booking-actions";
import { ActionForm, inputCls, Label, SubmitButton } from "../Form";

type Item = { description: string; qty: number; unit: string; rate: number };
const money = (n: number) => "PKR " + n.toLocaleString("en-PK", { maximumFractionDigits: 2 });

export default function QuoteBuilder({
  bookingId, quoteId = 0, initial, taxLabel = "Sindh Sales Tax", taxRate = 15, validDays = 30, notes = "",
}: { bookingId: number; quoteId?: number; initial: Item[]; taxLabel?: string; taxRate?: number; validDays?: number; notes?: string }) {
  const [items, setItems] = useState<Item[]>(initial.length ? initial : [{ description: "", qty: 1, unit: "Month", rate: 0 }]);
  const [rate, setRate] = useState(taxRate);
  const subtotal = items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.rate) || 0), 0);
  const tax = Math.round(subtotal * (rate / 100) * 100) / 100;
  const upd = (i: number, k: keyof Item, v: string) => setItems(items.map((it, j) => (j === i ? { ...it, [k]: k === "description" || k === "unit" ? v : Number(v) } : it)));

  return (
    <ActionForm action={saveQuote} className="space-y-4">
      <input type="hidden" name="booking_id" value={bookingId} />
      <input type="hidden" name="quote_id" value={quoteId} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-zinc-500">
              <th className="pb-2 font-semibold">Description</th><th className="w-20 pb-2 font-semibold">Qty</th><th className="w-32 pb-2 font-semibold">Unit</th><th className="w-36 pb-2 font-semibold">Rate (PKR)</th><th className="w-32 pb-2 text-right font-semibold">Amount</th><th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i} className="align-top">
                <td className="py-1 pr-2"><input aria-label="Description" className={inputCls} value={it.description} onChange={(e) => upd(i, "description", e.target.value)} placeholder="e.g. Armed guard, 12-hour duty" /></td>
                <td className="py-1 pr-2"><input aria-label="Quantity" type="number" min={0} step="any" className={inputCls} value={it.qty} onChange={(e) => upd(i, "qty", e.target.value)} /></td>
                <td className="py-1 pr-2"><input aria-label="Unit" list="quote-units" className={inputCls} value={it.unit} onChange={(e) => upd(i, "unit", e.target.value)} /></td>
                <td className="py-1 pr-2"><input aria-label="Rate" type="number" min={0} step="any" className={inputCls} value={it.rate} onChange={(e) => upd(i, "rate", e.target.value)} /></td>
                <td className="py-3 pr-2 text-right font-medium">{money((Number(it.qty) || 0) * (Number(it.rate) || 0))}</td>
                <td className="py-1"><button type="button" onClick={() => setItems(items.filter((_, j) => j !== i))} disabled={items.length === 1} className="grid size-9 place-items-center rounded-md text-red-600 hover:bg-red-50 disabled:opacity-30" aria-label="Remove line"><Trash2 className="size-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <datalist id="quote-units">{["Guard / month", "Month", "Day", "Shift", "Hour", "Event", "Camera", "Lump sum"].map((u) => <option key={u} value={u} />)}</datalist>
      </div>
      <button type="button" onClick={() => setItems([...items, { description: "", qty: 1, unit: "Month", rate: 0 }])} className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:underline"><Plus className="size-4" />Add line</button>

      <div className="grid gap-4 sm:grid-cols-[1fr_280px]">
        <div className="grid gap-4 sm:grid-cols-3">
          <div><Label htmlFor={`tl-${quoteId}`}>Tax label</Label><input id={`tl-${quoteId}`} name="tax_label" defaultValue={taxLabel} className={inputCls} /></div>
          <div><Label htmlFor={`tr-${quoteId}`}>Tax rate %</Label><input id={`tr-${quoteId}`} name="tax_rate" type="number" min={0} max={100} step="any" value={rate} onChange={(e) => setRate(Number(e.target.value) || 0)} className={inputCls} /></div>
          <div><Label htmlFor={`vd-${quoteId}`}>Valid for (days)</Label><input id={`vd-${quoteId}`} name="valid_days" type="number" min={1} max={365} defaultValue={validDays} className={inputCls} /></div>
          <div className="sm:col-span-3"><Label htmlFor={`qn-${quoteId}`}>Notes shown on the quotation</Label><textarea id={`qn-${quoteId}`} name="notes" rows={3} defaultValue={notes} className={inputCls} placeholder="Scope, inclusions, payment terms…" /></div>
        </div>
        <dl className="h-fit space-y-2 rounded-lg bg-zinc-50 p-4 text-sm">
          <div className="flex justify-between"><dt className="text-zinc-500">Subtotal</dt><dd>{money(subtotal)}</dd></div>
          <div className="flex justify-between"><dt className="text-zinc-500">Tax ({rate}%)</dt><dd>{money(tax)}</dd></div>
          <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-semibold"><dt>Total</dt><dd>{money(subtotal + tax)}</dd></div>
        </dl>
      </div>
      <SubmitButton>{quoteId ? "Save changes" : "Create quotation"}</SubmitButton>
    </ActionForm>
  );
}
