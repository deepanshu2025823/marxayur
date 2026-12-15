# Marx Ayur: Website, CMS & Booking System

Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · Prisma 6 · TiDB Cloud (MySQL) · Google Material Icons

## Quick start

```bash
cp .env.example .env        # fill in values
npm install
npm run db:push             # create tables
npm run db:seed             # roles/permissions, Super Admin, and all migrated site content
npm run dev                 # http://localhost:3000
```

* Website: `/`
* Admin panel: `/admin/` (Super Admin from `.env`)
* Doctor panel: `/doctor/` (read-only, own assigned bookings only)
* Online booking: `/book/` · Booking status lookup: `/booking-status/`

## Production

```bash
npm run build && npm start    # Node 20.9+
```

Set `NEXT_PUBLIC_SITE_URL` to the live domain. Uploaded media is written to `public/uploads` (VPS/Node hosting).
On serverless hosts set `BLOB_READ_WRITE_TOKEN` and `npm i @vercel/blob`.

## Architecture

| Area | Where |
| --- | --- |
| DB schema | `prisma/schema.prisma` |
| Seed (RBAC + migrated content) | `prisma/seed.ts`, `prisma/seed/**` |
| Page builder contract (section types) | `src/lib/sections.ts` |
| Public pages (catch-all → Page / Post / Redirect) | `src/app/(site)/[[...slug]]/page.tsx` |
| Section components | `src/components/sections/**` |
| SEO (per-URL `SeoMeta` + global settings → metadata, JSON-LD, sitemap, robots) | `src/lib/seo.ts`, `src/app/sitemap.ts`, `src/app/robots.ts` |
| Auth / sessions / effective permissions | `src/lib/auth.ts` |
| Permission catalogue & default roles | `src/lib/permissions.ts` |
| Admin panel | `src/app/admin/(panel)/**` |
| Booking engine | `src/lib/booking.ts`, `src/app/api/booking/**` |

### Security model
* Every admin page calls `requireUser(perm)` and every mutation goes through `guarded(perm, …)` / `assertPermission`. Permissions are enforced on the server, not only hidden in the UI.
* Effective permissions = role permissions + per-user grants − per-user revokes, loaded from the DB on every request, so changes apply immediately.
* `permissions.manage` belongs to Super Admin only. Admins cannot create or elevate users to their own level or higher.
* Doctors and staff with only `bookings.view_own` are filtered by `doctorId` in every query.
* Every sensitive action is written to the Audit Log.

### Caching
Public pages are statically cached (ISR) and tagged `cms`. Every admin mutation calls `purgeCms()`, so changes go live immediately.
