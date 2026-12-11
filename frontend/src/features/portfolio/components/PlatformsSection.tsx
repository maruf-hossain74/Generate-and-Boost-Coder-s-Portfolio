import { useEffect, useMemo, useState } from "react";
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
import { ChevronDown, ChevronUp, ChevronsUpDown, ExternalLink, X } from "lucide-react";
import type { PortfolioPlatform, RatingHistoryPoint } from "@/lib/api/types";
import { buildCombinedSeries } from "@/features/portfolio/lib/charts";
import { formatRelativeTime, toDayKey } from "@/features/portfolio/lib/format";
import { platformColor, platformLabel } from "@/features/portfolio/lib/meta";

interface PlatformsSectionProps {
  platforms: PortfolioPlatform[];
  histories: Record<string, RatingHistoryPoint[]>;
  /** Reports the highlighted row (null = combined "all platforms" view). */
  onSelectionChange?: (platform: string | null) => void;
}

type SortKey = "solved" | "rating" | "peak" | "standing" | "maxStreak";
type SortDir = "asc" | "desc";

/** Numeric value a row sorts on; `null` means "no data" and always sorts last. */
function sortValue(p: PortfolioPlatform, key: SortKey): number | null {
  switch (key) {
    case "solved":
      return p.totalSolved > 0 ? p.totalSolved : null;
    case "rating":
      return p.rating > 0 ? p.rating : null;
    case "peak":
      return p.maxRating > 0 ? p.maxRating : null;
    case "maxStreak":
      return p.bestStreak > 0 ? p.bestStreak : null;
    case "standing":
      return p.rankPosition > 0 ? p.rankPosition : null;
  }
}

