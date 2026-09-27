import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Star, Share2, FileText, Copy, Check, TrendingUp, ChevronDown, ChevronUp } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";
import Logo from "../components/Logo";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

const PLATFORM_LABELS = {
  leetcode: "LeetCode",
  codeforces: "Codeforces",
  hackerrank: "HackerRank",
  codechef: "CodeChef",
  atcoder: "AtCoder",
  geeksforgeeks: "GeeksforGeeks",
  github: "GitHub",
};

const BADGE_DEFS = [
  { key: "dayStreak", min: 50, label: "50+ Day Streak", icon: "🔥" },
  { key: "dayStreak", min: 100, label: "100+ Day Streak", icon: "🔥" },
  { key: "dayStreak", min: 200, label: "200+ Day Streak", icon: "🔥" },
  { key: "totalSolved", min: 500, label: "500 Problems Solved", icon: "⭐" },
  { key: "totalSolved", min: 1000, label: "1,000 Problems Solved", icon: "⭐" },
  { key: "totalSolved", min: 2000, label: "2,000 Problems Solved", icon: "⭐" },
  { key: "maxCfRating", min: 1200, label: "Pupil on Codeforces", icon: "📈" },
  { key: "maxCfRating", min: 1400, label: "Specialist on Codeforces", icon: "📈" },
  { key: "maxCfRating", min: 1600, label: "Expert on Codeforces", icon: "📈" },
  { key: "maxCfRating", min: 1900, label: "Candidate Master", icon: "📈" },
  { key: "globalRank", min: 10000, label: "Top 10K Globally", icon: "🌍" },
  { key: "globalRank", min: 5000, label: "Top 5K Globally", icon: "🌍" },
  { key: "globalRank", min: 1000, label: "Top 1K Globally", icon: "🌍" },
  { key: "platformsConnected", min: 3, label: "Multi-Platform Coder", icon: "🔗" },
  { key: "platformsConnected", min: 5, label: "Full Stack Coder", icon: "🔗" },
  { key: "platformsConnected", min: 7, label: "Platform Conqueror", icon: "🔗" },
];

