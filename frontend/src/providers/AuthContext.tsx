import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useAuth as useClerkAuth, useUser } from "@clerk/clerk-react";
import api, { setGetTokenFn } from "@/lib/api/client";
import type { UserPublic } from "@/lib/api/types";

type ClerkUser = ReturnType<typeof useUser>["user"];

interface AuthContextValue {
  user: UserPublic | null;
  clerkUser: ClerkUser;
  isLoaded: boolean;
  isSignedIn: boolean | undefined;
  loading: boolean;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const { user: clerkUser } = useUser();
  const [user, setUser] = useState<UserPublic | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setGetTokenFn(() => getToken());
  }, [getToken]);

  const fetchUserProfile = async () => {
    try {
      const token = await getToken();
      if (token) {
        const res = await api.get<{ user: UserPublic }>("/user/profile", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setUser(res.data.user);
      }
    } catch (err) {
      console.error("Failed to fetch user profile:", err);
      setUser(null);
    }
  };

  useEffect(() => {
    if (isLoaded) {
      setLoading(false);
      if (isSignedIn && clerkUser) {
        fetchUserProfile();
      }
    }
  }, [isLoaded, isSignedIn, clerkUser]);

  const logout = () => {
    setUser(null);
  };

  const value: AuthContextValue = {
    user,
    clerkUser,
    isLoaded,
    isSignedIn,
    loading,
    logout,
    refreshUser: fetchUserProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
