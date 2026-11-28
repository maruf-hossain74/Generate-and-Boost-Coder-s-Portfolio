import { useState, useEffect, useRef } from "react";
import { Copy, Check, Facebook, Twitter, Linkedin, Send, Mail, MessageCircle, Share2 } from "lucide-react";
import { useAuth } from "@/providers/AuthContext";
import api from "@/lib/api/client";
import type { DashboardPayload, HeatmapPayload, HeatmapPoint } from "@/lib/api/types";

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function Heatmap({ data, year }: { data: HeatmapPoint[]; year: number }) {
  const startDate = new Date(year, 0, 1);
  const startDay = startDate.getDay();
  const daysInYear = (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 366 : 365;
  const map: Record<string, number> = {};
  for (const s of data) {
    map[s.date] = s.count;
  }
  const maxCount = Math.max(...data.map((s) => s.count), 1);

  const totalDays = startDay + daysInYear;
  const weeks = Math.ceil(totalDays / 7);
  const monthPositions: { label: string; col: number }[] = [];
  let lastMonth = -1;

  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const dayIndex = w * 7 + d;
      const date = new Date(year, 0, 1 + dayIndex - startDay);
      const month = date.getMonth();
      if (month !== lastMonth && date.getDate() <= 7) {
        monthPositions.push({ label: MONTH_LABELS[month], col: w });
        lastMonth = month;
      }
    }
  }

  const colors = [
    "bg-gray-800",
    "bg-green-900/60",
    "bg-green-700",
    "bg-green-500",
    "bg-green-400",
  ];

  const getLevel = (count: number) => {
    if (count <= 0) return 0;
    const ratio = count / maxCount;
    if (ratio > 0.66) return 4;
    if (ratio > 0.33) return 3;
    if (ratio > 0.1) return 2;
    return 1;
  };

  return (
    <div>
      <div className="flex gap-0.5 overflow-x-auto pb-2">
        {monthPositions.map((m, i) => (
          <div
            key={i}
            className="text-[10px] text-text-muted"
            style={{ marginLeft: i === 0 ? 0 : `${(m.col - (monthPositions[i - 1]?.col || 0)) * 16 - 8}px` }}
          >
            {m.label}
          </div>
        ))}
      </div>
      <div className="flex gap-0.5 overflow-x-auto">
        {Array.from({ length: weeks }, (_, w) => (
          <div key={w} className="flex flex-col gap-0.5">
            {Array.from({ length: 7 }, (_, d) => {
              const dayIndex = w * 7 + d;
              const date = new Date(year, 0, 1 + dayIndex - startDay);
              const key = toLocalDateStr(date);
              const count = map[key] || 0;
              const level = getLevel(count);
              return (
                <div key={key} className="group relative">
                  <div className={`w-3 h-3 rounded-sm ${colors[level]}`} />
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover:block bg-gray-900 text-body-text text-[10px] px-2 py-1 rounded whitespace-nowrap z-10 shadow-lg">
                    {count} submission{count !== 1 ? "s" : ""} on {key}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1 mt-2 text-[10px] text-text-muted">
        <span>Less</span>
        {colors.map((c) => (
          <div key={c} className={`w-3 h-3 rounded-sm ${c}`} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}

const PLATFORM_LABELS: Record<string, string> = {
  leetcode: "LeetCode",
  codeforces: "Codeforces",
  hackerrank: "HackerRank",
  codechef: "CodeChef",
  atcoder: "AtCoder",
  geeksforgeeks: "GeeksforGeeks",
  github: "GitHub",
  toph: "Toph",
};

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardPayload["stats"] | null>(null);
  const [platforms, setPlatforms] = useState<DashboardPayload["platforms"]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const shareRef = useRef<HTMLDivElement>(null);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    if (!shareOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (shareRef.current && !shareRef.current.contains(e.target as Node)) {
        setShareOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [shareOpen]);

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      try {
        const [dashboardRes, heatmapRes] = await Promise.all([
          api.get<DashboardPayload>("/stats/dashboard"),
          api.get<HeatmapPayload>("/stats/heatmap", { params: { year: currentYear } }),
        ]);
        if (!cancelled) {
          setStats(dashboardRes.data.stats);
          setPlatforms(dashboardRes.data.platforms);
          setHeatmap(heatmapRes.data.submissions || []);
        }
      } catch {
        /* silenty fail */
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchData();
    return () => { cancelled = true; };
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const portfolioUrl = user?.cpfolioId
    ? `${window.location.origin}/portfolio/${user.cpfolioId}`
    : "";

  const handleCopyLink = async () => {
    if (!portfolioUrl) return;
    try {
      await navigator.clipboard.writeText(portfolioUrl);
    } catch {
      /* ignore */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const shareText = "Check out my coding portfolio on CPFolio!";
  const shareLinks = portfolioUrl
    ? [
        {
          label: "Facebook",
          icon: Facebook,
          href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(portfolioUrl)}`,
        },
        {
          label: "X (Twitter)",
          icon: Twitter,
          href: `https://twitter.com/intent/tweet?url=${encodeURIComponent(portfolioUrl)}&text=${encodeURIComponent(shareText)}`,
        },
        {
          label: "LinkedIn",
          icon: Linkedin,
          href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(portfolioUrl)}`,
        },
        {
          label: "WhatsApp",
          icon: MessageCircle,
          href: `https://wa.me/?text=${encodeURIComponent(`${shareText} ${portfolioUrl}`)}`,
        },
        {
          label: "Telegram",
          icon: Send,
          href: `https://t.me/share/url?url=${encodeURIComponent(portfolioUrl)}&text=${encodeURIComponent(shareText)}`,
        },
        {
          label: "Email",
          icon: Mail,
          href: `mailto:?subject=${encodeURIComponent("My CPFolio Portfolio")}&body=${encodeURIComponent(`${shareText} ${portfolioUrl}`)}`,
        },
      ]
    : [];

  const metricCards = [
    {
      label: "TOTAL SOLVED",
      value: stats?.totalSolved?.toLocaleString() || "—",
      color: "text-accent-cyan",
      badge: stats?.totalSolved ? "+23 this week" : "",
    },
    {
      label: "EARNED POINTS",
      value: stats?.earnedPoints != null ? Math.round(stats.earnedPoints).toLocaleString() : "—",
      color: "text-accent-purple",
      badge: stats?.earnedPoints ? `Score: ${Math.round(stats.earnedPoints).toLocaleString()}` : "",
    },
    {
      label: "CURRENT STREAK",
      value: stats?.dayStreak?.toString() || "—",
      color: "text-accent-orange",
      badge: stats?.bestStreak ? `Best: ${stats.bestStreak}` : "",
    },
    {
      label: "GLOBAL RANK",
      value: stats?.globalRank ? `#${stats.globalRank}` : "—",
      color: "text-accent-purple",
      badge: stats?.globalRank ? "Globally ranked" : "",
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-text-muted">Loading dashboard...</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <h1 className="text-2xl font-bold text-body-text">
          {greeting}, {user?.displayName || "Coder"}
        </h1>
        {portfolioUrl && (
          <div className="relative" ref={shareRef}>
            <button
              onClick={() => setShareOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={shareOpen}
              className="bg-accent-cyan/10 text-accent-cyan px-4 py-2 rounded-lg text-sm font-bold border border-accent-cyan/20 hover:bg-accent-cyan/20 transition flex items-center gap-2"
            >
              <Share2 className="w-4 h-4" />
              Share Portfolio
            </button>

            {shareOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 rounded-xl border border-border-strong bg-panel-bg shadow-2xl z-50 overflow-hidden"
              >
                <button
                  onClick={handleCopyLink}
                  role="menuitem"
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left text-body-text hover:bg-subtle transition-colors"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-accent-green" />
                  ) : (
                    <Copy className="w-4 h-4 text-text-muted" />
                  )}
                  <span>{copied ? "Link copied!" : "Copy link"}</span>
                </button>

                <div className="h-px bg-border-dim" />

                {shareLinks.map(({ label, icon: Icon, href }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-body-text hover:bg-subtle transition-colors"
                    onClick={() => setShareOpen(false)}
                  >
                    <Icon className="w-4 h-4 text-text-muted" />
                    <span>{label}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {metricCards.map((m) => (
          <div
            key={m.label}
            className="bg-panel-bg p-6 rounded-2xl border border-gray-800"
          >
            <p className="text-text-muted text-xs tracking-wider">{m.label}</p>
            <p className={`text-3xl font-bold ${m.color} mt-2 font-mono`}>
              {m.value}
            </p>
            {m.badge && (
              <p className="text-text-muted text-xs mt-1">{m.badge}</p>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-panel-bg p-6 rounded-2xl border border-gray-800">
          <p className="text-sm font-semibold mb-4">Activity Heatmap</p>
          <Heatmap data={heatmap} year={currentYear} />
        </div>
        <div className="bg-panel-bg p-6 rounded-2xl border border-gray-800">
          <p className="text-sm font-semibold mb-4">Platform Overview</p>
          {platforms.length === 0 ? (
            <p className="text-text-muted text-xs">No platforms connected yet.</p>
          ) : (
            <div className="space-y-5">
              {platforms.map((p) => (
                <div key={p.name}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium">
                      {PLATFORM_LABELS[p.name] || p.name}
                    </span>
                    <span className="text-text-muted font-mono">
                      {p.solved.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${p.color} transition-all duration-500`}
                      style={{ width: `${Math.max(p.width, 2)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
