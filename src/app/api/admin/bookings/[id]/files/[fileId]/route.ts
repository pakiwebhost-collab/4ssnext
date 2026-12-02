import fs from "node:fs/promises";
import path from "node:path";
import { currentUser } from "@/lib/auth";
import { canBookings } from "@/lib/roles";
import { get } from "@/lib/db";
import { bookingDir } from "@/lib/booking/server";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string; fileId: string }> }) {
  const user = await currentUser();
  if (!user || !canBookings(user.role)) return new Response("Forbidden", { status: 403 });
  const { id, fileId } = await ctx.params;
  const f = get<{ stored_name: string; original_name: string; mime: string }>(
    "SELECT stored_name, original_name, mime FROM booking_files WHERE id = ? AND booking_id = ?", Number(fileId), Number(id),
  );
  if (!f) return new Response("Not found", { status: 404 });
  const dir = bookingDir(Number(id));
  const file = path.resolve(dir, f.stored_name);
  if (!file.startsWith(path.resolve(dir) + path.sep)) return new Response("Not found", { status: 404 });
  try {
    const data = await fs.readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": f.mime,
        "Content-Disposition": `${f.mime === "application/pdf" || f.mime.startsWith("image/") ? "inline" : "attachment"}; filename="${encodeURIComponent(f.original_name)}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; plugin-types application/pdf",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
