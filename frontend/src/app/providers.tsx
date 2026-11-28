import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/clerk-react";
import { ThemeProvider } from "@/providers/ThemeContext";
import { AuthProvider } from "@/providers/AuthContext";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider
      publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY}
      appearance={{
        layout: { unsafe_disableDevelopmentModeWarnings: true },
        elements: { footer: "hidden!" },
      }}
    >
      <ThemeProvider>
        <AuthProvider>{children}</AuthProvider>
      </ThemeProvider>
    </ClerkProvider>
  );
}
