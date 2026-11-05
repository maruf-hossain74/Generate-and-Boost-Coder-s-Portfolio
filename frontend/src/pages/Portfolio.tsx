import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import api from "../api/axios";
import type {
  PortfolioActivityPayload,
  PortfolioPayload,
  PortfolioRatingHistoriesPayload,
} from "../api/types";
import { KpiStrip } from "../components/portfolio/KpiStrip";
import { SkillSection } from "../components/portfolio/SkillSection";
import { PlatformsSection } from "../components/portfolio/PlatformsSection";
import { ActivitySection } from "../components/portfolio/ActivitySection";
import { Sidebar } from "../components/portfolio/Sidebar";
import { formatRelativeTime } from "../components/portfolio/platformMeta";
import { useAuth } from "../context/AuthContext";

interface BadgeDef {
  id: string;
  name: string;
  icon: string;
  description: string;
  earned: boolean;
}

const BADGE_DEFS: Array<Omit<BadgeDef, "earned">> = [
  { id: "solved50", name: "Problem Solver I", icon: "🔥", description: "Solved 50+ problems" },
  { id: "solved100", name: "Problem Solver II", icon: "⚡", description: "Solved 100+ problems" },
  { id: "solved250", name: "Problem Solver III", icon: "🌟", description: "Solved 250+ problems" },
  { id: "solved500", name: "Problem Solver IV", icon: "🏆", description: "Solved 500+ problems" },
  { id: "streak30", name: "Consistency I", icon: "📅", description: "30+ day streak" },
  { id: "streak100", name: "Consistency II", icon: "💎", description: "100+ day streak" },
  { id: "platforms5", name: "Platform Explorer", icon: "🌐", description: "Connected 5+ platforms" },
];

