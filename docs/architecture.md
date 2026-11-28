# Architecture & Design — CPFolio

**Version:** 1.0
**Date:** 27 November 2026
**Companion to:** [`docs/srs.md`](./srs.md) v3.0

> **Document ownership.** This file describes **how** CPFolio is built: stack, data model, API surface, authentication, synchronization, caching, and deployment. Requirements live in `srs.md`. Progress lives in `status.md`. Update this file when the design changes; update the SRS only when requirements change.

---

## 1. Runtime Topology

```
┌─────────────────────────┐         HTTPS / JSON          ┌───────────────────────────────┐
│ React SPA (Vercel)      │ ◄───────────────────────────► │ Express API (Railway/Render)  │
│                         │     Authorization: Bearer     │                               │
│ React Router 6          │                               │ server.ts                     │
│ Tailwind CSS v4         │                               │  ├─ /api/health               │
│ Recharts                │                               │  ├─ /api/webhooks/clerk       │
│ Lucide React            │                               │  ├─ /api/user/portfolio/*     │
│ jsPDF + html2canvas     │                               │  ├─ /api/user/*               │
│ Axios                   │                               │  ├─ /api/platforms/*          │
└───────────┬─────────────┘                               │  ├─ /api/stats/*              │
            │                                             │  ├─ /api/leaderboard/*        │
            │ Clerk session token                         │  └─ /api/contests/*           │
            ▼                                             │                               │
┌─────────────────────────┐                               │ node-cron (in-process)        │
│ Clerk                   │ ◄──── signed webhooks ────────│  ├─ sync every 30 min         │
│ - hosted sign-in/up     │                               │  ├─ contests every 2 h        │
│ - OAuth (Google/GitHub) │                               │  └─ reminders every 5 min     │
│ - sessions, passwords   │                               └───────────┬───────────────────┘
└─────────────────────────┘                                           │ Prisma + Neon driver
                                                                      ▼
                                                          ┌───────────────────────────────┐
                                                          │ Neon PostgreSQL 18            │
                                                          │ (pooled serverless connection)│
                                                          └───────────────────────────────┘
                                                                      ▲
                                                                      │ HTTPS
                                                          ┌───────────┴───────────────────┐
                                                          │ Platform APIs / public pages  │
                                                          │ LeetCode · Codeforces ·       │
                                                          │ CodeChef · AtCoder ·          │
                                                          │ HackerRank · GeeksforGeeks ·  │
                                                          │ GitHub · Toph                 │
                                                          └───────────────────────────────┘
```

The API is a single Node process. It serves requests and runs all scheduled jobs. That is acceptable for one instance and is the main reason horizontal scaling requires moving the scheduler out (see §10).

---

## 2. Technology Stack

### Backend

| Concern | Choice | Version (package.json) |
|---|---|---|
| Runtime | Node.js | — |
| Language | TypeScript | ^5.9.3 |
| Dev runner | tsx (watch) | ^4.23.15 |
| Build | tsc → `dist/` | — |
| HTTP framework | Express | ^5.2.1 |
| ORM | Prisma Client | ^5.10.0 |
| Database driver | `@neondatabase/serverless` + `@prisma/adapter-neon` | ^0.10.4 / ^5.22.0 |
| Database | PostgreSQL (Neon) | 18 |
| Identity | `@clerk/clerk-sdk-node` | ^5.0.0 |
| Webhooks | svix | ^1.99.1 |
| Email | Resend | ^4.0.0 |
| Scheduling | node-cron | ^4.6.0 |
| Validation | Zod | ^3.22.4 |
| HTTP client | Axios | ^1.18.1 |
| CORS | cors | ^2.8.6 |
| Config | dotenv | ^17.4.2 |
| Tests | Jest + ts-jest | ^30 / ^29 |

### Frontend

| Concern | Choice | Version (package.json) |
|---|---|---|
| UI library | React + React DOM | ^18.3.0 |
| Language | TypeScript | ^7.0.2 |
| Build tool | Vite | ^5.4.0 |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) | ^4.3.0 |
| Routing | React Router | ^6.26.0 |
| Identity | `@clerk/clerk-react` | ^5.0.0 |
| Charts | Recharts | ^2.12.0 |
| Icons | lucide-react | ^0.400.0 |
| HTTP | Axios | ^1.7.0 |
| PDF | jsPDF + html2canvas | ^4.2.1 / ^1.4.1 |

### Shared

