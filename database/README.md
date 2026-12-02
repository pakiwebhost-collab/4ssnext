# Deploying 4ssecurity.pk

This package contains the full website and CMS source code plus the ready-to-use database
(`data/site.db`) with all content migrated from the old site.

**Requirements:** a server or hosting plan that runs **Node.js 22.13+ (Node 24 recommended)** and keeps files
on disk between restarts (`data/` must persist). Shared PHP-only hosting and Vercel will not work.

---

## Option A — VPS (Ubuntu), recommended

Works on DigitalOcean, Hetzner, Contabo, AWS Lightsail and similar (1 GB RAM is enough).

1. Upload and unzip the package to the server, e.g. `/var/www/4ss-website`.
2. Run the setup script twice from that folder:
   ```bash
   cd /var/www/4ss-website
   bash deploy/setup-ubuntu.sh      # 1st run: installs Node/Nginx/PM2, creates .env.production, then stops
   nano .env.production             # set ADMIN_EMAIL, SMTP_* (SESSION_SECRET and DATA_DIR are pre-filled)
   bash deploy/setup-ubuntu.sh      # 2nd run: builds, starts the site with PM2, configures Nginx
   ```
   The database is copied to `/var/lib/4ss-data` so future code updates never overwrite content.
3. Point the domain's DNS **A record** for `4ssecurity.pk` and `www` to the server IP.
4. Enable HTTPS:
   ```bash
   sudo certbot --nginx -d 4ssecurity.pk -d www.4ssecurity.pk
   ```
5. Schedule daily backups:
   ```bash
   crontab -e
   # add:  0 3 * * * DATA_DIR=/var/lib/4ss-data bash /var/www/4ss-website/deploy/backup.sh
   ```

**Updating the site code later:** upload the new files (keep `.env.production`), then
`npm ci && npm run build && pm2 reload 4ss-website`.

---

## Option B — cPanel with Apache and Passenger

Follow the [cPanel setup and Git deployment steps](../DEPLOY.md#option-b--cpanel-126-with-apache-and-passenger).
Upload `site.db` through File Manager to `/home/fourssecurity/4ssnext-data` during initial setup.
The snapshot and SQL dump are kept outside Git.

---

## The database

- `data/site.db` is a SQLite database. It holds all pages, blog posts, team, clients, gallery, FAQs, settings,
  users, form submissions and booking requests, quotations, contracts, guards and deployments.
  Uploaded images go in `data/uploads/`; booking attachments go in `data/private/` (never served publicly).
- New tables are created automatically on start-up, so updating an existing installation needs no manual migration.
- The separate database package also includes `site.sql`, a plain-SQL dump of the same data, which you can open
  or import with any SQLite tool (e.g. DB Browser for SQLite).
- **Restore from a backup:** stop the site, replace `site.db` (and `uploads/`), start the site.
- **Start fresh:** delete `site.db`; on the next start the site recreates it with the original migrated content.

## First login

Go to `https://4ssecurity.pk/admin/`.

- If you use the bundled database, the admin account is the one already in it: the email and password
  are those set in the developer's local `.env.local` file. **Change the password immediately**
  (Admin → Users & Account).
- If you deleted `site.db` to start fresh, the admin account is created from `ADMIN_EMAIL` / `ADMIN_PASSWORD`
  in your environment.

## Staging vs production (search engines)

The same code serves staging and production; behaviour depends only on `SITE_URL`:

| | Staging (`SITE_URL=https://dev.4ssecurity.pk`) | Production (`SITE_URL=https://4ssecurity.pk`) |
| --- | --- | --- |
| X-Robots-Tag header | `noindex, nofollow` on every response | not sent |
| Meta robots | `noindex, nofollow` | `index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1` |
| robots.txt | `Disallow: /` | allows all crawlers incl. AI search bots; sitemap line on 4ssecurity.pk |
| Canonical, og:url, sitemap, schema URLs | staging domain | 4ssecurity.pk |

So at launch you only change `SITE_URL` to `https://4ssecurity.pk` and restart. Nothing else needs to be removed.

Content fixes (link corrections, post dates, new columns) run automatically once on start-up via
`src/seed/migrations.ts`, so the staging/production databases are updated by simply deploying the new code.

## After launch checklist

- [ ] Change the admin password and add accounts for other editors
- [ ] Fill in team member positions (Admin → Team)
- [ ] Review the FAQ, Privacy Policy and Terms pages
- [ ] Send a test message from the Contact page and confirm the email arrives
- [ ] Confirm `SITE_URL=https://4ssecurity.pk` on production (view-source of any page: canonical and meta robots)
- [ ] Validate homepage, one service, one location and one blog post on validator.schema.org and Google Rich Results Test
- [ ] Submit `https://4ssecurity.pk/sitemap.xml` in Google Search Console and Bing Webmaster Tools
- [ ] Take the old WordPress site offline (it contains injected spam posts)
