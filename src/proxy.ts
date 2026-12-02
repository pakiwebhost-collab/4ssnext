import { NextResponse, type NextRequest } from "next/server";

/**
 * Production is the only host that may be indexed (same rule as isIndexable() in lib/seo.ts).
 * Staging/preview hosts send X-Robots-Tag on every response, so search engines never index them.
 */
function indexable() {
  if (process.env.NOINDEX === "1") return false;
  if (process.env.ALLOW_INDEXING === "1") return true;
  try {
    return /^(www\.)?4ssecurity\.pk$/i.test(new URL(process.env.SITE_URL || "https://4ssecurity.pk").hostname);
  } catch {
    return false;
  }
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/admin")) {
    // Fast gate for the admin area. Full session verification happens in the admin layout and every server action.
    if (!pathname.startsWith("/admin/login") && !req.cookies.get("fss_session")?.value) {
      const url = req.nextUrl.clone();
      url.pathname = "/admin/login/";
      url.search = "";
      return NextResponse.redirect(url);
    }
    // Pass the path to the admin layout so it can enforce role-based access per section.
    const headers = new Headers(req.headers);
    headers.set("x-admin-path", pathname);
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  const res = NextResponse.next();
  if (!indexable()) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  // Everything except hashed build assets (images and files are included so staging media is also noindex).
  matcher: ["/((?!_next/static|_next/webpack-hmr).*)"],
};
