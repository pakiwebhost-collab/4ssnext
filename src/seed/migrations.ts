import type { DatabaseSync } from "node:sqlite";

/**
 * One-time data/schema migrations. Each runs once per database (tracked in the `migrations` table), after the
 * first-run seed. Add new entries at the end; never edit or reorder ones that have shipped.
 */
type Migration = { id: string; run: (db: DatabaseSync) => void };

const hasColumn = (db: DatabaseSync, table: string, col: string) =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);

/** Real "last modified" dates from the old WordPress posts (article:modified_time), fix list item 6. */
const POST_MODIFIED: Record<string, string> = {
  "benefits-of-hiring-security-guards-in-karachi": "2026-07-24T07:21:02.000Z",
  "residential-security-karachi-dha-clifton-pechs": "2026-07-16T16:07:06.000Z",
  "how-much-does-it-cost-to-hire-a-security-guard-in-karachi": "2026-07-14T07:20:29.000Z",
  "how-to-hire-a-bodyguard-in-pakistan-process-cost-and-what-to-expect": "2026-07-23T08:07:31.000Z",
};

/**
 * Rewrites internal links that point to a path that doesn't exist (WordPress used to redirect them) to the real
 * page whose URL ends with the same slug, e.g. /security-guards-dha-karachi/ ->
 * /locations/security-services-karachi/security-guards-dha-karachi/. Fix list item 3.
 */
function fixShortLinks(db: DatabaseSync) {
  const pages = (db.prepare("SELECT path FROM pages").all() as { path: string }[]).map((p) => p.path);
  const posts = new Set((db.prepare("SELECT slug FROM posts").all() as { slug: string }[]).map((p) => p.slug));
  const exists = new Set(pages);
  const bySlug = new Map<string, string>();
  for (const p of pages) {
    const last = p.split("/").pop()!;
    if (p.includes("/") && !bySlug.has(last)) bySlug.set(last, p);
  }
  const fix = (html: string) =>
    html.replace(/href="\/([a-z0-9-]+)\/?"/g, (m, slug: string) => {
      if (exists.has(slug) || posts.has(slug)) return m;
      const full = bySlug.get(slug);
      return full ? `href="/${full}/"` : m;
    });
  for (const [table, col] of [["pages", "body"], ["posts", "body"], ["faqs", "answer"]] as const) {
    const rows = db.prepare(`SELECT id, ${col} AS html FROM ${table}`).all() as { id: number; html: string }[];
    const upd = db.prepare(`UPDATE ${table} SET ${col} = ? WHERE id = ?`);
    for (const r of rows) {
      const next = fix(r.html);
      if (next !== r.html) upd.run(next, r.id);
    }
  }
}

const MIGRATIONS: Migration[] = [
  {
    id: "2026-11-17-post-cover-alt",
    run: (db) => {
      if (!hasColumn(db, "posts", "cover_alt")) db.exec("ALTER TABLE posts ADD COLUMN cover_alt TEXT NOT NULL DEFAULT ''");
    },
  },
  {
    id: "2026-11-17-post-modified-dates",
    run: (db) => {
      // Only touch posts that haven't been edited in the CMS since migration (updated_at still equals published_at).
      const upd = db.prepare("UPDATE posts SET updated_at = ? WHERE slug = ? AND (updated_at = published_at OR updated_at <= published_at)");
      for (const [slug, modified] of Object.entries(POST_MODIFIED)) upd.run(modified, slug);
    },
  },
  { id: "2026-11-17-fix-short-internal-links", run: fixShortLinks },
];

export function runMigrations(db: DatabaseSync) {
  db.exec("CREATE TABLE IF NOT EXISTS migrations (id TEXT PRIMARY KEY, ran_at TEXT NOT NULL DEFAULT (datetime('now')))");
  const done = new Set((db.prepare("SELECT id FROM migrations").all() as { id: string }[]).map((r) => r.id));
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    db.exec("BEGIN");
    try {
      m.run(db);
      db.prepare("INSERT INTO migrations (id) VALUES (?)").run(m.id);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      console.error(`[migrations] ${m.id} failed`, e);
      throw e;
    }
  }
}
