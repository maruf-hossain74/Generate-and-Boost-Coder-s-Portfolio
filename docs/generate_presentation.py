from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn

SLIDE_WIDTH = Inches(13.333)
SLIDE_HEIGHT = Inches(7.5)

C = {
    "bg": "090D14",
    "bg_darker": "0A0F1A",
    "panel": "121927",
    "card": "1A2235",
    "sidebar": "0C121E",
    "cyan": "13D4F1",
    "white": "FFFFFF",
    "muted": "8F9BB3",
    "border_dim": "1A1A1A",
    "border_strong": "2A2A2A",
    "gold": "F59E0B",
    "silver": "CBD5E1",
    "bronze": "D97706",
    "green": "10B981",
    "orange": "F97316",
    "purple": "A855F7",
    "red": "EF4444",
    "blue": "3B82F6",
}

BAR_H = Inches(0.05)
BAR_Y = SLIDE_HEIGHT - Inches(0.35)
BAR_X = Inches(0.6)
BAR_W = SLIDE_WIDTH - Inches(1.2)


def _set_font(run, name, size, color, bold=False, italic=False):
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = RGBColor.from_string(color)
    rPr = run._r.get_or_add_rPr()
    rPr.set(qn("w:eastAsianFont"), name)
    altLang = rPr.makeelement(qn("w:rFonts"), {})
    altLang.set(qn("w:ascii"), name)
    altLang.set(qn("w:hAnsi"), name)
    altLang.set(qn("w:cs"), name)
    rPr.insert(0, altLang)


def _rect(slide, left, top, w, h, color, radius=None):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE, left, top, w, h)
    shape.fill.solid()
    shape.fill.fore_color.rgb = RGBColor.from_string(color)
    shape.line.fill.background()
    if radius:
        shape.adjustments[0] = radius
    return shape


def _tb(slide, left, top, w, h, text, font, size, color, bold=False, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, mono=False):
    txBox = slide.shapes.add_textbox(left, top, w, h)
    txBox.word_wrap = True
    tf = txBox.text_frame
    tf.word_wrap = True
    tf.auto_size = None
    p = tf.paragraphs[0]
    p.alignment = align
    p.space_after = Pt(0)
    p.space_before = Pt(0)
    run = p.add_run()
    run.text = text
    _set_font(run, font, size, color, bold)
    tf.paragraphs[0].space_after = Pt(0)
    try:
        txBox.text_frame.paragraphs[0]._pPr = txBox.text_frame.paragraphs[0]._p.get_or_add_pPr()
        txBox.text_frame.paragraphs[0]._pPr.set("spcBef", "0")
        txBox.text_frame.paragraphs[0]._pPr.set("spcAft", "0")
    except:
        pass
    return txBox


def _mtb(slide, left, top, w, h, lines, font, size, color, bold=False, spacing=1.5, bullet=""):
    txBox = slide.shapes.add_textbox(left, top, w, h)
    txBox.word_wrap = True
    tf = txBox.text_frame
    tf.word_wrap = True
    tf.auto_size = None
    for i, line in enumerate(lines):
        if i == 0:
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        p.alignment = PP_ALIGN.LEFT
        p.space_after = Pt(4)
        p.space_before = Pt(2)
        run = p.add_run()
        run.text = f"{bullet} {line}" if bullet else line
        _set_font(run, font, size, color, bold)
    return txBox


def _placeholder_img(slide, left, top, w, h, label):
    shape = _rect(slide, left, top, w, h, C["card"], 0.02)
    _tb(slide, left + Inches(0.2), top + Inches(0.2), w - Inches(0.4), h - Inches(0.4),
        label, "Inter", 14, C["muted"], align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)


def _page_number(slide, current, total):
    _rect(slide, BAR_X, BAR_Y, BAR_W, BAR_H, C["border_dim"])
    pct = current / total
    if pct > 0:
        fw = BAR_W * pct
        if fw > Inches(0.1):
            _rect(slide, BAR_X, BAR_Y, fw, BAR_H, C["cyan"])
    _tb(slide, BAR_X + BAR_W - Inches(1.2), BAR_Y - Inches(0.22), Inches(1.2), Inches(0.2),
        f"{current:02d} / {total:02d}", "JetBrains Mono", 9, C["muted"], align=PP_ALIGN.RIGHT)