export default function Portfolio() {
  const { cpfolioId: routeId } = useParams<{ cpfolioId: string }>();
  const { user: authUser, loading: authLoading } = useAuth();
  const effectiveId = routeId || authUser?.cpfolioId || null;
  const navigate = useNavigate();
  const exportRef = useRef<HTMLDivElement>(null);

  const [data, setData] = useState<PortfolioPayload | null>(null);
  const [histories, setHistories] = useState<PortfolioRatingHistoriesPayload["histories"]>({});
  const [activity, setActivity] = useState<PortfolioActivityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!effectiveId) {
      setLoading(false);
      return;
    }
    let alive = true;
    const controller = new AbortController();

    (async () => {
      try {
        setLoading(true);
        setError(null);
        const [portfolioRes, historyRes, activityRes] = await Promise.all([
          api.get(`/user/portfolio/${effectiveId}`, { signal: controller.signal }),
          api.get(`/user/portfolio/${effectiveId}/rating-history`, { signal: controller.signal }).catch(() => null),
          api.get(`/user/portfolio/${effectiveId}/activity`, { signal: controller.signal }).catch(() => null),
        ]);
        if (!alive) return;
        setData(portfolioRes.data as PortfolioPayload);
        if (historyRes?.data) {
          setHistories((historyRes.data as PortfolioRatingHistoriesPayload).histories || {});
        }
        if (activityRes?.data) {
          setActivity(activityRes.data as PortfolioActivityPayload);
        }
      } catch (err: unknown) {
        if (!alive || (err as { code?: string })?.code === "ERR_CANCELED") return;
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          setError("user_not_found");
        } else {
          setError("load_failed");
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
      controller.abort();
    };
  }, [effectiveId]);

  const portfolioUrl = `${window.location.origin}/portfolio/${effectiveId || ""}`;

  const earnedBadgeDefs = useMemo<BadgeDef[]>(() => {
    const s = data?.stats;
    return BADGE_DEFS.map((b) => ({
      ...b,
      earned:
        (b.id === "solved50" && (s?.totalSolved || 0) >= 50) ||
        (b.id === "solved100" && (s?.totalSolved || 0) >= 100) ||
        (b.id === "solved250" && (s?.totalSolved || 0) >= 250) ||
        (b.id === "solved500" && (s?.totalSolved || 0) >= 500) ||
        (b.id === "streak30" && (s?.bestStreak || 0) >= 30) ||
        (b.id === "streak100" && (s?.bestStreak || 0) >= 100) ||
        (b.id === "platforms5" && (s?.platformsConnected || 0) >= 5),
    }));
  }, [data]);

  const handleExport = async () => {
    if (!exportRef.current || exporting) return;
    try {
      setExporting(true);
      const canvas = await html2canvas(exportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#090d14",
      });
      const img = canvas.toDataURL("image/png");
      const pdf = new jsPDF({ orientation: "p", unit: "pt", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const imgHeight = (canvas.height * pageWidth) / canvas.width;
      pdf.addImage(img, "PNG", 0, 0, pageWidth, imgHeight);
      pdf.save(`cpfolio-${effectiveId || "profile"}.pdf`);
    } catch (err) {
      console.error("PDF export failed:", err);
    } finally {
      setExporting(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-app-bg text-text-muted">
        Loading portfolio…
      </div>
    );
  }

  if (!effectiveId && !error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-app-bg px-4">
        <p className="text-lg text-text-primary">Choose your CPFolio ID first</p>
        <p className="text-sm text-text-muted">
          Your portfolio is published at <span className="font-mono">/portfolio/&lt;id&gt;</span> — pick an ID to activate it.
        </p>
        <button
          type="button"
          onClick={() => navigate("/settings")}
          className="mt-2 rounded-md bg-accent-cyan px-4 py-2 text-sm font-semibold text-bg transition-opacity hover:opacity-90"
        >
          Go to Settings
        </button>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-app-bg px-4">
        <p className="text-lg text-text-primary">
          {error === "user_not_found" ? "No CPFolio found." : "Could not load portfolio."}
        </p>
        <p className="text-sm text-text-muted">
          {error === "user_not_found"
            ? "Check the link — the ID may be misspelled."
            : "Please try again later."}
        </p>
        <button
          type="button"
          onClick={() => navigate("/")}
          className="mt-2 rounded-md border border-border px-4 py-2 text-sm text-text-secondary hover:border-accent-cyan hover:text-text-primary"
        >
          Go to CPFolio
        </button>
      </div>
    );
  }

  const { user, stats, platforms, topicMastery } = data;
  const lastSyncedAt = platforms
    .map((p) => p.lastSyncedAt)
    .filter(Boolean)
    .sort()
    .at(-1) as string | null | undefined;

  return (
    <div className="min-h-screen bg-app-bg">
      <div ref={exportRef} className="mx-auto flex min-h-screen flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-7 w-7 place-items-center rounded-md bg-accent-cyan font-mono text-sm font-bold text-bg">
              C
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold text-text-primary">cpfolio.app</div>
              <div className="font-mono text-[11px] text-text-muted">{portfolioUrl.replace(/^https?:\/\//, "")}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="rounded-md bg-accent-cyan px-3 py-1.5 text-[13px] font-semibold text-bg transition-opacity hover:opacity-90"
          >
            Dashboard
          </button>
        </header>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-6 p-4 sm:p-6 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <Sidebar
              user={user}
              platforms={platforms}
              portfolioUrl={portfolioUrl}
              onExport={handleExport}
            />
            {/* Earned badges */}
            <div className="mt-6">
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                Badges
              </h3>
              <div className="flex flex-wrap gap-2">
                {earnedBadgeDefs.map((b) => (
                  <div
                    key={b.id}
                    title={`${b.name} — ${b.description}`}
                    className={`rounded-md border px-2.5 py-1.5 text-[12px] ${
                      b.earned
                        ? "border-accent-cyan/40 bg-accent-cyan/5 text-text-primary"
                        : "border-border text-text-muted opacity-50"
                    }`}
                  >
                    <span className="mr-1">{b.icon}</span>
                    {b.name}
                  </div>
                ))}
              </div>
            </div>
            {/* Sync note */}
            <p className="mt-4 text-[11px] text-text-muted">
              Last synced {formatRelativeTime(lastSyncedAt)} · data refreshes on manual sync
            </p>
          </div>

          <div className="flex flex-col gap-6 lg:col-span-2">
            <KpiStrip
              earnedPoints={stats.earnedPoints || 0}
              totalSolved={stats.totalSolved || 0}
              dayStreak={stats.dayStreak || 0}
              bestStreak={stats.bestStreak || 0}
              globalRank={stats.globalRank || 0}
              rankPercentile={stats.rankPercentile || 0}
              platformsConnected={stats.platformsConnected || 0}
              lastSyncedAt={lastSyncedAt}
            />

            <SkillSection
              topicMastery={topicMastery}
              difficultySplit={stats.difficultySplit}
              platforms={platforms}
            />

            <PlatformsSection platforms={platforms} histories={histories} />

            {activity && <ActivitySection activity={activity} />}
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t border-border px-4 py-4 text-center text-[11px] text-text-muted sm:px-6">
          Curated by CPFolio · {platforms.length} platform{platforms.length === 1 ? "" : "s"} ·
          earned points × rating &amp; consistency · last synced{" "}
          {formatRelativeTime(lastSyncedAt)}
        </footer>
      </div>

      {exporting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-app-bg/80 text-text-primary">
          Exporting PDF…
        </div>
      )}
    </div>
  );
}
