# TopCorner — Owner & Admin console

A Vite + React + TypeScript web app for **turf owners** (post and manage their
turfs, pitches, availability, bookings & revenue) and **platform admins**
(approve venues, manage users). It talks to the same NestJS API as the mobile
app and shares the TopCorner brand (charcoal + lime, Anton + Archivo).

## Run it

```bash
# 1. Start the backend (from the repo root)
pnpm start:dev          # NestJS on http://localhost:3000
pnpm prisma:seed        # seeds the two accounts below

# 2. Start this web app
cd web
pnpm install
pnpm dev                # http://localhost:5173
```

Set `VITE_API_URL` in `web/.env` if the API isn't on `http://localhost:3000`
(see `.env.example`).

## Seed accounts

| Role  | Email | Password |
|-------|-------|----------|
| Owner | `owner@topcorner.test` | `Password123!` |
| Admin | `admin@topcorner.test` | `Password123!` |

Login redirects by role: admins land on `/admin`, owners on `/owner`. An account
with both roles can switch consoles from the sidebar.

## Structure

- `src/api/` — `client.ts` (fetch + bearer token + single-flight refresh),
  `owner.ts` / `admin.ts` (React Query hooks), `types.ts`.
- `src/auth/` — `AuthContext` (login, tokens in `localStorage`, role helpers).
- `src/components/` — `Shell` (sidebar + topbar), `VenueForm`, `MapPicker`
  (Leaflet/OpenStreetMap location picker).
- `src/pages/owner/` — My Turfs, Add/Edit turf, pitches, Bookings & revenue.
- `src/pages/admin/` — Overview stats, Venues (approve/suspend), Users
  (suspend/activate, grant venue-owner).

New turfs are created as `DRAFT` and become publicly bookable only after an admin
approves them.
