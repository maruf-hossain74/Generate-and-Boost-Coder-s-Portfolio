import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "@/lib/api/client";
import type {
  PortfolioActivityPayload,
  PortfolioPayload,
  PortfolioRatingHistoriesPayload,
} from "@/lib/api/types";
import { KpiStrip } from "@/features/portfolio/components/KpiStrip";
import { SkillSection } from "@/features/portfolio/components/SkillSection";
import { PlatformsSection } from "@/features/portfolio/components/PlatformsSection";
import { ActivitySection } from "@/features/portfolio/components/ActivitySection";
import { Sidebar } from "@/features/portfolio/components/Sidebar";
import { formatRelativeTime } from "@/features/portfolio/lib/format";
import { useAuth } from "@/providers/AuthContext";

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
  // Public share link (/portfolio/:cpfolioId) has no app navbar above it.
  const isPublicView = Boolean(routeId);
  const navigate = useNavigate();
  const exportRef = useRef<HTMLDivElement>(null);

  const [data, setData] = useState<PortfolioPayload | null>(null);
  const [histories, setHistories] = useState<PortfolioRatingHistoriesPayload["histories"]>({});
  const [activity, setActivity] = useState<PortfolioActivityPayload | null>(null);
  const [activityYear, setActivityYear] = useState<number | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!effectiveId) {
      setLoading(false);
      return;
    }
    // A different portfolio starts from its current-year activity again.
    setActivityYear(null);
    setActivity(null);
    let alive = true;
    const controller = new AbortController();

    (async () => {
      try {
        setLoading(true);
        setError(null);
        const portfolioRes = await api.get(`/user/portfolio/${effectiveId}`, {
          signal: controller.signal,
        });
        if (!alive) return;
        setData(portfolioRes.data as PortfolioPayload);
        setLoading(false);

        // Secondary data (charts) loads after first paint; non-fatal.
        const historyRes = await api
          .get(`/user/portfolio/${effectiveId}/rating-history`, { signal: controller.signal })
          .catch(() => null);
        if (!alive) return;
        if (historyRes?.data) {
          setHistories((historyRes.data as PortfolioRatingHistoriesPayload).histories || {});
        }
      } catch (err: unknown) {
        if (!alive || (err as { code?: string })?.code === "ERR_CANCELED") return;
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          setError("user_not_found");
        } else {
          setError("load_failed");
        }
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
      controller.abort();
    };
  }, [effectiveId]);

  // Activity is fetched separately so switching years does not reload the page.
  useEffect(() => {
    if (!effectiveId) return;
    let alive = true;
    const controller = new AbortController();
    const query = activityYear ? `?year=${activityYear}` : "";

    setActivityLoading(true);
    api
      .get(`/user/portfolio/${effectiveId}/activity${query}`, { signal: controller.signal })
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
  }, [effectiveId, activityYear]);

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
      const { default: jsPDF } = await import("jspdf");
      const html2canvas = (await import("html2canvas")).default;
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

  if (loading || (!routeId && authLoading)) {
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
      <div ref={exportRef} className="flex min-h-screen flex-col">
        {/* Body */}
        <div className="mx-auto grid w-full max-w-[1280px] flex-1 grid-cols-1 gap-9 p-5 sm:p-7 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          <div
            className={`flex flex-col [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:sticky lg:top-6 lg:self-start lg:overflow-y-auto lg:overscroll-contain ${
              isPublicView
                ? "lg:max-h-[calc(100dvh-3rem)]"
                : "lg:max-h-[calc(100dvh-6.5rem)]"
            }`}
          >
            <Sidebar
              user={user}
              platforms={platforms}
              portfolioUrl={portfolioUrl}
              onExport={handleExport}
              badges={earnedBadgeDefs}
            />
            {/* Sync note */}
            <p className="mt-5 text-[11px] leading-relaxed text-text-muted">
              Last synced {formatRelativeTime(lastSyncedAt)} · data refreshes on manual sync
            </p>
          </div>

          <div className="flex min-w-0 flex-col gap-9">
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

            {activity && (
              <ActivitySection
                activity={activity}
                loading={activityLoading}
                onYearChange={setActivityYear}
              />
            )}
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t border-border px-5 py-[22px] text-center text-[12px] text-text-muted sm:px-7">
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