def _bg(slide, color):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = RGBColor.from_string(color)


def _title_bar(slide, text):
    _rect(slide, Inches(0.6), Inches(0.35), Inches(5.5), Inches(0.08), C["cyan"])
    _tb(slide, Inches(0.6), Inches(0.55), Inches(12), Inches(0.7),
        text, "Inter", 32, C["cyan"], bold=True)


def _bullet_lines(slide, items, start_y=1.5, size=17, color=C["white"]):
    y = start_y
    for item in items:
        _tb(slide, Inches(0.9), y, Inches(11.5), Inches(0.45),
            f"▸  {item}", "Inter", size, color)
        y += Inches(0.52)


def _numbered_lines(slide, items, start_y=1.5, size=17, color=C["white"]):
    y = start_y
    for idx, item in enumerate(items, 1):
        _tb(slide, Inches(0.9), y, Inches(11.5), Inches(0.45),
            f"{idx:02d}.  {item}", "Inter", size, color)
        y += Inches(0.52)


def _col_items(slide, items, left_x, start_y, size=16, color=C["white"]):
    y = start_y
    for item in items:
        if item == "":
            y += Inches(0.15)
            continue
        _tb(slide, left_x, y, Inches(5.5), Inches(0.4),
            f"▸ {item}", "Inter", size, color)
        y += Inches(0.44)


def _two_col(slide, title, left_items, right_items):
    _bg(slide, C["bg"])
    _title_bar(slide, title)
    _col_items(slide, left_items, Inches(0.8), Inches(1.5), 15)
    _col_items(slide, right_items, Inches(7.0), Inches(1.5), 15)


def _big_section(slide, title, subtitle, items, color=C["cyan"]):
    _bg(slide, C["bg_darker"])
    _tb(slide, Inches(1), Inches(1.5), Inches(11), Inches(0.8),
        title, "Inter", 38, color, bold=True)
    if subtitle:
        _tb(slide, Inches(1), Inches(2.3), Inches(11), Inches(0.5),
            subtitle, "Inter", 20, C["muted"])
    if items:
        _bullet_lines(slide, items, 3.2, 17, C["white"])


def _build_table(slide, headers, rows):
    from pptx.util import Inches, Pt
    n_cols = len(headers)
    n_rows = len(rows) + 1
    tbl_shape = slide.shapes.add_table(n_rows, n_cols, Inches(0.8), Inches(1.5), Inches(11.7), Inches(5.2))
    tbl = tbl_shape.table
    for ci, h in enumerate(headers):
        cell = tbl.cell(0, ci)
        cell.text = ""
        p = cell.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        run = p.add_run()
        run.text = h
        _set_font(run, "Inter", 14, C["white"], bold=True)
        tcPr = cell._tc.get_or_add_tcPr()
        solidFill = cell._tc.makeelement(qn("a:solidFill"), {})
        srgbClr = solidFill.makeelement(qn("a:srgbClr"), {"val": C["card"]})
        solidFill.append(srgbClr)
        tcPr.append(solidFill)
    for ri, row in enumerate(rows):
        for ci, val in enumerate(row):
            cell = tbl.cell(ri + 1, ci)
            cell.text = ""
            p = cell.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.CENTER if ci > 0 else PP_ALIGN.LEFT
            run = p.add_run()
            run.text = val
            is_metric = ci >= 1 and any(c.isdigit() for c in val[:3])
            _set_font(run, "JetBrains Mono" if is_metric else "Inter", 13,
                      C["cyan"] if (ci == 2 and ri == 0) else C["white"])
            tcPr = cell._tc.get_or_add_tcPr()
            bg = C["panel"] if ri % 2 == 0 else C["bg"]
            solidFill = cell._tc.makeelement(qn("a:solidFill"), {})
            srgbClr = solidFill.makeelement(qn("a:srgbClr"), {"val": bg})
            solidFill.append(srgbClr)
            tcPr.append(solidFill)


