"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import MemberAvatar from "@/components/MemberAvatar";
import {
  AlertTriangleIcon,
  MessageIcon,
  SendIcon,
  TrashIcon,
} from "@/components/icons";
import { MAX_MESSAGE_LENGTH } from "@/lib/constants";
import { formatChatTime } from "@/lib/dates";
import { translateError } from "@/lib/errors";
import { getMemberColor } from "@/lib/members";
import {
  errorBoxClass,
  primaryButtonClass,
} from "@/lib/styles";
import type { ChatMessage, Member } from "@/lib/types";

type ChatThreadProps = {
  messages: ChatMessage[];
  loading: boolean;
  loadError: string | null;
  onRetry?: () => void;
  currentUserId: string;
  members: Member[];
  todayIso: string;
  emptyTitle: string;
  emptyText: string;
  placeholder?: string;
  onSend: (body: string) => Promise<void>;
  onDelete?: (messageId: string) => Promise<void>;
  compact?: boolean;
  className?: string;
};

const GROUP_GAP_MS = 5 * 60 * 1000;

export default function ChatThread({
  messages,
  loading,
  loadError,
  onRetry,
  currentUserId,
  members,
  todayIso,
  emptyTitle,
  emptyText,
  placeholder = "Написать сообщение…",
  onSend,
  onDelete,
  compact = false,
  className = "",
}: ChatThreadProps) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const nearBottomRef = useRef(true);
  const initialScrollRef = useRef(true);
  const lastCountRef = useRef(0);

  const memberById = useMemo(() => {
    const map = new Map<string, Member>();
    for (const member of members) {
      map.set(member.userId, member);
    }
    return map;
  }, [members]);

  // Автопрокрутка вниз при первой загрузке, при своём сообщении и если пользователь уже внизу.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || messages.length === 0) {
      lastCountRef.current = messages.length;
      return;
    }
    const previousCount = lastCountRef.current;
    const grew = messages.length > previousCount;
    const latest = messages[messages.length - 1];
    const ownNewMessage = grew && latest?.userId === currentUserId;

    if (initialScrollRef.current || nearBottomRef.current || ownNewMessage) {
      el.scrollTop = el.scrollHeight;
      nearBottomRef.current = true;
    }
    if (messages.length > 0) {
      initialScrollRef.current = false;
    }
    lastCountRef.current = messages.length;
  }, [messages, currentUserId]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [draft]);

  async function submitDraft() {
    if (sending) {
      return;
    }
    const text = draft.trim();
    if (!text) {
      return;
    }
    setSending(true);
    setActionError(null);
    setConfirmDeleteId(null);
    try {
      await onSend(text);
      setDraft("");
      nearBottomRef.current = true;
      initialScrollRef.current = true;
    } catch (err) {
      setActionError(translateError(err, "Не удалось отправить сообщение"));
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitDraft();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      if (event.nativeEvent.isComposing) {
        return;
      }
      event.preventDefault();
      void submitDraft();
    }
  }

  async function handleDelete(messageId: string) {
    if (!onDelete || deletingId) {
      return;
    }
    setDeletingId(messageId);
    setActionError(null);
    try {
      await onDelete(messageId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(translateError(err, "Не удалось удалить сообщение"));
    } finally {
      setDeletingId(null);
    }
  }

  function isFirstInGroup(index: number): boolean {
    if (index === 0) {
      return true;
    }
    const prev = messages[index - 1];
    const current = messages[index];
    if (prev.userId !== current.userId) {
      return true;
    }
    return (
      new Date(current.createdAt).getTime() - new Date(prev.createdAt).getTime() >
      GROUP_GAP_MS
    );
  }

  const content = (() => {
    if (loading && messages.length === 0) {
      return (
        <div className="flex flex-col gap-4 py-2" aria-label="Загружаем сообщения">
          <div className="flex items-end gap-2.5">
            <span className="fp-skeleton h-7 w-7 rounded-full" />
            <span className="fp-skeleton h-14 w-48 rounded-2xl" />
          </div>
          <div className="flex flex-row-reverse items-end gap-2.5">
            <span className="fp-skeleton h-11 w-40 rounded-2xl" />
          </div>
          <div className="flex items-end gap-2.5">
            <span className="fp-skeleton h-7 w-7 rounded-full" />
            <span className="fp-skeleton h-11 w-56 rounded-2xl" />
          </div>
        </div>
      );
    }

    if (loadError && messages.length === 0) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-4 py-8 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
            <AlertTriangleIcon className="h-5 w-5" />
          </span>
          <p className="max-w-xs text-sm leading-relaxed text-foreground/65">{loadError}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className={`${primaryButtonClass} px-3.5 py-2 text-xs`}
            >
              Повторить
            </button>
          )}
        </div>
      );
    }

    if (messages.length === 0) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-2.5 px-4 py-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
            <MessageIcon className="h-6 w-6" />
          </span>
          <p className="text-sm font-semibold tracking-tight">{emptyTitle}</p>
          <p className="max-w-[17rem] text-xs leading-relaxed text-foreground/55">
            {emptyText}
          </p>
        </div>
      );
    }

    return (
      <div className="flex flex-col">
        {messages.map((message, index) => {
          const isOwn = message.userId === currentUserId;
          const member = memberById.get(message.userId);
          const name = member?.displayName ?? "Бывший участник";
          const color = getMemberColor(members, message.userId);
          const first = isFirstInGroup(index);
          const confirming = confirmDeleteId === message.id;

          return (
            <div
              key={message.id}
              className={`group flex gap-2.5 ${isOwn ? "flex-row-reverse" : ""} ${
                first ? "mt-3.5 first:mt-0" : "mt-1"
              }`}
            >
              {!isOwn &&
                (first ? (
                  <MemberAvatar
                    name={name}
                    color={color}
                    size={compact ? "xs" : "sm"}
                    className="mt-4"
                  />
                ) : (
                  <span
                    className={`shrink-0 ${compact ? "w-6" : "w-8"}`}
                    aria-hidden="true"
                  />
                ))}

              <div
                className={`flex min-w-0 max-w-[84%] flex-col ${
                  isOwn ? "items-end" : "items-start"
                }`}
              >
                {first && !isOwn && (
                  <span className="mb-1 px-1 text-[11px] font-medium text-foreground/55">
                    {name}
                  </span>
                )}

                <div
                  className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] ${
                    isOwn
                      ? "rounded-tr-md bg-accent text-accent-contrast"
                      : "rounded-tl-md bg-foreground/[0.055] text-foreground"
                  }`}
                >
                  {message.body}
                </div>

                <div
                  className={`mt-1 flex items-center gap-1.5 px-1 text-[10px] text-foreground/40 ${
                    isOwn ? "flex-row-reverse" : ""
                  }`}
                >
                  <span>{formatChatTime(message.createdAt, todayIso)}</span>
                  {onDelete && isOwn && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(message.id)}
                      aria-label="Удалить сообщение"
                      title="Удалить сообщение"
                      className="inline-flex h-5 w-5 items-center justify-center rounded text-foreground/35 opacity-70 transition-colors hover:bg-red-500/10 hover:text-red-500 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {confirming && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-red-500/20 bg-red-500/5 px-2.5 py-1.5 text-[11px]">
                    <span>Удалить сообщение?</span>
                    <button
                      type="button"
                      onClick={() => void handleDelete(message.id)}
                      disabled={deletingId === message.id}
                      className="font-semibold text-red-600 hover:underline disabled:opacity-50 dark:text-red-400"
                    >
                      {deletingId === message.id ? "Удаляем…" : "Да"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      disabled={deletingId === message.id}
                      className="text-foreground/60 hover:underline disabled:opacity-50"
                    >
                      Нет
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  })();

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${className}`}>
      <div
        ref={scrollRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          nearBottomRef.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="fp-chat-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4"
      >
        {messages.length > 0 && loadError && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <span>Не удалось обновить чат.</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="font-semibold underline-offset-2 hover:underline"
              >
                Повторить
              </button>
            )}
          </div>
        )}
        {content}
      </div>

      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-foreground/10 bg-background p-2.5 sm:p-3"
      >
        {actionError && (
          <p role="alert" className={`${errorBoxClass} mb-2 text-xs`}>
            {actionError}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder={placeholder}
            aria-label={placeholder}
            className="max-h-28 min-h-[42px] flex-1 resize-none rounded-xl border border-foreground/15 bg-transparent px-3.5 py-2.5 text-base leading-relaxed outline-none transition-colors placeholder:text-foreground/35 focus:border-accent/70 focus:ring-2 focus:ring-accent/15 sm:text-sm"
          />
          <button
            type="submit"
            disabled={sending || draft.trim().length === 0}
            aria-label="Отправить сообщение"
            title="Отправить (Enter)"
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-accent text-accent-contrast transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-40"
          >
            <SendIcon className="h-[18px] w-[18px]" />
          </button>
        </div>
      </form>
    </div>
  );
}
