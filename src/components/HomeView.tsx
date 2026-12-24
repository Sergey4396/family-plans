"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/components/AuthProvider";
import { useFamily } from "@/components/FamilyProvider";
import FamilyChatPanel from "@/components/chat/FamilyChatPanel";
import DateStrip from "@/components/plans/DateStrip";
import DayTimeline from "@/components/plans/DayTimeline";
import MobileDayOverview from "@/components/plans/MobileDayOverview";
import PlanCard from "@/components/plans/PlanCard";
import PlanDetailDialog from "@/components/plans/PlanDetailDialog";
import PlanFormDialog from "@/components/plans/PlanFormDialog";
import {
  AlertTriangleIcon,
  CalendarIcon,
  ChevronRightIcon,
  MessageIcon,
  PlusIcon,
} from "@/components/icons";
import { useGeneralChat } from "@/hooks/useGeneralChat";
import { fetchPlans } from "@/lib/api";
import { DAYS_IN_STRIP } from "@/lib/constants";
import {
  addDays,
  dayStartIso,
  formatChatTime,
  formatDayTitle,
  localDateKey,
  toISODate,
} from "@/lib/dates";
import { translateError } from "@/lib/errors";
import { formatCount } from "@/lib/format";
import { getMemberColor } from "@/lib/members";
import { filterPlansForDay, getOverlappingPlanIds } from "@/lib/plans";
import {
  cardClass,
  primaryButtonClass,
  warningBoxClass,
} from "@/lib/styles";
import type { Plan } from "@/lib/types";

type FormState =
  | { mode: "create"; date: string }
  | { mode: "edit"; plan: Plan };

const PLANS_REFRESH_MS = 30000;

