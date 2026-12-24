"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import ChatThread from "@/components/chat/ChatThread";
import MemberAvatar from "@/components/MemberAvatar";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Modal from "@/components/ui/Modal";
import {
  CarIcon,
  ClockIcon,
  InfoIcon,
  MapPinIcon,
  PencilIcon,
  RouteIcon,
  TrashIcon,
} from "@/components/icons";
import {
  deletePlan,
  deletePlanMessage,
  fetchPlanMessages,
  sendPlanMessage,
} from "@/lib/api";
import {
  formatDateLong,
  formatPlanDuration,
  formatTimeRange,
  localDateKey,
} from "@/lib/dates";
import { translateError } from "@/lib/errors";
import { formatCount } from "@/lib/format";
import { getMemberColor, memberSoftStyle } from "@/lib/members";
import {
  dangerButtonClass,
  iconButtonClass,
  secondaryButtonClass,
} from "@/lib/styles";
import type { ChatMessage, Member, Plan } from "@/lib/types";

type PlanDetailDialogProps = {
  plan: Plan;
  members: Member[];
  currentUserId: string;
  todayIso: string;
  onClose: () => void;
  onEdit: (plan: Plan) => void;
  onDeleted: () => void;
  onCountChange: (planId: string, count: number) => void;
};

export default function PlanDetailDialog({
  plan,
  members,
  currentUserId,
  todayIso,
  onClose,
  onEdit,
  onDeleted,
  onCountChange,
}: PlanDetailDialogProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const loadSeqRef = useRef(0);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const memberById = useMemo(() => {
    const map = new Map<string, Member>();
    for (const member of members) {
      map.set(member.userId, member);
    }
    return map;
  }, [members]);

  const author = memberById.get(plan.userId);
  const authorName = author?.displayName ?? "Участник";
  const authorColor = getMemberColor(members, plan.userId);
  const isOwn = plan.userId === currentUserId;
  const planDate = localDateKey(plan.startsAt);
  const formattedDate = formatDateLong(planDate, todayIso);
  const timeRange = formatTimeRange(plan.startsAt, plan.endsAt);
  const duration = formatPlanDuration(plan.startsAt, plan.endsAt);

  const applyMessages = useCallback(
    (next: ChatMessage[]) => {
      messagesRef.current = next;
      setMessages(next);
      onCountChange(plan.id, next.length);
    },
    [onCountChange, plan.id],
  );

  const loadMessages = useCallback(
    async (mode: "initial" | "silent") => {
      const seq = ++loadSeqRef.current;
      if (mode === "initial") {
        setMessagesLoading(true);
        setMessagesError(null);
      }
      try {
        const data = await fetchPlanMessages(plan.id);
        if (seq !== loadSeqRef.current) {
          return;
        }
        setMessagesError(null);
        applyMessages(data);
      } catch (err) {
        if (seq !== loadSeqRef.current) {
          return;
        }
        if (mode === "initial") {
          setMessagesError(
            translateError(err, "Не удалось загрузить чат события"),
          );
        }
      } finally {
        if (seq === loadSeqRef.current && mode === "initial") {
          setMessagesLoading(false);
        }
      }
    },
    [plan.id, applyMessages],
  );

  // Первая загрузка чата + тихое обновление, пока окно открыто и вкладка видима.
  useEffect(() => {
    let cancelled = false;
    async function start() {
      await Promise.resolve();
      if (!cancelled) {
        await loadMessages("initial");
      }
    }
    void start();

    const tick = () => {
      if (document.visibilityState === "visible") {
        void loadMessages("silent");
      }
    };
    const timer = window.setInterval(tick, 3500);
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
  }, [loadMessages]);

  const handleSend = useCallback(
    async (body: string) => {
      loadSeqRef.current++;
      const created = await sendPlanMessage(plan.id, currentUserId, body);
      if (messagesRef.current.some((message) => message.id === created.id)) {
        return;
      }
      applyMessages([...messagesRef.current, created]);
    },
    [plan.id, currentUserId, applyMessages],
  );

  const handleDeleteMessage = useCallback(
    async (messageId: string) => {
      loadSeqRef.current++;
      await deletePlanMessage(messageId);
      applyMessages(messagesRef.current.filter((message) => message.id !== messageId));
    },
    [applyMessages],
  );

  async function handleConfirmDeletePlan() {
    if (deleteBusy) {
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deletePlan(plan.id);
      onDeleted();
    } catch (err) {
      setDeleteError(translateError(err, "Не удалось удалить план"));
      setDeleteBusy(false);
    }
  }

  return (
    <>
      <Modal
        title={
          <span className="flex items-start gap-2.5">
            <span
              className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: authorColor }}
              aria-hidden="true"
            />
            <span className="min-w-0">{plan.title}</span>
          </span>
        }
        subtitle={`${isOwn ? "Ваш план" : `План: ${authorName}`} · ${formattedDate}`}
        onClose={onClose}
        size="3xl"
        panelClassName="h-[92dvh] sm:h-[min(740px,88dvh)]"
        bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row"
        headerActions={
          isOwn ? (
            <div className="flex items-center md:hidden">
              <button
                type="button"
                onClick={() => onEdit(plan)}
                aria-label="Редактировать план"
                title="Редактировать план"
                className={iconButtonClass}
              >
                <PencilIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setConfirmDelete(true);
                }}
                aria-label="Удалить план"
                title="Удалить план"
                className={`${iconButtonClass} hover:bg-red-500/10 hover:text-red-500`}
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          ) : undefined
        }
      >
        {/* Детали плана */}
        <div className="fp-chat-scroll max-h-[40dvh] shrink-0 overflow-y-auto p-4 sm:p-5 md:max-h-none md:w-[42%] md:shrink md:p-6">
          {/* Мобильная компактная сводка: больше места остаётся чату */}
          <div className="flex flex-col gap-3 md:hidden">
            <div className="rounded-xl border border-foreground/10 bg-foreground/[0.02] p-3.5">
              <div className="flex items-start gap-2.5">
                <ClockIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <div className="min-w-0">
                  <p className="text-base font-semibold tracking-tight tabular-nums">
                    {timeRange}
                    {duration && (
                      <span className="ml-1.5 text-xs font-normal text-foreground/50">
                        · {duration}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-foreground/50">{formattedDate}</p>
                </div>
              </div>
              {plan.location && (
                <div className="mt-2.5 flex items-start gap-2.5">
                  <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-foreground/45" />
                  <p className="min-w-0 break-words text-sm leading-snug">
                    {plan.location}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {plan.needsRide ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                  <RouteIcon className="h-3.5 w-3.5" />
                  Нужно отвезти
                  <span className="font-normal text-foreground/50">· кто-то из семьи</span>
                </span>
              ) : plan.needsCar ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  <CarIcon className="h-3.5 w-3.5" />
                  Нужна машина
                  <span className="font-normal text-foreground/50">· едет за рулём</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-foreground/5 px-2.5 py-1 text-[11px] text-foreground/50">
                  <InfoIcon className="h-3.5 w-3.5" />
                  Помощь с дорогой не нужна
                </span>
              )}
            </div>

            {plan.note && (
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-foreground/45">
                  Заметка
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/75">
                  {plan.note}
                </p>
              </div>
            )}

            {!isOwn && (
              <p className="text-xs leading-relaxed text-foreground/45">
                Редактировать и удалять план может только его автор.
              </p>
            )}
          </div>

          {/* Десктоп: подробные карточки деталей */}
          <div className="hidden md:flex md:flex-col md:gap-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <ClockIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
                  Когда
                </p>
                <p className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums">
                  {timeRange}
                </p>
                <p className="mt-0.5 text-sm text-foreground/55">
                  {formattedDate}
                  {duration ? ` · ${duration}` : ""}
                </p>
              </div>
            </div>

            {plan.location && (
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 text-foreground/65">
                  <MapPinIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
                    Где
                  </p>
                  <p className="mt-1 break-words text-sm font-medium leading-relaxed">
                    {plan.location}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <MemberAvatar name={authorName} color={authorColor} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {authorName}
                  {isOwn && (
                    <span className="ml-1.5 text-xs font-normal text-foreground/45">
                      это вы
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-foreground/45">
                  {isOwn ? "Вы запланировали" : "Запланировал(а) участник семьи"}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
                Помощь с дорогой
              </p>
              {plan.needsRide ? (
                <div
                  className="mt-2 flex items-start gap-3 rounded-xl border p-3"
                  style={memberSoftStyle("#0ea5e9")}
                >
                  <RouteIcon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-sky-600 dark:text-sky-300" />
                  <div>
                    <p className="text-sm font-semibold">Нужно отвезти</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-foreground/60">
                      Кто-то из семьи должен отвезти. Договоритесь, кто сможет, в чате
                      события.
                    </p>
                  </div>
                </div>
              ) : plan.needsCar ? (
                <div
                  className="mt-2 flex items-start gap-3 rounded-xl border p-3"
                  style={memberSoftStyle("#10b981")}
                >
                  <CarIcon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-emerald-600 dark:text-emerald-300" />
                  <div>
                    <p className="text-sm font-semibold">Нужна машина</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-foreground/60">
                      Участник планирует быть за рулём.
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-2 flex items-center gap-2 text-sm text-foreground/50">
                  <InfoIcon className="h-4 w-4 shrink-0" />
                  Помощь с дорогой не нужна
                </p>
              )}
            </div>

            {plan.note && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-foreground/45">
                  Заметка
                </p>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/75">
                  {plan.note}
                </p>
              </div>
            )}

            {isOwn ? (
              <div className="hidden flex-wrap gap-2 border-t border-foreground/10 pt-4 md:flex">
                <button
                  type="button"
                  onClick={() => onEdit(plan)}
                  className={`${secondaryButtonClass} px-3.5 py-2 text-xs`}
                >
                  <PencilIcon className="h-4 w-4" />
                  Редактировать
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setConfirmDelete(true);
                  }}
                  className={`${dangerButtonClass} px-3.5 py-2 text-xs`}
                >
                  <TrashIcon className="h-4 w-4" />
                  Удалить
                </button>
              </div>
            ) : (
              <p className="border-t border-foreground/10 pt-4 text-xs leading-relaxed text-foreground/45">
                Редактировать и удалять план может только его автор.
              </p>
            )}
          </div>
        </div>

        {/* Чат события */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col border-t border-foreground/10 md:border-l md:border-t-0">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-foreground/10 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold tracking-tight">Чат события</h3>
              <p className="mt-0.5 hidden text-xs text-foreground/45 sm:block">
                Обсудите детали — сообщения видят все участники семьи
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-foreground/5 px-2.5 py-1 text-[11px] font-medium tabular-nums text-foreground/55">
              {formatCount(messages.length, "сообщение", "сообщения", "сообщений")}
            </span>
          </div>

          <ChatThread
            messages={messages}
            loading={messagesLoading}
            loadError={messagesError}
            onRetry={() => void loadMessages("initial")}
            currentUserId={currentUserId}
            members={members}
            todayIso={todayIso}
            emptyTitle="Сообщений пока нет"
            emptyText="Напишите здесь — например, можно договориться, кто отвезёт, или уточнить место встречи."
            placeholder="Написать по этому плану…"
            onSend={handleSend}
            onDelete={handleDeleteMessage}
            compact
          />
        </div>
      </Modal>

      {confirmDelete && (
        <ConfirmDialog
          title="Удалить план?"
          description={`План «${plan.title}» и весь его чат исчезнут для всех участников семьи. Это действие нельзя отменить.`}
          confirmLabel="Удалить план"
          busy={deleteBusy}
          error={deleteError}
          onConfirm={() => void handleConfirmDeletePlan()}
          onCancel={() => {
            if (!deleteBusy) {
              setConfirmDelete(false);
              setDeleteError(null);
            }
          }}
        />
      )}
    </>
  );
}
