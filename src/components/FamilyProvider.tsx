"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/components/AuthProvider";
import * as api from "@/lib/api";
import { translateError } from "@/lib/errors";
import { supabase } from "@/lib/supabase";
import type { Family, FamilyRole, Member } from "@/lib/types";

type FamilyContextValue = {
  /** Идёт первичная загрузка семьи и участников. */
  loading: boolean;
  /** Ошибка загрузки (показывается, пока семья не загружена). */
  error: string | null;
  family: Family | null;
  role: FamilyRole | null;
  members: Member[];
  refreshFamily: () => Promise<void>;
  refreshMembers: () => Promise<void>;
};

const FamilyContext = createContext<FamilyContextValue | null>(null);

export function FamilyProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [role, setRole] = useState<FamilyRole | null>(null);
  const [members, setMembers] = useState<Member[]>([]);

  const requestRef = useRef(0);
  const familyIdRef = useRef<string | null>(null);

  const applyFamily = useCallback(
    (nextFamily: Family | null, nextRole: FamilyRole | null) => {
      familyIdRef.current = nextFamily?.id ?? null;
      setFamily(nextFamily);
      setRole(nextRole);
    },
    [],
  );

  const loadAll = useCallback(
    async (uid: string) => {
      const seq = ++requestRef.current;

      // Даём эффекту возможность отмениться, если пользователь успел выйти
      // или переключиться, прежде чем запускать загрузку.
      await Promise.resolve();
      if (seq !== requestRef.current) {
        return;
      }

      if (!supabase) {
        setLoading(false);
        setError("Подключение к Supabase не настроено: проверьте .env.local.");
        return;
      }

      setLoading(true);
      setError(null);

      try {
        await api.ensureProfile();
        const membership = await api.loadMembership(uid);

        if (seq !== requestRef.current) {
          return;
        }

        if (!membership) {
          applyFamily(null, null);
          setMembers([]);
          setLoading(false);
          return;
        }

        const membersData = await api.fetchMembers(membership.family.id);

        if (seq !== requestRef.current) {
          return;
        }

        applyFamily(membership.family, membership.role);
        setMembers(membersData);
        setLoading(false);
      } catch (err) {
        if (seq !== requestRef.current) {
          return;
        }
        setError(
          translateError(err, "Не удалось загрузить данные семьи. Попробуйте ещё раз."),
        );
        setLoading(false);
      }
    },
    [applyFamily],
  );

  useEffect(() => {
    if (authLoading) {
      return;
    }

    let cancelled = false;

    if (!userId) {
      requestRef.current++;
      familyIdRef.current = null;
      async function reset() {
        await Promise.resolve();
        if (cancelled) {
          return;
        }
        setFamily(null);
        setRole(null);
        setMembers([]);
        setError(null);
        setLoading(false);
      }
      void reset();
      return () => {
        cancelled = true;
      };
    }

    const uid = userId;
    async function start() {
      await Promise.resolve();
      if (!cancelled) {
        await loadAll(uid);
      }
    }
    void start();

    return () => {
      cancelled = true;
    };
  }, [authLoading, userId, loadAll]);

  const refreshFamily = useCallback(async () => {
    if (userId) {
      await loadAll(userId);
    }
  }, [userId, loadAll]);

  const refreshMembers = useCallback(async () => {
    const familyId = familyIdRef.current;
    if (!familyId) {
      return;
    }
    const data = await api.fetchMembers(familyId);
    if (familyIdRef.current === familyId) {
      setMembers(data);
    }
  }, []);

  const value = useMemo<FamilyContextValue>(
    () => ({
      loading,
      error,
      family,
      role,
      members,
      refreshFamily,
      refreshMembers,
    }),
    [loading, error, family, role, members, refreshFamily, refreshMembers],
  );

  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>;
}

export function useFamily(): FamilyContextValue {
  const context = useContext(FamilyContext);
  if (!context) {
    throw new Error("useFamily must be used inside <FamilyProvider>");
  }
  return context;
}
