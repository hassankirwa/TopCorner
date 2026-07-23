# TopCorner

TopCorner is a full-stack platform for finding football matches, booking turfs,
organising teams and competitions, and running venue operations. It is designed
for casual football in Kenya, with Nairobi-flavoured seed data, KES pricing, and
Paystack payment flows.

The repository contains:

- a NestJS API backed by PostgreSQL, Prisma, Redis, and BullMQ;
- an Expo/React Native app for players; and
- a Vite/React dashboard for venue owners and platform administrators.

## What the platform covers

### Players and organisers

- Email/OTP registration, JWT login, refresh-token rotation, and role-based access.
- Player profiles, positions, skill levels, reliability scores, and football stats.
- Turf discovery, availability, booking holds, payments, and cancellations.
- Public, friends-only, and team-only matches with approval and waitlist flows.
- Position- and skill-aware match recommendations.
- Match check-in by QR, GPS, or an organiser.
- Team balancing, score confirmation, goals, peer ratings, and MVP voting.
- Friendships, follows, activity feeds, teams, leagues, knockout tournaments,
  standings, and referee tools.

### Venue owners and administrators

- Venue, pitch, availability, blackout, booking, staff, and payout management.
- Booking/revenue dashboards and venue analytics.
- Venue approval, user administration, and role management.

## Repository layout

```text
.
├── src/                  # NestJS API and domain modules
├── prisma/               # Prisma schema, migrations, and seed data
├── test/                 # API end-to-end test suites
├── frontend/             # Expo/React Native player application
├── web/                  # Vite/React owner and admin dashboard
├── Football Turf Booking App/
│   └── ...               # Product-design prototypes and reference screenshots
└── TOPCORNER_NESTJS_BACKEND_PLAN.md
```

## Technology

| Area | Main technologies |
| --- | --- |
| API | NestJS 11, TypeScript, Swagger |
| Data | PostgreSQL, Prisma |
| Jobs/events | Redis, BullMQ, transactional outbox |
| Authentication | Passport JWT, Argon2, OTP |
| Payments | Paystack card and mobile-money integration |
| Mobile | Expo, React Native, Expo Router, TanStack Query |
| Web dashboard | React, Vite, React Router, TanStack Query |
| Testing | Jest, Supertest |

## Prerequisites

- Node.js 22 or a compatible current LTS release
- pnpm 10+
- PostgreSQL with permission to create the `btree_gist` extension
- Redis
- Expo Go, an emulator, or a native simulator for mobile development

The development setup uses locally installed PostgreSQL and Redis services; the
repository does not currently include a Docker Compose environment.

## Getting started

### 1. Install API dependencies

```bash
pnpm install
```

### 2. Configure the environment

```bash
cp .env.example .env
```

