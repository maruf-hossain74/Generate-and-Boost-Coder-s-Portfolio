import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  User,
  Trophy,
  Calendar,
  Link,
  Settings,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  FolderGit2,
  Rocket,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState, useEffect } from "react";
import Logo from "@/components/ui/Logo";
import api from "@/lib/api/client";
import type { ContestListPayload } from "@/lib/api/types";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: boolean;
}

const navItems: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/portfolio", label: "My Portfolio", icon: User },
  { to: "/boost", label: "Boost portfolio", icon: Rocket },
  { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { to: "/contests", label: "Contests", icon: Calendar, badge: true },
  { to: "/platforms", label: "Platforms", icon: Link },
  { to: "/projects", label: "Projects", icon: FolderGit2 },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function Sidebar() {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [contestCount, setContestCount] = useState(0);

  // My Portfolio needs the full width: force collapse, disable the toggle there
  const isPortfolio = pathname === "/portfolio";
  const isCollapsed = isPortfolio || collapsed;

  useEffect(() => {
    let cancelled = false;
    async function fetchContestCount() {
      try {
        const res = await api.get<ContestListPayload>("/contests/upcoming");
        if (!cancelled) {
          setContestCount((res.data.contests || []).length);
        }
      } catch {
        /* ignore */
      }
    }
    fetchContestCount();
    return () => {
      cancelled = true;
    };
  }, []);

  const linkClass = ({ isActive }: { isActive: boolean }, c: boolean) =>
    `group relative flex items-center rounded-lg text-sm transition-colors ${
      c ? "justify-center p-2" : "gap-3 px-3 py-2"
    } ${
      isActive
        ? c
          ? "bg-accent-cyan/10 text-accent-cyan"
          : "bg-accent-cyan/10 text-accent-cyan border border-accent-cyan/20"
        : "text-text-muted hover:text-body-text hover:bg-white/5"
    }`;

  const renderSidebar = (opts: { collapsed: boolean; withToggle: boolean }) => {
    const { collapsed: c, withToggle } = opts;
    return (
      <div
        className={`h-full w-full bg-sidebar-bg border-r border-gray-800 flex flex-col ${
          c ? "px-3 py-6" : "p-6"
        }`}
      >
        <div className="mb-10 flex justify-center">
          <Logo
            variant={c ? "mark" : "full"}
            className={c ? "h-8 w-8" : "h-10 w-auto max-w-full"}
          />
        </div>
        <nav className="relative flex-1 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={(state) => linkClass(state, c)}
              onClick={() => setMobileOpen(false)}
            >
              <item.icon className="w-5 h-5 shrink-0" />
              {!c && <span>{item.label}</span>}
              {item.badge && contestCount > 0 &&
                (c ? (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent-cyan" />
                ) : (
                  <span className="ml-auto bg-accent-cyan text-body-text text-[10px] px-1.5 rounded-full font-bold">
                    {contestCount}
                  </span>
                ))}
              {c && (
                <span className="pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-30 -translate-y-1/2 whitespace-nowrap rounded-md border border-gray-700 bg-sidebar-bg px-2 py-1 text-xs text-body-text opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100">
                  {item.label}
                  {item.badge && contestCount > 0 ? ` (${contestCount})` : ""}
                </span>
              )}
            </NavLink>
          ))}

          {withToggle && !isPortfolio && (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="absolute -right-9 top-1 z-30 hidden h-7 w-7 items-center justify-center rounded-full border border-gray-700 bg-sidebar-bg text-text-muted shadow-md transition-colors hover:border-accent-cyan hover:text-accent-cyan lg:flex"
            >
              {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          )}
        </nav>
      </div>
    );
  };

  return (
    <>
      <button
        className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-sidebar-bg border border-gray-800 rounded-lg text-text-muted"
        onClick={() => setMobileOpen(!mobileOpen)}
      >
        {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      <aside
        className={`relative hidden shrink-0 h-full lg:flex transition-[width] duration-300 ${
          isCollapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {renderSidebar({ collapsed: isCollapsed, withToggle: true })}
      </aside>

      {mobileOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 bg-black/60 z-30"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="lg:hidden fixed inset-y-0 left-0 z-40 w-64 animate-slide-in">
            {renderSidebar({ collapsed: false, withToggle: false })}
          </aside>
        </>
      )}
    </>
  );
}
