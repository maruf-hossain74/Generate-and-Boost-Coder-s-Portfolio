# Software Requirements Specification (SRS)

## Generate and Boost Coder's Portfolio (CPFolio)

**Version:** 3.0
**Prepared by:** MD. MARUF HOSSAIN
**Roll No:** 22102010
**Programme:** B.Sc. (Engg.)
**Session:** 2021–22
**Supervised by:** Dr. A.H.M. KAMAL, Professor
**Date:** 27 November 2026

**Document status:** Living requirements baseline. Supersedes v2.0 (July 2026), archived at [`docs/srs-v2.0.md`](./srs-v2.0.md).

**Related documents**

| Document | Responsibility |
|---|---|
| [`docs/architecture.md`](./architecture.md) | How the system is built: stack, Prisma data model, API surface, sync pipeline, deployment |
| [`docs/status.md`](./status.md) | Current implementation status by phase |
| [`docs/log.md`](./log.md) | Chronological change log |
| [`docs/tasks.md`](./tasks.md) | Phase plan and task breakdown |

> **Reading rule.** This document states **what the system must do**, not how it currently does it. Implementation choices are recorded in `architecture.md`; progress is recorded in `status.md`. Section 3.3 is the only place where the two are intentionally bridged.

---

## Revision Summary (v2.0 → v3.0)

| Area | v2.0 (July 2026) | v3.0 (November 2026) |
|---|---|---|
| **Stack** | MERN — MongoDB, Express, React, Node.js, JavaScript | React 18 + TypeScript + Vite; Express 5 + TypeScript; Prisma ORM; PostgreSQL 18 on Neon |
| **Identity** | Custom JWT + bcrypt + Passport.js OAuth; in-app password reset | Clerk-managed identity (hosted sign-in/sign-up, OAuth, sessions, password reset); Clerk JWT verified by the API; signed webhooks |
| **Email** | Nodemailer / Gmail credentials | Resend transactional email |
| **Platforms** | 7 (LeetCode, Codeforces, HackerRank, CodeChef, AtCoder, GeeksforGeeks, GitHub) | 8 — **Toph added** |
| **Data model** | Mongoose collections | Prisma models with explicit relations, unique constraints, and indexes (see `architecture.md`) |
| **Ranking** | CF-rating-centric score | Earned-points score `0.5 × avg(rating) + 0.25 × totalSolved + 0.25 × maxStreak`, used for dashboard rank and leaderboard |
| **Public portfolio** | Page only | Page plus unauthenticated REST endpoints for portfolio, rating history, and activity |
| **Caching** | Not specified | 60-second in-process TTL cache for portfolio and leaderboard reads |
| **Deployment target** | Vercel/Netlify + Render/AWS | Vercel (static frontend) + Railway/Render (long-running API + cron) + Neon (managed Postgres) |
| **Document split** | Requirements, design, schema, and API mixed in one file | Requirements and constraints here; design moved to `architecture.md` |
| **Theme** | Dark only | Dark default with light mode toggle |

Changes to requirements themselves (not just implementation): Toph support (FR-02), Clerk-delegated credential management (FR-01), public portfolio API (FR-05), earned-points ranking (FR-04, FR-06), and the deployment/cron constraint (NFR-15).

---

## Table of Contents