| Concern | Choice |
|---|---|
| Shared contracts | `packages/contracts` (`@cpfolio/contracts`, npm workspace) |
| Validation/contracts | Zod schemas for models, API responses, and fetchers |
| Package manager | npm workspaces, single root lockfile |

> **Note.** Pages fetch through Axios directly. React Query was removed because it was declared but never used.

---

## 3. Repository Layout

```
.
├── package.json                   # npm workspaces + root scripts
├── eslint.config.mjs              # flat ESLint config
├── backend/
│   ├── prisma/                    # schema + DDL only
│   ├── scripts/                   # diagnostics
│   ├── tests/                     # Jest tests
│   └── src/
│       ├── server.ts              # connect + schedule jobs + listen
│       ├── app.ts                 # Express wiring
│       ├── config/env.ts          # validated environment
│       ├── db/prisma.ts           # PrismaClient + Neon adapter
│       ├── jobs/index.ts          # cron schedules
│       ├── middleware/clerkAuth.ts
│       ├── lib/                   # api-response, ttlCache, topics
│       ├── integrations/          # fetcher.types + fetchers/
│       └── modules/
│           ├── user/              # user.routes.ts
│           ├── portfolio/         # portfolio.routes.ts + service
│           ├── platforms/         # routes + platform.constants.ts
│           ├── stats/
│           ├── leaderboard/
│           ├── contests/          # routes + contest/reminder services
│           ├── sync/              # sync.service.ts
│           └── webhooks/
├── frontend/
│   ├── index.html
│   ├── vite.config.ts             # `@` → src alias
│   └── src/
│       ├── app/                   # main.tsx, App.tsx, providers.tsx
│       ├── assets/                # images + logos
│       ├── components/            # layout + ui primitives
│       ├── features/              # auth, portfolio, dashboard, …
│       │   └── <feature>/{components,pages,lib}
│       ├── lib/api/               # Axios client + view models
│       ├── providers/             # Auth + Theme providers
│       └── styles/index.css
├── packages/contracts/
│   └── src/{models,api,fetchers}  # Zod contracts shared by FE and BE
└── docs/                          # srs, architecture, status, tasks, design
```

---

## 4. Data Model (Prisma / PostgreSQL)

Eight models. All primary keys are `cuid()` strings unless noted.

### 4.1 Models

| Model | Table | Key fields | Relations / constraints |
|---|---|---|---|
| **User** | `users` | `clerkId` (unique), `email` (unique), `cpfolioId` (unique, nullable), `displayName`, `avatar`, `bio`, `badges[]`, `role`, `provider`, `providerId` | 1–* PlatformConnection, 1–1 UserStats, 1–* DailySubmission, 1–* ContestReminder, 1–1 LeaderboardCache, 1–* RatingHistory |
| **PlatformConnection** | `platform_connections` | `platform`, `handle`, `isConnected`, `totalSolved`, `rating`, `maxRating`, `dayStreak`, `bestStreak`, `rankLabel`, `rankPosition`, `topics[]`, `topicStats` (JSON), `lastSyncedAt` | unique (`userId`, `platform`); cascade delete with User |
| **UserStats** | `user_stats` | per-platform current/max ratings (CF, LC, CC, HR, AT, GFG, Toph), `difficultySplit` (JSON), `dayStreak`, `bestStreak`, `earnedPoints`, `globalRank`, `platformsConnected`, `platformRatings` (JSON), `platformRatingsHistory` (JSON), `lastUpdated` | unique `userId`; cascade delete |
| **DailySubmission** | `daily_submissions` | `date`, `count`, `platform` | unique (`userId`, `date`, `platform`); index (`userId`, `date`); cascade delete |
| **Contest** | `contests` | `platform`, `name`, `description`, `url`, `startTime`, `duration` (minutes), `isActive` | 1–* ContestReminder; index (`startTime`, `platform`) |
| **ContestReminder** | `contest_reminders` | `reminderTime`, `isSent` | unique (`userId`, `contestId`); cascade delete from User and Contest |
| **LeaderboardCache** | `leaderboard_cache` | `totalScore`, `totalSolved`, `cfRating`, `streak`, `rank`, `lastUpdated` | unique `userId`; cascade delete |
| **RatingHistory** | `rating_history` | `platform`, `date`, `rating` | unique (`userId`, `platform`, `date`); index (`userId`, `platform`, `date`); cascade delete |

### 4.2 Modeling notes