function computeBadges(stats) {
  if (!stats) return [];
  const earned = [];
  for (const b of BADGE_DEFS) {
    const val = stats[b.key];
    if (val !== undefined && val >= b.min) {
      earned.push(b);
    }
  }
  const seen = new Set();
  return earned.filter((b) => {
    const key = b.key + b.min;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export default function Portfolio() {
  const { codefolioId } = useParams();
  const { user: authUser } = useAuth();
  const navigate = useNavigate();
  const portfolioRef = useRef(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [pdfExporting, setPdfExporting] = useState(false);

  const targetId = codefolioId || authUser?.codefolioId;

  useEffect(() => {
    if (!targetId) {
      setLoading(false);
      setError("No user specified");
      return;
    }
    let cancelled = false;
    async function fetchPortfolio() {
      try {
        const res = await api.get(`/user/portfolio/${targetId}`);
        if (!cancelled) setData(res.data);
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.error || "User not found");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchPortfolio();
    return () => { cancelled = true; };
  }, [targetId]);

  const handleShare = async () => {
    const url = `${window.location.origin}/portfolio/${targetId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  const handleExportPDF = async () => {
    setPdfExporting(true);
    try {
      const { default: jsPDF } = await import("jspdf");
      const html2canvas = (await import("html2canvas")).default;
      const element = portfolioRef.current;
      if (!element) return;
      const canvas = await html2canvas(element, {
        backgroundColor: "#090d14",
        scale: 2,
      });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
      pdf.save(`${targetId || "portfolio"}-codefolio.pdf`);
    } catch {
      /* PDF export failed silently */
    } finally {
      setPdfExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-app-bg flex items-center justify-center">
        <p className="text-text-muted">Loading portfolio...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-app-bg flex items-center justify-center">
        <div className="text-center">
          <p className="text-text-muted mb-4">{error || "Portfolio not found"}</p>
          <Link to="/" className="text-accent-cyan hover:underline">Go home</Link>
        </div>
      </div>
    );
  }

  const { user, stats, platforms, topicMastery } = data;
  const badges = computeBadges(stats);
  const isOwn = authUser?._id === user._id;

  return (
    <div className="min-h-screen bg-app-bg p-6 lg:p-10 max-w-6xl mx-auto" ref={portfolioRef}>
      <header className="flex justify-between items-center mb-12">
        <Logo className="h-8 w-auto" />
        <div className="space-x-4">
          {authUser ? (
            <Link to="/dashboard" className="bg-gray-800 px-4 py-2 rounded-lg text-sm hover:bg-gray-700 transition">
              Dashboard
            </Link>
          ) : (
            <>
              <Link to="/" className="bg-gray-800 px-4 py-2 rounded-lg text-sm hover:bg-gray-700 transition">
                Portfolios
              </Link>
              <Link to="/login" className="bg-accent-cyan text-body-text px-4 py-2 rounded-lg text-sm font-bold hover:bg-cyan-400 transition">
                Sign In
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="flex flex-col sm:flex-row items-center sm:items-start gap-6 mb-12">
        <div className="w-24 h-24 rounded-full border-4 border-gray-800 bg-gray-700 flex items-center justify-center text-3xl font-bold shrink-0">
          {user.avatar ? (
            <img src={user.avatar} alt="" className="w-full h-full rounded-full object-cover" />
          ) : (
            (user.displayName || "U").charAt(0).toUpperCase()
          )}
        </div>
        <div className="text-center sm:text-left">
          <h1 className="text-3xl font-bold">{user.displayName || "Unknown"}</h1>
          <p className="text-text-muted mt-1">
            @{user.codefolioId || "user"} &bull; Competitive Programmer
          </p>
          {user.bio && (
            <p className="text-text-muted text-sm mt-2 max-w-lg">{user.bio}</p>
          )}
          <div className="flex flex-wrap gap-2 mt-3 justify-center sm:justify-start">
            {user.badges?.length > 0 ? (
              user.badges.map((b, i) => (
                <span
                  key={i}
                  className="bg-accent-cyan/10 text-accent-cyan px-3 py-1 rounded-full text-xs border border-accent-cyan/20"
                >
                  {b}
                </span>
              ))
            ) : (
              <>
                <span className="bg-accent-cyan/10 text-accent-cyan px-3 py-1 rounded-full text-xs border border-accent-cyan/20">
                  Competitive Programmer
                </span>
                <span className="bg-accent-purple/10 text-accent-purple px-3 py-1 rounded-full text-xs border border-accent-purple/20">
                  Open Source
                </span>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 bg-sidebar-bg p-6 lg:p-8 rounded-2xl border border-gray-800 mb-6">
        <StatItem value={stats.totalSolved?.toLocaleString() || "0"} label="Total Solved" color="text-accent-cyan" />
        <StatItem value={stats.bestStreak?.toString() || "0"} label="Max Streak" color="text-accent-orange" />
        <StatItem value={stats.dayStreak?.toString() || "0"} label="Current Streak" color="text-accent-orange" />
        <StatItem value={stats.globalRank ? `#${stats.globalRank.toLocaleString()}` : "—"} label="Global Rank" color="text-accent-purple" />
        <StatItem value={stats.platformsConnected?.toString() || "0"} label="Platforms" color="text-accent-green" />
      </div>

      {platforms && platforms.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          {platforms.map((p) => {
            const platLabel = PLATFORM_LABELS[p.platform] || p.platform;
            return (
              <PlatformBlock
                key={p.platform}
                platform={p}
                platLabel={platLabel}
                dayStreak={p.dayStreak}
                bestStreak={p.bestStreak}
                targetId={targetId}
              />
            );
          })}
        </div>
      )}

      <div className="flex gap-3 mb-8 justify-center sm:justify-start">
        <button
          onClick={handleShare}
          className="flex items-center gap-2 bg-accent-cyan/10 text-accent-cyan px-4 py-2 rounded-lg text-sm font-bold border border-accent-cyan/20 hover:bg-accent-cyan/20 transition"
        >
          {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
          {copied ? "Copied!" : "Share Portfolio"}
        </button>
        <button
          onClick={handleExportPDF}
          disabled={pdfExporting}
          className="flex items-center gap-2 bg-gray-800 text-text-muted px-4 py-2 rounded-lg text-sm font-bold border border-gray-700 hover:bg-gray-700 transition disabled:opacity-50"
        >
          <FileText className="w-4 h-4" /> {pdfExporting ? "Exporting..." : "Export PDF"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-sidebar-bg p-6 rounded-2xl border border-gray-800">
          <h2 className="font-bold mb-6">Topic Mastery</h2>
          {(!topicMastery || topicMastery.length === 0) ? (
            <p className="text-text-muted text-sm">No topic data available yet. Connect platforms to see your topic breakdown.</p>
          ) : (
            <div className="space-y-4">
              {topicMastery.map((t) => (
                <div key={t.name}>
                  <div className="flex justify-between text-xs mb-1">
                    <span>{t.name}</span>
                    <span className="text-text-muted">{t.percentage}%</span>
                  </div>
                  <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent-cyan rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(t.percentage, 1)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-sidebar-bg p-6 rounded-2xl border border-gray-800">
          <h2 className="font-bold mb-6">Achievements & Badges</h2>
          {badges.length === 0 ? (
            <p className="text-text-muted text-sm">No badges earned yet. Start solving problems to unlock achievements!</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {badges.map((b) => (
                <div
                  key={b.key + b.min}
                  className="p-4 border border-gray-700 rounded-xl hover:border-accent-cyan transition-all cursor-pointer text-center"
                >
                  <div className="text-2xl mb-2">{b.icon}</div>
                  <p className="text-xs font-bold">{b.label}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PlatformBlock({ platform, platLabel, dayStreak, bestStreak, targetId }) {
  const [showChart, setShowChart] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingChart, setLoadingChart] = useState(false);

  const fetchHistory = async () => {
    if (history.length > 0) {
      setShowChart(!showChart);
      return;
    }
    setLoadingChart(true);
    setShowChart(true);
    try {
      const res = await api.get(`/user/portfolio/${targetId}/rating-history/${platform.platform}`);
      setHistory(res.data.history || []);
    } catch {
      setHistory([]);
    } finally {
      setLoadingChart(false);
    }
  };

  return (
    <div className="bg-sidebar-bg p-5 rounded-2xl border border-gray-800">
      <h3 className="text-sm font-bold mb-3 uppercase tracking-wider text-accent-cyan">{platLabel}</h3>
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-text-muted">Problems Solved</span>
          <span className="font-mono font-bold">{platform.totalSolved?.toLocaleString() || "0"}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-text-muted">Max Rating</span>
          <span className="font-mono font-bold text-accent-purple">{platform.maxRating || "—"}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-text-muted">Current Rating</span>
          <span className="font-mono text-text-muted">{platform.rating || "—"}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-text-muted">Current Streak</span>
          <span className="font-mono text-accent-orange">{dayStreak || "0"}d</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-text-muted">Max Streak</span>
          <span className="font-mono text-text-muted">{bestStreak || "0"}d</span>
        </div>
      </div>
      {(platform.maxRating > 0 || platform.rating > 0) && (
        <div className="mt-3 pt-3 border-t border-gray-800">
          <button
            onClick={fetchHistory}
            className="flex items-center gap-1 text-xs text-text-muted hover:text-accent-cyan transition-colors"
          >
            <TrendingUp className="w-3 h-3" />
            <span>Rating History</span>
            {showChart ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          {showChart && (
            <div className="mt-3">
              {loadingChart ? (
                <p className="text-xs text-text-muted">Loading...</p>
              ) : history.length > 0 ? (
                <ResponsiveContainer width="100%" height={120}>
                  <LineChart data={history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" hide />
                    <YAxis domain={["dataMin - 50", "dataMax + 50"]} hide />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#1a2235",
                        border: "1px solid rgba(255,255,255,0.1)",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                      labelFormatter={(label) => new Date(label).toLocaleDateString()}
                    />
                    <Line
                      type="monotone"
                      dataKey="rating"
                      stroke="#13d4f1"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-xs text-text-muted">No rating history data available yet.</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatItem({ value, label, color }) {
  return (
    <div className="text-center">
      <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
      <p className="text-xs text-text-muted mt-1">{label}</p>
    </div>
  );
}
