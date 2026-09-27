import { Routes, Route, Navigate } from "react-router-dom";
import { SignedIn, SignedOut, UserButton } from "@clerk/clerk-react";
import PublicLayout from "./components/layout/PublicLayout";
import ProtectedLayout from "./components/layout/ProtectedLayout";
import Landing from "./pages/Landing";
import Dashboard from "./pages/Dashboard";
import Portfolio from "./pages/Portfolio";
import LeaderboardPage from "./pages/Leaderboard";
import ContestsPage from "./pages/Contests";
import PlatformsPage from "./pages/Platforms";
import SettingsPage from "./pages/Settings";
import PricingPage from "./pages/Pricing";
import BlogPage from "./pages/Blog";
import { ClerkSignIn, ClerkSignUp } from "./components/auth/ClerkAuth";

function ProtectedRoute({ children }) {
  return (
    <SignedIn>
      {children}
    </SignedIn>
  );
}

function PublicOnlyRoute({ children }) {
  return (
    <SignedOut>
      {children}
    </SignedOut>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<PublicOnlyRoute><ClerkSignIn /></PublicOnlyRoute>} />
        <Route path="/signup" element={<PublicOnlyRoute><ClerkSignUp /></PublicOnlyRoute>} />
        <Route path="/portfolio/:codefolioId" element={<Portfolio />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/blog" element={<BlogPage />} />
      </Route>
      <Route
        element={
          <ProtectedRoute>
            <ProtectedLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/portfolio/:codefolioId" element={<Portfolio />} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/contests" element={<ContestsPage />} />
        <Route path="/platforms" element={<PlatformsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}