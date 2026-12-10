import type { RatingHistoryPoint } from "@/lib/api/types";

/**
 * Per-contest series over the union of contest timestamps. Each platform only
 * has a value at its own contests, so the chart draws discrete dots (and
 * connects consecutive ones) instead of a carried-forward continuous line.
 */
export function buildCombinedSeries(
  histories: Record<string, RatingHistoryPoint[]>
): { dates: string[]; series: Array<{ platform: string; values: Array<number | null> }> } {
  const dateSet = new Set<string>();
  for (const points of Object.values(histories)) {
    for (const p of points) dateSet.add(p.date);
  }
  const dates = Array.from(dateSet).sort();

  const series = Object.entries(histories)
    .filter(([, points]) => points.length > 0)
    .map(([platform, points]) => {
      const byDate = new Map<string, number>();
      for (const p of [...points].sort((a, b) => a.date.localeCompare(b.date))) {
        byDate.set(p.date, p.rating);
      }
      return {
        platform,
        values: dates.map((date) => byDate.get(date) ?? null),
      };
    });

  return { dates, series };
}

export function sparklinePath(values: number[], width = 90, height = 28): string {
  if (values.length < 2) {
    if (values.length === 1) return `M0,${height / 2} L${width},${height / 2}`;
    return "";
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = width / (values.length - 1);
  return values
    .map((v, i) => {
      const x = i * step;
      const y = height - 3 - ((v - min) / range) * (height - 6);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}
