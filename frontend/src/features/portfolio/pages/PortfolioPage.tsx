import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "@/lib/api/client";
import type {
  PlatformCertification,
  PortfolioActivityPayload,
  PortfolioPayload,
  PortfolioRatingHistoriesPayload,
  PortfolioSubmissionsPayload,
} from "@/lib/api/types";
import { KpiStrip } from "@/features/portfolio/components/KpiStrip";
import { SkillSection } from "@/features/portfolio/components/SkillSection";
import { PlatformsSection } from "@/features/portfolio/components/PlatformsSection";
import { SubmissionsSection } from "@/features/portfolio/components/SubmissionsSection";
import { ActivitySection } from "@/features/portfolio/components/ActivitySection";
import { CertificationsSection } from "@/features/portfolio/components/CertificationsSection";
import { Sidebar, type SidebarBadge } from "@/features/portfolio/components/Sidebar";
import { formatRelativeTime } from "@/features/portfolio/lib/format";
import { platformLabel } from "@/features/portfolio/lib/meta";
import { useAuth } from "@/providers/AuthContext";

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
  const [submissions, setSubmissions] = useState<PortfolioSubmissionsPayload["submissions"]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<string | null>(null);
  const [activity, setActivity] = useState<PortfolioActivityPayload | null>(null);
  const [activityYear, setActivityYear] = useState<number | null>(2026);
  const [activityLoading, setActivityLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  /** Bumped after a manual navbar sync so the page re-fetches in place. */
  const [refreshToken, setRefreshToken] = useState(0);
  const hasDataRef = useRef(false);
  const lastPortfolioRef = useRef<string | null>(null);

  useEffect(() => {
    const handleSynced = () => setRefreshToken((token) => token + 1);
    window.addEventListener("cpfolio:synced", handleSynced);
    return () => window.removeEventListener("cpfolio:synced", handleSynced);
  }, []);

  useEffect(() => {
    if (!effectiveId) {
      setLoading(false);
      return;
    }
    // Only a different portfolio resets the on-screen state; a sync refresh
    // keeps the chosen year, platform and expanded feed.
    if (lastPortfolioRef.current !== effectiveId) {
      lastPortfolioRef.current = effectiveId;
      hasDataRef.current = false;
      setActivityYear(2026);
      setActivity(null);
      setSubmissions([]);
      setSelectedPlatform(null);
    }
    let alive = true;
    const controller = new AbortController();

    (async () => {
      try {
        if (!hasDataRef.current) setLoading(true);
        setError(null);
        const portfolioRes = await api.get(`/user/portfolio/${effectiveId}`, {
          signal: controller.signal,
        });
        if (!alive) return;
        setData(portfolioRes.data as PortfolioPayload);
        hasDataRef.current = true;
        setLoading(false);

        // Secondary data (charts + submissions) loads after first paint; non-fatal.
        setSubmissionsLoading(true);
        const [historyRes, submissionsRes] = await Promise.all([
          api
            .get(`/user/portfolio/${effectiveId}/rating-history`, { signal: controller.signal })
            .catch(() => null),
          api
            .get(`/user/portfolio/${effectiveId}/submissions`, { signal: controller.signal })
            .catch(() => null),
        ]);
        if (!alive) return;
        if (historyRes?.data) {
          setHistories((historyRes.data as PortfolioRatingHistoriesPayload).histories || {});
        }
        if (submissionsRes?.data) {
          setSubmissions(
            (submissionsRes.data as PortfolioSubmissionsPayload).submissions || []
          );
        }
        setSubmissionsLoading(false);
      } catch (err: unknown) {
        if (!alive || (err as { code?: string })?.code === "ERR_CANCELED") return;
        // A failed background refresh keeps the last good snapshot on screen.
        if (hasDataRef.current) {
          console.error("Portfolio refresh failed:", err);
          setSubmissionsLoading(false);
          return;
        }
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
  }, [effectiveId, refreshToken]);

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
  }, [effectiveId, activityYear, refreshToken]);

  const portfolioUrl = `${window.location.origin}/portfolio/${effectiveId || ""}`;

  // Real badges pulled from each platform's own profile sync (HackerRank
  // stars, CodeChef/Toph awards, LeetCode badges) — no derived/static list.
  // Groups are interleaved so the 3-card preview shows a mix of platforms.
  const sidebarBadges = useMemo<SidebarBadge[]>(() => {
    const groups = (data?.platforms ?? [])
      .map((p) =>
        (p.badges || []).map((b) => ({
          id: `${p.platform}:${b.id}`,
          name: b.name,
          description: b.description || `Earned on ${platformLabel(p.platform)}`,
          platform: p.platform,
          icon: b.icon,
          imageUrl: b.imageUrl,
          svg: b.svg,
          tier: b.tier,
          stars: b.stars,
          earnedAt: b.earnedAt,
        }))
      )
      .filter((group) => group.length > 0);

    const interleaved: SidebarBadge[] = [];
    const longest = Math.max(0, ...groups.map((group) => group.length));
    for (let i = 0; i < longest; i += 1) {
      for (const group of groups) {
        if (group[i]) interleaved.push(group[i]);
      }
    }
    return interleaved;
  }, [data]);

  // Verified certificates live on each platform row (HackerRank today).
  const certifications = useMemo<PlatformCertification[]>(
    () => (data?.platforms ?? []).flatMap((p) => p.certifications ?? []),
    [data]
  );

  // The Submissions feed follows the highlighted Platforms row (null = all).
  const selectedPlatformSubmissions = useMemo(
    () =>
      selectedPlatform
        ? submissions.filter((s) => s.platform === selectedPlatform)
        : submissions,
    [submissions, selectedPlatform]
  );

  const handlePlatformSelection = useCallback((platform: string | null) => {
    setSelectedPlatform(platform);
  }, []);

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
  // GitHub is linked for project showcase only — it is not a solved-problem
  // platform, so it stays out of the Platforms table and solved bars.
  const solvedPlatforms = platforms.filter((p) => p.platform !== "github");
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
              badges={sidebarBadges}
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
              platforms={solvedPlatforms}
            />

            <PlatformsSection
              platforms={solvedPlatforms}
              histories={histories}
              onSelectionChange={handlePlatformSelection}
            />

            <SubmissionsSection
              submissions={selectedPlatformSubmissions}
              platform={selectedPlatform}
              loading={submissionsLoading}
            />

            {activity && (
              <ActivitySection
                activity={activity}
                loading={activityLoading}
                onYearChange={setActivityYear}
              />
            )}

            <CertificationsSection certifications={certifications} />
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
