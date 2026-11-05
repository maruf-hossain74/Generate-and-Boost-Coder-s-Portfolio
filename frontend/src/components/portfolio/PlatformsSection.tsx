import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ExternalLink, X } from "lucide-react";
import type { PortfolioPlatform, RatingHistoryPoint } from "../../api/types";
import {
  buildCombinedSeries,
  formatRelativeTime,
  platformColor,
  platformLabel,
  sparklinePath,
  toDayKey,
} from "./platformMeta";

interface PlatformsSectionProps {
  platforms: PortfolioPlatform[];
  histories: Record<string, RatingHistoryPoint[]>;
}

function standingOf(p: PortfolioPlatform): string {
  if (p.platform === "github") return "—";
  const parts: string[] = [];
  if (p.rankLabel) parts.push(p.rankLabel);
  if (p.rankPosition > 0) parts.push(`rank ${p.rankPosition.toLocaleString()}`);
  return parts.length ? parts.join(" · ") : p.rating > 0 ? "Unranked" : "—";
}

function tooltipStyle(): React.CSSProperties {
  return {
    background: "#0d121b",
    border: "1px solid #1f2635",
    borderRadius: 6,
    fontSize: 12,
  };
}

export function PlatformsSection({ platforms, histories }: PlatformsSectionProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const selectedPlatform = platforms.find((p) => p.platform === selected) || null;

  // GitHub "contributions" are not a rating — keep them out of rating charts
  const combined = useMemo(() => {
    const ratingHistories: Record<string, RatingHistoryPoint[]> = {};
    for (const [platform, points] of Object.entries(histories)) {
      if (platform !== "github") ratingHistories[platform] = points;
    }
    return buildCombinedSeries(ratingHistories);
  }, [histories]);

  const combinedChartData = useMemo(() => {
    return combined.dates.map((date, i) => {
      const row: Record<string, string | number | null> = { date };
      for (const s of combined.series) row[s.platform] = s.values[i];
      return row;
    });
  }, [combined]);

  const detailHistory = selected
    ? [...(histories[selected] || [])]
        .sort((a, b) => toDayKey(a.date).localeCompare(toDayKey(b.date)))
        .map((p) => ({ date: toDayKey(p.date), rating: p.rating }))
    : [];

  const hasAnyHistory = combined.series.length > 0;

  return (
    <section className="border border-border bg-surface">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-text-primary">Platforms</h2>
        <span className="text-[11px] text-text-muted">
          click a row for details · click again to unselect
        </span>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-2">
        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left">
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-secondary">
                <th className="px-4 py-2 font-semibold">Platform</th>
                <th className="px-3 py-2 font-semibold">Solved</th>
                <th className="px-3 py-2 font-semibold">Rating</th>
                <th className="px-3 py-2 font-semibold">Peak</th>
                <th className="px-3 py-2 font-semibold">Standing</th>
                <th className="px-3 py-2 font-semibold">Streak</th>
                <th className="px-3 py-2 font-semibold">12-mo</th>
              </tr>
            </thead>
            <tbody>
              {platforms.map((p) => {
                const on = selected === p.platform;
                const hist =
                  p.platform === "github"
                    ? []
                    : (histories[p.platform] || []).map((h) => h.rating);
                return (
                  <tr
                    key={p.platform}
                    tabIndex={0}
                    onClick={() => setSelected(on ? null : p.platform)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") setSelected(on ? null : p.platform);
                    }}
                    className={`cursor-pointer border-b border-border text-sm transition-colors focus:outline-none ${
                      on ? "bg-accent-cyan/10" : "hover:bg-[#13d4f10d]"
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex h-5 w-5 items-center justify-center rounded-sm text-[10px] font-bold text-white"
                          style={{ background: platformColor(p.platform) }}
                        >
                          {platformLabel(p.platform)[0]}
                        </span>
                        <span className="text-[13px] text-text-primary">
                          {platformLabel(p.platform)}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-text-primary">
                      {p.totalSolved.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-text-primary">
                      {p.rating > 0 ? p.rating : "—"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-text-secondary">
                      {p.maxRating > 0 ? p.maxRating : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-[12px] text-text-secondary">
                      {standingOf(p)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-text-secondary">
                      {p.dayStreak > 0 ? `${p.dayStreak}d` : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      {hist.length >= 2 ? (
                        <svg width="90" height="28" aria-hidden>
                          <path
                            d={sparklinePath(hist)}
                            fill="none"
                            stroke={platformColor(p.platform)}
                            strokeWidth="1.5"
                          />
                        </svg>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {platforms.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-text-muted">
                    No platforms connected
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Detail / combined panel */}
        <div className="border-t border-border p-4 xl:border-l xl:border-t-0">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              {selectedPlatform
                ? `${platformLabel(selectedPlatform.platform)} rating history`
                : "Rating history — all platforms"}
            </h3>
            {selectedPlatform && (
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] text-text-muted hover:text-text-primary"
              >
                <X size={12} /> All platforms
              </button>
            )}
          </div>

          <div className="h-[240px] w-full">
            {!selectedPlatform ? (
              hasAnyHistory ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={combinedChartData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke="#1f2635" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "#8f9bb3", fontSize: 10 }}
                      tickFormatter={(v: string) =>
                        new Date(v + "T00:00:00Z").toLocaleDateString(undefined, {
                          month: "short",
                          year: "2-digit",
                        })
                      }
                      minTickGap={48}
                    />
                    <YAxis tick={{ fill: "#8f9bb3", fontSize: 10 }} width={40} />
                    <Tooltip
                      contentStyle={tooltipStyle()}
                      labelStyle={{ color: "#8f9bb3" }}
                      formatter={(v: number, name: string) => [v, platformLabel(name)]}
                      labelFormatter={(v: string) =>
                        new Date(v + "T00:00:00Z").toLocaleDateString()
                      }
                    />
                    {combined.series.map((s) => (
                      <Line
                        key={s.platform}
                        type="stepAfter"
                        dataKey={s.platform}
                        stroke={platformColor(s.platform)}
                        strokeWidth={1.75}
                        dot={false}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-text-muted">
                  No rating history yet — sync your platforms.
                </div>
              )
            ) : detailHistory.length >= 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={detailHistory} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="#1f2635" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#8f9bb3", fontSize: 10 }}
                    tickFormatter={(v: string) =>
                      new Date(v + "T00:00:00Z").toLocaleDateString(undefined, {
                        month: "short",
                        year: "2-digit",
                      })
                    }
                    minTickGap={48}
                  />
                  <YAxis tick={{ fill: "#8f9bb3", fontSize: 10 }} width={40} />
                  <Tooltip
                    contentStyle={tooltipStyle()}
                    labelStyle={{ color: "#8f9bb3" }}
                    formatter={(v: number) => [v, "Rating"]}
                    labelFormatter={(v: string) =>
                      new Date(v + "T00:00:00Z").toLocaleDateString()
                    }
                  />
                  <Area
                    type="stepAfter"
                    dataKey="rating"
                    stroke={platformColor(selectedPlatform.platform)}
                    fill={platformColor(selectedPlatform.platform)}
                    fillOpacity={0.15}
                    strokeWidth={1.75}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-text-muted">
                No rating history for {platformLabel(selectedPlatform.platform)} yet.
              </div>
            )}
          </div>

          {/* Legend for combined view */}
          {!selectedPlatform && hasAnyHistory && (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              {combined.series.map((s) => (
                <span key={s.platform} className="flex items-center gap-1.5 text-text-secondary">
                  <span
                    className="h-2 w-2 rounded-sm"
                    style={{ background: platformColor(s.platform) }}
                  />
                  {platformLabel(s.platform)}
                </span>
              ))}
            </div>
          )}

          {/* Platform details list */}
          {selectedPlatform && (
            <div className="mt-4 border-t border-border pt-3">
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                Platform details
              </h3>
              <dl className="grid grid-cols-1 gap-y-1.5 text-[12px] sm:grid-cols-2">
                <div className="flex justify-between gap-2 sm:block">
                  <dt className="text-text-muted">Handle</dt>
                  <dd className="text-text-primary">
                    <a
                      href={selectedPlatform.profileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:text-accent-cyan"
                    >
                      @{selectedPlatform.handle}
                      <ExternalLink size={11} />
                    </a>
                  </dd>
                </div>
                <div className="flex justify-between gap-2 sm:block">
                  <dt className="text-text-muted">Current rating</dt>
                  <dd className="font-mono text-text-primary">
                    {selectedPlatform.rating > 0 ? selectedPlatform.rating : "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 sm:block">
                  <dt className="text-text-muted">Peak</dt>
                  <dd className="font-mono text-text-primary">
                    {selectedPlatform.maxRating > 0 ? selectedPlatform.maxRating : "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 sm:block">
                  <dt className="text-text-muted">Streak</dt>
                  <dd className="font-mono text-text-primary">
                    {selectedPlatform.dayStreak}d · best {selectedPlatform.bestStreak}d
                  </dd>
                </div>
                <div className="flex justify-between gap-2 sm:block">
                  <dt className="text-text-muted">Standing</dt>
                  <dd className="text-text-primary">{standingOf(selectedPlatform)}</dd>
                </div>
                <div className="flex justify-between gap-2 sm:block">
                  <dt className="text-text-muted">Last synced</dt>
                  <dd className="text-text-primary">
                    {formatRelativeTime(selectedPlatform.lastSyncedAt)}
                  </dd>
                </div>
                {selectedPlatform.topics.length > 0 && (
                  <div className="sm:col-span-2">
                    <dt className="text-text-muted">Top topics</dt>
                    <dd className="mt-0.5 flex flex-wrap gap-1.5">
                      {selectedPlatform.topics.slice(0, 10).map((t) => (
                        <span
                          key={t}
                          className="rounded-sm border border-border px-1.5 py-0.5 text-[11px] text-text-secondary"
                        >
                          {t}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
