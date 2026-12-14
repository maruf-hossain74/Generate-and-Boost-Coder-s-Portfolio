import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Facebook,
  Mail,
  MessageCircle,
  Send,
  Share2,
  Twitter,
  Linkedin,
} from "lucide-react";

interface SharePortfolioButtonProps {
  portfolioUrl: string;
  /** Which edge of the trigger the dropdown aligns to. */
  menuAlign?: "left" | "right";
  /** Extra classes for the trigger button (e.g. `w-full` in the sidebar). */
  className?: string;
}

/**
 * "Share Portfolio" trigger + dropdown: copy link and social share targets.
 * Shared by the dashboard header and the My Portfolio sidebar.
 */
export function SharePortfolioButton({
  portfolioUrl,
  menuAlign = "right",
  className = "",
}: SharePortfolioButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  if (!portfolioUrl) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(portfolioUrl);
    } catch {
      // Fallback for non-secure contexts.
      const el = document.createElement("textarea");
      el.value = portfolioUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const shareText = "Check out my coding portfolio on CPFolio!";
  const shareLinks = [
    {
      label: "Facebook",
      icon: Facebook,
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(portfolioUrl)}`,
    },
    {
      label: "X (Twitter)",
      icon: Twitter,
      href: `https://twitter.com/intent/tweet?url=${encodeURIComponent(portfolioUrl)}&text=${encodeURIComponent(shareText)}`,
    },
    {
      label: "LinkedIn",
      icon: Linkedin,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(portfolioUrl)}`,
    },
    {
      label: "WhatsApp",
      icon: MessageCircle,
      href: `https://wa.me/?text=${encodeURIComponent(`${shareText} ${portfolioUrl}`)}`,
    },
    {
      label: "Telegram",
      icon: Send,
      href: `https://t.me/share/url?url=${encodeURIComponent(portfolioUrl)}&text=${encodeURIComponent(shareText)}`,
    },
    {
      label: "Email",
      icon: Mail,
      href: `mailto:?subject=${encodeURIComponent("My CPFolio Portfolio")}&body=${encodeURIComponent(`${shareText} ${portfolioUrl}`)}`,
    },
  ];

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex items-center justify-center gap-2 rounded-lg border border-accent-cyan/20 bg-accent-cyan/10 px-4 py-2 text-sm font-bold text-accent-cyan transition hover:bg-accent-cyan/20 ${className}`}
      >
        <Share2 className="h-4 w-4" />
        Share Portfolio
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-50 mt-2 w-56 overflow-hidden rounded-xl border border-border-strong bg-panel-bg shadow-2xl ${
            menuAlign === "left" ? "left-0" : "right-0"
          }`}
        >
          <button
            type="button"
            onClick={handleCopyLink}
            role="menuitem"
            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-body-text transition-colors hover:bg-subtle"
          >
            {copied ? (
              <Check className="h-4 w-4 text-accent-green" />
            ) : (
              <Copy className="h-4 w-4 text-text-muted" />
            )}
            <span>{copied ? "Link copied!" : "Copy link"}</span>
          </button>

          <div className="h-px bg-border-dim" />

          {shareLinks.map(({ label, icon: Icon, href }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-body-text transition-colors hover:bg-subtle"
              onClick={() => setOpen(false)}
            >
              <Icon className="h-4 w-4 text-text-muted" />
              <span>{label}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