- **Rating history granularity.** `date` is a full timestamp and the sync writes `new Date()` on every run. Because the unique key includes the timestamp, each sync creates a new row per rated platform. This is the fastest-growing table. A day-normalized key (or change-only writes) is recommended before opening sign-ups.
- **Leaderboard sorting.** `user_stats` has no index on `earnedPoints` or the per-platform rating columns. Global and per-platform leaderboard queries sort the whole table. This is fine at hundreds of rows and degrades at tens of thousands.
- **Search.** Leaderboard search uses `contains` with `mode: "insensitive"` on `displayName` and `cpfolioId` without a trigram or prefix index, so it scans `users`.
- **`platformRatingsHistory`.** Present in `UserStats` but not written by the current sync path; `RatingHistory` is the authoritative history table. Treat the JSON column as reserved.

### 4.3 Prisma client

`backend/src/db/prisma.ts` creates a `Pool` from `@neondatabase/serverless` and wraps it in `PrismaNeon`, then passes it to `PrismaClient` as a driver adapter. In non-production the client is cached on `globalThis` to survive hot reloads.

---

## 5. API Surface

Base path: `/api`. Responses use a consistent envelope (`success`, `data`, `error`).

### Public

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Service status |
| POST | `/api/webhooks/clerk` | Clerk webhook receiver (Svix-verified) |
| GET | `/api/user/portfolio/:cpfolioId` | Public portfolio payload |
| GET | `/api/user/portfolio/:cpfolioId/rating-history` | All-platform rating history |
| GET | `/api/user/portfolio/:cpfolioId/rating-history/:platform` | Single-platform rating history |
| GET | `/api/user/portfolio/:cpfolioId/activity` | Public activity/heatmap data |
| GET | `/api/leaderboard` | Global leaderboard (paginated, sortable, filterable) |
| GET | `/api/leaderboard/search?q=` | Search coders |
| GET | `/api/leaderboard/platform/:platform` | Per-platform leaderboard |
| GET | `/api/contests/upcoming` | Upcoming contests |

> The leaderboard router is mounted without `clerkAuth`; the contests router is mounted with it, and its handlers also apply `clerkAuth`, so contests are effectively authenticated twice.

### Authenticated (Clerk Bearer token)

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/user/profile` | Current user profile |
| PUT | `/api/user/profile` | Update profile (name, CPFolio ID, bio, avatar, badges, socials) |
| DELETE | `/api/user/account` | Delete account and cascade data |
| GET | `/api/platforms` | List connections |
| POST | `/api/platforms/connect` | Connect a platform handle |
| POST | `/api/platforms/validate` | Validate a handle without saving |
| PUT | `/api/platforms/sync` | Trigger manual sync |
| DELETE | `/api/platforms/:platform` | Disconnect a platform |
| GET | `/api/stats/dashboard` | Dashboard aggregates |
| GET | `/api/stats/heatmap` | Heatmap data |
| GET | `/api/stats/platform/:platform` | Per-platform metrics |
| GET | `/api/stats/rating-history/:platform` | Per-platform rating history |
| GET | `/api/contests/reminders` | Current user's reminders |
| POST | `/api/contests/:id/reminder` | Create a reminder |
| DELETE | `/api/contests/:id/reminder` | Remove a reminder |

### Validation

Every route validates params, query, or body with Zod schemas from `packages/contracts`. Invalid input returns HTTP 400 through `validateBody`, `validateQuery`, or `validateParams`.

---

## 6. Authentication and Identity

### 6.1 Request flow

```
Browser
  │  Clerk session exists (hosted component sets it)
  │  Axios interceptor attaches: Authorization: Bearer <clerk-jwt>
  ▼
Express route (clerkAuth)
  │  1. Read Authorization header; 401 if missing/malformed
  │  2. verifyToken(token, { secretKey }) — 401 if invalid/expired
  │  3. ensureUserInDb(clerkId)
  │       ├─ existing user → return
  │       └─ new user → fetch Clerk profile → prisma.user.create
  │  4. attach user to request
  ▼
