import { useState, useEffect, useRef } from "react";
import { Copy, Check, Facebook, Twitter, Linkedin, Send, Mail, MessageCircle, Share2 } from "lucide-react";
import { useAuth } from "@/providers/AuthContext";
import api from "@/lib/api/client";
import type { DashboardPayload, PortfolioActivityPayload } from "@/lib/api/types";
import { ActivitySection } from "@/features/portfolio/components/ActivitySection";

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
  const [activity, setActivity] = useState<PortfolioActivityPayload | null>(null);
  const [activityYear, setActivityYear] = useState<number | null>(2026);
  const [activityLoading, setActivityLoading] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const shareRef = useRef<HTMLDivElement>(null);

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

  // A manual navbar sync should refresh the open dashboard in place.
  useEffect(() => {
    const handleSynced = () => setRefreshToken((token) => token + 1);
    window.addEventListener("cpfolio:synced", handleSynced);
    return () => window.removeEventListener("cpfolio:synced", handleSynced);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      try {
        const dashboardRes = await api.get<DashboardPayload>("/stats/dashboard");
        if (!cancelled) {
          setStats(dashboardRes.data.stats);
          setPlatforms(dashboardRes.data.platforms);
        }
      } catch {
        /* silenty fail */
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchData();
    return () => { cancelled = true; };
  }, [refreshToken]);

  // Same Activity payload as the portfolio page, so the heatmap, year
  // dropdown and monthly bars stay identical across both views.
  useEffect(() => {
    const cpfolioId = user?.cpfolioId;
    if (!cpfolioId) return;
    let alive = true;
    const controller = new AbortController();
    const query = activityYear ? `?year=${activityYear}` : "";

    setActivityLoading(true);
    api
      .get(`/user/portfolio/${cpfolioId}/activity${query}`, { signal: controller.signal })
      .then((res) => {
        if (alive && res.data) setActivity(res.data as PortfolioActivityPayload);
      })
      .catch(() => {
        /* non-fatal: keep the previous year on screen */
      })
      .finally(() => {
        if (alive) setActivityLoading(false);
      });

    return () => {
      alive = false;
      controller.abort();
    };
  }, [user?.cpfolioId, activityYear, refreshToken]);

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

  // GitHub is a project showcase, not a solved-problem platform.
  const sortedPlatforms = platforms
    .filter((p) => p.name !== "github")
    .sort((a, b) => b.solved - a.solved || a.name.localeCompare(b.name));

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
        <div className="min-w-0 lg:col-span-2">
          {activity ? (
            <ActivitySection
              activity={activity}
              loading={activityLoading}
              onYearChange={setActivityYear}
            />
          ) : (
            <div className="rounded-2xl border border-gray-800 bg-panel-bg p-6">
              <p className="text-sm font-semibold">Activity</p>
              <p className="mt-2 text-xs text-text-muted">
                {activityLoading ? "Loading activity..." : "No activity recorded yet."}
              </p>
            </div>
          )}
        </div>
        <div className="bg-panel-bg p-6 rounded-2xl border border-gray-800">
          <p className="text-sm font-semibold mb-4">Platform Overview</p>
          {sortedPlatforms.length === 0 ? (
            <p className="text-text-muted text-xs">No platforms connected yet.</p>
          ) : (
            <div className="space-y-5">
              {sortedPlatforms.map((p) => (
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
