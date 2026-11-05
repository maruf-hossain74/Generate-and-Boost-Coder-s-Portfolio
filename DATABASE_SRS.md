# CPFolio — Database Specification (SRS Style)

**Document type:** Database Requirements Specification
**Applies to:** `backend/prisma/schema.prisma` (single source of truth)
**Status:** Reflects the implemented schema as of the current release

---

## 1. Introduction

### 1.1 Purpose
This document specifies the persistent data layer of the CPFolio platform: entities, attributes, constraints, relationships, integrity rules, indexing, and the data lifecycle. It is the reference for backend developers, reviewers, and integrators.

### 1.2 Scope
The database stores everything the application persists: user accounts and profiles, coding-platform connections and statistics, daily submission activity, contest catalogs and reminders, leaderboard rankings, and per-platform rating history. It does **not** store authentication secrets (managed by Clerk) or session data.

### 1.3 Definitions
| Term | Meaning |
|---|---|
| Clerk ID | Unique identifier of the authenticated user in Clerk (`user_…`) |
| CPFolio ID | Public portfolio handle used in URLs (`/portfolio/:cpfolioId`) |
| Platform | One of: `leetcode`, `codeforces`, `codechef`, `hackerrank`, `atcoder`, `geeksforgeeks` |
| Sync | Periodic fetch of a user's platform statistics and their persistence |

---

## 2. DBMS & Connectivity

| Aspect | Specification |
|---|---|
| DBMS | PostgreSQL (serverless, **Neon**) |
| Schema | `public` |
| Access layer | **Prisma ORM** (`prisma-client-js`) with `driverAdapters` preview |
| Driver | `@prisma/adapter-neon` + `@neondatabase/serverless` WebSocket pool (`wss://…/v2`) — chosen because direct TCP (5432) is blocked in the target environment; TLS goes over 443 |
| Connection string | `DATABASE_URL` environment variable (never committed) |
| Client generation | `prisma generate` |
| Migration strategy | DDL generated via `prisma migrate diff` and applied by `backend/scripts/apply-ddl.ts` (raw SQL execution). `prisma db push` is not used. |
| ID generation | Application-side `cuid()` for all primary keys (string IDs, no sequences exposed to the app) |

### 2.1 Requirements
- **R-DB-1:** All database access shall go through the shared Prisma client in `backend/prisma/client.ts` (singleton per process).
- **R-DB-2:** The connection pool shall survive serverless sleep/wake cycles (WebSocket pool with reconnect).
- **R-DB-3:** Schema changes must be expressed in `schema.prisma` first; DDL must be regenerated and applied through the migration script — never by hand-edited SQL on production.

---

## 3. Entity Relationship Overview

```mermaid
erDiagram
    User ||--o| UserStats : "1:1 aggregated stats"
    User ||--o{ PlatformConnection : "1:N per platform"
    User ||--o{ DailySubmission : "1:N per day/platform"
    User ||--o{ ContestReminder : "1:N subscribed reminders"
    User ||--o| LeaderboardCache : "1:1 cached ranking"
    User ||--o{ RatingHistory : "1:N per platform/date"
    Contest ||--o{ ContestReminder : "1:N referenced by"

    User {
        string id PK
        string clerkId UK
        string email UK
        string cpfolioId UK
    }
    PlatformConnection {
        string id PK
        string userId FK
        string platform
        string handle
        unique userId_platform
    }
    UserStats {
        string id PK
        string userId FK "unique"
    }
    DailySubmission {
        string id PK
        string userId FK
        datetime date
        unique userId_date_platform
    }
    Contest {
        string id PK
        string platform
        datetime startTime
    }
    ContestReminder {
        string id PK
        string userId FK
        string contestId FK
        unique userId_contestId
    }
    LeaderboardCache {
        string id PK
        string userId FK "unique"
        float totalScore
        int rank
    }
    RatingHistory {
        string id PK
        string userId FK
        string platform
        datetime date
        unique userId_platform_date
    }
```

**Cascade rule:** every child of `User` and `Contest` uses `onDelete: Cascade` — deleting a user or contest removes all dependent rows (executed explicitly in a transaction by the application for user deletion).

---

## 4. Data Dictionary

### 4.1 `users` — User accounts
> Source of truth for profiles. Rows are **lazily created** on the user's first authenticated API call (verified Clerk JWT → profile fetched from Clerk API) and are additionally kept in sync through Clerk webhooks (`user.created`, `user.updated`, `user.deleted`) when a public webhook endpoint is available.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT | PK, `cuid()` | Internal user ID |
| `clerk_id` | TEXT | **UNIQUE** | Clerk user ID; identity anchor |
| `email` | TEXT | **UNIQUE** | Primary email |
| `cpfolio_id` | TEXT | UNIQUE, nullable | Public portfolio handle (user-editable) |
| `display_name` | TEXT | default `""` | Display name |
| `avatar` | TEXT | default `""` | Avatar image URL |
| `bio` | TEXT | default `""` | Profile biography |
| `badges` | TEXT[] | default `{}` | Earned badge identifiers |
| `role` | TEXT | default `"user"` | Application role (`user` …) |
| `provider` | TEXT | default `"clerk"` | Identity provider |
| `provider_id` | TEXT | default `""` | Legacy provider ID |
| `created_at` / `updated_at` | TIMESTAMPTZ | `now()` / auto | Audit timestamps |