1. [Introduction](#1-introduction)
   - 1.1 Purpose
   - 1.2 Scope
   - 1.3 Definitions
   - 1.4 References
2. [Overall Description](#2-overall-description)
   - 2.1 Product Perspective
   - 2.2 Product Functions
   - 2.3 User Characteristics
   - 2.4 Operating Environment
   - 2.5 Design & Implementation Constraints
   - 2.6 Assumptions & Dependencies
3. [Specific Requirements](#3-specific-requirements)
   - 3.1 Functional Requirements
   - 3.2 Non-Functional Requirements
   - 3.3 Requirement Traceability
4. [UI/UX Design](#4-uiux-design)
   - 4.1 Color Palette
   - 4.2 Typography
   - 4.3 Iconography
   - 4.4 Page-by-Page UI Specification
   - 4.5 Navigation Shell
5. [System Architecture](#5-system-architecture)
6. [Appendix](#6-appendix)

---

## 1. Introduction

### 1.1 Purpose

This Software Requirements Specification (SRS) defines the functional and non-functional requirements for **"Generate and Boost Coder's Portfolio"** (branded **CPFolio**), a full-stack web application that aggregates competitive-programming and developer performance data from multiple platforms into a single portfolio, dashboard, and leaderboard.

Competitive programmers build achievements across LeetCode, Codeforces, CodeChef, AtCoder, HackerRank, GeeksforGeeks, Toph, and GitHub. Recruiters must visit each platform separately, and many programmers lack the time to build and maintain a professional portfolio. CPFolio solves this by providing a centralized, recruiter-friendly profile that updates automatically.

The intended audience is the development team, the project supervisor (Dr. A.H.M. KAMAL), and academic evaluators.

### 1.2 Scope

**In scope.** CPFolio shall allow competitive programmers and developers to:

- Create an account and sign in through Clerk (email/password and social providers as configured).
- Connect and disconnect profiles on **eight platforms**: LeetCode, Codeforces, HackerRank, CodeChef, AtCoder, GeeksforGeeks, GitHub, and Toph.
- Automatically synchronize problems solved, ratings, maximum ratings, ranks, streaks, difficulty splits, topic mastery, daily activity, and rating history.
- View consolidated metrics on a dashboard with an activity heatmap and per-platform progress.
- Generate a public portfolio at a shareable URL, viewable without authentication.
- Explore a global and per-platform leaderboard with search, pagination, podium, and rank-change tracking.
- Browse upcoming contests, set email reminders, and see countdowns.
- Inspect per-platform analytics, including activity heatmaps, contest ratings, and topic distribution.
- Manage profile details, badges, connected platforms, and account deletion.
- Export the portfolio as a PDF and copy its public link.

**Out of scope (v3.0).**

- Real-time collaboration or multiplayer features.
- A native mobile application.
- An administrative console (the `role` field exists, but no admin UI is specified).
- Payment processing; the Pricing page is informational only.
- Guaranteed real-time data (synchronization is periodic, not streaming).

### 1.3 Definitions

| Term | Definition |
|---|---|
| **Platform** | A third-party coding/judging service (e.g., LeetCode, Codeforces, Toph) |
| **Portfolio** | The public profile page showcasing a user's aggregated coding statistics |
| **Rating** | An Elo-style or points-based skill metric published by a platform |
| **Streak** | Consecutive days on which a user solved at least one problem |
| **Heatmap** | A calendar-style visualization of daily submission activity |
| **Leaderboard** | A ranked list comparing users by aggregated score or platform rating |
| **Podium** | The top three leaderboard users displayed prominently |
| **Earned Points** | CPFolio's composite score: `0.5 × average(platform ratings) + 0.25 × totalSolved + 0.25 × maxStreak` |
| **CP** | Competitive programming |
| **SPA** | Single-page application |
| **JWT** | JSON Web Token; here, the Clerk session token sent as a Bearer credential |
| **ORM** | Object-relational mapper; the project uses Prisma |
| **TTL** | Time to live; the lifetime of a cached value |
| **CU** | Neon Compute Unit; a billing and sizing unit (approximately 4 GB RAM plus CPU) |
| **MRU** | Monthly Retained User; Clerk's billing unit |

### 1.4 References

- Project Proposal: "Generate and Boost Coder's Portfolio" — MD. Maruf Hossain, Roll 22102010, Session 2021–22.
- SRS v2.0 archive: [`docs/srs-v2.0.md`](./srs-v2.0.md).
- Design document: [`docs/architecture.md`](./architecture.md).
- React — https://react.dev
- Vite — https://vite.dev
- TypeScript — https://www.typescriptlang.org
- Tailwind CSS — https://tailwindcss.com
- Lucide Icons — https://lucide.dev
- Recharts — https://recharts.org
- Clerk — https://clerk.com/docs
- Prisma — https://www.prisma.io/docs
- Neon (PostgreSQL) — https://neon.com/docs
- Express — https://expressjs.com
- Resend — https://resend.com/docs

---

## 2. Overall Description

### 2.1 Product Perspective

CPFolio is a new, self-contained client–server web application. It does not replace any platform; it **aggregates** data from them. The system:

- Pulls public statistics from platform APIs or public profile pages.
- Normalizes heterogeneous data into one schema.
- Stores profiles, connections, aggregated statistics, activity history, contests, and reminders.
- Serves a React SPA for authenticated users and public visitors.

The application is deployed as three managed components: a static frontend, a long-running API process that also runs scheduled jobs, and a managed PostgreSQL database.

### 2.2 Product Functions

1. **Identity and access** — Clerk-managed sign-up, sign-in, OAuth, session handling, and password reset; API authorization via Clerk session tokens.
2. **Platform integration** — connect, validate, list, and disconnect accounts on eight platforms.
3. **Data aggregation and synchronization** — periodic and on-demand collection of solved counts, ratings, ranks, streaks, difficulty splits, topics, submissions, and rating history.
4. **Portfolio generation** — a public, shareable portfolio with profile, badges, global statistics, per-platform blocks, rating charts, and topic mastery.
5. **Analytics and visualization** — activity heatmaps, rating-trend charts, and topic-distribution charts.
6. **Leaderboard** — global and per-platform ranking with podium, pagination, search, and rank-change tracking.
7. **Contest calendar and reminders** — upcoming contests from Codeforces, LeetCode, and CodeChef, with countdowns and email reminders.
8. **Platform-specific dashboards** — per-platform metrics, heatmap, ratings, and topic distribution.
9. **Profile and account settings** — display name, CPFolio ID, bio, avatar, badges, social links, platform management, and account deletion.
10. **Sharing and export** — copyable public portfolio link and client-side PDF export.

### 2.3 User Characteristics

| User type | Description |
|---|---|
| **Competitive programmer** | Primary user. Practices on multiple platforms and wants one dashboard to track progress and showcase work. |
| **Recruiter / employer** | Secondary user. Opens a shared portfolio link without creating an account. |
| **Academic evaluator** | Supervisor and examiners reviewing the system against this SRS. |
| **Administrator (reserved)** | The data model carries a `role` field; no administrative interface is in scope for v3.0. |

### 2.4 Operating Environment

| Layer | Environment |
|---|---|
| **Client** | Modern browsers: Chrome 90+, Firefox 88+, Safari 14+, Edge 90+; responsive from 320 px to 1280 px and above |
| **Frontend** | React 18 SPA built with Vite 5 and TypeScript; Tailwind CSS v4; React Router 6; Recharts; Lucide React |
| **Backend** | Node.js with Express 5 and TypeScript; Prisma ORM; Zod request validation |
| **Database** | PostgreSQL 18, hosted on Neon, accessed through the Neon serverless driver and Prisma driver adapter |
| **Identity provider** | Clerk (hosted components, session tokens, webhooks) |
| **Email provider** | Resend |
| **Deployment** | Static frontend on Vercel; API and scheduled jobs on a long-running host such as Railway or Render; database on Neon |
| **Scheduling** | In-process `node-cron` jobs inside the API host |

### 2.5 Design & Implementation Constraints

- The frontend shall be a **single-page application** using React Router.
- The frontend shall use **TypeScript**; the backend shall use **TypeScript** and Prisma.
- Identity shall be delegated to **Clerk**. CPFolio shall not store passwords or implement its own credential flows.
- The API shall be stateless with respect to sessions; every protected request shall carry a Clerk-issued Bearer token.
- The database shall be **PostgreSQL** accessed through Prisma. Direct SQL is permitted only for migrations or diagnostics.
- The UI shall default to the **dark theme** defined in Section 4.1 and shall offer a light theme.
- The UI shall be **responsive** across mobile, tablet, and desktop.
- The system shall respect third-party **rate limits** with per-platform throttling and retry with backoff.
- Scheduled jobs shall run in exactly **one** API instance. Horizontal scaling of the API requires moving cron jobs to a dedicated worker.
- The system shall operate within the configured provider quotas. On the Neon Free plan these are 100 CU-hours and 1 GB of storage per project; exceeding them suspends compute or blocks writes.
- The project is academic and shall be completed within the semester timeline.

### 2.6 Assumptions & Dependencies

- Supported platforms expose public APIs or scrape-able public profile pages.
- Users have accounts on at least one supported platform and provide valid handles.
- The system requires an internet connection to synchronize live data.
- Clerk, Neon, and Resend remain available and within quota.
- Public platform pages keep a stable enough structure for scraping; breakage is handled as a recoverable sync error.
- No real-time collaboration or push-notification infrastructure is required.
- Recruiters access portfolios through shared links without authentication.

---

## 3. Specific Requirements

### 3.1 Functional Requirements

#### FR-01: Identity and Authentication

| ID | Requirement |
|---|---|
| FR-01.1 | The system shall delegate sign-up, sign-in, password reset, and credential storage to Clerk. |
| FR-01.2 | The system shall support email/password sign-in when enabled in the Clerk instance. |
| FR-01.3 | The system shall support Google OAuth sign-in when enabled in the Clerk instance. |
| FR-01.4 | The system shall support GitHub OAuth sign-in when enabled in the Clerk instance. |
| FR-01.5 | The system shall maintain session state through Clerk and shall not issue its own session cookies. |
| FR-01.6 | The system shall verify the Clerk session token on every protected API request and shall reject missing, invalid, or expired tokens with HTTP 401. |
| FR-01.7 | The system shall create a local user record on the first authenticated request if none exists (lazy provisioning). |
| FR-01.8 | The system shall process signed Clerk `user.created`, `user.updated`, and `user.deleted` webhooks when a webhook secret is configured. |
| FR-01.9 | The frontend shall redirect unauthenticated users away from protected routes to the sign-in page. |
| FR-01.10 | The frontend shall redirect authenticated users away from sign-in and sign-up pages to the dashboard. |
| FR-01.11 | The sign-in and sign-up screens shall display the CPFolio theme and a security indicator. |

#### FR-02: Platform Connection

| ID | Requirement |
|---|---|
| FR-02.1 | The system shall support connecting a LeetCode profile by username. |
| FR-02.2 | The system shall support connecting a Codeforces handle. |
| FR-02.3 | The system shall support connecting a HackerRank profile. |
| FR-02.4 | The system shall support connecting a CodeChef handle. |
| FR-02.5 | The system shall support connecting an AtCoder handle. |
| FR-02.6 | The system shall support connecting a GeeksforGeeks profile. |
| FR-02.7 | The system shall support connecting a GitHub username. |
| FR-02.8 | The system shall support connecting a Toph handle. |
| FR-02.9 | The system shall validate that a handle exists on the platform before saving the connection. |
| FR-02.10 | The system shall allow at most one connection per platform per user. |
| FR-02.11 | The system shall allow a user to disconnect any platform at any time. |
| FR-02.12 | The system shall list all connections with their platform, handle, connection state, and last synchronization time. |
| FR-02.13 | The connection UI shall let the user filter platforms by name. |

#### FR-03: Data Aggregation and Synchronization

| ID | Requirement |
|---|---|
| FR-03.1 | The system shall fetch the total problems solved from each connected platform where the platform exposes it. |
| FR-03.2 | The system shall fetch the current and maximum rating from each rated platform. |
| FR-03.3 | The system shall fetch the global or platform rank where available. |
| FR-03.4 | The system shall fetch current and best streaks, or derive them from submission history. |
| FR-03.5 | The system shall fetch daily submission activity for heatmaps. |
| FR-03.6 | The system shall fetch difficulty distribution (easy/medium/hard) and topic distribution where available. |
| FR-03.7 | The system shall fetch or derive rating history over time. |
| FR-03.8 | The system shall compute a combined total of problems solved across all connected platforms. |
| FR-03.9 | The system shall compute earned points as `0.5 × average(non-zero platform ratings) + 0.25 × totalSolved + 0.25 × maxStreak`. |
| FR-03.10 | The system shall synchronize all users with at least one connected platform every 30 minutes. |
| FR-03.11 | The system shall allow an authenticated user to trigger a manual synchronization of their own connections. |
| FR-03.12 | The system shall apply per-platform request throttling and retry failed requests with exponential backoff, up to a configured maximum. |
| FR-03.13 | The system shall isolate failures so that one platform's error does not abort synchronization of other platforms or users. |
| FR-03.14 | The system shall record the last successful synchronization time per connection. |
| FR-03.15 | The system shall deduplicate daily submissions and rating-history entries using unique constraints. |
| FR-03.16 | The system shall cache read responses for portfolio and leaderboard data for a bounded interval (currently 60 seconds). |

#### FR-04: Dashboard (Authenticated Home)

| ID | Requirement |
|---|---|
| FR-04.1 | The dashboard shall be available only to authenticated users. |
| FR-04.2 | The dashboard shall display four metric cards: Total Solved, Earned Points, Current Streak (with best streak), and Global Rank. |
| FR-04.3 | The dashboard shall display an activity heatmap derived from daily submission data. |
| FR-04.4 | The dashboard shall display a platform overview with progress indicators per connected platform. |
| FR-04.5 | The dashboard shall display a personalized greeting. |
| FR-04.6 | The dashboard shall provide a "Share Portfolio" action that copies the user's public portfolio URL to the clipboard. |
| FR-04.7 | The navigation shell shall show a dynamic Contests badge reflecting upcoming contests. |
| FR-04.8 | The dashboard shall handle the empty state in which the user has no connected platforms. |

#### FR-05: Public Portfolio

| ID | Requirement |
|---|---|
| FR-05.1 | The system shall expose a public portfolio at `/portfolio/:cpfolioId` without requiring authentication. |
| FR-05.2 | The system shall expose unauthenticated API endpoints for portfolio data, per-platform rating history, and activity history. |
| FR-05.3 | The portfolio shall display a profile hero with avatar, display name, handle, bio, and badge tags. |
| FR-05.4 | The portfolio shall display global statistics: total solved, maximum streak, current streak, global rank, and platforms connected. |
| FR-05.5 | The portfolio shall display one block per connected platform with problems solved, maximum and current rating, current and maximum streak, and a rating-history chart. |
| FR-05.6 | The portfolio shall display topic mastery as labelled progress bars. |
| FR-05.7 | The portfolio shall display achievements and badges. |
| FR-05.8 | The portfolio shall return a not-found response for an unknown CPFolio ID. |
| FR-05.9 | The portfolio shall be reachable from a shared link and shall not leak private account data such as email. |

#### FR-06: Leaderboard

| ID | Requirement |
|---|---|
| FR-06.1 | The leaderboard shall display a podium for the top three users, with the first rank visually elevated. |
| FR-06.2 | The leaderboard shall display a paginated table with rank, coder, score, solved count, rating, streak, and rank change. |
| FR-06.3 | The system shall allow searching coders by display name or CPFolio ID. |
| FR-06.4 | The system shall provide a global view and per-platform views. |
| FR-06.5 | When a platform view is selected, the system shall sort by that platform's rating in descending order and exclude users without a rating on that platform. |
| FR-06.6 | The global view shall sort by earned points, then by total solved. |
| FR-06.7 | The leaderboard shall highlight the current user's row when the user is authenticated. |
| FR-06.8 | Rank change shall be color-coded: improvement, decline, and no change. |
| FR-06.9 | The system shall persist the last observed rank per user to compute rank change. |
| FR-06.10 | The leaderboard shall state the data refresh behaviour and shall not claim a refresh rate faster than the synchronization interval. |

#### FR-07: Contests and Reminders

| ID | Requirement |
|---|---|
| FR-07.1 | The system shall list upcoming contests from Codeforces, LeetCode, and CodeChef. |
| FR-07.2 | The contests page shall provide filters for all contests and for each supported contest platform. |
| FR-07.3 | Each contest card shall display the platform, name, description, start time, duration, and a live countdown. |
| FR-07.4 | The system shall allow an authenticated user to set one reminder per contest; the reminder time shall be one hour before the contest start. |
| FR-07.5 | The system shall allow the user to remove a reminder. |
| FR-07.6 | The system shall process due reminders at a bounded interval (currently every 5 minutes) and send one email per reminder through Resend. |
| FR-07.7 | The system shall mark a reminder as sent after successful processing and shall not resend it. |
| FR-07.8 | The system shall refresh the contest catalogue periodically (currently every 2 hours). |
| FR-07.9 | The contests page shall display an informational bar and a link to reminder settings when reminders are enabled. |

#### FR-08: Platform-Specific Dashboard

| ID | Requirement |
|---|---|
| FR-08.1 | The platforms page shall let the user switch between connected platforms. |
| FR-08.2 | The page shall display total questions solved and total active days for the selected platform. |
| FR-08.3 | The page shall display an activity heatmap for the selected platform. |
| FR-08.4 | The page shall display current and maximum contest rating for the selected platform. |
| FR-08.5 | The page shall display topic-wise distribution as horizontal bars. |
| FR-08.6 | The page shall handle a platform with no data without rendering broken charts. |

#### FR-09: Settings

| ID | Requirement |
|---|---|
| FR-09.1 | The settings page shall provide tabs: Basic Info, Profile Details, Platforms, and Account. |
| FR-09.2 | The user shall be able to edit display name, CPFolio ID, bio, avatar URL, badges, and social links. |
| FR-09.3 | The system shall persist badge selections and display them on the portfolio. |
| FR-09.4 | The Account tab shall display the CPFolio ID and the email address associated with the Clerk account. |
| FR-09.5 | Password and credential management shall be delegated to Clerk; the application shall link to Clerk's account management rather than collecting passwords. |
| FR-09.6 | The user shall be able to delete the account, which shall cascade to connections, statistics, submissions, rating history, reminders, and leaderboard cache. |
| FR-09.7 | The Platforms tab shall allow connecting and disconnecting platforms. |
| FR-09.8 | The system shall validate profile updates and return field-level errors. |

#### FR-10: Landing and Informational Pages

| ID | Requirement |
|---|---|
| FR-10.1 | The landing page shall provide a fixed navigation bar with logo, links to Features, Leaderboard, Pricing, and Blog, and sign-in/get-started actions. |
| FR-10.2 | The landing page shall include a hero section with headline, supporting text, and calls to action. |
| FR-10.3 | The landing page shall include a demo portfolio preview with representative metrics. |
| FR-10.4 | The landing page shall describe the main features and list the integrated platforms. |
| FR-10.5 | The landing page shall include social-proof and bottom call-to-action sections. |
| FR-10.6 | The footer shall include product links, company links, branding, academic credits, and a copyright notice. |
| FR-10.7 | The system shall provide informational Pricing and Blog pages linked from the landing page. |

#### FR-11: Academic Credits

| ID | Requirement |
|---|---|
| FR-11.1 | The footer shall include a "Meet us" section. |
| FR-11.2 | The section shall identify the supervisor: Dr. A.H.M. Kamal, Professor, Department of Computer Science and Engineering, JKKNIU, with institutional contact details. |
| FR-11.3 | The section shall identify the developer: MD. Maruf Hossain, Session 2021–22, Department of Computer Science and Engineering, with contact details. |
| FR-11.4 | Each credit entry shall include an avatar image. |

#### FR-12: Sharing and Export

| ID | Requirement |
|---|---|
| FR-12.1 | The system shall provide a "Share Portfolio" action that copies the public portfolio URL. |
| FR-12.2 | The system shall provide an "Export PDF" action that renders the portfolio to a downloadable PDF in the browser. |
| FR-12.3 | Both actions shall be available from the dashboard and the portfolio page. |
| FR-12.4 | PDF export shall not require a server round trip. |

#### FR-13: Health, Logging, and Operational Endpoints

| ID | Requirement |
|---|---|
| FR-13.1 | The system shall expose a public health endpoint returning service status. |
| FR-13.2 | The system shall log each HTTP request with method, path, and status code. |
| FR-13.3 | The system shall restrict cross-origin requests to an allowlist configured through environment variables. |
| FR-13.4 | The system shall return JSON error responses and shall not expose stack traces to clients. |
| FR-13.5 | The system shall reject requests whose body or query fails schema validation with HTTP 400. |

### 3.2 Non-Functional Requirements

| ID | Requirement | Category |
|---|---|---|
| NFR-01 | The landing page shall become interactive within 3 seconds on a standard broadband connection. | Performance |
| NFR-02 | Cached API reads (portfolio, leaderboard) should complete within 500 ms at the 95th percentile. | Performance |
| NFR-03 | The system shall target 99% availability during the evaluation period; the chosen hosting tier must be able to support that target. | Reliability |
| NFR-04 | All client–server communication shall use HTTPS in production. | Security |
| NFR-05 | CPFolio shall not store passwords or password hashes; credentials shall remain with Clerk. | Security |
| NFR-06 | Protected API routes shall reject requests without a valid Clerk token. | Security |
| NFR-07 | Public API endpoints shall be rate-limited to prevent abuse. | Security |
| NFR-08 | The UI shall be responsive at 320 px, 768 px, and 1280 px and above. | Usability |
| NFR-09 | The UI shall apply the defined color palette and typography consistently in dark and light modes. | Consistency |
| NFR-10 | Third-party failures shall be logged and surfaced as user-friendly states rather than unhandled errors. | Reliability |
| NFR-11 | The UI shall use semantic HTML and ARIA labels to support assistive technologies. | Accessibility |
| NFR-12 | The system shall be deployable through a repeatable build and deploy process. | Maintainability |
| NFR-13 | Navigation shall highlight the active page. | Usability |
| NFR-14 | Contest countdowns shall update at least once per second without a full page reload. | Performance |
| NFR-15 | The system shall operate within provider quotas: Neon Free (100 CU-hours and 1 GB storage per project), Clerk Hobby (50,000 MRU), and Resend Free (3,000 emails/month, 100/day). Exceeding a quota shall be treated as a capacity incident, not silent failure. | Operability |
| NFR-16 | The system shall maintain referential integrity through database constraints and cascading deletes. | Data integrity |
| NFR-17 | Scheduled jobs shall be idempotent where possible and shall not create duplicate submissions, rating entries, or reminders. | Reliability |
| NFR-18 | Logs shall record synchronization outcomes and errors sufficiently to diagnose a failing platform. | Observability |

### 3.3 Requirement Traceability (as of v3.0, 27 November 2026)

Status reflects the codebase at this revision; details are in `docs/status.md`.

| Requirement group | Status | Evidence / note |
|---|---|---|
| FR-01 Identity | Implemented | Clerk components, `clerkAuth` middleware, Clerk webhook handler |
| FR-02 Platform connection | Implemented | `routes/platforms.ts`, 8 fetchers |
| FR-03 Aggregation and sync | Partial | Sync, throttling, retries, and dedupe exist; GitHub runs unauthenticated and is capped at 60 requests/hour |
| FR-04 Dashboard | Implemented | Dashboard page and `/api/stats/dashboard` |
| FR-05 Public portfolio | Implemented | Public routes under `/api/user/portfolio` |
| FR-06 Leaderboard | Partial | Ranking and caching work; the read path also writes rank cache, and search scans the user table |
| FR-07 Contests and reminders | Implemented | Codeforces, LeetCode, CodeChef; Resend email |
| FR-08 Platform dashboard | Implemented | `/api/stats/platform/:platform` and rating history |
| FR-09 Settings | Partial | Profile, badges, platforms, deletion work; password management is delegated to Clerk and not embedded |
| FR-10 Landing and informational pages | Implemented | Landing, Pricing, Blog |
| FR-11 Academic credits | Implemented | Footer credit cards |
| FR-12 Sharing and export | Implemented | Clipboard share and client-side PDF export |
| FR-13 Health and operations | Partial | Health, logging, CORS, validation exist; public API rate limiting does not |
| NFR-01, NFR-02 | Not measured | No performance test or benchmark recorded |
| NFR-03 | Not met | Not yet deployed; free tiers cannot guarantee 99% |
| NFR-04 | Partial | Depends on deployment configuration |
| NFR-05, NFR-06 | Implemented | Clerk-delegated credentials; Bearer verification |
| NFR-07 | Not implemented | No rate limiter on CPFolio's own API |
| NFR-08, NFR-09, NFR-13, NFR-14 | Implemented | Responsive layout, theme variables, active navigation, one-second countdowns |
| NFR-11 | Partial | Some ARIA attributes present; no full accessibility audit |
| NFR-10, NFR-18 | Partial | Errors are logged; user-facing error coverage is uneven |
| NFR-12 | Partial | Build scripts exist; production deployment pending |
| NFR-15 | Partial | Current Neon project is on the Free plan; cron keeps compute awake |
| NFR-16, NFR-17 | Implemented | Prisma relations, cascades, unique constraints, `skipDuplicates` |

---

## 4. UI/UX Design

### 4.1 Color Palette

Colors are defined as CSS variables so that dark and light themes share one component stylesheet.

| Color name | Hex | Usage |
|---|---|---|
| App background | `#090d14` | Main background (authenticated pages) |
| Primary dark | `#0a0f1a` | Homepage background |
| Panel background | `#121927` | Card and section backgrounds |
| Card background | `#1a2235` | Sidebar, cards, inputs |
| Sidebar background | `#0c121e` | Sidebar panel |
| Accent cyan | `#13d4f1` | Calls to action, active navigation, key metrics |
| Text muted | `#8f9bb3` | Secondary text, labels, hints |
| Border dim | `rgba(255,255,255,0.05)` | Subtle borders |
| Border strong | `rgba(255,255,255,0.10)` | Visible borders |
| Gold | `#f59e0b` | First rank, gold accents |
| Silver | `#cbd5e1` | Second rank |
| Bronze | `#d97706` | Third rank |
| Accent green | `#10b981` | Success metrics, solved counts |
| Accent orange | `#f97316` | LeetCode indicator, streak |
| Accent purple | `#a855f7` | Codeforces indicator |

### 4.2 Typography

| Font | Usage | Fallback |
|---|---|---|
| **Inter** | All UI text, body, navigation, buttons | sans-serif |
| **JetBrains Mono** | Metrics, ratings, handles, timers, rank numbers | monospace |

### 4.3 Iconography

- Library: **Lucide React** (`lucide-react`), imported as components.
- Icons are not loaded from a CDN and do not require runtime initialization.
- Representative icons: `LayoutGrid`, `User`, `Trophy`, `Calendar`, `Link`, `Settings`, `Zap`, `PlayCircle`, `Layers`, `BarChart2`, `Bell`, `Mail`, `Search`, `Crown`, `Star`, `ShieldCheck`, `Github`, `Globe`, `ArrowRight`, `EyeOff`, `Share2`, `Download`, `Rocket`.

### 4.4 Page-by-Page UI Specification

The wireframes below are intent sketches, not pixel contracts. Spacing and exact copy may evolve without a requirements change.

#### 4.4.1 Landing Page

```
┌─────────────────────────────────────────────┐
│ Navbar: logo + tagline                      │
│ [Features] [Leaderboard] [Pricing] [Blog]   │
│ [Sign In] [Get Started]                     │
├─────────────────────────────────────────────┤
│ Hero: pill badge + headline + subtext       │
│ [Generate My Portfolio] [Watch Demo]        │
│ Stats: coders | platforms | submissions     │
├─────────────────────────────────────────────┤
│ Demo portfolio preview (share / export PDF) │
├─────────────────────────────────────────────┤
│ Features: sync, analytics, reminders        │
│ Integrated platforms strip                  │
├─────────────────────────────────────────────┤
│ Social proof + bottom CTA                   │
├─────────────────────────────────────────────┤
│ Footer: product, company, "Meet us" credits │
└─────────────────────────────────────────────┘
```

#### 4.4.2 Sign-In / Sign-Up

Clerk renders the form; CPFolio supplies the surrounding layout and themed appearance.

```
┌─────────────────────────────────────────────┐
│              CPFolio logo                   │
│   ┌───────────────────────────────────┐     │
│   │ Clerk card                        │     │
│   │ "Sign in to CPFolio"              │     │
│   │ [Google] [GitHub]                 │     │
│   │ ─────────── or ───────────        │     │
│   │ Email                             │     │
│   │ Password                          │     │
│   │ [Forgot password?]                │     │
│   │ [Continue]                        │     │
│   │ "Don't have an account? Sign up"  │     │
│   └───────────────────────────────────┘     │
│   Security indicator                        │
└─────────────────────────────────────────────┘
```

#### 4.4.3 Dashboard

```
┌──────────────┬──────────────────────────────────────────────┐
│ Sidebar      │ Top navbar: profile · theme · sign out       │
│ logo         ├──────────────────────────────────────────────┤
│              │ Greeting                    [Share Portfolio]│
│ Dashboard    │                                              │
│ My Portfolio │ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐          │
│ Leaderboard  │ │Solved│ │Points│ │Streak│ │ Rank │          │
│ Contests [N] │ └──────┘ └──────┘ └──────┘ └──────┘          │
│ Platforms    │                                              │
│ Settings     │ ┌───────────────────────┐ ┌────────────────┐ │
│              │ │ Activity heatmap      │ │ Platform       │ │
│              │ │                       │ │ overview       │ │
│              │ └───────────────────────┘ └────────────────┘ │
└──────────────┴──────────────────────────────────────────────┘
```

#### 4.4.4 Contests

```
┌──────────────┬──────────────────────────────────────────────┐
│ Sidebar      │ "Upcoming Contests"      [Enable Reminders]  │
│ Contests     │ Filters: All · LeetCode · Codeforces · CC    │
│ (active)     │ Info bar: reminders enabled · Manage settings│
│              │ ┌─────────────────┐ ┌─────────────────┐      │
│              │ │ platform · name │ │ platform · name │      │
│              │ │ countdown       │ │ countdown       │      │
│              │ │ duration · date │ │ duration · date │      │
│              │ │ [Reminder]      │ │ [Reminder]      │      │
│              │ └─────────────────┘ └─────────────────┘      │
└──────────────┴──────────────────────────────────────────────┘
```

#### 4.4.5 Leaderboard

```
┌──────────────┬──────────────────────────────────────────────┐
│ Sidebar      │ "Global Leaderboard"        [Search…]        │
│ Leaderboard  │ Filters: Global · LeetCode · Codeforces · CC │
│ (active)     │                                              │
│              │            #2        #1        #3            │
│              │ Podium     ...       👑...     ...           │
│              │                                              │
│              │ # │ Coder │ Score │ Solved │ Rating │ Streak │
│              │ ──┼───────┼───────┼────────┼────────┼────────│
│              │ 4 │ ...   │ ...   │ ...    │ ...    │ ...    │
└──────────────┴──────────────────────────────────────────────┘
```

#### 4.4.6 Platforms

```
┌──────────────┬──────────────────────────────────────────────┐
│ Sidebar      │ Filters: [platform] [platform] [platform]    │
│ Platforms    │ ┌──────────┐ ┌──────────┐ ┌────────────────┐ │
│ (active)     │ │Questions │ │Active    │ │ Activity       │ │
│              │ │          │ │days      │ │ heatmap        │ │
│              │ └──────────┘ └──────────┘ └────────────────┘ │
│              │ ┌──────────────────┐ ┌────────────────────┐  │
│              │ │ Contest ratings  │ │ Topic distribution │  │
│              │ └──────────────────┘ └────────────────────┘  │
└──────────────┴──────────────────────────────────────────────┘
```

#### 4.4.7 Portfolio (Public)

```
┌─────────────────────────────────────────────────────────────┐
│ Header: logo · [Portfolios] [Sign In]                       │
├─────────────────────────────────────────────────────────────┤
│ Profile hero: avatar · name · handle · bio · badges         │
├─────────────────────────────────────────────────────────────┤
│ Global stats: solved · max streak · current streak · rank   │
│               · platforms                                    │
├─────────────────────────────────────────────────────────────┤
│ Per-platform block (one per connection)                     │
│   solved · max/current rating · current/max streak          │
│   rating-history chart                                      │
├───────────────────────────────┬─────────────────────────────┤
│ Topic mastery (bars)          │ Achievements & badges       │
└───────────────────────────────┴─────────────────────────────┘
```

#### 4.4.8 Settings

```
┌──────────────┬──────────────────────────────────────────────┐
│ Sidebar      │ Tabs: Basic Info · Profile Details ·         │
│ Settings     │       Platforms · Account                    │
│ (active)     │                                              │
│              │ Account:                                     │
│              │   CPFolio ID   [ editable ]                  │
│              │   Email        (from Clerk, read-only)       │
│              │   Password     [Manage in Clerk]             │
│              │   [Delete account]                           │
└──────────────┴──────────────────────────────────────────────┘
```

### 4.5 Navigation Shell

Authenticated pages share:

- A fixed **sidebar** with logo, Dashboard, My Portfolio, Leaderboard, Contests (dynamic badge), Platforms, and Settings; the active item is highlighted.
- A top **navbar** with the user's avatar and name, a theme toggle, and a sign-out action.
- A responsive collapse to a compact layout on small screens.

Public pages (landing, portfolio, pricing, blog) use a public layout without the sidebar.

---

## 5. System Architecture

> Detailed stack, data model, API surface, and deployment configuration are maintained in [`docs/architecture.md`](./architecture.md). This section summarizes the architecture at the requirements level.

### 5.1 High-Level Architecture

```
┌────────────────────┐        HTTPS/JSON        ┌──────────────────────────────┐
│  React SPA         │ ◄──────────────────────► │  Express REST API            │
│  (Vercel)          │      Clerk Bearer JWT    │  (Railway / Render)          │
│                    │                          │                              │
│  React Router      │                          │  Routes + Zod validation     │
│  Tailwind CSS      │                          │  Clerk auth middleware       │
│  Recharts          │                          │  Sync / contest / reminder   │
│  Lucide            │                          │  services                    │
│  Axios             │                          │  node-cron scheduler         │
└─────────┬──────────┘                          └───────┬──────────────┬───────┘
          │                                             │              │
          │ Clerk session                               │ Prisma       │ HTTPS
          ▼                                             ▼              ▼
┌────────────────────┐                          ┌──────────────┐  ┌──────────────────────┐
│  Clerk             │                          │  Neon        │  │  Platform APIs /     │
│  Identity          │                          │  PostgreSQL  │  │  public profile pages│
└────────────────────┘                          └──────────────┘  │  LC · CF · CC · AT · │
                                                                  │  HR · GFG · GH · Toph│
                                                                  └──────────────────────┘
```

### 5.2 Component Responsibilities

| Component | Responsibility |
|---|---|
| React SPA | Rendering, routing, client state, Clerk session handling, PDF export |
| Express API | Authentication, validation, aggregation queries, public portfolio endpoints, webhooks |
| Service layer | Synchronization, contest refresh, reminder delivery, leaderboard ranking |
| Fetchers | Per-platform data acquisition, normalization, throttling, retry |
| Scheduler | Periodic sync, contest refresh, reminder processing |
| Neon PostgreSQL | Durable storage for users, connections, statistics, history, contests, reminders |
| Clerk | Identity, sessions, OAuth, password management |
| Resend | Transactional contest-reminder email |

### 5.3 Deployment Topology

| Concern | Requirement |
|---|---|
| Frontend | Static build served from a CDN (Vercel) |
| Backend | One always-on instance running the API **and** the scheduler |
| Database | Managed PostgreSQL with connection pooling |
| Secrets | Environment variables; never committed |
| CORS | Explicit allowlist of frontend origins |
| Scaling | API may scale horizontally only after the scheduler is moved to a dedicated worker and caching is externalized |

---

## 6. Appendix

### 6.1 Badge System

| Badge | Criteria |
|---|---|
| Competitive Programmer | Connected Codeforces or CodeChef account |
| Open Source | Connected GitHub with more than 10 public repositories |
| Web Developer | Connected GitHub with web projects |
| 200+ Day Streak | Streak ≥ 200 |
| 500+ Problems Solved | Total solved ≥ 500 |
| 1000+ Problems Solved | Total solved ≥ 1000 |

### 6.2 Contest Platform Colors

| Platform | Indicator color |
|---|---|
| LeetCode | Orange (`#f97316`) |
| Codeforces | Blue (`#3b82f6`) |
| CodeChef | Purple (`#a855f7`) |
| AtCoder | Red (`#ef4444`) |
| HackerRank | Green (`#10b981`) |
| GeeksforGeeks | Green (`#22c55e`) |
| GitHub | Gray (`#9ca3af`) |
| Toph | Blue (`#3b82f6`) |

### 6.3 Glossary

| Term | Definition |
|---|---|
| **API** | Application Programming Interface |
| **CF** | Codeforces |
| **CTA** | Call to action |
| **CU** | Neon Compute Unit |
| **JWT** | JSON Web Token; the Clerk session token used as a Bearer credential |
| **MRU** | Monthly Retained User (Clerk billing unit) |
| **OAuth** | Open standard for delegated authorization |
| **ORM** | Object-relational mapper (Prisma) |
| **SLA** | Service Level Agreement |
| **SPA** | Single-page application |
| **SRS** | Software Requirements Specification |
| **TTL** | Time to live |

### 6.4 Open Issues and Future Enhancements

**Open issues (v3.0)**

- [ ] Production deployment has not been completed.
- [ ] No load or capacity test has been recorded.
- [ ] GitHub fetcher is unauthenticated and limited to 60 requests/hour per IP.
- [ ] No rate limiting on CPFolio's own public API.
- [ ] Leaderboard read path writes rank cache; search performs unindexed table scans.
- [ ] Rating history grows on every synchronization rather than once per day.
- [ ] In-process caches are per instance, so horizontal scaling needs a shared cache.
- [ ] Scheduler runs inside the API process, so multiple instances would duplicate jobs.

**Future enhancements**

- [ ] Additional platforms (TopCoder, Codewars, Exercism).
- [ ] Team or cohort leaderboards.
- [ ] Automated portfolio deployment to a custom subdomain.
- [ ] AI-assisted problem recommendations based on weak topics.
- [ ] Interview-preparation tracker with company-specific problem sets.
- [ ] Administrative console for platform and user management.
- [ ] Mobile application.
- [ ] Real-time contest updates over WebSocket/SSE.

### 6.5 Document History

| Version | Date | Author | Description |
|---|---|---|---|
| 1.0 | July 2026 | MD. Maruf Hossain | Initial SRS |
| 2.0 | July 2026 | MD. Maruf Hossain | Aligned with the project proposal; documented the MERN stack, MongoDB schema, and API endpoints |
| 3.0 | 27 November 2026 | MD. Maruf Hossain | Reworked against the implemented system: TypeScript + React/Vite, Express + Prisma + Neon PostgreSQL, Clerk identity, Resend email, Toph support, earned-points ranking, public portfolio API, 60-second caching; moved design details to `architecture.md`; added requirement traceability; archived v2.0 as `srs-v2.0.md` |
