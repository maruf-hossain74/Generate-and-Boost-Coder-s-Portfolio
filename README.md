# CPFolio

CPFolio generates and boosts a public coder portfolio by aggregating competitive-programming
profiles (Codeforces, LeetCode, CodeChef, HackerRank, AtCoder, GeeksforGeeks, Toph, GitHub) into a
single dashboard, leaderboard, activity heatmap, and shareable portfolio.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite, TypeScript, Tailwind CSS 4, Recharts |
| Backend | Node.js, Express 5, TypeScript, Prisma |
| Database | Neon Postgres (serverless driver) |
| Auth | Clerk |
| Shared contracts | Zod schemas + inferred types in `packages/contracts` |

## Repository layout

```text
cpfolio/
├─ frontend/            # React web app (Vite)
├─ backend/             # Express API + Prisma
├─ packages/
│  └─ contracts/        # Shared Zod schemas and API types
├─ docs/                # Architecture, SRS, reports, design mockups
└─ .github/workflows/   # CI
```

## Getting started

### Prerequisites

- Node.js >= 20
- npm >= 10
- A Neon Postgres database
- Clerk keys (frontend publishable key + backend secret)

### Install

```bash
npm install
```

### Configure environment

Create `backend/.env` (see `backend/.env.example`) and `frontend/.env`:

```dotenv
# backend/.env
DATABASE_URL=postgresql://...
CLERK_SECRET_KEY=sk_...
CLERK_WEBHOOK_SECRET=whsec_...
PORT=5000
CORS_ORIGIN=http://localhost:4000

# frontend/.env
VITE_CLERK_PUBLISHABLE_KEY=pk_...
VITE_API_URL=/api
```

### Database

```bash
npm run db:generate
npm run db:push
```

### Develop

```bash
npm run dev          # API on :5000 and web on :4000
npm run dev:api      # API only
npm run dev:web      # web only
```

### Quality gates

```bash
npm run typecheck
npm run lint
npm run build
npm run test
```

## Architecture

- **Backend** follows a module-per-domain layout under `backend/src/modules`. HTTP concerns live in
  `*.routes.ts`; shared platform configuration lives in `platform.constants.ts`; external data
  fetchers live in `backend/src/integrations/fetchers`; cron jobs live in `backend/src/jobs`.
- **Frontend** follows a feature-first layout under `frontend/src/features`, with thin route shells
  in `frontend/src/pages`. Shared presentational primitives live in `frontend/src/components/ui`.
- **Contracts** are the single source of truth for request/response shapes. The frontend imports them
  directly instead of redeclaring DTOs.

See `docs/architecture.md` for the full design.
