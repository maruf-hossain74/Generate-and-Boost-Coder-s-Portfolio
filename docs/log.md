# Update Log

## 2026-11-27

### Documentation restructure — SRS v3.0 and architecture document

- Archived the previous requirements document to `docs/srs-v2.0.md` (unchanged).
- Rewrote `docs/srs.md` as **v3.0**, reconciled with the current implementation:
  - Replaced MERN/MongoDB/JWT/bcrypt/nodemailer references with React + Vite + TypeScript, Express 5 + TypeScript, Prisma + PostgreSQL 18 on Neon, Clerk identity, and Resend email.
  - Added Toph as the eighth supported platform.
  - Documented Clerk-delegated authentication, lazy user provisioning, and signed webhooks.
  - Documented earned-points ranking, public portfolio endpoints, and 60-second TTL caching.
  - Moved stack, schema, and API endpoint detail out of the SRS into `docs/architecture.md`.
  - Added requirement IDs and a traceability table (`§3.3`) linking each requirement group to its current status.
  - Added a revision summary (`v2.0 → v3.0`) and updated the document history.
- Added `docs/architecture.md`:
  - Runtime topology, technology stack with versions, and repository layout.
  - Prisma data model (8 models) with constraints and modeling notes.
  - Full API surface, authentication flow, sync pipeline, schedules, per-platform rate limits, caching, deployment, and environment variables.
  - Capacity analysis and known limits (GitHub unauthenticated cap, sequential sync, Neon free quotas, rating-history growth, unindexed leaderboard search, per-instance cache, in-process cron).
- Cross-linked `docs/status.md` to the requirements and design documents so status is no longer mixed into the SRS.

## 2026-07-22

### Replaced brand logo/text with PNG image

- Added `frontend/resources/logos/CPFolioLogo.png`
- Created `frontend/src/components/Logo.jsx` — reusable clickable logo component
  - Click navigates to `/dashboard` if logged in, otherwise refreshes landing page
- Replaced all CF icon + "CPFOLIO" brand text with the PNG in:
  - `Sidebar.jsx` (sidebar navigation)
  - `Landing.jsx` (navbar + footer)
  - `Login.jsx` (left panel header)
  - `Signup.jsx` (left panel header)

### Improved CodeChef fetcher with robust web scraping

- Rewrote `backend/services/fetchers/codechef.js` with resilient regex patterns
  - Added `\s*` to handle whitespace between HTML tags and values
  - Added Python-inspired fallback `Highest\s+Rating[^\d]*(\d+)` for max rating
  - Multi-pattern approach for total solved (`Total Problems Solved` → `Problems Solved` → `Solved`)
  - Fixed star extraction to count `&#9733;` entities (not raw `★`)
  - Added per-field logging with `[CodeChef]` prefix for audit trail

### Moved profile/theme-toggle/logout to top Navbar

- Created `frontend/src/components/layout/Navbar.jsx` — sticky top bar with:
  - Theme toggle (`Sun`/`Moon` icon)
  - Clickable profile (avatar + name → `/dashboard`)
  - Logout button (`LogOut` icon)
- Updated `ProtectedLayout.jsx` — wraps main content area with `<Navbar />` above `<Outlet />`
- Simplified `Sidebar.jsx` — removed profile/theme/logout section, now contains only logo + nav links

### Added day/night theme toggle + sidebar improvements

- Created `frontend/src/context/ThemeContext.jsx` — theme provider with `dark`/`light` state persisted to localStorage
- Updated `tailwind.config.js` — added `darkMode: "class"` and switched colors to CSS variables (`var(--color-*)`)
- Updated `index.css` — defined CSS variables for dark (default) and `.light` theme overrides
- Updated `main.jsx` — wrapped app with `<ThemeProvider>`
- Updated `Sidebar.jsx`:
  - Profile avatar/name is now clickable → navigates to `/dashboard`
  - Added `Log Out` button with `LogOut` icon (red styling)
  - Added theme toggle button (`Sun`/`Moon` icon) switching between Light/Dark mode

