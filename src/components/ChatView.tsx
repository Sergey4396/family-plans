"use client";

import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import ChatThread from "@/components/chat/ChatThread";
import { MessageIcon } from "@/components/icons";
import { useGeneralChat } from "@/hooks/useGeneralChat";
import { toISODate } from "@/lib/dates";

/** Полноэкранный общий чат семьи — отдельная вкладка мобильной навигации. */
export default function ChatView() {
  const { user } = useAuth();
  const { family, members } = useFamily();
  const familyId = family?.id ?? "";
  const userId = user?.id ?? "";

  const chat = useGeneralChat(familyId, userId);
  const todayIso = toISODate(new Date());

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <section
        aria-labelledby="chat-page-title"
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-foreground/10 bg-background shadow-sm"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-foreground/10 px-4 py-3.5 sm:px-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <MessageIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h1
              id="chat-page-title"
              className="text-base font-semibold tracking-tight sm:text-lg"
            >
              Чат семьи
            </h1>
            <p className="mt-0.5 truncate text-xs text-foreground/50">
              {family?.name ?? "Семья"} · для всех и обо всём
            </p>
          </div>
          <span
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 sm:px-2.5"
            title="Сообщения обновляются автоматически"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span className="hidden sm:inline">обновляется</span>
          </span>
        </div>

        <ChatThread
          messages={chat.messages}
          loading={chat.loading}
          loadError={chat.error}
          onRetry={chat.retry}
          currentUserId={userId}
          members={members}
          todayIso={todayIso}
          emptyTitle="В чате пока тихо"
          emptyText="Напишите первым: спросите, кто сможет отвезти на тренировку, или просто пожелайте всем хорошего дня."
          placeholder="Написать всей семье…"
          onSend={chat.sendMessage}
          onDelete={chat.deleteMessage}
        />
      </section>
    </div>
  );
}
