"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  apiRequest,
  initAuthToken,
  isApiConfigured,
  setAuthToken,
  setUnauthorizedHandler,
} from "@/lib/apiClient";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  /** Имя для приветствия. */
  displayName: string;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthResponse = {
  token: string;
  user: AuthUser;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(() => isApiConfigured);

  // Восстанавливаем сессию по токену из localStorage.
  useEffect(() => {
    if (!isApiConfigured) {
      return;
    }

    let active = true;
    setUnauthorizedHandler(() => {
      if (active) {
        setAuthToken(null);
        setUser(null);
      }
    });

    const token = initAuthToken();

    async function restore() {
      if (!token) {
        if (active) {
          setLoading(false);
        }
        return;
      }
      try {
        const result = await apiRequest<{ user: AuthUser }>("/api/auth/me");
        if (active) {
          setUser(result.user);
        }
      } catch {
        if (active) {
          setAuthToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void restore();

    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: { email, password },
      auth: false,
    });
    setAuthToken(result.token);
    setUser(result.user);
  }, []);

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      const result = await apiRequest<AuthResponse>("/api/auth/register", {
        method: "POST",
        body: { displayName: name, email, password },
        auth: false,
      });
      setAuthToken(result.token);
      setUser(result.user);
    },
    [],
  );

  const signOut = useCallback(async () => {
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } catch {
      // Даже если сервер недоступен, локально выходим из аккаунта.
    } finally {
      setAuthToken(null);
      setUser(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const result = await apiRequest<{ user: AuthUser }>("/api/auth/me");
      setUser(result.user);
    } catch {
      // Игнорируем: если сессия истекла, обработчик 401 уже разлогинил пользователя.
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      displayName: user?.displayName || user?.email || "",
      signIn,
      signUp,
      signOut,
      refreshUser,
    }),
    [user, loading, signIn, signUp, signOut, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
}
