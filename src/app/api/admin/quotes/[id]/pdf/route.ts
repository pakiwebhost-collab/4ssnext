import { currentUser } from "@/lib/auth";
import { canBookings } from "@/lib/roles";
import { get } from "@/lib/db";
import { getBooking, type QuoteRow } from "@/lib/booking/server";
import { quotePdf } from "@/lib/booking/pdf";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user || !canBookings(user.role)) return new Response("Forbidden", { status: 403 });
  const { id } = await ctx.params;
  const q = get<QuoteRow>("SELECT * FROM quotes WHERE id = ?", Number(id));
  const b = q && getBooking(q.booking_id);
  if (!q || !b) return new Response("Not found", { status: 404 });
  const pdf = await quotePdf(q, b);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${q.number}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