Handler
```

`ensureUserInDb` also heals placeholder users whose email ends in `@clerk.user` by re-fetching the Clerk profile. A `P2002` unique-constraint race is resolved by re-reading the winning row.

### 6.2 Webhooks

`POST /api/webhooks/clerk` verifies Svix headers with `CLERK_WEBHOOK_SECRET` and handles:

| Event | Action |
|---|---|
| `user.created` | Upsert local user |
| `user.updated` | Upsert local user |
| `user.deleted` | Delete local user (cascade) |

If the secret is not configured, the endpoint returns 400. Local development relies on lazy provisioning instead of webhooks.

### 6.3 Session and credentials

- CPFolio never stores passwords or password hashes.
- Password reset, MFA, and OAuth configuration are Clerk responsibilities.
- The frontend uses Clerk's `<SignIn>` and `<SignUp>` components with themed `appearance`.

---

## 7. Synchronization Pipeline

### 7.1 Schedule

| Job | Cron | Interval | Function |
|---|---|---|---|
| User sync | `*/30 * * * *` | 30 minutes | `syncAllUsers()` |
| Contest refresh | `0 */2 * * *` | 2 hours | `refreshContests()` |
| Reminder processing | `*/5 * * * *` | 5 minutes | `processReminders()` |

### 7.2 User sync

```
syncAllUsers()
  └─ SELECT DISTINCT userId FROM platform_connections WHERE is_connected
     └─ for each userId (sequential):
          syncUser(userId)
            ├─ load connections + existing stats
            ├─ for each connection (sequential):
            │    ├─ getFetcher(platform)
            │    ├─ rateLimiter.acquire(platform)
            │    ├─ fetcher.fetch(handle, userId)  [retry with backoff]
            │    ├─ update PlatformConnection
            │    └─ collect submissions + rating history
            ├─ createMany(DailySubmission)   [skipDuplicates]
            ├─ createMany(RatingHistory)     [skipDuplicates]
            └─ upsert UserStats (totals, ratings, streaks, earnedPoints)
```

Design properties:

- **Sequential by user and by platform.** This avoids overwhelming external services but makes the cycle duration linear in the number of users.
- **Failure isolation.** A fetcher error is logged and skipped; the rest of the platforms and users continue.
- **Deduplication.** Unique constraints plus `skipDuplicates` prevent duplicate submission and rating rows; a fallback path performs individual upserts if a batch insert fails.
- **Idempotency.** Re-running a sync converges on the same aggregates, except for timestamped rating-history rows (see §4.2).

### 7.3 Per-platform limits and pacing

| Platform | Token bucket | Minimum steady-state pacing | Transport |
|---|---|---|---|
| LeetCode | 60 req / 60 s | 1.0 s | GraphQL |
| Codeforces | 30 req / 60 s | 2.0 s | REST |
| HackerRank | 20 req / 60 s | 3.0 s | HTML scrape |
| CodeChef | 30 req / 60 s | 2.0 s | HTML scrape |
| AtCoder | 30 req / 60 s | 2.0 s | HTML scrape |
| GeeksforGeeks | 20 req / 60 s | 3.0 s | HTML scrape |
| Toph | 20 req / 60 s | 3.0 s | HTML scrape |
| GitHub | 5,000 req / 3,600 s (configured) | ~0.7 s | REST, **unauthenticated** |

Retry policy: up to 3 attempts with exponential backoff (base 1–3 s depending on platform). HTTP 429, 5xx, and timeouts are retryable; 404 and 401/403 are not.

> **GitHub caveat.** The configured bucket assumes an authenticated token, but no `Authorization` header is sent. GitHub's unauthenticated limit is 60 requests/hour per IP, and the fetcher makes three calls per sync. This is the tightest external ceiling in the system.

### 7.4 Contest and reminder jobs

- `refreshContests()` pulls Codeforces, LeetCode, and CodeChef contests and upserts them by (`platform`, `name`).
- `processReminders()` selects unsent reminders whose `reminderTime <= now`, sends one Resend email each, then marks `isSent = true`. With no `RESEND_API_KEY`, it logs instead of sending.

---

## 8. Caching

| Data | Location | TTL |
|---|---|---|
| Global leaderboard | `mainCache` (`TtlCache`) | 60 s |
| Per-platform leaderboard | `platformCache` | 60 s |
| Portfolio payload | `portfolioCache` | 60 s |
| Rating history | `ratingCache` | 60 s |
| Activity | `activityCache` | 60 s |

`TtlCache` is a small in-process `Map` with expiry checks. Consequences:

- Cache is per API instance; multiple instances each hold their own copy.
- Cache is lost on restart.
- Cache keys exclude search queries, so searches are never cached.

---

## 9. Deployment and Configuration

### 9.1 Topology

| Component | Host | Notes |
|---|---|---|
| Frontend | Vercel | Static Vite build; SPA rewrites to `index.html` |
| Backend | Railway / Render / Fly | Must be always-on; one instance runs cron |
| Database | Neon | PostgreSQL 18, pooled connection string |
| Identity | Clerk | Configure allowed origins and redirect URLs |
| Email | Resend | Verify sending domain |

Do **not** deploy the backend to a serverless platform that scales per request: cron would run in every instance and duplicate work.

### 9.2 Environment variables

**Backend**

```
PORT=5000
NODE_ENV=production
DATABASE_URL=postgresql://...        # Neon pooled connection string
CLERK_SECRET_KEY=sk_...
CLERK_WEBHOOK_SECRET=whsec_...
RESEND_API_KEY=re_...
EMAIL_FROM=noreply@yourdomain.com
CORS_ORIGIN=https://your-frontend.example
FRONTEND_URL=https://your-frontend.example
```

**Frontend**

```
VITE_CLERK_PUBLISHABLE_KEY=pk_...
VITE_API_URL=https://your-api.example/api
```

Secrets must never be committed. `backend/.env.example` documents the backend keys.

### 9.3 Build and run

```bash
# From the repository root
npm install          # installs all workspaces

