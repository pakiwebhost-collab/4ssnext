import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout } from "node:timers/promises";

const base = "http://127.0.0.1:3100";
const site = "https://dev.4ssecurity.pk";
const app = spawn(process.execPath, ["--disable-wasm-trap-handler", path.join(process.argv[2], "app.js")], {
  stdio: "inherit",
  env: { ...process.env, SITE_URL: site, PORT: "3100" },
});
const appClosed = once(app, "close");

function request(route, options = {}) {
  return fetch(`${base}${route}`, { redirect: "manual", signal: AbortSignal.timeout(8000), ...options });
}

try {
  let home;
  const deadline = Date.now() + 30_000;
  while (!home && Date.now() < deadline) {
    assert.equal(app.exitCode, null, "The standalone server stopped before serving requests");
    home = await request("/").catch(() => undefined);
    if (!home) await setTimeout(250);
  }
  assert.ok(home, "The standalone server did not start");
  assert.equal(home.status, 200);
  assert.equal(home.headers.get("x-robots-tag"), "noindex, nofollow");
  const html = await home.text();
  assert.ok(html.includes(site) && html.includes("Four Stars Security"), "The homepage must render CMS content and the staging URL");
  const stylesheet = html.match(/href="(\/_next\/static\/[^"?]+\.css)(?:\?[^"\s]*)?"/);
  assert.ok(stylesheet, "The homepage must reference compiled CSS");
  assert.equal((await request(stylesheet[1])).status, 200);

  for (const route of ["/our-services/", "/book-security-services/", "/admin/login/"]) {
    assert.equal((await request(route)).status, 200, route);
  }
  const admin = await request("/admin/");
  assert.equal(admin.status, 307);
  assert.ok(admin.headers.get("location").endsWith("/admin/login/"));

  const image = await request("/_next/image/?url=%2Fimages%2Fsite%2FIcon.webp&w=128&q=75", {
    headers: { accept: "image/webp" },
  });
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("content-type"), "image/webp");

  const db = new DatabaseSync(path.join(process.env.DATA_DIR, "site.db"), { readOnly: true });
  try {
    assert.ok(db.prepare("SELECT COUNT(*) AS count FROM pages").get().count > 0);
  } finally {
    db.close();
  }
  console.log("Verified standalone startup, CMS SQLite data, routes, compiled CSS, and sharp image optimization.");
} finally {
  app.kill();
  await appClosed;
}
