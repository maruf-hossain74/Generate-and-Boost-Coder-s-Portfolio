import { createContext, useContext, useEffect, useState } from "react";
import { useAuth as useClerkAuth, useUser } from "@clerk/clerk-react";
import api, { setGetTokenFn } from "../api/axios";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const { user: clerkUser } = useUser();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setGetTokenFn(getToken);
  }, [getToken]);

  useEffect(() => {
    if (isLoaded) {
      setLoading(false);
      if (isSignedIn && clerkUser) {
        fetchUserProfile();
      }
    }
  }, [isLoaded, isSignedIn, clerkUser]);

  const fetchUserProfile = async () => {
    try {
      const token = await getToken();
      if (token) {
        const res = await api.get("/user/profile", {
          headers: { Authorization: `Bearer ${token}` },
        });
        setUser(res.data.user);
      }
    } catch (err) {
      console.error("Failed to fetch user profile:", err);
      setUser(null);
    }
  };

  const logout = () => {
    setUser(null);
  };

  const value = {
    user,
    clerkUser,
    isLoaded,
    isSignedIn,
    loading,
    logout,
    refreshUser: fetchUserProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}