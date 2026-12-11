import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, FileDown, Link2 } from "lucide-react";
import type { PortfolioPlatform, UserPublic } from "@/lib/api/types";
import { initialsOf, platformColor, platformLabel } from "@/features/portfolio/lib/meta";

export interface SidebarBadge {
  id: string;
  name: string;
  /** Short detail shown in the hover card. */
  description: string;
  platform: string;
  icon?: string;
  imageUrl?: string;
  svg?: string;
  tier?: string;
  stars?: number;
  earnedAt?: string;
}

interface SidebarProps {
  user: UserPublic;
  platforms: PortfolioPlatform[];
  portfolioUrl: string;
  onExport: () => void;
  badges: SidebarBadge[];
}

/** Badges shown before the "Show all" button appears (one 3-column row). */
const BADGE_PREVIEW = 3;

function formatEarned(date?: string): string {
  if (!date) return "";
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime())) return date;
  return parsed.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

interface TooltipPosition {
  left: number;
  top: number;
  above: boolean;
}

/** One badge card: original artwork on top, readable name and platform below.
 * Hover/focus opens a fixed-position detail card so the sidebar's scroll
 * container can never clip it. */
function BadgeCard({ badge }: { badge: SidebarBadge }) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<TooltipPosition | null>(null);

  const open = () => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = 240; // w-60
    const above = rect.bottom + 190 > window.innerHeight;
    setPosition({
      left: Math.min(
        Math.max(8, rect.left + rect.width / 2 - width / 2),
        window.innerWidth - width - 8
      ),
      top: above ? rect.top - 8 : rect.bottom + 8,
      above,
    });
  };
  const close = () => setPosition(null);

  const earned = formatEarned(badge.earnedAt);

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        aria-label={`${badge.name} — ${badge.description}`}
        onMouseEnter={open}
        onMouseLeave={close}
        onFocus={open}
        onBlur={close}
        className="group relative flex min-w-0 flex-col items-center gap-1 rounded-lg border border-border bg-card-bg px-1.5 pb-2 pt-2.5 text-center transition-all hover:-translate-y-0.5 hover:border-accent-cyan hover:shadow-sm focus:outline-none focus-visible:border-accent-cyan"
      >
        <span
          className="absolute right-1.5 top-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ background: platformColor(badge.platform) }}
          title={platformLabel(badge.platform)}
        />
        <span
          aria-hidden
          className="flex h-[52px] w-[52px] items-center justify-center text-[28px] leading-none"
        >
          {badge.svg ? (
            // Original platform artwork (HackerRank hexagon medal).
            <span
              className="[&>svg]:h-full [&>svg]:w-full [&>svg]:drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.18)]"
              dangerouslySetInnerHTML={{ __html: badge.svg }}
            />
          ) : badge.imageUrl ? (
            <img src={badge.imageUrl} alt="" loading="lazy" className="h-12 w-12 object-contain" />
          ) : (
            <span className="select-none">{badge.icon || "🏅"}</span>
          )}
        </span>
        <span className="line-clamp-2 min-h-[26px] w-full text-[10.5px] font-semibold leading-[1.2] text-text-primary">
          {badge.name}
        </span>
        <span className="w-full truncate text-[9px] leading-none text-text-muted">
          {platformLabel(badge.platform)}
          {badge.stars ? ` · ${badge.stars}★` : ""}
        </span>
      </button>

      {position &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[100] w-60 rounded-lg border border-border bg-surface p-2.5 shadow-xl"
            style={{
              left: position.left,
              top: position.top,
              transform: position.above ? "translateY(-100%)" : undefined,
            }}
          >
            <div className="flex items-start gap-2.5">
              {badge.svg ? (
                <span
                  aria-hidden
                  className="h-14 w-14 shrink-0 [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: badge.svg }}
                />
              ) : badge.imageUrl ? (
                <img
                  src={badge.imageUrl}
                  alt=""
                  className="h-9 w-9 shrink-0 object-contain"
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[12px] font-semibold leading-snug text-text-primary">
                    {badge.name}
                  </span>
                  {badge.stars ? (
                    <span className="shrink-0 font-mono text-[10px] text-gold-text">
                      {badge.stars}★
                    </span>
                  ) : null}
                </div>
                {badge.description && (
                  <p className="mt-1 text-[11px] leading-snug text-text-secondary">
                    {badge.description}
                  </p>
                )}
                <p className="mt-1.5 text-[10px] text-text-muted">
                  {platformLabel(badge.platform)}
                  {earned ? ` · earned ${earned}` : ""}
                </p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function Sidebar({ user, platforms, portfolioUrl, onExport, badges }: SidebarProps) {
  const [copied, setCopied] = useState(false);
  const [showAllBadges, setShowAllBadges] = useState(false);

  // A single 3-column grid: one row by default, all rows once expanded.
  const visibleBadges = showAllBadges ? badges : badges.slice(0, BADGE_PREVIEW);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(portfolioUrl);
    } catch {
      // Fallback for non-secure contexts
      const el = document.createElement("textarea");
      el.value = portfolioUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <aside className="flex flex-col gap-5">
      {/* Identity */}
      <div>
        <div
          className="grid h-[84px] w-[84px] place-items-center rounded-[24px] p-[4px]"
          style={{
            background:
              "conic-gradient(from 200deg, #13d4f1, #a855f7, #f97316, #13d4f1)",
          }}
        >
          <div className="grid h-[76px] w-[76px] place-items-center overflow-hidden rounded-[20px] bg-app-bg">
            {user.avatar ? (
              <img
                src={user.avatar}
                alt={user.displayName || "Avatar"}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-[28px] font-extrabold text-text-primary">
                {initialsOf(user.displayName)}
              </span>
            )}
          </div>
        </div>
        <h1 className="mt-4 text-[30px] font-extrabold leading-[1.1] tracking-[-0.03em] text-text-primary">
          {user.displayName || "Unnamed"}
        </h1>
        {user.cpfolioId && (
          <div className="mt-1 font-mono text-[13px] text-accent-cyan">
            @{user.cpfolioId}
          </div>
        )}
        {user.bio && (
          <p className="mt-3 text-[13px] leading-relaxed text-text-secondary">
            {user.bio}
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={copyLink}
          className="flex items-center justify-center gap-2 rounded-[9px] border border-border bg-card-bg px-3.5 py-[9px] text-[13px] font-semibold text-text-primary transition-[filter] hover:brightness-110"
        >
          {copied ? <Check size={14} className="text-accent-green" /> : <Copy size={14} />}
          {copied ? "Copied!" : "Copy link"}
        </button>
        <button
          type="button"
          onClick={onExport}
          className="flex items-center justify-center gap-2 rounded-[9px] border border-accent-cyan bg-accent-cyan px-3.5 py-[9px] text-[13px] font-semibold text-[#04141a] transition-[filter] hover:brightness-110"
        >
          <FileDown size={14} />
          Export PDF
        </button>
      </div>

      {/* Linked profiles */}
      <div>
        <h3 className="mb-1 text-[13px] font-semibold text-text-muted">
          Linked profiles
        </h3>
        {platforms.length > 0 ? (
          <ul>
            {platforms.map((p) => (
              <li key={p.platform}>
                <a
                  href={p.profileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2.5 border-t border-border py-[7px] text-[13px] text-text-primary transition-colors hover:text-accent-cyan"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: platformColor(p.platform) }}
                  />
                  <span>{platformLabel(p.platform)}</span>
                  <span className="ml-auto font-mono text-[12px] text-text-muted">
                    @{p.handle}
                  </span>
                  <Link2 size={11} className="text-text-muted" />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-text-muted">No platforms linked</p>
        )}
      </div>

      {/* Badges */}
      {badges.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-text-muted">
              Badges <span className="font-mono">({badges.length})</span>
            </h3>
            {badges.length > BADGE_PREVIEW && (
              <button
                type="button"
                onClick={() => setShowAllBadges((v) => !v)}
                className="text-[11px] font-semibold text-accent-cyan transition-opacity hover:opacity-80"
              >
                {showAllBadges ? "Show less" : `Show all (${badges.length})`}
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {visibleBadges.map((b) => (
              <BadgeCard key={b.id} badge={b} />
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