def build(prs):
    total = 18
    layout = prs.slide_layouts[6]

    # ----------------------------------------------------------------
    # SLIDE 1 — TITLE
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg_darker"])
    _placeholder_img(s, Inches(5.2), Inches(0.4), Inches(3), Inches(1.0), "[JKKNIU Logo]")
    _tb(s, Inches(1), Inches(1.6), Inches(11.3), Inches(1.2),
        "GENERATE AND BOOST CODER'S PORTFOLIO", "Inter", 36, C["cyan"], bold=True, align=PP_ALIGN.CENTER)
    _tb(s, Inches(1), Inches(2.7), Inches(11.3), Inches(0.5),
        "(CodeFolio)", "Inter", 22, C["muted"], align=PP_ALIGN.CENTER)
    _tb(s, Inches(1), Inches(3.2), Inches(11.3), Inches(0.4),
        "Final Year Project Defense  •  CSE 400", "Inter", 16, C["white"], align=PP_ALIGN.CENTER)

    _rect(s, Inches(4.5), Inches(3.9), Inches(4.3), Inches(0.04), C["cyan"])
    details = [
        "Submitted by:  MD. Maruf Hossain  •  Roll: 22102010  •  Reg: 10816",
        "Session 2021-2022",
        "Department of Computer Science and Engineering",
        "Jatiya Kabi Kazi Nazrul Islam University, Trishal, Mymensingh",
        "",
        "Supervised by:  Dr. A.H.M. Kamal, Professor",
        "Department of Computer Science and Engineering, JKKNIU",
        "",
        "July 2026",
    ]
    y = Inches(4.2)
    for line in details:
        if line == "":
            y += Inches(0.1)
            continue
        _tb(s, Inches(2), y, Inches(9.3), Inches(0.35), line, "Inter", 14, C["muted"], align=PP_ALIGN.CENTER)
        y += Inches(0.32)
    _page_number(s, 1, total)

    # ----------------------------------------------------------------
    # SLIDE 2 — PROBLEM STATEMENT
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Problem Statement")
    _bullet_lines(s, [
        "Competitive programmers practice on 7+ coding platforms — achievements scattered across separate websites",
        "Recruiters must visit each platform manually to evaluate a candidate — time-consuming & incomplete",
        "Most programmers lack web development skills or time to build and maintain a professional portfolio",
        "Existing tools (Codolio, CP-Progress) support only 2-4 platforms with outdated UI and no recruiter-facing portfolio page",
        "Clear need for a centralized, automated system that aggregates data and presents it in polished format",
    ])
    _page_number(s, 2, total)

    # ----------------------------------------------------------------
    # SLIDE 3 — OBJECTIVES
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Project Objectives")
    _numbered_lines(s, [
        "Design & develop a MERN-stack web app aggregating CP data from 7 platforms",
        "Implement secure authentication — email/password + Google & GitHub OAuth",
        "Build platform-specific data fetchers (API + scraping) with normalized output",
        "Provide interactive visualizations — activity heatmap, rating trends, topic mastery",
        "Generate a shareable public portfolio page with badges and topic breakdown",
        "Implement global leaderboard with podium, search, and per-platform filters",
        "Build contest calendar with real-time countdowns and email reminders",
        "Deliver responsive dark-theme UI — consistent, accessible, production-ready",
    ])
    _page_number(s, 3, total)

    # ----------------------------------------------------------------
    # SLIDE 4 — LITERATURE GAP
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "CodeFolio vs Existing Solutions")
    _build_table(s,
        ["Feature", "Existing Solutions", "CodeFolio"],
        [
            ["Platforms Supported", "2 – 4", "7 (LC, CF, HR, CC, AtCoder, GFG, GitHub)"],
            ["Public Portfolio", "Limited / Absent", "Shareable URL + topic mastery + badges"],
            ["Contest Reminders", "Rare", "Email reminders + countdown timers"],
            ["Leaderboard", "Platform-specific only", "Global + per-platform with podium"],
            ["Visualization", "Basic stats only", "Heatmaps, rating trends, topic charts"],
            ["Authentication", "Usually email only", "Email + Google + GitHub OAuth"],
            ["UI Theme", "Varies", "Consistent dark theme + light mode toggle"],
        ]
    )
    _page_number(s, 4, total)

    # ----------------------------------------------------------------
    # SLIDE 5 — SYSTEM ARCHITECTURE
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "System Architecture (MERN)")
    _placeholder_img(s, Inches(1.2), Inches(1.5), Inches(11), Inches(4.5),
        "[Architecture Diagram — see report.tex TikZ]\n\nReact SPA  →  Express REST API  →  MongoDB\n        ↳  7 Platform Fetchers (LeetCode, CF, HR, CC, AtCoder, GFG, GitHub)\n        ↳  3 Cron Jobs: Sync (30m) · Contest Refresh (2h) · Reminders (5m)")
    _tb(s, Inches(1.5), Inches(6.2), Inches(10), Inches(0.4),
        "MERN single-page application with decoupled sync pipeline and external API integration",
        "Inter", 14, C["muted"], align=PP_ALIGN.CENTER)
    _page_number(s, 5, total)

    # ----------------------------------------------------------------
    # SLIDE 6 — SYSTEM FLOW
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "System Flow (7 Steps)")
    _numbered_lines(s, [
        "User Authentication — JWT + OAuth, protected routes with middleware",
        "Platform Connection — validate handles via platform APIs before saving",
        "Data Synchronization — cron every 30 min, 7 parallel fetchers, normalized output",
        "Dashboard Rendering — metric cards, activity heatmap, platform overview",
        "Portfolio Generation — public page served via unique CodeFolio ID (no auth)",
        "Leaderboard Computation — periodic aggregation cached for fast retrieval",
        "Contest Reminders — hourly fetch, 5-min processor, email 1 hour before start",
    ], 1.5, 16)
    _page_number(s, 6, total)

    # ----------------------------------------------------------------
    # SLIDE 7 — DATABASE SCHEMA
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Database Schema — 7 MongoDB Collections")
    _placeholder_img(s, Inches(1.2), Inches(1.5), Inches(11), Inches(4.2),
        "[ER Diagram — see report.tex TikZ]\n\nUsers  ←  PlatformConnections  →  UserStats  →  DailySubmissions\n  ↕                                  ↕\nContestReminders  ←  Contests    LeaderboardCache")
    _bullet_lines(s, [
        "Users: auth, profile, badges · PlatformConnections: handle, sync status, topics",
        "UserStats: aggregated metrics (solved, rating, streak, rank) · DailySubmissions: heatmap data",
        "Contests + ContestReminders: upcoming events + email notification tracking",
        "LeaderboardCache: precomputed rankings with rankChange for delta display",
    ], 5.9, 14, C["muted"])
    _page_number(s, 7, total)

    # ----------------------------------------------------------------
    # SLIDE 8 — TECH STACK
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _two_col(s, "Technology Stack",
        [
            "Frontend: React 18 SPA (React Router v6)",
            "Build: Vite + Tailwind CSS (dark theme)",
            "Charts: Recharts (heatmap, sparklines, bars)",
            "Icons: Lucide React",
            "Fonts: Inter (UI) + JetBrains Mono (metrics)",
            "HTTP: Axios with interceptors",
        ],
        [
            "Backend: Node.js + Express.js (REST API)",
            "Database: MongoDB + Mongoose ODM",
            "Auth: JWT + bcrypt + Passport.js (Google, GitHub)",
            "Scheduling: node-cron (3 background jobs)",
            "Email: Nodemailer (password reset, reminders)",
            "Deployment: Vercel + Render + MongoDB Atlas",
        ]
    )
    _page_number(s, 8, total)

    # ----------------------------------------------------------------
    # SLIDE 9 — PLATFORM FETCHERS & SYNC
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Platform Fetchers & Sync Pipeline")
    _bullet_lines(s, [
        "7 independent fetchers — unified interface: totalSolved, rating, streaks, topics[], submissions[]",
        "API-based: Codeforces, LeetCode (GraphQL), GitHub, AtCoder",
        "Scraping-based: CodeChef, GeeksforGeeks, HackerRank (Cheerio)",
        "Sync Service: orchestrates fetchers, bulkWrite to DailySubmissions, upserts UserStats",
        "3 cron jobs: Sync (30m) · Contest Refresh (2h) · Reminder Processor (5m)",
        "Resilience: exponential backoff (3 retries), HTML structure validation, per-platform rate limiting",
        "Adding new platform = 1 new fetcher module + register in map — zero changes to sync service",
    ], 1.5, 15)
    _page_number(s, 9, total)

    # ----------------------------------------------------------------
    # SLIDE 10 — AUTH & SECURITY
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _two_col(s, "Authentication & Security",
        [
            "JWT stored in localStorage, Bearer token in Authorization header",
            "Passwords hashed with bcrypt (12 rounds) — never logged or exposed",
            "Google & GitHub OAuth via Passport.js strategies",
            "Password reset: token emailed, expires in 1 hour",
            "Protected route middleware: verifies JWT, loads user, attaches to req",
        ],
        [
            "Rate limiting on authentication endpoints to prevent brute force",
            "HTTPS enforced in production",
            "CORS configured for frontend origin",
            "Graceful 401 handling in Axios interceptor (auto-logout)",
            "Account deletion cascades 5 related collections",
        ]
    )
    _page_number(s, 10, total)

    # ----------------------------------------------------------------
    # SLIDE 11 — DASHBOARD & VISUALIZATIONS
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Dashboard & Visualizations")
    _placeholder_img(s, Inches(0.8), Inches(1.5), Inches(6), Inches(3.0),
        "[Dashboard Screenshot — dashboard.html]")
    _bullet_lines(s, [
        "4 metric cards: Total Solved, CF Rating, Streak, Global Rank",
        "Each card: value + delta badge (weekly/monthly/percentile)",
        "GitHub-style Activity Heatmap: 365 cells + tooltips",
        "Platform Overview: color-coded progress bars",
        "Personalized greeting + Share Portfolio button",
        "Dark theme: #090d14 bg · #13d4f1 accent · Inter + JetBrains Mono",
    ], 1.5, 14)
    _page_number(s, 11, total)

    # ----------------------------------------------------------------
    # SLIDE 12 — PUBLIC PORTFOLIO
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Public Portfolio Page")
    _placeholder_img(s, Inches(7.0), Inches(1.5), Inches(5.5), Inches(3.0),
        "[Portfolio Screenshot — portfolio.html]")
    _bullet_lines(s, [
        "Shareable URL: /portfolio/:codefolioId — no authentication required",
        "Profile Hero: avatar, name, handle, bio, badge tags",
        "Stats Bar: Problems Solved · Max CF Rating · Day Streak · Global Rank · Platforms",
        "Topic Mastery: horizontal progress bars (DP 92%, Arrays 85%, Graphs 78%...)",
        "Achievement badges grid (200+ streak, 500+/1000+ solved, etc.)",
        "PDF Export: one-click download for recruiters",
    ], 1.5, 14)
    _page_number(s, 12, total)

    # ----------------------------------------------------------------
    # SLIDE 13 — LEADERBOARD
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Global Leaderboard")
    _placeholder_img(s, Inches(0.8), Inches(1.5), Inches(6), Inches(3.0),
        "[Leaderboard Screenshot — leaderboard.html]")
    _bullet_lines(s, [
        "Podium: #1 Gold (crown + glow) · #2 Silver · #3 Bronze",
        "Filter tabs: Global, LeetCode, Codeforces, CodeChef, Friends",
        "Table: Rank · Coder · Score · Solved · CF Rating · Streak · Change",
        "Rank change color-coded: green (+), red (−), gray (0)",
        "Current user row highlighted with cyan border + 'You' tag",
        "Search (debounced) + pagination (20/page)",
    ], 1.5, 14)
    _page_number(s, 13, total)

    # ----------------------------------------------------------------
    # SLIDE 14 — CONTEST CALENDAR
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Contest Calendar & Reminders")
    _placeholder_img(s, Inches(7.0), Inches(1.5), Inches(5.5), Inches(3.0),
        "[Contests Screenshot — contest.html]")
    _bullet_lines(s, [
        "Filter tabs: All Contests, LeetCode, Codeforces",
        "Contest cards: platform dot · name · UPCOMING badge",
        "Real-time countdown: Xd Yh Zm (updates every second)",
        "Actions: Set/Remove Reminder + Register (opens platform URL)",
        "Reminder toggle → info bar: notified 1 hour before start",
        "Sidebar badge shows upcoming contest count",
        "Backend: cron every 5 min → Nodemailer sends email reminders",
    ], 1.5, 14)
    _page_number(s, 14, total)

    # ----------------------------------------------------------------
    # SLIDE 15 — PLATFORM ANALYTICS & SETTINGS
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _two_col(s, "Platform Analytics & Settings",
        [
            "Platforms Page: filter pills (CF, CC, AtCoder, HR)",
            "Metric cards: Total Questions, Total Active Days",
            "Activity Heatmap (per-platform view)",
            "Contest Ratings: rank + max rating + sparkline",
            "Topic Wise Distribution: horizontal stacked bars",
        ],
        [
            "Settings: 4 tabs — Basic Info, Profile, Platforms, Account",
            "Account (default): CodeFolio ID + Email + Update Password",
            "Delete (red, confirmation) · Save (green) buttons",
            "Platforms tab: connect/disconnect with handle validation",
            "Cascading delete removes user + all related data",
        ]
    )
    _page_number(s, 15, total)

    # ----------------------------------------------------------------
    # SLIDE 16 — LANDING PAGE & CREDITS
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Landing Page & Academic Credits")
    _placeholder_img(s, Inches(0.8), Inches(1.4), Inches(6), Inches(2.8),
        "[Landing Screenshot — homepage.html]")
    _bullet_lines(s, [
        "Hero: 'One Dashboard for Your Entire Coding Journey' + gradient headline",
        "Stats: 50K+ Coders · 8 Platforms · 2.4M+ Submissions",
        "Demo Profile Preview: rotated card with real metrics",
        "Features: Multi-Platform Sync · Deep Analytics · Contest Reminders",
        "Footer 'Meet Us': Supervisor card + Developer card with contact info",
        "Supervisor: Dr. A.H.M. Kamal, Professor, CSE, JKKNIU",
        "Developer: MD. Maruf Hossain, Session 2021-22, CSE, JKKNIU",
    ], 4.4, 14)
    _page_number(s, 16, total)

    # ----------------------------------------------------------------
    # SLIDE 17 — TESTING, DEPLOYMENT & RESULTS
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _bg(s, C["bg"])
    _title_bar(s, "Testing, Deployment & Results")
    _bullet_lines(s, [
        "Unit tests: auth middleware, fetchers (mock responses), Mongoose model validation",
        "Integration tests: sync pipeline (mongodb-memory-server), API endpoints (Postman)",
        "Manual UI tests: Chrome/Firefox/Edge × mobile/tablet/desktop viewports",
        "Performance: 10,000 synthetic users — leaderboard queries < 500ms",
        "CI/CD: GitHub Actions → Vercel (frontend) + Render (backend) + MongoDB Atlas",
        "All 15 development phases integrated — fully functional production deployment",
        "Live application accessible at [URL — to be added after deployment]",
    ])
    _page_number(s, 17, total)

    # ----------------------------------------------------------------
    # SLIDE 18 — CONCLUSION, LIMITATIONS & FUTURE WORK
    # ----------------------------------------------------------------
    s = prs.slides.add_slide(layout)
    _two_col(s, "Conclusion, Limitations & Future Work",
        [
            "✓ 8 core features — auth, aggregation, viz, portfolio, leaderboard, contests, settings, landing",
            "✓ 7-platform sync pipeline with automated cron jobs",
            "✓ Interactive visualizations: heatmap, rating trends, topic mastery",
            "✓ Public portfolio with badges, topic breakdown & PDF export",
            "✓ Global leaderboard with podium, search & rank tracking",
            "✓ Contest calendar with email reminders — production deployed",
        ],
        [
            "Limitations:",
            "  Third-party API rate limits & availability",
            "  Scraper fragility (HTML structure changes)",
            "  No real-time collaboration features",
            "",
            "Future Work:",
            "  TopCoder, Codewars, Exercism integration",
            "  Team / university leaderboards",
            "  Auto-deploy portfolio to GitHub Pages",
            "  AI-powered problem recommendations",
        ]
    )
    _page_number(s, 18, total)


def main():
    prs = Presentation()
    prs.slide_width = SLIDE_WIDTH
    prs.slide_height = SLIDE_HEIGHT
    build(prs)
    out = "CodeFolio_Defense.pptx"
    prs.save(out)
    print(f"Generated: {out} ({len(prs.slides)} slides)")


if __name__ == "__main__":
    main()