export default function HomeView() {
  const { user } = useAuth();
  const { family, members } = useFamily();
  const userId = user?.id ?? "";
  const familyId = family?.id ?? "";

  const [todayIso, setTodayIso] = useState(() => toISODate(new Date()));
  const [windowStart, setWindowStart] = useState(todayIso);
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const [plans, setPlans] = useState<Plan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [plansError, setPlansError] = useState<string | null>(null);
  const plansSeqRef = useRef(0);
  const windowStartRef = useRef(windowStart);

  const [detailPlanId, setDetailPlanId] = useState<string | null>(null);
  const [formState, setFormState] = useState<FormState | null>(null);

  const generalChat = useGeneralChat(familyId, userId);

  useEffect(() => {
    windowStartRef.current = windowStart;
  }, [windowStart]);

  // Следим за сменой календарного дня, если вкладка остаётся открытой на ночь.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTodayIso(toISODate(new Date()));
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const memberById = useMemo(() => {
    const map = new Map<string, (typeof members)[number]>();
    for (const member of members) {
      map.set(member.userId, member);
    }
    return map;
  }, [members]);

  // -------------------------------------------------------------------------
  // Планы
  // -------------------------------------------------------------------------

  const loadPlans = useCallback(
    async (startDate: string, options: { silent?: boolean } = {}) => {
      if (!familyId) {
        return;
      }
      const seq = ++plansSeqRef.current;
      if (!options.silent) {
        setPlansLoading(true);
      }
      setPlansError(null);
      try {
        const data = await fetchPlans(
          familyId,
          dayStartIso(startDate),
          dayStartIso(addDays(startDate, DAYS_IN_STRIP)),
        );
        if (seq !== plansSeqRef.current) {
          return;
        }
        setPlans(data);
      } catch (err) {
        if (seq !== plansSeqRef.current) {
          return;
        }
        setPlansError(translateError(err, "Не удалось загрузить планы семьи"));
      } finally {
        if (seq === plansSeqRef.current) {
          setPlansLoading(false);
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
        await loadPlans(windowStart);
      }
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [windowStart, loadPlans]);

  // Тихое обновление раз в полминуты и при возвращении на вкладку.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") {
        void loadPlans(windowStartRef.current, { silent: true });
      }
    };
    const timer = window.setInterval(refresh, PLANS_REFRESH_MS);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", refresh);
    };
  }, [loadPlans]);

  const dayPlans = useMemo(
    () => filterPlansForDay(plans, selectedDate),
    [plans, selectedDate],
  );

  const overlappingIds = useMemo(
    () => getOverlappingPlanIds(dayPlans),
    [dayPlans],
  );

  const detailPlan = detailPlanId
    ? (plans.find((plan) => plan.id === detailPlanId) ?? null)
    : null;

  const dayUnavailable =
    Boolean(plansError) && !plansLoading && dayPlans.length === 0;
  const showMobileOverview = !plansLoading && !dayUnavailable && dayPlans.length > 0;

  const lastGeneralMessage =
    generalChat.messages.length > 0
      ? generalChat.messages[generalChat.messages.length - 1]
      : null;
  const lastGeneralAuthor = lastGeneralMessage
    ? (memberById.get(lastGeneralMessage.userId)?.displayName ?? "Участник")
    : "";

  function handleSelectDate(dateIso: string) {
    setSelectedDate(dateIso);
  }

  function handleShiftWindow(deltaDays: number) {
    const nextStart = addDays(windowStart, deltaDays);
    const nextEnd = addDays(nextStart, DAYS_IN_STRIP);
    setWindowStart(nextStart);
    setSelectedDate((prev) =>
      prev >= nextStart && prev < nextEnd ? prev : nextStart,
    );
  }

  function handleToday() {
    setWindowStart(todayIso);
    setSelectedDate(todayIso);
  }

  function openCreate() {
    setFormState({ mode: "create", date: selectedDate });
  }

  const handleOpenPlan = useCallback((plan: Plan) => {
    setDetailPlanId(plan.id);
  }, []);

  function handlePlanSaved(dateIso: string) {
    setFormState(null);
    setSelectedDate(dateIso);
    const start = windowStartRef.current;
    const end = addDays(start, DAYS_IN_STRIP);
    if (dateIso >= start && dateIso < end) {
      void loadPlans(start, { silent: true });
    } else {
      // План создан на дату за пределами открытого окна — перелистываем к ней.
      plansSeqRef.current++;
      setWindowStart(dateIso);
    }
  }

  function handlePlanEditFromDetail(plan: Plan) {
    setDetailPlanId(null);
    setFormState({ mode: "edit", plan });
  }

  const handlePlanDeleted = useCallback(
    (planId: string) => {
      setDetailPlanId(null);
      plansSeqRef.current++;
      setPlans((prev) => prev.filter((plan) => plan.id !== planId));
      void loadPlans(windowStartRef.current, { silent: true });
    },
    [loadPlans],
  );

  const handlePlanCountChange = useCallback((planId: string, count: number) => {
    setPlans((prev) => {
      let changed = false;
      const next = prev.map((plan) => {
        if (plan.id === planId && plan.messageCount !== count) {
          changed = true;
          return { ...plan, messageCount: count };
        }
        return plan;
      });
      return changed ? next : prev;
    });
  }, []);

  // -------------------------------------------------------------------------
  // Разметка
  // -------------------------------------------------------------------------

  const dateForForm =
    formState?.mode === "edit"
      ? localDateKey(formState.plan.startsAt)
      : (formState?.date ?? selectedDate);

  return (
    <>
      <div className="flex flex-col gap-4 sm:gap-5">
        <section className="fp-rise">
          <div className="flex items-center justify-between gap-3 lg:items-end">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-accent lg:text-xs">
                Планы семьи
              </p>
              <h1 className="mt-0.5 text-2xl font-semibold tracking-tight lg:mt-1.5 lg:text-3xl">
                Кто где и когда
              </h1>
              <p className="mt-2 hidden max-w-2xl text-sm leading-relaxed text-foreground/55 sm:text-[15px] lg:block">
                Отмечайте планы по часам — семья сразу видит, кто занят, кого нужно
                отвезти и кому нужна машина. Детали удобно обсудить в чате события.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreate}
              aria-label="Запланировать"
              className={`${primaryButtonClass} shrink-0 px-3.5 py-2.5 lg:px-4`}
            >
              <PlusIcon className="h-4 w-4" />
              <span className="lg:hidden">План</span>
              <span className="hidden lg:inline">Запланировать</span>
            </button>
          </div>
        </section>

        <DateStrip
          windowStart={windowStart}
          selectedDate={selectedDate}
          todayIso={todayIso}
          plans={plans}
          loading={plansLoading && plans.length === 0}
          onSelect={handleSelectDate}
          onShiftWindow={handleShiftWindow}
          onToday={handleToday}
        />

        {plansError && (
          <div
            role="alert"
            className={`${warningBoxClass} flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between`}
          >
            <span className="flex items-start gap-2">
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              {plansError}
            </span>
            <button
              type="button"
              onClick={() => void loadPlans(windowStart)}
              className="shrink-0 self-start text-xs font-semibold underline underline-offset-2 hover:no-underline sm:self-auto"
            >
              Повторить
            </button>
          </div>
        )}

        {/* Десктоп: сетка «участники × часы». На мобильном её заменяет сводка ниже. */}
        <div className="fp-rise hidden lg:block">
          <DayTimeline
            dayPlans={dayPlans}
            members={members}
            selectedDate={selectedDate}
            todayIso={todayIso}
            loading={plansLoading}
            unavailable={dayUnavailable}
            onOpenPlan={handleOpenPlan}
          />
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
          <section aria-labelledby="day-plans-title" className="min-w-0">
            {showMobileOverview && (
              <div className="fp-rise mb-4 lg:hidden">
                <MobileDayOverview
                  dayPlans={dayPlans}
                  members={members}
                  currentUserId={userId}
                  onOpenPlan={handleOpenPlan}
                />
              </div>
            )}

            <div className="mb-3 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-foreground/40">
                  Все планы дня
                </p>
                <h2
                  id="day-plans-title"
                  className="mt-0.5 text-lg font-semibold tracking-tight"
                >
                  {formatDayTitle(selectedDate, todayIso)}
                </h2>
              </div>
              {!plansLoading && !dayUnavailable && dayPlans.length > 0 && (
                <span className="shrink-0 rounded-full bg-foreground/5 px-2.5 py-1 text-[11px] font-medium text-foreground/55">
                  {formatCount(dayPlans.length, "план", "плана", "планов")}
                </span>
              )}
            </div>

            {plansLoading && plans.length === 0 ? (
              <div className="flex flex-col gap-2.5" aria-label="Загружаем планы">
                <div className="fp-skeleton h-[92px] rounded-2xl" />
                <div className="fp-skeleton h-[92px] rounded-2xl" />
                <div className="fp-skeleton h-[92px] rounded-2xl" />
              </div>
            ) : dayUnavailable ? (
              <div
                className={`${cardClass} flex flex-col items-center gap-3 px-5 py-8 text-center`}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <AlertTriangleIcon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Планы не загрузились</p>
                  <p className="mt-1 text-xs leading-relaxed text-foreground/55">
                    Проверьте подключение к интернету и попробуйте ещё раз.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadPlans(windowStart)}
                  className={`${primaryButtonClass} px-3.5 py-2 text-xs`}
                >
                  Повторить
                </button>
              </div>
            ) : dayPlans.length === 0 ? (
              <EmptyDay onAdd={openCreate} />
            ) : (
              <div className="flex flex-col gap-2.5">
                {dayPlans.map((plan) => {
                  const author = memberById.get(plan.userId) ?? null;
                  return (
                    <PlanCard
                      key={plan.id}
                      plan={plan}
                      authorName={author?.displayName ?? "Участник"}
                      color={getMemberColor(members, plan.userId)}
                      isOwn={plan.userId === userId}
                      conflict={overlappingIds.has(plan.id)}
                      onOpen={handleOpenPlan}
                    />
                  );
                })}
              </div>
            )}
          </section>

          <FamilyChatPanel
            messages={generalChat.messages}
            loading={generalChat.loading}
            loadError={generalChat.error}
            onRetry={generalChat.retry}
            onSend={generalChat.sendMessage}
            onDelete={generalChat.deleteMessage}
            currentUserId={userId}
            members={members}
            todayIso={todayIso}
          />
        </div>

        {/* Мобильный превью общего чата: полный чат открывается по тапу. */}
        <Link
          href="/chat/"
          className="group flex items-center gap-3 rounded-2xl border border-foreground/10 bg-background p-3.5 transition-colors active:bg-foreground/[0.03] lg:hidden"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <MessageIcon className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold tracking-tight">Чат семьи</span>
              {lastGeneralMessage && (
                <span className="shrink-0 text-[10px] text-foreground/35">
                  {formatChatTime(lastGeneralMessage.createdAt, todayIso)}
                </span>
              )}
            </span>
            <span className="mt-0.5 block truncate text-xs text-foreground/50">
              {lastGeneralMessage
                ? `${lastGeneralAuthor}: ${lastGeneralMessage.body.replace(/\s+/g, " ")}`
                : generalChat.loading
                  ? "Загружаем сообщения…"
                  : "Напишите первым — сообщения видят все участники семьи"}
            </span>
          </span>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/5 text-foreground/45 transition-colors group-active:bg-foreground/10">
            <ChevronRightIcon className="h-4 w-4" />
          </span>
        </Link>

        <p className="text-center text-xs leading-relaxed text-foreground/40">
          Планы и сообщения видят только участники вашей семьи.
        </p>
      </div>

      {formState && (
        <PlanFormDialog
          key={
            formState.mode === "edit"
              ? `edit-${formState.plan.id}`
              : `create-${formState.date}`
          }
          mode={formState.mode}
          familyId={familyId}
          currentUserId={userId}
          members={members}
          todayIso={todayIso}
          defaultDate={dateForForm}
          editingPlan={formState.mode === "edit" ? formState.plan : null}
          onClose={() => setFormState(null)}
          onSaved={handlePlanSaved}
        />
      )}

      {detailPlan && (
        <PlanDetailDialog
          key={detailPlan.id}
          plan={detailPlan}
          members={members}
          currentUserId={userId}
          todayIso={todayIso}
          onClose={() => setDetailPlanId(null)}
          onEdit={handlePlanEditFromDetail}
          onDeleted={() => handlePlanDeleted(detailPlan.id)}
          onCountChange={handlePlanCountChange}
        />
      )}
    </>
  );
}

function EmptyDay({ onAdd }: { onAdd: () => void }) {
  return (
    <div className={`${cardClass} flex flex-col items-center px-5 py-8 text-center sm:py-10`}>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
        <CalendarIcon className="h-6 w-6" />
      </span>
      <p className="mt-3 text-sm font-semibold tracking-tight">
        На этот день планов пока нет
      </p>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-foreground/55">
        Самое время что-то запланировать: поездку, тренировку или встречу. А можно
        просто обсудить планы в чате семьи.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className={`${primaryButtonClass} mt-4 px-3.5 py-2 text-xs`}
      >
        <PlusIcon className="h-4 w-4" />
        Запланировать
      </button>
    </div>
  );
}
