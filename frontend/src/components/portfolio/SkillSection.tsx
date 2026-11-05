import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { TopicMasteryEntry, DifficultySplit, PortfolioPlatform } from "../../api/types";
import {
  DIFFICULTY_META,
  RADAR_EXCLUDED_TOPICS,
  platformColor,
  platformLabel,
} from "./platformMeta";

interface SkillSectionProps {
  topicMastery: TopicMasteryEntry[];
  difficultySplit?: DifficultySplit;
  platforms: PortfolioPlatform[];
}

export function SkillSection({ topicMastery, difficultySplit, platforms }: SkillSectionProps) {
  const radarData = topicMastery
    .filter((t) => !RADAR_EXCLUDED_TOPICS.has(t.name))
    .slice(0, 8)
    .map((t) => ({ name: t.name, value: t.percentage }));

  const totalDifficulty =
    (difficultySplit?.easy || 0) + (difficultySplit?.medium || 0) + (difficultySplit?.hard || 0);
  const hasDifficulty = totalDifficulty > 0;

  const solvedByPlatform = platforms.filter((p) => p.totalSolved > 0);
  const totalSolvedByPlatform = solvedByPlatform.reduce((s, p) => s + p.totalSolved, 0);

  return (
    <section className="border border-border bg-surface">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-text-primary">Skill profile</h2>
        <span className="text-[11px] text-text-muted">topics · difficulty · platforms</span>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2">
        {/* Radar */}
        <div className="flex min-h-[260px] flex-col p-4">
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            Topic mastery
          </h3>
          {radarData.length > 0 ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} outerRadius="72%">
                  <PolarGrid stroke="#1f2635" />
                  <PolarAngleAxis
                    dataKey="name"
                    tick={{ fill: "#8f9bb3", fontSize: 10 }}
                  />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    dataKey="value"
                    stroke="#13d4f1"
                    fill="#13d4f1"
                    fillOpacity={0.25}
                    isAnimationActive={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#0d121b",
                      border: "1px solid #1f2635",
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                    formatter={(v: number) => [`${v}%`, "relative"]}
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

        <div className="flex flex-col gap-6 border-t border-border p-4 lg:border-l lg:border-t-0">
          {/* Difficulty split */}
          {hasDifficulty && (
            <div>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                Difficulty split <span className="normal-case text-text-muted">(LeetCode)</span>
              </h3>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-bg">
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
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                {DIFFICULTY_META.map((d) => (
                  <span key={d.key} className="flex items-center gap-1.5 text-text-secondary">
                    <span className="h-2 w-2 rounded-sm" style={{ background: d.color }} />
                    {d.label} {difficultySplit?.[d.key] || 0}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Solved by platform */}
          <div>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              Solved by platform
            </h3>
            {solvedByPlatform.length > 0 ? (
              <>
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-bg">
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
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                  {solvedByPlatform.map((p) => (
                    <span
                      key={p.platform}
                      className="flex items-center gap-1.5 text-text-secondary"
                    >
                      <span
                        className="h-2 w-2 rounded-sm"
                        style={{ background: platformColor(p.platform) }}
                      />
                      {platformLabel(p.platform)} {p.totalSolved}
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
    </section>
  );
}