**Requirements**
- **R-USR-1:** A row must exist for any authenticated caller before any other user-owned data can be written (enforced by `clerkAuth` middleware).
- **R-USR-2:** `clerk_id` and `email` shall never collide; creation races resolve by unique-violation → re-read (P2002 handling).
- **R-USR-3:** Account deletion shall remove the user **and** all dependent rows in one transaction.

### 4.2 `platform_connections` — Linked coding platforms
One row per (user, platform): the handle, link, connection state, and the latest synced aggregates.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT | PK | Row ID |
| `user_id` | TEXT | FK → `users.id`, CASCADE | Owner |
| `platform` | TEXT | part of **UNIQUE(user_id, platform)** | Platform key |
| `handle` | TEXT | | Username on that platform |
| `profile_url` | TEXT | nullable | Public profile link |
| `is_connected` | BOOLEAN | default `false` | Whether linking completed |
| `total_solved` | INT | default 0 | Solved problem count |
| `rating`, `max_rating` | INT | default 0 | Latest / peak rating |
| `day_streak`, `best_streak` | INT | default 0 | Streaks |
| `topics` | TEXT[] | default `{}` | Topic tags (aggregated client-side for mastery charts) |
| `last_synced_at` | TIMESTAMPTZ | nullable | Last successful sync |
| `created_at` / `updated_at` | TIMESTAMPTZ | auto | Audit |

**Requirements**
- **R-PC-1:** At most one connection row per user per platform.
- **R-PC-2:** Statistics columns are written only by the sync service (`syncService`, cron every 30 minutes) or explicit user sync actions.

### 4.3 `user_stats` — Aggregated statistics (1:1 with user)
Denormalized roll-up powering the dashboard, ratings heatmap, streaks, points, and global rank.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT | PK | Row ID |
| `user_id` | TEXT | **UNIQUE**, FK CASCADE | Owner |
| `total_solved` | INT | default 0 | Total problems solved |
| `max_*_rating` / `current_*_rating` | INT | default 0 | Peak/current rating per platform (`cf`, `lc`, `cc`, `hr`, `at`, `gfg`) |
| `day_streak` / `best_streak` | INT | default 0 | Submission streaks |
| `earned_points` | FLOAT | default 0 | Gamification score |
| `global_rank` | INT | default 0 | Cached overall rank |
| `platforms_connected` | INT | default 0 | Count of connected platforms |
| `platform_ratings` | JSON | default `{}` | Current ratings map |
| `platform_ratings_history` | JSON | default `{}` | Compact ratings history |
| `last_updated` | TIMESTAMPTZ | `now()` | Last roll-up time |

**Requirements**
- **R-STATS-1:** Exactly zero or one stats row per user (unique FK).
- **R-STATS-2:** Rating fields are the single source for the dashboard's per-platform rating widgets; portfolio rank may be computed live against `earned_points`/`total_solved` when a higher precision rank is required.

### 4.4 `daily_submissions` — Per-day activity
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT | PK | Row ID |
| `user_id` | TEXT | FK CASCADE | Owner |
| `date` | TIMESTAMPTZ | part of **UNIQUE(user_id, date, platform)** | Calendar day |
| `count` | INT | default 0 | Submissions that day |
| `platform` | TEXT | part of UNIQUE | Platform key |

Index: `(user_id, date)` — powers activity/heatmap queries.
**Requirement:** **R-DS-1:** One row per user/day/platform (idempotent upserts during sync).

### 4.5 `contests` — Contest catalog
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT | PK | Row ID |
| `platform` | TEXT | | Hosting platform |
| `name` | TEXT | | Contest title |
| `description` | TEXT | nullable | Details |
| `url` | TEXT | | Registration/info link |
| `start_time` | TIMESTAMPTZ | part of **INDEX(start_time, platform)** | Start moment |
| `duration` | INT | | Duration (minutes) |
| `is_active` | BOOLEAN | default `true` | Visibility flag |
| `created_at` | TIMESTAMPTZ | `now()` | Ingestion time |

**Requirement:** **R-CT-1:** The catalog is refreshed automatically (cron, every 2 hours) by `contestService`; rows are keyed logically by platform + start time during refresh.

### 4.6 `contest_reminders` — User reminders
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT | PK | Row ID |
| `user_id` | TEXT | FK CASCADE | Subscriber |
| `contest_id` | TEXT | FK → `contests.id` CASCADE | Target contest |
| `reminder_time` | TIMESTAMPTZ | | When to notify |
| `is_sent` | BOOLEAN | default `false` | Dispatch flag |
| `created_at` | TIMESTAMPTZ | `now()` | Created |

