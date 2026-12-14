import { lazy, Suspense } from "react";
import type { ReactNode } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth as useClerkAuth } from "@clerk/clerk-react";
import PublicLayout from "@/components/layout/PublicLayout";
import ProtectedLayout from "@/components/layout/ProtectedLayout";
import { ClerkSignIn, ClerkSignUp } from "@/features/auth/components/ClerkAuth";

const Landing = lazy(() => import("@/features/marketing/pages/LandingPage"));
const Dashboard = lazy(() => import("@/features/dashboard/pages/DashboardPage"));
const Portfolio = lazy(() => import("@/features/portfolio/pages/PortfolioPage"));
const LeaderboardPage = lazy(() => import("@/features/leaderboard/pages/LeaderboardPage"));
const ContestsPage = lazy(() => import("@/features/contests/pages/ContestsPage"));
const PlatformsPage = lazy(() => import("@/features/platforms/pages/PlatformsPage"));
const ProjectsPage = lazy(() => import("@/features/projects/pages/ProjectsPage"));
const BoostPortfolioPage = lazy(() => import("@/features/boost/pages/BoostPortfolioPage"));
const SettingsPage = lazy(() => import("@/features/settings/pages/SettingsPage"));
const PricingPage = lazy(() => import("@/features/marketing/pages/PricingPage"));
const BlogPage = lazy(() => import("@/features/marketing/pages/BlogPage"));

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useClerkAuth();
  if (!isLoaded) return null;
  return isSignedIn ? <>{children}</> : <Navigate to="/login" replace />;
}
function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useClerkAuth();
  if (!isLoaded) return null;
  return isSignedIn ? <Navigate to="/dashboard" replace /> : <>{children}</>;
}

const Fallback = () => (
  <div className="min-h-screen bg-app-bg flex items-center justify-center">
    <div className="w-8 h-8 border-2 border-accent-cyan border-t-transparent rounded-full animate-spin" />
  </div>
);

export default function App() {
  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Landing />} />
          <Route
            path="/login/*"
            element={
              <PublicOnlyRoute>
                <ClerkSignIn />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/signup/*"
            element={
              <PublicOnlyRoute>
                <ClerkSignUp />
              </PublicOnlyRoute>
            }
          />
          <Route path="/portfolio/:cpfolioId" element={<Portfolio />} />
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
          <Route path="/portfolio" element={<Portfolio />} />
          <Route path="/boost" element={<BoostPortfolioPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/contests" element={<ContestsPage />} />
          <Route path="/platforms" element={<PlatformsPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
