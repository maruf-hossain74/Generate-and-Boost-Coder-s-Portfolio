# CPFolio — Phase Status

> **Related:** requirements are in [`srs.md`](./srs.md) (v3.0) and design is in [`architecture.md`](./architecture.md). This file tracks implementation status only.

> **Last updated:** 2026-07-29
> **Note:** Status is based on code audit. "✅ Complete" means the code exists and is functional. "⚠️ Partial" means the code exists but has known issues or missing sub-features.

| # | Phase | Area | Status | Details |
|---|-------|------|--------|---------|
| 1 | Project Scaffolding & MERN Boilerplate | Setup | ✅ Complete | Monorepo with `backend/` + `frontend/`, Vite, Tailwind v4, dependencies installed |
| 2 | MongoDB Connection, User Model & Auth | Backend | ✅ Complete | All 7 models, auth routes (signup/login/forgot-password/reset-password/me), JWT middleware |
| 3 | User Profile & Platform Management | Backend | ✅ Complete | Profile CRUD, password change, account deletion, platform connect/disconnect with handle validation |
| 4 | Data Aggregation (Platform Fetchers) | Backend | ✅ Complete | 7 fetchers exist + syncService + cron — all handle validators now use real HTTP checks |
| 5 | Leaderboard & Contests | Backend | ✅ Complete | Leaderboard pagination/search/filter works, `rankChange` computed via `LeaderboardCache`, contest fetch + reminders work |
| 6 | React App Foundation & Shared Layout | Frontend | ✅ Complete | Routing (public/protected), AuthContext, ThemeContext, Sidebar, Navbar, Axios interceptors |
| 7 | Authentication Pages (Login/Signup) | Frontend | ✅ Complete | Login/Signup form flow works — Google & GitHub OAuth now redirect through backend callback flow |
| 8 | Dashboard Page | Frontend | ✅ Complete | Metric cards show Earned Points (replaces CF Rating), global rank computed via scoring formula, Share Portfolio copies URL, heatmap dates fixed (local timezone) |
| 9 | Public Portfolio Page | Frontend | ✅ Complete | Stats restructured (Row 1: Total Solved / Max Streak / Current Streak / Global Rank / Platforms), per-platform blocks with rating history charts, PDF export works, Share Portfolio copies URL |
| 10 | Leaderboard Page | Frontend | ✅ Complete | Podium, table, pagination, search work. Scoring uses correct formula, Friends tab removed, per-platform sorting by platform rating, dynamic column headers |
| 11 | Contests Page | Frontend | ✅ Complete | Contest cards, countdown timer, reminder toggle functional. Dynamic badge from API, Manage settings navigates to /settings, email reminder service verified |
| 12 | Platforms Page | Frontend | ✅ Complete | Per-platform metrics, activity heatmap, topic distribution render. Contest Ratings now dynamic per selected platform (returns that platform's rating) |
| 13 | Settings Page | Frontend | ✅ Complete | Multi-tab settings work. Profile Details tab has Save button, badge tags persist to User model |
| 14 | Landing Page | Frontend | ✅ Complete | Hero, features, social proof, footer — demo name fixed, Pricing & Blog pages created and linked |
| 15 | Integration, Polish, Testing & Deployment | Ops | ⚠️ Partial | Frontend-backend integration works, Jest configured with 7 passing tests — **not yet deployed to production** |

---

## Phase 18: Bug Fixes, Enhancements & Feature Updates — In Progress

| # | Page | Issue | Status |
|---|------|-------|--------|
| 1 | Dashboard | Global rank computed via scoring formula | ✅ Fixed |
| 2 | Dashboard | Replaced CF Rating card with Earned Points | ✅ Fixed |
| 3 | Dashboard | Share Portfolio button copies URL | ✅ Fixed |
| 4 | Dashboard | Activity heatmap dates fixed (local timezone) | ✅ Fixed |
| 5 | Portfolio | Stats restructured (Row 1 + per-platform blocks) | ✅ Fixed |
| 6 | Portfolio | Export PDF button works | ✅ Fixed |
| 7 | Portfolio | Rating history line charts per platform | ✅ Fixed |
| 8 | Leaderboard | Scoring formula updated | ✅ Fixed |
| 9 | Leaderboard | Friends filter button removed | ✅ Fixed |
| 10 | Leaderboard | Per-platform sorting by platform rating | ✅ Fixed |
| 11 | Contests | Notification badge now dynamic (API-driven) | ✅ Fixed |
| 12 | Contests | Set Reminder email service verified | ✅ Fixed |
| 13 | Contests | Manage settings navigates to /settings | ✅ Fixed |
| 14 | Platform | Contest Ratings shows per-platform rating | ✅ Fixed |
| 15 | Settings | Profile Details tab has Save button | ✅ Fixed |
| 16 | Settings | Badge tags persist to profile | ✅ Fixed |

---

## Remaining Issues (Phase 16 Fixed 11/12)

| # | Issue | Location | Severity | Status |
|---|-------|----------|----------|--------|
| 1 | Google/GitHub OAuth buttons non-functional (no onClick) | `frontend/src/pages/Login.jsx` | High | ✅ Fixed — redirect flow through `/api/auth/github` & `/api/auth/google` |
| 2 | PDF Export button non-functional | `frontend/src/pages/Portfolio.jsx`, `Landing.jsx` | Medium | ✅ Fixed — dynamic import of jspdf + html2canvas |
| 3 | rankChange always hardcoded to 0 on leaderboard | `frontend/src/pages/Leaderboard.jsx` | Medium | ✅ Fixed — backend computes via LeaderboardCache |
| 4 | `LeaderboardCache` model unused | `backend/models/LeaderboardCache.js` | Low | ✅ Fixed — now read/updated in leaderboard route |
| 5 | 4 platform handle validators are stubs | `backend/routes/platforms.js` | Medium | ✅ Fixed — real HTTP checks for HackerRank, CodeChef, AtCoder, GeeksforGeeks |
| 6 | Dashboard heatmap cells rendered twice | `frontend/src/pages/Dashboard.jsx` | Low | ✅ Fixed — consolidated into single pass |
| 7 | Portfolio public header missing logo | `frontend/src/pages/Portfolio.jsx` | Medium | ✅ Fixed — Logo component + nav links added |
| 8 | Protected route `/portfolio` missing param | `frontend/src/App.jsx` | Low | ✅ Fixed — `:cpfolioId` added |
| 9 | Landing demo profile wrong name | `frontend/src/pages/Landing.jsx` | Low | ✅ Fixed — "Muhammad SaiKat" → "Maruf Hossain" |
| 10 | Pricing & Blog dead links | `frontend/src/pages/Landing.jsx` | Low | ✅ Fixed — actual Pricing/Blog pages created |
| 11 | No test files (Jest not configured) | Backend | High | ✅ Fixed — 7 tests passing (auth middleware + syncService) |
| 12 | Not deployed to production | — | High | ❌ Open |

---

## Phase 18 Completed Items Summary

| # | Page | Issue | Status |
|---|------|-------|--------|
| 1-4 | Dashboard | Earned Points card, global rank formula, share button, heatmap dates | ✅ |
| 5-7 | Portfolio | Stat restructuring, per-platform blocks, rating charts, PDF export | ✅ |
| 8-10 | Leaderboard | Scoring formula, remove Friends, per-platform sorting | ✅ |
| 11-13 | Contests | Dynamic badge, reminder audit, Manage settings link | ✅ |
| 14 | Platform | Per-platform contest ratings | ✅ |
| 15-16 | Settings | Save button, badge persistence | ✅ |

## Progress Summary

| Category | Total | Complete | Partial |
|----------|-------|----------|---------|
| Backend Phases | 4 | 4 | 0 |
| Frontend Phases | 9 | 9 | 0 |
| Ops Phase | 1 | 0 | 1 |
| **Overall** | **15** | **14** | **1** |