Constraints: **UNIQUE(user_id, contest_id)** — one reminder per user per contest.
**Requirements:** **R-CR-1:** The reminder worker (`reminderService`, polled by cron every 5 minutes) shall dispatch only rows with `is_sent = false AND reminder_time <= now()` and mark them sent atomically. **R-CR-2:** Deleting a user or contest cascades reminders.

### 4.7 `leaderboard_cache` — Cached rankings (1:1 with user)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT | PK | Row ID |
| `user_id` | TEXT | **UNIQUE**, FK CASCADE | Owner |
| `total_score` | FLOAT | default 0 | Leaderboard score |
| `total_solved` | INT | default 0 | Solved count (tie-break) |
| `cf_rating` | INT | default 0 | Codeforces rating snapshot |
| `streak` | INT | default 0 | Streak snapshot |
| `rank` | INT | default 0 | Cached rank |
| `last_updated` | TIMESTAMPTZ | `now()` | Snapshot time |

**Requirement:** **R-LB-1:** The cache exists to serve the leaderboard page without re-aggregating; it is rebuilt by the sync pipeline, not edited directly.

### 4.8 `rating_history` — Time series per platform
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT | PK | Row ID |
| `user_id` | TEXT | FK CASCADE | Owner |
| `platform` | TEXT | part of **UNIQUE(user_id, platform, date)** | Platform key |
| `date` | TIMESTAMPTZ | part of UNIQUE (+ index) | Observation date |
| `rating` | INT | | Rating at that date |

Index: `(user_id, platform, date)`; ordering by `date asc` feeds rating-history charts.
**Requirement:** **R-RH-1:** Idempotent per (user, platform, date); backfill must not duplicate points.

---

## 5. Integrity & Constraints Summary

| Rule | Mechanism |
|---|---|
| Identity uniqueness | UNIQUE on `users.clerk_id`, `users.email`, optional UNIQUE `cpfolio_id` |
| One-to-one aggregates | UNIQUE FK (`user_stats.user_id`, `leaderboard_cache.user_id`) |
| One connection per platform per user | `UNIQUE(user_id, platform)` |
| Idempotent activity/history writes | Composite UNIQUE keys + upsert |
| Orphan prevention | `onDelete: Cascade` on every FK to `users`/`contests`; app-level transactional cleanup on account deletion |
| Referential reads | All FKs are real database foreign keys (Prisma relations), not loose strings |

## 6. Indexing

| Table | Index | Serves |
|---|---|---|
| `daily_submissions` | `(user_id, date)` | Heatmap / activity range queries |
| `contests` | `(start_time, platform)` | Upcoming-contest listings |
| `rating_history` | `(user_id, platform, date)` | Rating charts |
| (implicit) | All UNIQUE constraints | Lookup by identity/keys |

## 7. Data Lifecycle

1. **Creation** — First authenticated request → `clerkAuth` verifies the Clerk JWT, fetches the Clerk profile, and inserts the `users` row (race-safe via unique-violation retry). Optional webhook upsert supplements this when reachable.
2. **Enrichment** — User links platforms (`platform_connections`); cron **every 30 min** (`syncService`) refreshes connections, `user_stats`, `daily_submissions`, `rating_history`, and `leaderboard_cache`.
3. **Contests** — cron **every 2 h** refreshes `contests`; reminder worker polls `contest_reminders` and marks `is_sent`.
4. **Update** — Profile edits (`PUT /api/user/profile`) with uniqueness checks on `cpfolio_id`.
5. **Deletion** — Account deletion or Clerk `user.deleted` webhook → one transaction removing all user-owned rows, then the `users` row.

## 8. Security & Operational Requirements

- **R-SEC-1:** Connection credentials live only in `DATABASE_URL` (`.env`), never in source control or client bundles.
- **R-SEC-2:** The database is reachable exclusively by the backend; the frontend never talks to it directly (all reads/writes go through authenticated REST endpoints).
- **R-SEC-3:** Queries are built exclusively through Prisma (parameterized) — no string-concatenated SQL in application code.
- **R-SEC-4:** Emails/identifiers are unique but no authentication material (passwords, tokens, MFA seeds) is stored — authentication is delegated to Clerk.
- **R-OPS-1:** Development requires TLS-capable connectivity (port 443 WebSocket); port-5432-only environments will fail to connect.
- **R-OPS-2:** Destructive schema changes must consider the cascade rules in §3 to avoid unintended data loss.

---

## Appendix A — Table ↔ Model Map

| Prisma model | Physical table | Cardinality vs `users` |
|---|---|---|
| `User` | `users` | — |
| `PlatformConnection` | `platform_connections` | 1:N |
| `UserStats` | `user_stats` | 1:1 |
| `DailySubmission` | `daily_submissions` | 1:N |
| `Contest` | `contests` | (global) |
| `ContestReminder` | `contest_reminders` | 1:N (also N:1 → `contests`) |
| `LeaderboardCache` | `leaderboard_cache` | 1:1 |
| `RatingHistory` | `rating_history` | 1:N |
