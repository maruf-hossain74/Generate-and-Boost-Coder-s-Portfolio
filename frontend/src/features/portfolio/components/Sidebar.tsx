import { useState } from "react";
import { Check, Copy, FileDown, Link2 } from "lucide-react";
import type { PortfolioPlatform, UserPublic } from "@/lib/api/types";
import { initialsOf, platformColor, platformLabel } from "@/features/portfolio/lib/meta";

export interface SidebarBadge {
  id: string;
  name: string;
  icon: string;
  description: string;
  earned: boolean;
}

interface SidebarProps {
  user: UserPublic;
  platforms: PortfolioPlatform[];
  portfolioUrl: string;
  onExport: () => void;
  badges: SidebarBadge[];
}

export function Sidebar({ user, platforms, portfolioUrl, onExport, badges }: SidebarProps) {
  const [copied, setCopied] = useState(false);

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
        <div className="flex flex-wrap gap-[7px]">
          {badges.map((b) => (
            <div
              key={b.id}
              title={`${b.name} — ${b.description}`}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-[5px] text-[12px] ${
                b.earned
                  ? "border-gold/25 bg-gold/10 text-[#fcd34d]"
                  : "border-border bg-card-bg text-text-muted opacity-60"
              }`}
            >
              <span>{b.icon}</span>
              {b.name}
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
