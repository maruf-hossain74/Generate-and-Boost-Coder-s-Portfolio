import { formatCompact, formatRelativeTime } from "@/features/portfolio/lib/format";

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
  span = false,
}: {
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
  span?: boolean;
}) {
  return (
    <div
      className={`flex flex-col gap-1 bg-surface px-5 py-4 sm:px-6 sm:py-5 ${
        span ? "col-span-2 sm:col-span-1" : ""
      } ${
        highlight
          ? "bg-gradient-to-br from-accent-cyan/12 via-accent-cyan/4 to-transparent"
          : ""
      }`}
    >
      <div
        className={`text-[12px] ${highlight ? "font-medium text-accent-cyan" : "text-text-muted"}`}
      >
        {label}
      </div>
      <div
        className={`font-mono text-2xl font-bold leading-tight sm:text-[30px] ${
          highlight ? "text-accent-cyan" : "text-text-primary"
        }`}
      >
        {value}
      </div>
      <div className="text-[12px] leading-snug text-text-muted">{sub}</div>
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
    <section className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3 xl:grid-cols-[1.3fr_1fr_1fr_1fr_1fr]">
      <KpiCell
        highlight
        span
        label="Earned points"
        value={formatCompact(earnedPoints)}
        sub="Your overall earned point"
      />
      <KpiCell
        label="Problems solved"
        value={formatCompact(totalSolved)}
        sub="all platforms, all time"
      />
      <KpiCell
        label="Current streak"
        value={`${dayStreak}d`}
        sub={`best ${bestStreak}d`}
      />
      <KpiCell
        label="Global rank"
        value={globalRank > 0 ? `#${formatCompact(globalRank)}` : "—"}
        sub={rankPercentile > 0 ? `top ${rankPercentile}% of coders` : "ranked by earned points"}
      />
      <KpiCell
        label="Platforms"
        value={String(platformsConnected)}
        sub={`synced ${formatRelativeTime(lastSyncedAt)}`}
      />
    </section>
  );
}
