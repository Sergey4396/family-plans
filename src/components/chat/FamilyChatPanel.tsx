"use client";

import ChatThread from "@/components/chat/ChatThread";
import { MessageIcon } from "@/components/icons";
import type { ChatMessage, Member } from "@/lib/types";

type FamilyChatPanelProps = {
  messages: ChatMessage[];
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  onSend: (body: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
  currentUserId: string;
  members: Member[];
  todayIso: string;
  className?: string;
};

export default function FamilyChatPanel({
  messages,
  loading,
  loadError,
  onRetry,
  onSend,
  onDelete,
  currentUserId,
  members,
  todayIso,
  className = "",
}: FamilyChatPanelProps) {
  return (
    <section
      id="family-chat"
      aria-labelledby="family-chat-title"
      className={`hidden h-[560px] shrink-0 flex-col overflow-hidden rounded-2xl border border-foreground/10 bg-background lg:sticky lg:top-20 lg:flex lg:h-[calc(100dvh-7rem)] lg:max-h-[720px] ${className}`}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-foreground/10 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <MessageIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 id="family-chat-title" className="text-sm font-semibold tracking-tight sm:text-base">
              Чат семьи
            </h2>
            <p className="mt-0.5 truncate text-xs text-foreground/50">
              Для всех и обо всём
            </p>
          </div>
        </div>
        <span
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
          title="Сообщения обновляются автоматически"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          обновляется
        </span>
      </div>

      <ChatThread
        messages={messages}
        loading={loading}
        loadError={loadError}
        onRetry={onRetry}
        currentUserId={currentUserId}
        members={members}
        todayIso={todayIso}
        emptyTitle="В чате пока тихо"
        emptyText="Напишите первым: спросите, кто сможет отвезти на тренировку, или просто пожелайте всем хорошего дня."
        placeholder="Написать всей семье…"
        onSend={onSend}
        onDelete={onDelete}
      />
    </section>
  );
}
