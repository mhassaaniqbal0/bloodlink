# BloodLink

**Find eligible blood donors nearby, fast.**

BloodLink matches urgent blood requests with nearby donors who have a compatible blood group and are eligible to donate. It also keeps each donor's phone number and exact location private until they agree to help.

**Live site: [bloodlink-beta-mauve.vercel.app](https://bloodlink-beta-mauve.vercel.app)**

Click **Try the demo** on the home page to look around without an account. Post a B+ request in Islamabad, and a made-up donor answers a few seconds later while you watch.

## The problem

In Pakistan, families often find blood donors by posting in WhatsApp groups and on social media. Requests reach the wrong people, donors who recently gave blood get asked again, and some requests get twenty replies while others get none.

## How BloodLink solves it

- **Compatible matching:** a request for B+ only reaches O−, O+, B− and B+ donors.
- **Eligibility:** donors are skipped if they gave blood in the last 90 days, are outside the 18–60 age range, or have paused availability.
- **Nearby first:** searches 5 km, then widens to 10 km and 25 km until enough donors are found (PostGIS).
- **No over- or under-response:** donors tap "I'm going"; the request shows units needed vs. pledged and closes when covered.
- **Late donors count too:** people who join, or finish their 90-day rest, while a request is open are matched to it.
- **One account for both:** anyone can donate and request blood; nobody is matched to their own request.
- **Privacy:** requesters see "Donor, 2.3 km away", never an exact location; contact details are shared only after a donor accepts.
- **Try it without an account:** each visitor can open a private demo with made-up donors. Demos never match real people and are deleted after 24 hours.
- **Thalassemia support (planned):** regular donors scheduled ahead of each patient's transfusion.

## Tech stack

| Part | Tech |
|---|---|
| Web app | Next.js, TypeScript, Tailwind CSS, Leaflet + OpenStreetMap |
| API | NestJS, Prisma, Socket.io |
| Database | PostgreSQL + PostGIS (Neon) |
| Shared rules | TypeScript package with unit tests (Vitest) |
| Hosting | Vercel (web), Railway (API), Neon (database) |

## Project structure

```
apps/web          Next.js front end
apps/api          NestJS API, Prisma schema and seed data
packages/shared   Blood compatibility, eligibility and matching rules (+ tests)
```

## Running locally

Requires Node.js 22+ and a Postgres database with PostGIS (a free Neon database works).

```bash
npm install --legacy-peer-deps
npm run build:shared

# API
cp apps/api/.env.example apps/api/.env   # then fill in DATABASE_URL
npm run db:migrate -w @bloodlink/api
npm run db:seed -w @bloodlink/api
npm run dev:api

# Web (in another terminal)
cp apps/web/.env.example apps/web/.env.local
npm run dev:web
```

Run all tests with `npm test`.

## Deploying

1. **Database (Neon):** create a separate branch for the live site, so local work never touches real users.
2. **API (Railway):** new project from this repository, root directory left empty. [`railway.json`](railway.json) has the build, migration and start commands. Check that they appear in the service settings; if Railway filled in its own instead, copy them over by hand, including the pre-deploy command that updates the database. Add the variables from [`apps/api/.env.example`](apps/api/.env.example), with `CLIENT_IP_HEADER=x-real-ip`.
3. **Web (Vercel):** import this repository, set the root directory to `apps/web`, and set `NEXT_PUBLIC_API_URL` to the Railway address.
4. Set `WEB_ORIGIN` on Railway to the full Vercel address, with `https://` and no `/` at the end.

Rate limits read each visitor's address from the header named in `CLIENT_IP_HEADER`. Only name one the host always sets itself.

## Roadmap

- [x] Shared rules: blood compatibility, eligibility, widening radius search
- [x] Database schema and seed data (Islamabad / Rawalpindi)
- [x] Sign up, login, token refresh, roles, rate limits
- [ ] Email verification
- [x] Donor onboarding with map location, eligibility and availability
- [x] Blood requests, donor matching (widening 5 → 10 → 25 km) and pledges
- [x] Browser push alerts (Web Push) and email alerts (Resend) for matched donors
- [x] Live updates (Socket.io), contact sharing after a pledge, mark donated, request expiry
- [x] Private demo for visitors
- [x] Deploy
- [ ] Thalassemia patient scheduling
- [ ] Admin dashboard, Urdu/English, CI
