import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchSession, logout, type User } from "../lib/auth";
import { SESSION_ENDED } from "../lib/http";

type AuthState = {
  /** Null for a visitor. The session itself is in a cookie that only the API can read. */
  user: User | null;
  loading: boolean;
  /** After entering, creating an account or changing the password. */
  setUser: (user: User) => void;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSession()
      .then((found) => found && setUser(found), console.error)
      .finally(() => setLoading(false));
    const end = () => setUser(null);
    window.addEventListener(SESSION_ENDED, end);
    return () => window.removeEventListener(SESSION_ENDED, end);
  }, []);

  const signOut = async () => {
    // Only the API can delete the cookie: without an answer, the customer is still signed in.
    await logout();
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, loading, setUser, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
