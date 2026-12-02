import path from "node:path";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
/** Never served publicly: booking attachments are only streamed to logged-in staff. */
export const PRIVATE_DIR = path.join(DATA_DIR, "private");
