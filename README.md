# Four Stars Security Services — Website & CMS

Rebuilt website for **4ssecurity.pk** with a built-in content management system.

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 with PostCSS, SQLite (Node’s built-in `node:sqlite`), TipTap editor.
- **No external database or CMS service needed.** All content lives in `data/site.db`; uploads live in `data/uploads/`.

## Run locally

Requires **Node.js 22.13+ (Node 24 recommended)**.

```bash
npm install
cp .env.example .env.local   # then fill in values
npm run dev
```

Open http://localhost:3000. The admin panel is at http://localhost:3000/admin/.

On the very first start the database is created and filled with all content migrated from the old site
(pages, services, industries, locations, 4 genuine blog posts, team, clients, gallery, FAQs). The first admin
account uses `ADMIN_EMAIL` / `ADMIN_PASSWORD`. If no password is set, a random one is written to
`data/INITIAL_ADMIN_PASSWORD.txt`.

To start over with the original migrated content, stop the server and delete the `data/` folder.

## What the CMS manages

| Section | What you can do |
| --- | --- |
| Homepage | Every homepage section: hero, stats, about, featured services, recruitment, equipment, values, call-to-action |
| Pages & Services | All pages, including services, industries, locations and legal pages: text (rich editor), images, SEO, visibility, URL. Create new service/industry/location pages. |
| Blog Posts | Write, edit, schedule, feature and delete posts; categories, tags, cover images, SEO, draft preview |
| Team | Add/edit/remove members with photo, position, department, bio, phone, email, LinkedIn; reorder; feature on About |
| About Content | Vision, mission points and highlights |
| Clients / Gallery / FAQs | Add, edit, categorise, reorder and remove |
| Media Library | Drag-and-drop uploads; large photos are resized and converted to WebP automatically |
| Inbox | All contact, quote and newsletter submissions; mark read/unread; CSV export |
| Site Settings | Phones, emails, offices, WhatsApp numbers, social links, map, default SEO |
| Users & Account | Change password; admins can add editors, operations staff and admins |
| Booking Requests | View, search, filter, sort and edit security booking requests; statuses, internal notes, assignment, site inspections, quotations (PDF), history |
| Contracts & Deployments | Contracts created from approved bookings; guards deployed per contract |
| Guards Roster | Guards available for deployment (only the last 4 CNIC digits are stored) |

### User roles

| Role | Access |
| --- | --- |
| Administrator | Everything, including users and deleting bookings |
| Editor | Website content, media and inbox |
| Operations | Booking requests, quotations, contracts, guards and inbox |

## Booking & quotation system

- **Public pages:** `/book-security-services/` (6-step wizard), `/book-security-services/confirmation/`, `/track-booking/`.
  Service pages link to the wizard with the matching service pre-selected (`?service=cctv`, `?service=vip`, …).
- **Workflow:** New Request → Under Review → Site Inspection → Quotation Sent → Negotiation → Approved →
  Contract Signed → Deployment → Completed (or Rejected). Sending a quote, signing a contract and deploying a
  guard move the status forward automatically; statuses never move backwards on their own.
- **Client tracking:** clients enter their reference **and** email to see status and public history. Internal
  notes, assignments, prices and guard names are never shown.
- **Emails** (need SMTP): confirmation to the client and notification to the admin on every request; optional
  emails on status change, inspection scheduling and quotation sending (PDF attached). Every email attempt is
  recorded in the booking history, so you can see when SMTP isn't configured.
- **Security:** server-side validation (shared rules with the form), honeypot, 5 requests per hour per IP,
  duplicate protection (one-time submission token + same-request detection), attachments checked by real file
  signature and stored in `data/private/` (only streamed to logged-in staff), Next.js server actions with built-in
  origin (CSRF) checks, role checks on every page/action/API, and a full per-booking audit log.
- Online payment is intentionally not included; no booking is confirmed until an admin approves it.

## Forms & email

Contact, quote and newsletter forms always save to **Admin → Inbox**. To also receive them by email,
set the `SMTP_*` variables (e.g. the mailbox for info@4ssecurity.pk from your hosting provider, or Gmail /
Google Workspace with an app password). The notification address is set in **Site Settings**.

## Deploying

This app needs a host that runs **Node.js** with a **persistent disk** (for `data/`). Good options:

- **VPS** (DigitalOcean, Hetzner, Contabo…): `npm ci && npm run build`, then run `npm start` with PM2 or systemd behind Nginx with HTTPS.
- **cPanel 126 with Apache/Passenger:** follow the [Git Version Control and Application Manager setup](DEPLOY.md#option-b--cpanel-126-with-apache-and-passenger) for `dev.4ssecurity.pk`.

Serverless hosts (e.g. Vercel) are **not** suitable as-is, because the SQLite file and uploads need a writable disk.

Production checklist:

1. Set `SITE_URL`, `SESSION_SECRET` (32+ random characters), `ADMIN_EMAIL`, `ADMIN_PASSWORD` and SMTP values.
2. Optionally set `DATA_DIR` to a folder outside the app so redeploys never touch content.
3. `npm ci && npm run build && npm start` (listens on port 3000; set `PORT` to change).
4. Log in at `/admin/`, change the password, and fill in team positions.
5. **Back up the `data/` folder regularly** — it is the entire CMS content.

Old WordPress URLs are kept (same paths with trailing slashes), and `/services`, `/our-clients`, `/blog`
and `/wp-admin` redirect to their new equivalents. A sitemap is served at `/sitemap.xml`.

## Project layout

```
src/app/(site)/          public website (homepage + catch-all page renderer)
src/app/admin/           CMS (login, dashboard, editors) and server actions
src/app/api/admin/       upload, media list, CSV export (auth required)
src/components/site/     public UI components
src/components/templates page templates (services, team, blog, contact…)
src/components/admin/    CMS UI (rich editor, media picker, schema forms)
src/lib/                 database, auth, content queries, mail, sanitising
src/seed/                migrated content from the old site (first-run seed)
public/images/           images downloaded from the old site
```
