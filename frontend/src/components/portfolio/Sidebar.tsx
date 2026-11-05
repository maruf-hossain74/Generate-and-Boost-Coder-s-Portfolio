import { useState } from "react";
import { Check, Copy, FileDown, Link2 } from "lucide-react";
import type { PortfolioPlatform, UserPublic } from "../../api/types";
import { initialsOf, platformColor, platformLabel } from "./platformMeta";

interface SidebarProps {
  user: UserPublic;
  platforms: PortfolioPlatform[];
  portfolioUrl: string;
  onExport: () => void;
}

export function Sidebar({ user, platforms, portfolioUrl, onExport }: SidebarProps) {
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
    <aside className="flex flex-col  gap-6">
      {/* Identity */}
      <div className="flex flex-col items-center text-center">
        <div
          className="flex h-24 w-24 items-center justify-center rounded-full p-[3px]"
          style={{
            background:
              "conic-gradient(#13d4f1 0%, #7c4dff 25%, #ffa116 50%, #2ec769 75%, #13d4f1 100%)",
          }}
        >
          <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-surface">
            {user.avatar ? (
              <img
                src={user.avatar}
                alt={user.displayName || "Avatar"}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="font-mono text-2xl font-semibold text-accent-cyan">
                {initialsOf(user.displayName)}
              </span>
            )}
          </div>
        </div>
        <h1 className="mt-3 text-lg font-semibold text-text-primary">
          {user.displayName || "Unnamed"}
        </h1>
        {user.cpfolioId && (
          <div className="mt-0.5 text-[13px] text-text-muted">@{user.cpfolioId}</div>
        )}
        {user.bio && (
          <p className="mt-2 text-[12px] leading-relaxed text-text-secondary">{user.bio}</p>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={copyLink}
          className="flex items-center justify-center gap-2 rounded-md bg-accent-cyan px-3 py-2 text-[13px] font-semibold text-bg transition-opacity hover:opacity-90"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Copied!" : "Copy link"}
        </button>
        <button
          type="button"
          onClick={onExport}
          className="flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-[13px] font-medium text-text-secondary transition-colors hover:border-accent-cyan hover:text-text-primary"
        >
          <FileDown size={14} />
          Export PDF
        </button>
      </div>

      {/* Linked profiles */}
      <div>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
          Linked profiles
        </h3>
        {platforms.length > 0 ? (
          <ul className="space-y-1.5">
            {platforms.map((p) => (
              <li key={p.platform}>
                <a
                  href={p.profileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-[12px] text-text-secondary transition-colors hover:border-accent-cyan/50 hover:text-text-primary"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ background: platformColor(p.platform) }}
                  />
                  <span className="flex-1">{platformLabel(p.platform)}</span>
                  <span className="font-mono text-text-muted">@{p.handle}</span>
                  <Link2 size={11} className="text-text-muted" />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12px] text-text-muted">No platforms linked</p>
        )}
      </div>
    </aside>
  );
}
