import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { TopicMasteryEntry, DifficultySplit, PortfolioPlatform } from "@/lib/api/types";
import { useTheme } from "@/providers/ThemeContext";
import {
  DIFFICULTY_META,
  isExcludedRadarTopic,
  platformColor,
  platformLabel,
} from "@/features/portfolio/lib/meta";

interface SkillSectionProps {
  topicMastery: TopicMasteryEntry[];
  difficultySplit?: DifficultySplit;
  platforms: PortfolioPlatform[];
}

export function SkillSection({ topicMastery, difficultySplit, platforms }: SkillSectionProps) {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const gridStroke = isLight ? "rgba(15,23,42,0.18)" : "rgba(255,255,255,0.16)";
  const axisTickFill = isLight ? "#475569" : "#8f9bb3";
  const radarColor = isLight ? "#0ea5e9" : "#13d4f1";

  const radarData = topicMastery
    .filter((t) => !isExcludedRadarTopic(t.name) && t.count > 0)
    .slice(0, 8)
    .map((t) => ({ name: t.name, value: t.count }));
  // Radial scale is absolute, so anchor it to the largest topic count.
  const maxTopicCount = Math.max(...radarData.map((t) => t.value), 1);

  const totalDifficulty =
    (difficultySplit?.easy || 0) + (difficultySplit?.medium || 0) + (difficultySplit?.hard || 0);
  const hasDifficulty = totalDifficulty > 0;

  const solvedByPlatform = platforms.filter((p) => p.totalSolved > 0);
  const totalSolvedByPlatform = solvedByPlatform.reduce((s, p) => s + p.totalSolved, 0);

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[19px] font-extrabold tracking-[-0.02em] text-text-primary">
          Skill profile
        </h2>
        <p className="text-[13px] text-text-muted">topics · difficulty · platforms</p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="grid grid-cols-1 lg:grid-cols-2">
          {/* Radar */}
          <div className="flex min-h-[260px] flex-col p-5">
            <h3 className="mb-3 text-[13px] font-semibold text-text-muted">
              Topic mastery <span className="font-normal">(problems solved)</span>
            </h3>
            {radarData.length > 0 ? (
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="72%">
                    <PolarGrid stroke={gridStroke} />
                    <PolarAngleAxis
                      dataKey="name"
                      tick={{ fill: axisTickFill, fontSize: 10 }}
                    />
                    <PolarRadiusAxis domain={[0, maxTopicCount]} tick={false} axisLine={false} />
                    <Radar
                      name="Solved"
                      dataKey="value"
                      stroke={radarColor}
                      fill={radarColor}
                      fillOpacity={0.25}
                      isAnimationActive={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: isLight ? "#ffffff" : "#0d121b",
                        border: isLight
                          ? "1px solid rgba(15,23,42,0.12)"
                          : "1px solid rgba(255,255,255,0.08)",
                        borderRadius: 8,
                        fontSize: 12,
                        color: isLight ? "#0f172a" : "#e8edf7",
                      }}
                      formatter={(v: number) => [v.toLocaleString(), "Problems solved"]}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-[240px] items-center justify-center text-sm text-text-muted">
                No topic data yet
              </div>
            )}
          </div>

          <div className="flex flex-col gap-6 border-t border-border p-5 lg:border-l lg:border-t-0">
            {/* Difficulty split */}
            {hasDifficulty && (
              <div>
                <h3 className="mb-2 text-[13px] font-semibold text-text-muted">
                  Difficulty split{" "}
                  <span className="font-normal">(LeetCode + GeeksforGeeks)</span>
                </h3>
                <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-bg">
                  {DIFFICULTY_META.map((d) => {
                    const value = difficultySplit?.[d.key] || 0;
                    if (!value) return null;
                    return (
                      <div
                        key={d.key}
                        style={{ width: `${(value / totalDifficulty) * 100}%`, background: d.color }}
                        title={`${d.label}: ${value}`}
                      />
                    );
                  })}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-muted">
                  {DIFFICULTY_META.map((d) => (
                    <span key={d.key} className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-2 w-2 rounded-sm"
                        style={{ background: d.color }}
                      />
                      {d.label}{" "}
                      <b className="font-semibold text-text-primary">
                        {(difficultySplit?.[d.key] || 0).toLocaleString()}
                      </b>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Solved by platform */}
            <div>
              <h3 className="mb-2 text-[13px] font-semibold text-text-muted">
                Solved by platform
              </h3>
              {solvedByPlatform.length > 0 ? (
                <>
                  <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-bg">
                    {solvedByPlatform.map((p) => (
                      <div
                        key={p.platform}
                        style={{
                          width: `${(p.totalSolved / totalSolvedByPlatform) * 100}%`,
                          background: platformColor(p.platform),
                        }}
                        title={`${platformLabel(p.platform)}: ${p.totalSolved}`}
                      />
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-text-muted">
                    {solvedByPlatform.map((p) => (
                      <span key={p.platform} className="flex items-center gap-1.5">
                        <span
                          className="inline-block h-2 w-2 rounded-sm"
                          style={{ background: platformColor(p.platform) }}
                        />
                        {platformLabel(p.platform)}{" "}
                        <b className="font-semibold text-text-primary">
                          {p.totalSolved.toLocaleString()}
                        </b>
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-sm text-text-muted">No solved problems yet</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
