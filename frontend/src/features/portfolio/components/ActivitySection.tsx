import { useMemo, useState, type ReactNode } from "react";
import type { HeatmapPoint, PortfolioActivityPayload } from "@/lib/api/types";
import { formatCompact, toDayKey } from "@/features/portfolio/lib/format";

interface ActivitySectionProps {
  activity: PortfolioActivityPayload;
  /** Called with a year, or null for "Show All". */
  onYearChange?: (year: number | null) => void;
  /** Dims the card while other data is loading. */
  loading?: boolean;
}

const HEAT_COLORS = ["#bac4d9", "#64a3b5", "#398291", "#13616f", "#06373b"];

/** Pixel height reserved for the tallest monthly bar. */
const BAR_AREA_PX = 104;

/** Dropdown value that means "every year on record". */
const ALL_VALUE = "all";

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

interface MonthLabel {
  weekIndex: number;
  label: string;
}

interface YearGrid {
  weeks: CellInfo[][];
  monthLabels: MonthLabel[];
}

/** Weeks run Sunday → Saturday, like GitHub; the first one is padded backwards. */
function buildYearGrid(
  year: number,
  byDate: Map<string, number>,
  todayKey: string
): YearGrid {
  const firstOfYear = new Date(Date.UTC(year, 0, 1));
  const lastOfYear = new Date(Date.UTC(year, 11, 31));
  const gridStart = new Date(firstOfYear);
  gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay());

  const weeks: CellInfo[][] = [];
  const monthLabels: MonthLabel[] = [];
  const cursor = new Date(gridStart);
  let weekIndex = 0;

  while (cursor <= lastOfYear) {
    const week: CellInfo[] = [];
    let monthLabel = "";

    for (let d = 0; d < 7; d++) {
      const key = cursor.toISOString().slice(0, 10);
      const inYear = key.slice(0, 4) === String(year);
      const future = key > todayKey;
      // -1 marks a cell outside the year / still in the future: no square.
      week.push({ date: key, count: inYear && !future ? byDate.get(key) || 0 : -1 });
      if (inYear && cursor.getUTCDate() === 1) monthLabel = MONTHS[cursor.getUTCMonth()];
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    if (monthLabel) monthLabels.push({ weekIndex, label: monthLabel });
    weeks.push(week);
    weekIndex++;
  }

  return { weeks, monthLabels };
}

/** A fixed Jan–Dec scale keeps bars in the same slot for every year. */
function buildMonthly(year: number, submissions: HeatmapPoint[]) {
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: `${year}-${String(i + 1).padStart(2, "0")}`,
    total: 0,
    active: 0,
  }));

  for (const p of submissions) {
    if (p.count <= 0) continue;
    if (p.date.slice(0, 4) !== String(year)) continue;
    const index = parseInt(p.date.slice(5, 7), 10) - 1;
    if (!Number.isInteger(index) || index < 0 || index > 11) continue;
    months[index].total += p.count;
    months[index].active += 1;
  }

  return months;
}

function HeatmapReadout({ cell, todayKey }: { cell: CellInfo | null; todayKey: string }) {
  if (!cell) return null;
  return (
    <>
      <span className="font-mono font-semibold text-text-primary">{cell.count}</span>{" "}
      submission{cell.count === 1 ? "" : "s"} on{" "}
      {new Date(cell.date + "T00:00:00Z").toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
        year: "numeric",
      })}
      {cell.date === todayKey ? " (today)" : ""}
    </>
  );
}

function HeatmapBlock({
  year,
  byDate,
  todayKey,
  showYearLabel,
  yearTotal,
  legend,
}: {
  year: number;
  byDate: Map<string, number>;
  todayKey: string;
  showYearLabel: boolean;
  yearTotal: number;
  legend?: ReactNode;
}) {
  const [hover, setHover] = useState<CellInfo | null>(null);
  const { weeks, monthLabels } = useMemo(
    () => buildYearGrid(year, byDate, todayKey),
    [year, byDate, todayKey]
  );

  return (
    <div className="flex gap-3">
      {showYearLabel && (
        <div className="w-10 shrink-0 pt-[2px] leading-[18px]">
          <div className="text-[12px] font-bold text-text-primary">{year}</div>
          <div className="text-[10px] text-text-muted">{formatCompact(yearTotal)}</div>
        </div>
      )}
      <div className="min-w-0 flex-1">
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
          {hover ? <HeatmapReadout cell={hover} todayKey={todayKey} /> : legend}
        </div>
      </div>
    </div>
  );
}