### Fixed day/night toggle — made all Tailwind color utilities theme-aware

- Updated `tailwind.config.js`:
  - Added `shade()` helper function that maps colors to CSS variables with opacity support via `rgba()` / `rgb()`
  - Overrode `gray` (shades 200–900), `white`, and `black` color scales to use `var(--gray-*)` / `var(--white)` / `var(--black)`
- Updated `index.css`:
  - Added RGB space-separated CSS variables (`--gray-200` through `--gray-900`, `--white`, `--black`) in `:root` (dark) and `:root.light` (light)
  - Light mode grays 600–900 lighten from dark slate to near-white
  - Added CSS overrides for 4 arbitrary `bg-[#...]` classes used in forms and landing page
- **Zero changes** to any of the 13 component files — all `bg-gray-*`, `border-gray-*`, `text-gray-*`, `text-white`, `bg-white/*`, `bg-black/*`, `border-white/*` classes now respond to theme toggle

### Fixed hardcoded text colors breaking day/night mode
- Replaced all `text-white` (always white) → `text-body-text` (adapts to theme):
  - Landing page buttons, footer links, demo card buttons
  - Auth form inputs (Login, Signup, ForgotPassword)
  - Leaderboard score values, Contest register buttons
  - Navbar avatar initial, Sidebar badge count
  - Dashboard activity heatmap tooltips
  - Platforms page tooltips and rating text
- Replaced all `text-black` (always black) → `text-body-text` (adapts to theme):
  - All `bg-accent-cyan` buttons (Get Started, Sign In, Set Reminder, Connect, Save, etc.)
  - Sidebar badge count
- Replaced `text-emerald-400`, `text-gray-200` → `text-accent-green`, `text-body-text` for theme-consistent coloring on leaderboard/contests

### Fixed remaining non-adaptive gray text and hardcoded colors
- Replaced `text-gray-400` (same in both themes) → `text-text-muted` (adapts):
  - Dashboard metric card badge text, Contest unknown platform label
- Replaced `text-gray-500` (same in both themes) → `text-text-muted` (adapts):
  - Input icon placeholders in Login/Signup/ForgotPassword (14 instances)
  - Login/Signup footer "Secured with" text
- Replaced landing page demo stat colors `text-orange-600`/`text-green-500`/`text-red-600`/`text-blue-500` → `text-accent-orange`/`text-accent-green`/`text-accent-cyan` (theme-aware)
- Replaced landing page feature card icon colors `text-purple-400`/`text-green-400` → `text-accent-purple`/`text-accent-green` (theme-aware)
- Replaced Dashboard/Portfolio stat `text-red-400` → `text-accent-purple` for theme-consistent "Global Rank" coloring
- Fixed `Dashboard.jsx` greeting heading using broken `theme` ternary (`theme === "dark" ? "text-white" : "text-black"`):
  - `theme` was undefined in `Dashboard` scope (only declared inside `Heatmap` function)
  - Replaced with `text-body-text` — no ternary needed, properly theme-aware
  - Removed unused `useTheme` import and `useTheme()` call

### Registered missing `body-text` Tailwind color in tailwind.config.js
- Added `"body-text": "var(--color-body-text)"` to `tailwind.config.js` colors
- **Root cause**: CSS variable `--color-body-text` existed in `index.css` but had no corresponding Tailwind utility class — all previous `text-body-text` fixes across the codebase produced zero CSS and silently did nothing
- Now `text-body-text` properly resolves to `#ffffff` in dark mode and `#0f172a` in light mode

## 2026-07-28 — Phase 16: Fix Known Issues & Complete Missing Features

### SRS Compliance Fixes

- **Wired Google & GitHub OAuth buttons** (`frontend/src/pages/Login.jsx`, `backend/routes/auth.js`):
  - Added `GET /api/auth/github` and `GET /api/auth/google` redirect endpoints
  - Added `GET /api/auth/github/callback` and `GET /api/auth/google/callback` — handle provider callback, exchange code for token, upsert user, redirect to frontend with JWT
  - Login page reads `?token=` query param on mount to auto-authenticate after OAuth