At minimum, set a valid `DATABASE_URL` and strong values for
`JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. Set Paystack test keys to exercise
real payment requests; never commit the resulting `.env` file.

The sample database URL uses a Unix socket. A TCP-style alternative is:

```dotenv
DATABASE_URL="postgresql://postgres:password@localhost:5432/topcorner"
```

### 3. Start PostgreSQL and Redis

On a systemd-based Linux machine:

```bash
sudo systemctl start postgresql redis-server
```

Create the development database if it does not already exist:

```bash
createdb topcorner
```

### 4. Prepare and run the API

```bash
pnpm prisma:generate
pnpm prisma:migrate
pnpm prisma:seed
pnpm start:dev
```

The API starts at <http://localhost:3000>. Interactive Swagger documentation is
available at <http://localhost:3000/docs>, and the health endpoint is
<http://localhost:3000/health>.

### 5. Run the mobile app

```bash
cd frontend
pnpm install
cp .env.example .env
pnpm start
```

`EXPO_PUBLIC_API_URL` is optional during local development: the app attempts to
derive the API host from Metro and uses port `3000`. Set it explicitly for a
hosted API, tunnel, simulator-specific address, or other non-default setup.

The mobile app consumes the API for authentication and core player flows. A
small amount of competition/demo content still comes from local mock data.

### 6. Run the owner/admin dashboard

```bash
cd web
pnpm install
cp .env.example .env
pnpm dev
```

The dashboard runs at <http://localhost:5173> and defaults to the API at
<http://localhost:3000>.

## Seed accounts

The seed script creates representative players plus the accounts below. Seeded
development accounts use the password `Password123!`.

| Role | Email |
| --- | --- |
| Administrator | `admin@topcorner.test` |
| Venue owner | `owner@topcorner.test` |
| Match organiser | `mwangi@topcorner.test` |

Additional seeded players cover different positions and skill bands. Seed
credentials are for local development only.

## Useful commands

From the repository root:

```bash
pnpm build             # compile the API
pnpm typecheck         # TypeScript check without emitting files
pnpm lint              # lint API and test sources
pnpm test              # run Jest tests
pnpm test:e2e          # run API end-to-end tests serially
pnpm prisma:generate   # generate the Prisma client
pnpm prisma:migrate    # create/apply development migrations
pnpm prisma:seed       # load development data
```

Client-specific checks:

```bash
cd frontend && pnpm lint
cd web && pnpm lint && pnpm build
```

### End-to-end test database

The end-to-end suite applies migrations to `topcorner_test`. Create it first:

```bash
createdb topcorner_test
pnpm test:e2e
```

Set `TEST_DATABASE_URL` when your test database does not match the local default
in `test/setup-env.ts`. Tests use Redis and must not target production data.

## Architecture

The API is a modular monolith. Business capabilities live under `src/modules`,
while Prisma, queues, and the transactional outbox live under `src/infra`.

Several invariants are enforced below the HTTP layer:

- PostgreSQL exclusion constraints prevent overlapping live bookings.
- Booking and participant joins lock relevant records inside transactions to
  protect limited capacity under concurrent requests.
- Domain events are committed through an outbox before background delivery.
- Delayed BullMQ jobs expire booking holds and payment windows.
- Paystack webhooks use HMAC-SHA512 signature validation.
- Global validation strips unknown request fields, and global guards apply
  throttling, JWT authentication, and role checks.

The complete original backend design is documented in
[`TOPCORNER_NESTJS_BACKEND_PLAN.md`](./TOPCORNER_NESTJS_BACKEND_PLAN.md).

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_HOST`, `REDIS_PORT` | Redis connection |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Token-signing secrets |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL` | Token lifetimes in seconds |
| `BOOKING_HOLD_TTL_MINUTES` | Unpaid booking-hold lifetime |
| `MATCH_PAYMENT_TIMEOUT_MINUTES` | Match participant payment window |
| `SPLIT_FUNDING_DEADLINE_HOURS` | Split-payment funding deadline |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY` | Paystack credentials |
| `PAYSTACK_BASE_URL` | Paystack API endpoint |
| `OTP_DEV_ECHO` | Returns OTPs in development responses when `true` |

See `.env.example`, `frontend/.env.example`, and `web/.env.example` for safe
templates.

## Security and repository hygiene

- Local environment files, credentials, dependencies, build output, coverage,
  logs, editor metadata, and local AI-tool state are ignored by Git.
- Keep Paystack in test mode during development.
- Disable `OTP_DEV_ECHO` outside local/test environments.
- Use unique, high-entropy JWT secrets in every deployed environment.
- Do not reuse the seeded credentials in a deployed system.

## Project status

This is an active application repository. The core API, mobile player flows,
owner/admin dashboard, database migrations, and broad end-to-end test coverage
are present. Production deployment automation, infrastructure-as-code, and a
containerised local environment are not included yet.

## License

TopCorner is available under the [Apache License 2.0](./LICENSE). The
`frontend/LICENSE` file retains the license notice for code inherited from the
Expo template.
