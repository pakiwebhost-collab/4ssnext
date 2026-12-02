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

## Option B — cPanel 126 with Apache and Passenger

### 1. Prepare the account and push the code

Confirm that `dev.4ssecurity.pk` belongs to `fourssecurity` in **Domains**, that its DNS points to
the VPS, and that **SSL/TLS Status** shows a valid certificate. Run AutoSSL if needed. The AlmaLinux 8
packages for this setup are `ea-ruby27-mod_passenger`, `ea-apache24-mod_env`, and `ea-nodejs22`.
The deploy task uses `/opt/cpanel/ea-nodejs22/bin/node`, `tar`, and outbound HTTPS to GitHub and its release
asset CDN. GitHub Actions handles npm installation, Google Fonts downloads and the Webpack build.
[cPanel Node.js documentation](https://docs.cpanel.net/knowledge-base/web-services/how-to-install-a-node.js-application/)

The pinned Next.js native SWC compiler requires newer GLIBC symbols than AlmaLinux 8 provides.
**Build cPanel release** runs on each push to `main` and packages the Next.js standalone server for Linux x64.
The compiler binary stays out of the archive. The workflow starts the packaged application on AlmaLinux 8.10
with GLIBC 2.28, Node.js 22.23.4 and an 8192 MiB virtual address-space limit before publishing the release.
[Next.js standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output#automatically-copying-traced-files)

From Windows PowerShell, in `D:\xampp\htdocs\4ssnextjs`, run this once if the GitHub repository is empty
and there is no local Git repository. If GitHub already has commits, start from its existing history.

```powershell
git init -b main
git add .
git status --short
git commit -m "Prepare Four Stars Next.js site for cPanel"
git remote add origin https://github.com/pakiwebhost-collab/4ssnext.git
git push -u origin main
```

Before committing, confirm `.cpanel.yml`, `app.js`, `deploy/cpanel.cjs`, `.github/workflows/cpanel-release.yml`
and `package-lock.json` are staged. Keep `data/`, `database/site.db`, `database/site.sql`, and real `.env.*`
files out of Git.

### 2. Upload the SQLite database once

In **File Manager**, create `/home/fourssecurity/4ssnext-data` with permissions `0700`. Upload
`D:\xampp\htdocs\4ssnextjs\database\site.db` into that folder as `site.db`. This is the SQLite snapshot used
by the Next.js CMS. Keep the folder outside both `public_html` and the subdomain's document root.
If you have separately exported CMS uploads or private booking attachments, place them under `uploads/`
and `private/` in the same folder. The supplied workspace has no uploaded files to transfer.
The existing admin account comes from the snapshot. Use its existing credentials for the first login.
`ADMIN_EMAIL` and `ADMIN_PASSWORD` apply when seeding an empty database.

### 3. Clone and deploy the verified Linux release

In **Git™ Version Control → Create**, enable **Clone a Repository**. Set the clone URL to
`https://github.com/pakiwebhost-collab/4ssnext.git` and the repository path to `repositories/4ssnext`
under `/home/fourssecurity`. Use the `main` branch. The deploy script downloads release assets from this
public GitHub repository for the checked-out commit.

Wait for the commit's **Build cPanel release** run to succeed then open **Manage → Pull or Deploy**. For an
existing checkout, click **Update from Remote** before **Deploy HEAD Commit**. The `.cpanel.yml` task downloads
the Linux release for the checked-out commit, verifies its SHA-256 checksum and activates it under
`/home/fourssecurity/4ssnext-app`. It updates `tmp/restart.txt` for Passenger and retains the previous release.
The application opens the existing database from `4ssnext-data` at runtime.
[GitHub Actions](https://github.com/pakiwebhost-collab/4ssnext/actions/workflows/cpanel-release.yml) ·
[cPanel Git deployment](https://docs.cpanel.net/knowledge-base/web-services/guide-to-git-deployment/)

### 4. Register the app in Application Manager

In **Software → Application Manager → Register Application**, enter these values.

| Field | Value |
| --- | --- |
| Application Name | `4ssnext-dev` |
| Deployment Domain | `dev.4ssecurity.pk` |
| Base Application URL | `/` |
| Application Path | `4ssnext-app` (relative to `/home/fourssecurity`) |
| Deployment Environment | **Production** |

Add these environment variables before clicking **Deploy**. Passenger uses `app.js` as its startup file.
[Application Manager for cPanel 112–130](https://docs.cpanel.net/cpanel/software/application-manager/112/)

| Variable | Value |
| --- | --- |
| `SITE_URL` | `https://dev.4ssecurity.pk` |
| `DATA_DIR` | `/home/fourssecurity/4ssnext-data` |
| `SESSION_SECRET` | A stable, randomly generated secret of at least 32 characters |
| `NODE_OPTIONS` | `--disable-wasm-trap-handler` for the account's 8192 MiB virtual-memory limit |

To generate a secret on your PC, run `node -p "require('node:crypto').randomBytes(48).toString('hex')"`.
Set `SMTP_*` only if email delivery is required. Keep `INSECURE_COOKIES` unset so the admin cookie requires
HTTPS. The staging URL sends `noindex, nofollow` automatically.

Open `https://dev.4ssecurity.pk/`, `/our-services/`, and `/admin/login/`. Confirm the homepage images and
an admin login over HTTPS. Each Git deployment activates the downloaded release and signals Passenger.

### 5. Deploy updates from the cPanel UI

1. Commit and push the update to `main` on GitHub.
2. Wait for **Build cPanel release** to succeed for that commit.
3. Open **Git™ Version Control → Manage → Pull or Deploy → Update from Remote**.
4. Confirm the new HEAD commit and click **Deploy HEAD Commit**. Once it finishes, reload the staging site.

For a failed build, open its GitHub Actions run. For a failed deployment, use **File Manager → Show Hidden
Files** and check `/home/fourssecurity/.cpanel/logs/vc_*_git_deploy.log`. If the log reports a missing release,
check that the workflow succeeded for the checked-out commit and retry. The previous release stays active
when a deployment fails before activation. If an interrupted deployment left `/home/fourssecurity/4ssnext-app/.deploy-lock`,
remove the lock folder only after confirming no deployment is still running, then retry. Check Passenger logs
in `/home/fourssecurity/4ssnext-app/logs/` if deployment succeeds but the site returns a 500 or 503.
Back up `4ssnext-data` separately, with a consistent SQLite snapshot and both attached-file folders.
[cPanel Git troubleshooting](https://docs.cpanel.net/knowledge-base/web-services/guide-to-git-advanced-configuration-and-troubleshooting/)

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