- **Implemented PDF Export** (`frontend/src/pages/Portfolio.jsx`, `Landing.jsx`):
  - Installed `jspdf` + `html2canvas`
  - Portfolio page: wraps content in a ref, captures with html2canvas on button click, renders into a jsPDF document
  - Landing demo card: same approach with `#demo-profile-card` element

- **Fixed Portfolio public header** (`frontend/src/pages/Portfolio.jsx`):
  - Added `Logo` component (clickable CPFolio PNG)
  - Added nav links: "Dashboard" (if authenticated) or "Portfolios" + "Sign In" (if unauthenticated)

- **Created Pricing & Blog pages** (`frontend/src/pages/Pricing.jsx`, `Blog.jsx`, `App.jsx`):
  - Pricing page: 3-tier card layout (Free/Pro/Enterprise)
  - Blog page: article listing with dates and excerpts
  - Both routed under public layout at `/pricing` and `/blog`

- **Fixed demo profile name** (`frontend/src/pages/Landing.jsx`):
  - Changed "Muhammad SaiKat" → "Maruf Hossain"
  - Updated handle to "@maruf_codes"

- **Fixed protected portfolio route** (`frontend/src/App.jsx`):
  - Added `:cpfolioId` param to protected `<Route path="/portfolio/:cpfolioId">`
  - Kept param-less `"/portfolio"` as fallback for authenticated users without a URL param

### Backend Fixes

- **Computed rankChange in leaderboard** (`backend/routes/leaderboard.js`):
  - `GET /api/leaderboard` now reads/writes `LeaderboardCache` per user
  - `rankChange = cache.rank - currentRank` (negative = dropped, positive = climbed)
  - Frontend `Leaderboard.jsx` now reads `entry.rankChange` instead of hardcoded `0`

- **Replaced stub platform validators** (`backend/routes/platforms.js`):
  - `hackerrank`: checks `GET /rest/hackers/{handle}/recent_challenges` returns 200
  - `codechef`: fetches user page, verifies it's not a 404/error page
  - `atcoder`: fetches `https://atcoder.jp/users/{handle}`, checks 200
  - `geeksforgeeks`: fetches profile URL, checks 200

- **Removed duplicate heatmap rendering** (`frontend/src/pages/Dashboard.jsx`):
  - Extracted `getLevel()` helper function
  - Removed the unused `cells` array that duplicated the grid rendering
  - Month labels computed in a single loop, grid rendered once

### Testing

- **Set up Jest** (`backend/package.json`, `backend/__tests__/auth.test.js`, `backend/__tests__/syncService.test.js`):
  - Added `"test": "jest --forceExit"` script
  - Auth middleware: 5 tests (no header, bad header, invalid token, user not found, valid token)
  - SyncService: 2 tests (no connections returns early, connected platforms update stats)
  - **7 tests passing**

### Documentation

- Updated `docs/status.md` — accurate per-phase breakdown, known issues table with fix status
- Updated `docs/tasks.md` — Phase 16 marked complete, Phase 17 added for production deployment

## 2026-07-29 — Phase 18: Bug Fixes, Enhancements & Feature Updates

### Backend Changes

- **UserStats model** (`backend/models/UserStats.js`): Added per-platform rating fields (`currentLcRating`, `maxLcRating`, `currentCcRating`, `maxCcRating`, `currentHrRating`, `maxHrRating`, `currentAtRating`, `maxAtRating`, `currentGfgRating`, `maxGfgRating`) and `earnedPoints` field.

- **syncService** (`backend/services/syncService.js`): Now stores per-platform ratings from each fetcher. Computes `earnedPoints = 0.5*avg(all ratings) + 0.25*totalSolved + 0.25*maxStreak`. Passes `userId` to fetchers for rating history saving.

- **Leaderboard route** (`backend/routes/leaderboard.js`):
  - Global leaderboard now sorts by `earnedPoints` descending (new formula).
  - Platform-specific routes dynamically select the correct rating field per platform (e.g., CodeChef → `currentCcRating`).
  - Returns `score` (computed points) and `platformRating` in responses.
  - Search also uses new scoring formula for rank computation.

