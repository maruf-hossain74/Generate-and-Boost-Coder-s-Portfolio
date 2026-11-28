import type { RatingHistoryPoint } from "@/lib/api/types";
import { toDayKey } from "./format";

/** Carry-forward series over the union of dates (raw shared-scale combined chart). */
export function buildCombinedSeries(
  histories: Record<string, RatingHistoryPoint[]>
): { dates: string[]; series: Array<{ platform: string; values: Array<number | null> }> } {
  const dateSet = new Set<string>();
  for (const points of Object.values(histories)) {
    for (const p of points) dateSet.add(toDayKey(p.date));
  }
  const dates = Array.from(dateSet).sort();

  const series = Object.entries(histories)
    .filter(([, points]) => points.length > 0)
    .map(([platform, points]) => {
      const sorted = [...points].sort((a, b) => toDayKey(a.date).localeCompare(toDayKey(b.date)));
      const values: Array<number | null> = [];
      let idx = 0;
      let last: number | null = null;
      for (const date of dates) {
        while (idx < sorted.length && toDayKey(sorted[idx].date) <= date) {
          last = sorted[idx].rating;
          idx++;
        }
        values.push(last);
      }
      return { platform, values };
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