function MonthlyBars({
  year,
  submissions,
  showYearLabel,
  showTopMonths,
}: {
  year: number;
  submissions: HeatmapPoint[];
  showYearLabel: boolean;
  showTopMonths: boolean;
}) {
  const monthly = useMemo(() => buildMonthly(year, submissions), [year, submissions]);
  const maxMonthly = Math.max(...monthly.map((m) => m.total), 1);
  const topMonths = [...monthly]
    .filter((m) => m.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);

  const content = (
    <>
      <div className="flex items-end gap-2">
        {monthly.map((m) => {
          const ratio = m.total / maxMonthly;
          // Percentage heights don't resolve inside an auto-height flex column,
          // so scale against a fixed pixel area instead.
          const barHeight = Math.max(Math.round(ratio * BAR_AREA_PX), 3);
          return (
            <div key={m.month} className="group relative flex flex-1 flex-col items-center gap-1">
              <div className="text-[10px] text-text-muted">{formatCompact(m.total)}</div>
              <div
                className="w-full rounded-t-[4px] bg-accent-cyan transition-opacity group-hover:opacity-100"
                style={{
                  height: barHeight,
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
      </div>
      {showTopMonths && topMonths.length > 0 && (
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
    </>
  );

  if (!showYearLabel) return content;

  return (
    <div className="flex gap-3">
      <div className="w-10 shrink-0 pt-4 text-[12px] font-bold text-text-primary">{year}</div>
      <div className="min-w-0 flex-1">{content}</div>
    </div>
  );
}

export function ActivitySection({ activity, onYearChange, loading }: ActivitySectionProps) {
  const fallbackYear = new Date().getUTCFullYear();
  const selectedYear = activity.year;
  const isAll = selectedYear === null;

  const yearOptions = useMemo(() => {
    const list = activity.years?.length ? [...activity.years] : [fallbackYear];
    if (!list.includes(fallbackYear)) list.push(fallbackYear);
    return list.sort((a, b) => b - a);
  }, [activity.years, fallbackYear]);

  const byDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of activity.submissions) map.set(toDayKey(p.date), p.count);
    return map;
  }, [activity.submissions]);

  const todayKey = toDayKey(new Date().toISOString());

  const yearTotals = useMemo(() => {
    const totals = new Map<number, number>();
    for (const p of activity.submissions) {
      if (p.count <= 0) continue;
      const y = Number(p.date.slice(0, 4));
      totals.set(y, (totals.get(y) || 0) + p.count);
    }
    return totals;
  }, [activity.submissions]);

  // Oldest first: "Show All" stacks every year top → bottom.
  const displayYears = useMemo(() => {
    if (selectedYear !== null) return [selectedYear];

    const seen = new Set<number>();
    for (const p of activity.submissions) {
      const y = Number(p.date.slice(0, 4));
      if (Number.isFinite(y)) seen.add(y);
    }
    const list = [...seen].sort((a, b) => a - b);
    return list.length > 0 ? list : [fallbackYear];
  }, [activity.submissions, selectedYear, fallbackYear]);

  const yearCount = displayYears.length;
  const { summary } = activity;

  const stats = [
    {
      label: isAll ? "submissions all time" : `submissions in ${selectedYear}`,
      value: formatCompact(summary.total),
    },
    { label: "active days", value: String(summary.activeDays) },
    { label: "longest run", value: `${summary.longestRun}d` },
    { label: "per active day", value: String(summary.perActiveDay) },
  ];

  const legend = (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-text-muted">
      <span>{isAll ? "hover a square for details" : `${selectedYear} · hover a square for details`}</span>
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
  );

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-[19px] font-extrabold tracking-[-0.02em] text-text-primary">
          Activity
        </h2>
        <div className="flex items-center gap-3">
          <p className="text-[13px] text-text-muted">submissions across all platforms</p>
          <label className="relative">
            <span className="sr-only">Select period</span>
            <select
              value={isAll ? ALL_VALUE : String(selectedYear)}
              onChange={(e) => {
                const value = e.target.value;
                onYearChange?.(value === ALL_VALUE ? null : Number(value));
              }}
              disabled={loading}
              className="cursor-pointer appearance-none rounded-lg border border-border bg-surface py-1 pl-3 pr-7 text-[12px] font-semibold text-text-primary outline-none transition-colors hover:border-accent-cyan focus:border-accent-cyan disabled:cursor-wait disabled:opacity-60"
            >
              <option value={ALL_VALUE}>Show All</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-text-muted">
              ▼
            </span>
          </label>
        </div>
      </div>

      <div
        className={`rounded-2xl border border-border bg-surface p-5 transition-opacity ${
          loading ? "opacity-50" : "opacity-100"
        }`}
      >
        {/* One heatmap per year (oldest → newest); a single one for a chosen year. */}
        <div className="space-y-5">
          {displayYears.map((y, index) => (
            <HeatmapBlock
              key={y}
              year={y}
              byDate={byDate}
              todayKey={todayKey}
              showYearLabel={yearCount > 1}
              yearTotal={yearTotals.get(y) || 0}
              legend={index === yearCount - 1 ? legend : null}
            />
          ))}
        </div>

        {/* Monthly bars, one chart per year (oldest → newest). */}
        <div className="mt-7">
          <h3 className="mb-3 text-[13px] font-semibold text-text-muted">
            Monthly submissions
          </h3>
          <div className="space-y-6">
            {displayYears.map((y) => (
              <MonthlyBars
                key={y}
                year={y}
                submissions={activity.submissions}
                showYearLabel={yearCount > 1}
                showTopMonths={yearCount === 1}
              />
            ))}
          </div>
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