- **Stats route** (`backend/routes/stats.js`):
  - Dashboard endpoint: returns `earnedPoints`, computes `globalRank` dynamically by counting users with higher scores.
  - Platform endpoint: returns per-platform rating instead of always Codeforces rating.
  - New `/stats/rating-history/:platform` endpoint (auth-protected).

- **User route** (`backend/routes/user.js`):
  - Profile update now accepts `badges` array and saves it to User model.
  - Portfolio endpoint returns per-platform ratings (current + max) alongside platform data.
  - New public `/user/portfolio/:cpfolioId/rating-history/:platform` endpoint for portfolio rating charts.

- **New model** (`backend/models/RatingHistory.js`): Stores per-user per-platform rating history over time.

- **Codeforces fetcher** (`backend/services/fetchers/codeforces.js`): Updated to fetch rating history from CF API and save to RatingHistory collection.

### Frontend Changes

- **Dashboard** (`frontend/src/pages/Dashboard.jsx`):
  - CF Rating card replaced with Earned Points card.
  - Heatmap date key changed from UTC `toISOString()` to local date string (`toLocalDateStr`) to fix date alignment.
  - Share Portfolio button already worked (was already wired).

- **Portfolio** (`frontend/src/pages/Portfolio.jsx`):
  - Stats bar restructured: Total Solved, Max Streak, Current Streak, Global Rank, Platforms Connected.
  - Added per-platform stat blocks (max/current rating, current/max streak).
  - Added expandable Rating History chart per platform using Recharts LineChart.
  - New `PlatformBlock` component with collapsible rating history.

- **Leaderboard** (`frontend/src/pages/Leaderboard.jsx`):
  - Friends filter tab removed.
  - Podium and table show `score` instead of `totalSolved`.
  - Table column headers adapt to platform filter (e.g., "CF Rating" → "Codeforces Rating").
  - Table rows show `platformRating` when platform filter is active.

- **Sidebar** (`frontend/src/components/layout/Sidebar.jsx`):
  - Contest badge count is now dynamic — fetches upcoming contests count from `/contests/upcoming` API.
  - Only shows when count > 0.

- **Contests** (`frontend/src/pages/Contests.jsx`):
  - "Manage settings" button now navigates to `/settings` via `useNavigate`.
  - Email reminder service verified (nodemailer with SMTP config, falls back to console.log when unconfigured).

- **Platforms** (`frontend/src/pages/Platforms.jsx`):
  - Removed hardcoded "Pupil" rank label — now shows just the rating number.
  - Rating display uses dynamic per-platform data from fixed backend.

- **Settings** (`frontend/src/pages/Settings.jsx`):
  - Profile Details tab now uses local `selectedBadges` state with batch Save button.
  - Badge tags persist via `PUT /user/profile` with `badges` array.

### Documentation

- Updated `docs/tasks.md` — Phase 18 content refined with precise user requirements, marked complete.
- Updated `docs/srs.md` — FR-04.5, FR-06.4, FR-07.7, dashboard/leaderboard/portfolio UI specs updated to match new requirements. UserStats schema extended with per-platform ratings and earnedPoints.
- Updated `docs/status.md` — All 18 status entries updated from pending to fixed. Summary table updated.

## 2026-07-28 — Logo swap for light mode

- Added `frontend/resources/logos/logo-day.png` — light-themed CPFolio logo
- Updated `frontend/src/components/Logo.jsx`:
  - Imports `useTheme` from ThemeContext
  - Shows `logo-day.png` when `theme === "light"`, shows `CpfolioLogo.png` otherwise
  - Applies to all pages using the shared Logo component (Sidebar, Landing, Login, Portfolio, Pricing, Blog)
- Added theme toggle button to `frontend/src/pages/Login.jsx`:
  - Sun/Moon icon positioned to the right of the logo in the left panel
  - Calls `toggleTheme()` from ThemeContext