npm run dev          # API (:5000) + web (:4000)
npm run dev:api      # API only
npm run dev:web      # web only
npm run build        # contracts → API → web
npm run typecheck    # contracts build + API + web
npm test             # backend Jest suite
npm run lint
npm run db:generate
npm run db:push
npm run db:studio
```

---

## 10. Capacity and Known Limits

Measured against the current Neon project (Free plan, 0.25–2 CU, 8.9 MB database, 1 user) and the code paths above.

| Limit | Value | Consequence |
|---|---|---|
| GitHub unauthenticated API | 60 requests/hour/IP | 3 calls per sync × 2 syncs/hour ≈ **10 GitHub-connected users** |
| Sequential sync cycle | 30 minutes | ~16 s of pacing per fully-connected user → **~100–130 users per cycle** before cron overlaps |
| Neon Free compute | 100 CU-hours/month | The 5-minute reminder job keeps compute awake; 0.25 CU × 730 h ≈ 182 CU-hours → **exhausted around day 16** if run 24/7 |
| Neon Free storage | 1 GB | `rating_history` at ~540 B/row and 48 syncs/day per rated platform → ~5 MB/user/month with 7 platforms |
| Resend Free | 3,000/month, 100/day | ~50 users with two reminders per day |
| Clerk Hobby | 50,000 MRU | Not a practical bottleneck |
| Leaderboard search | Unindexed `contains` + full rank scan | Degrades at thousands of users |
| Leaderboard read path | Writes `leaderboard_cache` | Read requests cause writes and transaction contention |
| In-memory cache | Per instance | Horizontal scaling multiplies database load |
| Cron in API process | One instance only | Multiple instances duplicate syncs and reminders |

Recommended order of remediation: GitHub token → scheduler/queue separation → rating-history day normalization → stop write-on-read → indexes and API rate limiting → shared cache and read replica.

---

## 11. Design Decisions

| Decision | Choice | Rationale | Trade-off |
|---|---|---|---|
| Identity | Clerk | Removes credential handling, gives OAuth and session management | Vendor dependency; 50k MRU free ceiling |
| Database | PostgreSQL on Neon | Relational integrity for connected data; serverless driver suits intermittent load | Free compute quota; cold starts after scale-to-zero |
| ORM | Prisma | Type-safe queries, migrations, relations | Driver-adapter path adds a layer; raw SQL occasionally needed |
| Language | TypeScript end to end | Shared contracts in `packages/contracts` | Migration cost; `tsc` build step |
| Contracts | Zod | Runtime validation plus inferred types | Duplicate schema definitions if not centralized |
| Scheduler | node-cron in API | Simplest deployment for one instance | Prevents horizontal scaling; jobs compete with request traffic |
| Cache | In-process TTL | No extra infrastructure | Not shared; lost on restart |
| Sync concurrency | Sequential | Respects third-party limits and avoids bursty scraping | Cycle time grows linearly with users |
| PDF export | Client-side jsPDF + html2canvas | No server rendering cost | Fidelity varies by browser; large portfolios are slower |
| Theme | CSS variables, dark default | One stylesheet for both themes | Requires discipline in component classes |

---

## 12. Change Log

| Date | Change |
|---|---|
| 2026-11-27 | Initial architecture document. Extracted stack, schema, API, auth, sync, caching, deployment, and capacity details from SRS v2.0 and reconciled them with the TypeScript/Prisma/Clerk implementation. |
| 2026-11-28 | Restructured into an npm-workspace monorepo. Backend split into `app.ts`/`server.ts` with `config`, `db`, `jobs`, `lib`, `integrations`, and domain `modules`. Frontend moved to feature-first folders with an `@` alias. `packages/shared-types` renamed to `packages/contracts`; React Query removed. |
