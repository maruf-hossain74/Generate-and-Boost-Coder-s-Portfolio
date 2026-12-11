import { useState } from "react";
import { Sun, Moon, RefreshCw } from "lucide-react";
import { useAuth } from "@/providers/AuthContext";
import { useTheme } from "@/providers/ThemeContext";
import api from "@/lib/api/client";
import { UserButton } from "@clerk/clerk-react";
import Logo from "@/components/ui/Logo";

export default function Navbar() {
  const { user, refreshUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [syncing, setSyncing] = useState(false);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await api.put("/platforms/sync");
      await refreshUser();
      // Let the portfolio view re-fetch fresh data without a full reload.
      window.dispatchEvent(new Event("cpfolio:synced"));
    } catch (error) {
      console.error("Sync failed:", error);
    } finally {
      // Stop the spinner on success *and* failure — the request can be slow.
      setSyncing(false);
    }
  };

  return (
    <header className="sticky top-0 z-20 bg-sidebar-bg border-b border-gray-800 px-4 lg:px-6 h-14 flex items-center gap-3">
      <div className="lg:hidden pl-10">
        <Logo className="h-8 w-auto max-w-[55vw]" />
      </div>
      <div className="flex items-center gap-3 ml-auto">
        {user && (
          <button
            onClick={handleSync}
            disabled={syncing}
            aria-busy={syncing}
            className="p-2 rounded-lg text-accent-cyan hover:bg-accent-cyan/10 transition-colors disabled:opacity-50"
            title={syncing ? "Syncing…" : "Sync data from connected platforms"}
          >
            <RefreshCw className={`w-5 h-5 ${syncing ? "animate-spin" : ""}`} />
          </button>
        )}

        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg text-text-muted hover:text-body-text hover:bg-white/5 transition-colors"
          title={theme === "dark" ? "Light Mode" : "Dark Mode"}
        >
          {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>

        {user && (
          <UserButton
            appearance={{
              layout: { unsafe_disableDevelopmentModeWarnings: true },
              elements: {
                avatarBox: "w-8 h-8",
                userButtonPopover: "bg-panel-bg border border-gray-800",
                userButtonPopoverFooter: "hidden!",
              },
            }}
            afterSignOutUrl="/"
          />
        )}
      </div>
    </header>
  );
}
