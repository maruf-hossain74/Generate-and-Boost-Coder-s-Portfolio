import { formatCompact, formatRelativeTime } from "./platformMeta";

interface KpiStripProps {
  earnedPoints: number;
  totalSolved: number;
  dayStreak: number;
  bestStreak: number;
  globalRank: number;
  rankPercentile: number;
  platformsConnected: number;
  lastSyncedAt?: string | null;
}

function KpiCell({
  label,
  value,
  sub,
  highlight = false,
}: {
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-1 px-4 py-3 sm:px-5 ${
        highlight
          ? "rounded-lg bg-gradient-to-b from-[#13d4f11a] to-transparent text-accent-cyan"
          : ""
      }`}
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
        {label}
      </div>
      <div className="font-mono text-2xl font-semibold text-text-primary">{value}</div>
      {sub ? <div className="text-[11px] text-text-muted">{sub}</div> : <div className="h-4" />}
    </div>
  );
}

export function KpiStrip({
  earnedPoints,
  totalSolved,
  dayStreak,
  bestStreak,
  globalRank,
  rankPercentile,
  platformsConnected,
  lastSyncedAt,
}: KpiStripProps) {
  return (
    <section className="border border-border bg-surface">
      <div className="grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-3 xl:grid-cols-5 xl:divide-y-0">
        <KpiCell
          highlight
          label="Earned points"
          value={formatCompact(earnedPoints)}
          sub="avg rating × .5 + solved × .25 + streak × .25"
        />
        <KpiCell
          label="Solved"
          value={formatCompact(totalSolved)}
          sub="all platforms, all time"
        />
        <KpiCell
          label="Current streak"
          value={String(dayStreak)}
          sub={`best run — ${bestStreak} day${bestStreak === 1 ? "" : "s"}`}
        />
        <KpiCell
          label="Global rank"
          value={globalRank > 0 ? `#${formatCompact(globalRank)}` : "—"}
          sub={rankPercentile > 0 ? `Top ${rankPercentile}%` : "ranked by earned points"}
        />
        <KpiCell
          label="Platforms"
          value={String(platformsConnected)}
          sub={`last synced ${formatRelativeTime(lastSyncedAt)}`}
        />
      </div>
    </section>
  );
}
