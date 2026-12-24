"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteGeneralMessage,
  fetchGeneralMessages,
  sendGeneralMessage,
} from "@/lib/api";
import { translateError } from "@/lib/errors";
import type { ChatMessage } from "@/lib/types";

const CHAT_REFRESH_MS = 4000;

export type GeneralChatState = {
  messages: ChatMessage[];
  loading: boolean;
  error: string | null;
  sendMessage: (body: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  retry: () => void;
};

/**
 * Общий чат семьи: первая загрузка, тихое обновление раз в 4 секунды, пока
 * вкладка видима, отправка и удаление своих сообщений.
 */
export function useGeneralChat(familyId: string, userId: string): GeneralChatState {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const seqRef = useRef(0);
  const messagesRef = useRef<ChatMessage[]>([]);

  const load = useCallback(
    async (mode: "initial" | "silent") => {
      if (!familyId) {
        return;
      }
      const seq = ++seqRef.current;
      if (mode === "initial") {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await fetchGeneralMessages(familyId);
        if (seq !== seqRef.current) {
          return;
        }
        messagesRef.current = data;
        setMessages(data);
        setError(null);
      } catch (err) {
        if (seq !== seqRef.current) {
          return;
        }
        if (mode === "initial" || messagesRef.current.length === 0) {
          setError(translateError(err, "Не удалось загрузить чат семьи"));
        }
      } finally {
        if (seq === seqRef.current && mode === "initial") {
          setLoading(false);
        }
      }
    },
    [familyId],
  );

  useEffect(() => {
    let cancelled = false;
    async function start() {
      await Promise.resolve();
      if (!cancelled) {
        await load("initial");
      }
    }
    void start();

    const tick = () => {
      if (document.visibilityState === "visible") {
        void load("silent");
      }
    };
    const timer = window.setInterval(tick, CHAT_REFRESH_MS);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        tick();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", tick);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", tick);
    };
  }, [load]);

  const sendMessage = useCallback(
    async (body: string) => {
      seqRef.current++;
      const created = await sendGeneralMessage(familyId, userId, body);
      const current = messagesRef.current;
      if (current.some((message) => message.id === created.id)) {
        return;
      }
      const next = [...current, created];
      messagesRef.current = next;
      setMessages(next);
      setError(null);
    },
    [familyId, userId],
  );

  const deleteMessage = useCallback(async (messageId: string) => {
    seqRef.current++;
    await deleteGeneralMessage(messageId);
    const next = messagesRef.current.filter((message) => message.id !== messageId);
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const retry = useCallback(() => {
    void load("initial");
  }, [load]);

  return { messages, loading, error, sendMessage, deleteMessage, retry };
}
