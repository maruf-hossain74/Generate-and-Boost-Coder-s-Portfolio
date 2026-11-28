import { useMemo, useState } from "react";
import type { PortfolioActivityPayload } from "@/lib/api/types";
import { formatCompact, toDayKey } from "@/features/portfolio/lib/format";

interface ActivitySectionProps {
  activity: PortfolioActivityPayload;
}

const HEAT_COLORS = ["#bac4d9", "#64a3b5", "#398291", "#13616f", "#06373b"];

function heatColor(count: number): string {
  if (count <= 0) return HEAT_COLORS[0];
  if (count <= 2) return HEAT_COLORS[1];
  if (count <= 5) return HEAT_COLORS[2];
  if (count <= 9) return HEAT_COLORS[3];
  return HEAT_COLORS[4];
}

interface CellInfo {
  date: string;
  count: number;
}

export function ActivitySection({ activity }: ActivitySectionProps) {
  const [hover, setHover] = useState<CellInfo | null>(null);

  const byDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of activity.submissions) map.set(toDayKey(p.date), p.count);
    return map;
  }, [activity.submissions]);

  const { weeks, monthLabels, todayKey } = useMemo(() => {
    const today = new Date();
    const todayKey = toDayKey(today.toISOString());
    const start = new Date(today);
    start.setUTCDate(start.getUTCDate() - 364);
    const gridStart = new Date(start);
    gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay());

    const weeks: CellInfo[][] = [];
    const monthLabels: Array<{ weekIndex: number; label: string }> = [];
    const cursor = new Date(gridStart);
    let weekIndex = 0;

    while (cursor <= today) {
      const week: CellInfo[] = [];
      for (let d = 0; d < 7; d++) {
        const key = cursor.toISOString().slice(0, 10);
        const future = key > todayKey;
        week.push({ date: key, count: future ? -1 : byDate.get(key) || 0 });
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
      weeks.push(week);
      // Label the column whose first day falls in a new month
      const firstDay = week[0]?.date || "";
      const prevFirst = weeks.length > 1 ? weeks[weeks.length - 2][0]?.date : null;
      if (firstDay && prevFirst && firstDay.slice(0, 7) !== prevFirst.slice(0, 7)) {
        const month = parseInt(firstDay.slice(5, 7), 10);
        monthLabels.push({ weekIndex, label: MONTHS[month - 1] });
      }
      weekIndex++;
    }
    return { weeks, monthLabels, todayKey };
  }, [byDate]);

  const monthly = useMemo(() => {
    const map = new Map<string, { month: string; total: number; active: number }>();
    for (const p of activity.submissions) {
      if (p.count <= 0) continue;
      const key = p.date.slice(0, 7);
      const entry = map.get(key) || { month: key, total: 0, active: 0 };
      entry.total += p.count;
      entry.active += 1;
      map.set(key, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-12);
  }, [activity.submissions]);

  const maxMonthly = Math.max(...monthly.map((m) => m.total), 1);
  const topMonths = [...monthly].sort((a, b) => b.total - a.total).slice(0, 3);

  const { summary } = activity;

  const stats = [
    { label: "submissions in 12 months", value: formatCompact(summary.total) },
    { label: "active days", value: String(summary.activeDays) },
    { label: "longest run", value: `${summary.longestRun}d` },
    { label: "per active day", value: String(summary.perActiveDay) },
  ];

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[19px] font-extrabold tracking-[-0.02em] text-text-primary">
          Activity
        </h2>
        <p className="text-[13px] text-text-muted">submissions across all platforms</p>
      </div>

      <div className="rounded-2xl border border-border bg-surface p-5">
        {/* Heatmap */}
        <div className="mb-1 flex min-h-[18px] items-end gap-[3px] pl-7 text-[11px] text-text-muted">
          {weeks.map((_, i) => {
            const label = monthLabels.find((m) => m.weekIndex === i);
            return (
              <div key={i} className="w-[11px] shrink-0">
                {label ? label.label : ""}
              </div>
            );
          })}
        </div>
        <div className="flex gap-2">
          <div className="flex w-6 flex-col gap-[3px] pt-[14px] text-[9px] leading-[11px] text-text-muted">
            <span className="h-[11px]">Sun</span>
            <span className="h-[11px]">Mon</span>
            <span className="h-[11px]">Tue</span>
            <span className="h-[11px]">Wed</span>
            <span className="h-[11px]">Thu</span>
            <span className="h-[11px]">Fri</span>
            <span className="h-[11px]">Sat</span>
          </div>
          <div className="overflow-x-auto pb-1">
            <div className="flex gap-[3px]">
              {weeks.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-[3px]">
                  {week.map((cell) =>
                    cell.count < 0 ? (
                      <span key={cell.date} className="h-[11px] w-[11px]" />
                    ) : (
                      <span
                        key={cell.date}
                        className="h-[11px] w-[11px] rounded-[3px] transition-transform hover:scale-125"
                        style={{ background: heatColor(cell.count) }}
                        onMouseEnter={() => setHover(cell)}
                        onMouseLeave={() => setHover(null)}
                      />
                    )
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-1 min-h-[16px] pl-7 text-[12px] text-text-secondary">
          {hover ? (
            <>
              <span className="font-mono font-semibold text-text-primary">{hover.count}</span>{" "}
              submission{hover.count === 1 ? "" : "s"} on{" "}
              {new Date(hover.date + "T00:00:00Z").toLocaleDateString(undefined, {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
              {hover.date === todayKey ? " (today)" : ""}
            </>
          ) : (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-text-muted">
              <span>Last 12 months · hover a square for details</span>
              <span className="flex items-center gap-1">
                Less
                {HEAT_COLORS.map((c) => (
                  <span
                    key={c}
                    className="inline-block h-2.5 w-2.5 rounded-[3px]"
                    style={{ background: c }}
                  />
                ))}
                More
              </span>
            </span>
          )}
        </div>

        {/* Monthly bars */}
        <div className="mt-7">
          <h3 className="mb-3 text-[13px] font-semibold text-text-muted">
            Monthly submissions
          </h3>
          <div className="flex h-[140px] items-end gap-2">
            {monthly.map((m) => {
              const ratio = m.total / maxMonthly;
              return (
                <div key={m.month} className="group relative flex flex-1 flex-col items-center gap-1">
                  <div className="text-[10px] text-text-muted">
                    {formatCompact(m.total)}
                  </div>
                  <div
                    className="w-full rounded-t-[4px] bg-accent-cyan transition-opacity group-hover:opacity-100"
                    style={{
                      height: `${ratio * 100}%`,
                      minHeight: 2,
                      opacity: 0.35 + 0.65 * ratio,
                    }}
                    title={`${m.month}: ${m.total} submissions over ${m.active} active days`}
                  />
                  <div className="text-[10px] text-text-muted">
                    {MONTHS[parseInt(m.month.slice(5, 7), 10) - 1]}
                  </div>
                </div>
              );
            })}
            {monthly.length === 0 && (
              <div className="flex h-full w-full items-center justify-center text-sm text-text-muted">
                No submissions yet
              </div>
            )}
          </div>
          {topMonths.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-1 text-[13px]">
              {topMonths.map((m, i) => (
                <li key={m.month} className="flex items-baseline gap-2">
                  <span className="text-text-muted">
                    {MONTH_FULL[parseInt(m.month.slice(5, 7), 10) - 1]}
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      i === 0 ? "text-accent-cyan" : "text-text-primary"
                    }`}
                  >
                    {formatCompact(m.total)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Stats */}
        <div className="mt-5 flex flex-wrap gap-x-8 gap-y-4 border-t border-border pt-4">
          {stats.map((s) => (
            <div key={s.label}>
              <b className="block font-mono text-[20px] font-bold leading-tight text-text-primary">
                {s.value}
              </b>
              <small className="text-[12px] text-text-muted">{s.label}</small>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