function SortableTh({
  label,
  column,
  sortKey,
  sortDir,
  onSort,
}: {
  label: string;
  column: SortKey;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
}) {
  const active = column === sortKey;
  return (
    <th
      className="px-3.5 py-[11px] font-medium"
      aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:text-text-primary ${
          active ? "text-text-primary" : ""
        }`}
      >
        {label}
        {active ? (
          sortDir === "asc" ? (
            <ChevronUp size={12} aria-hidden />
          ) : (
            <ChevronDown size={12} aria-hidden />
          )
        ) : (
          <ChevronsUpDown size={12} className="opacity-50" aria-hidden />
        )}
      </button>
    </th>
  );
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
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 8,
    fontSize: 12,
  };
}

function initialSelection(
  platforms: PortfolioPlatform[],
  histories: Record<string, RatingHistoryPoint[]>
): string | null {
  const withHistory = platforms.find(
    (p) => p.platform !== "github" && (histories[p.platform]?.length || 0) > 0
  );
  return withHistory?.platform ?? null;
}

interface ContestDotProps {
  cx?: number;
  cy?: number;
  value?: number | null;
  dataKey?: string | number;
  payload?: { date?: string };
  active?: boolean;
  onPick?: (platform: string, date: string) => void;
}

/** One clickable dot per contest; invisible larger hit-area keeps it easy to tap. */
function ContestDot({ cx, cy, value, dataKey, payload, active, onPick }: ContestDotProps) {
  if (cx == null || cy == null || value == null || !dataKey || !payload?.date) {
    return <g />;
  }
  const platform = String(dataKey);
  const date = payload.date;
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`Contest rating ${value}`}
      className="cursor-pointer outline-none"
      onClick={(e) => {
        e.stopPropagation();
        onPick?.(platform, date);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPick?.(platform, date);
        }
      }}
    >
      <circle cx={cx} cy={cy} r={9} fill="transparent" />
      <circle
        cx={cx}
        cy={cy}
        r={active ? 5 : 2.75}
        fill={platformColor(platform)}
        stroke="var(--color-surface, #0d121b)"
        strokeWidth={active ? 2 : 1}
      />
    </g>
  );
}

export function PlatformsSection({
  platforms,
  histories,
  onSelectionChange,
}: PlatformsSectionProps) {
  const [selected, setSelected] = useState<string | null>(() =>
    initialSelection(platforms, histories)
  );
  const selectedPlatform = platforms.find((p) => p.platform === selected) || null;

  // Let the parent (Submissions feed) follow the highlighted row.
  useEffect(() => {
    onSelectionChange?.(selected);
  }, [selected, onSelectionChange]);

  const select = (platform: string | null) => {
    setSelected(platform);
    setPicked(null);
  };

  const [picked, setPicked] = useState<{ platform: string; day: string } | null>(null);

  const handlePick = (platform: string, date: string) => {
    const day = toDayKey(date);
    setPicked((cur) =>
      cur && cur.platform === platform && cur.day === day ? null : { platform, day }
    );
  };

  // Every contest of the clicked platform on that day (a day can hold several).
  const pickedContests = useMemo<RatingHistoryPoint[]>(() => {
    if (!picked) return [];
    return (histories[picked.platform] || [])
      .filter((p) => toDayKey(p.date) === picked.day)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [picked, histories]);

  const [sortKey, setSortKey] = useState<SortKey>("solved");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedPlatforms = useMemo(() => {
    const list = [...platforms];
    list.sort((a, b) => {
      const av = sortValue(a, sortKey);
      const bv = sortValue(b, sortKey);
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      return sortDir === "asc" ? av - bv : bv - av;
    });
    return list;
  }, [platforms, sortKey, sortDir]);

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
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((p) => ({ date: p.date, rating: p.rating }))
    : [];

  const hasAnyHistory = combined.series.length > 0;

  const detailRows: Array<{ label: string; value: string; mono?: boolean }> =
    selectedPlatform
      ? [
          {
            label: "Handle",
            value: `@${selectedPlatform.handle}`,
          },
          {
            label: "Current rating",
            value: selectedPlatform.rating > 0 ? selectedPlatform.rating.toLocaleString() : "—",
            mono: true,
          },
          {
            label: "Peak",
            value: selectedPlatform.maxRating > 0 ? selectedPlatform.maxRating.toLocaleString() : "—",
            mono: true,
          },
          {
            label: "Streak",
            value: `${selectedPlatform.dayStreak}d · best ${selectedPlatform.bestStreak}d`,
            mono: true,
          },
          { label: "Standing", value: standingOf(selectedPlatform) },
          { label: "Last synced", value: formatRelativeTime(selectedPlatform.lastSyncedAt) },
        ]
      : [];

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[19px] font-extrabold tracking-[-0.02em] text-text-primary">
          Platforms
        </h2>
        <p className="text-[13px] text-text-muted">
          click a row for details · click again to unselect
        </p>
      </div>

      {/* Table card */}
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[560px] text-left">
          <thead>
            <tr className="border-b border-border text-[12px] font-medium text-text-muted">
              <th className="px-4 py-[11px] font-medium">Platform</th>
              <SortableTh
                label="Solved"
                column="solved"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={handleSort}
              />
              <SortableTh
                label="Rating"
                column="rating"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={handleSort}
              />
              <SortableTh
                label="Peak"
                column="peak"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={handleSort}
              />
              <SortableTh
                label="Standing"
                column="standing"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={handleSort}
              />
              <SortableTh
                label="Max Streak"
                column="maxStreak"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={handleSort}
              />
            </tr>
          </thead>
          <tbody>
            {sortedPlatforms.map((p) => {
              const on = selected === p.platform;
              return (
                <tr
                  key={p.platform}
                  tabIndex={0}
                  onClick={() => {
                    select(on ? null : p.platform);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      select(on ? null : p.platform);
                    }
                  }}
                  style={on ? { boxShadow: `inset 3px 0 0 0 ${platformColor(p.platform)}` } : undefined}
                  className={`cursor-pointer border-b border-border text-[13px] transition-colors last:border-b-0 focus:outline-none ${
                    on ? "bg-card-bg" : "hover:bg-card-bg/60"
                  }`}
                >
                  <td className="px-4 py-[11px]">
                    <span className="flex items-center gap-2.5 font-semibold text-text-primary">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: platformColor(p.platform) }}
                      />
                      {platformLabel(p.platform)}
                    </span>
                  </td>
                  <td className="px-3.5 py-[11px] font-mono text-text-primary">
                    {p.totalSolved > 0 ? p.totalSolved.toLocaleString() : "—"}
                  </td>
                  <td className="px-3.5 py-[11px] font-mono text-text-primary">
                    {p.rating > 0 ? p.rating.toLocaleString() : "—"}
                  </td>
                  <td className="px-3.5 py-[11px] font-mono text-text-muted">
                    {p.maxRating > 0 ? p.maxRating.toLocaleString() : "—"}
                  </td>
                  <td className="px-3.5 py-[11px] text-text-secondary">{standingOf(p)}</td>
                  <td className="px-3.5 py-[11px] font-mono text-text-primary">
                    {p.bestStreak > 0 ? `${p.bestStreak}d` : "—"}
                  </td>
                </tr>
              );
            })}
            {platforms.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-text-muted">
                  No platforms connected
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Detail card */}
      <div
        className={`mt-6 overflow-hidden rounded-2xl border border-border bg-surface ${
          selectedPlatform ? "grid grid-cols-1 xl:grid-cols-[1.7fr_1fr]" : ""
        }`}
      >
        <div className="min-w-0 p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3
              className="text-[17px] font-bold text-text-primary"
              style={
                // A selected platform keeps its brand colour; the combined view
                // follows the active theme (dark → near-white, light → near-black).
                selectedPlatform
                  ? { color: platformColor(selectedPlatform.platform) }
                  : undefined
              }
            >
              {selectedPlatform
                ? platformLabel(selectedPlatform.platform)
                : "Rating history"}
            </h3>
            <span className="text-[12px] text-text-muted">
              {selectedPlatform
                ? "rating · lifetime"
                : "all platforms · lifetime · click a dot for contest details"}
            </span>
          </div>

          <div className="h-[240px] w-full">
            {!selectedPlatform ? (
              hasAnyHistory ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={combinedChartData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.08)" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "#8f9bb3", fontSize: 10 }}
                      tickFormatter={(v: string) =>
                        new Date(v).toLocaleDateString(undefined, {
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
                        new Date(v).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })
                      }
                    />
                    {combined.series.map((s) => (
                      <Line
                        key={s.platform}
                        type="monotone"
                        dataKey={s.platform}
                        stroke={platformColor(s.platform)}
                        strokeWidth={1.75}
                        dot={(props) => {
                          const dotProps = props as ContestDotProps;
                          const day = dotProps.payload?.date
                            ? toDayKey(dotProps.payload.date)
                            : undefined;
                          return (
                            <ContestDot
                              {...dotProps}
                              active={picked?.platform === s.platform && picked?.day === day}
                              onPick={handlePick}
                            />
                          );
                        }}
                        activeDot={false}
                        connectNulls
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
                  <CartesianGrid stroke="rgba(255,255,255,0.08)" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#8f9bb3", fontSize: 10 }}
                    tickFormatter={(v: string) =>
                      new Date(v).toLocaleDateString(undefined, {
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
                    labelFormatter={(v: string) => new Date(v).toLocaleDateString()}
                  />
                  <Area
                    type="monotone"
                    dataKey="rating"
                    stroke={platformColor(selectedPlatform.platform)}
                    fill={platformColor(selectedPlatform.platform)}
                    fillOpacity={0.15}
                    strokeWidth={2}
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

          {/* Contest details for the clicked dot (all contests of that day) */}
          {!selectedPlatform && picked && pickedContests.length > 0 && (
            <div className="mt-3 rounded-xl border border-border bg-card-bg p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[12px] font-semibold text-text-primary">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: platformColor(picked.platform) }}
                  />
                  {platformLabel(picked.platform)}
                  <span className="font-normal text-text-muted">
                    {new Date(`${picked.day}T00:00:00Z`).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                    {" · "}
                    {pickedContests.length} contest{pickedContests.length === 1 ? "" : "s"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setPicked(null)}
                  className="flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] text-text-muted transition-colors hover:text-text-primary"
                >
                  <X size={11} /> Close
                </button>
              </div>
              <ul className="space-y-1.5">
                {pickedContests.map((c, i) => (
                  <li
                    key={`${c.date}-${i}`}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {c.contestUrl ? (
                        <a
                          href={c.contestUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate font-medium text-text-primary underline-offset-2 hover:text-accent-cyan hover:underline"
                        >
                          {c.contestName || "Contest"}
                        </a>
                      ) : (
                        <span className="truncate text-text-secondary">
                          {c.contestName || "Rating update"}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[11px] text-text-muted">
                        {new Date(c.date).toLocaleTimeString(undefined, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span className="font-mono font-semibold text-text-primary">
                        {c.rating.toLocaleString()}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Legend for combined view */}
          {!selectedPlatform && hasAnyHistory && (
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-muted">
              {combined.series.map((s) => (
                <span key={s.platform} className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-sm"
                    style={{ background: platformColor(s.platform) }}
                  />
                  {platformLabel(s.platform)}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Platform details */}
        {selectedPlatform && (
          <div className="border-t border-border p-5 xl:border-l xl:border-t-0">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-[17px] font-bold text-text-primary">Details</h3>
              <button
                type="button"
                onClick={() => select(null)}
                className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-text-muted transition-colors hover:text-text-primary"
              >
                <X size={12} /> All platforms
              </button>
            </div>
            <ul>
              {detailRows.map((row) => (
                <li
                  key={row.label}
                  className="flex items-baseline justify-between gap-3 border-t border-border py-2 text-[13px]"
                >
                  <span className="text-text-muted">{row.label}</span>
                  <span
                    className={`text-right text-text-primary ${row.mono ? "font-mono" : ""}`}
                  >
                    {row.label === "Handle" ? (
                      <a
                        href={selectedPlatform.profileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono hover:text-accent-cyan"
                      >
                        {row.value}
                        <ExternalLink size={11} />
                      </a>
                    ) : (
                      row.value
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {selectedPlatform.topics.length > 0 && (
              <div className="mt-3 border-t border-border pt-3">
                <div className="mb-2 text-[13px] text-text-muted">Top topics</div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedPlatform.topics.slice(0, 10).map((t) => (
                    <span
                      key={t}
                      className="rounded-full border border-border bg-card-bg px-2.5 py-1 text-[11px] text-text-secondary"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
