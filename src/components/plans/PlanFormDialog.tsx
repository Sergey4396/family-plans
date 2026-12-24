"use client";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import MemberAvatar from "@/components/MemberAvatar";
import Modal from "@/components/ui/Modal";
import {
  AlertTriangleIcon,
  CarIcon,
  CheckIcon,
  ClockIcon,
  InfoIcon,
  MapPinIcon,
  RouteIcon,
  UsersIcon,
} from "@/components/icons";
import { createPlan, fetchPlans, updatePlan } from "@/lib/api";
import {
  MAX_PLAN_LOCATION,
  MAX_PLAN_NOTE,
  MAX_PLAN_TITLE,
} from "@/lib/constants";
import {
  combineDateTime,
  dayStartIso,
  defaultEndTimeFor,
  defaultStartTimeFor,
  formatDateLong,
  formatPlanDuration,
  formatTimeRange,
  isValidISODate,
  localDateInput,
  localTimeLabel,
  nextDayStartIso,
  timeToMinutes,
} from "@/lib/dates";
import { translateError } from "@/lib/errors";
import { getMemberColor } from "@/lib/members";
import { getPlanConflicts } from "@/lib/plans";
import {
  errorBoxClass,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  successBoxClass,
  warningBoxClass,
} from "@/lib/styles";
import type { Member, Plan, PlanInput } from "@/lib/types";

type PlanFormDialogProps = {
  mode: "create" | "edit";
  familyId: string;
  currentUserId: string;
  members: Member[];
  todayIso: string;
  defaultDate: string;
  editingPlan?: Plan | null;
  onClose: () => void;
  onSaved: (dateIso: string) => void;
};

function cleanLine(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** Подпись помощи с дорогой для списков занятости в форме. */
function transportNote(plan: Plan): string {
  if (plan.needsRide) {
    return " · нужно отвезти";
  }
  if (plan.needsCar) {
    return " · нужна машина";
  }
  return "";
}

const transportToggleBase =
  "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

export default function PlanFormDialog({
  mode,
  familyId,
  currentUserId,
  members,
  todayIso,
  defaultDate,
  editingPlan,
  onClose,
  onSaved,
}: PlanFormDialogProps) {
  const isEdit = mode === "edit" && Boolean(editingPlan);

  const initial = useMemo(() => {
    if (editingPlan) {
      return {
        title: editingPlan.title,
        location: editingPlan.location,
        date: localDateInput(editingPlan.startsAt),
        startTime: localTimeLabel(editingPlan.startsAt),
        endTime: localTimeLabel(editingPlan.endsAt),
        needsRide: editingPlan.needsRide,
        needsCar: editingPlan.needsCar,
        note: editingPlan.note,
      };
    }
    const start = defaultStartTimeFor(defaultDate);
    return {
      title: "",
      location: "",
      date: defaultDate,
      startTime: start,
      endTime: defaultEndTimeFor(start),
      needsRide: false,
      needsCar: false,
      note: "",
    };
  }, [editingPlan, defaultDate]);

  const [title, setTitle] = useState(initial.title);
  const [location, setLocation] = useState(initial.location);
  const [date, setDate] = useState(initial.date);
  const [startTime, setStartTime] = useState(initial.startTime);
  const [endTime, setEndTime] = useState(initial.endTime);
  const [needsRide, setNeedsRide] = useState(initial.needsRide);
  const [needsCar, setNeedsCar] = useState(initial.needsCar);
  const [note, setNote] = useState(initial.note);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [dayPlans, setDayPlans] = useState<Plan[]>([]);
  const [conflictLoading, setConflictLoading] = useState(true);
  const [conflictError, setConflictError] = useState<string | null>(null);

  // Занятость семьи на выбранную дату — отдельным запросом, чтобы подсказка
  // работала и для дат за пределами открытого окна календаря.
  useEffect(() => {
    let cancelled = false;

    async function loadDay() {
      // Микрозадача отделяет синхронные setState от тела эффекта.
      await Promise.resolve();
      if (cancelled) {
        return;
      }

      if (!isValidISODate(date)) {
        setDayPlans([]);
        setConflictLoading(false);
        setConflictError(null);
        return;
      }

      setConflictLoading(true);
      setConflictError(null);
      try {
        const data = await fetchPlans(
          familyId,
          dayStartIso(date),
          nextDayStartIso(date),
          { withMessageCounts: false },
        );
        if (cancelled) {
          return;
        }
        setDayPlans(data);
        setConflictLoading(false);
      } catch (err) {
        if (cancelled) {
          return;
        }
        setDayPlans([]);
        setConflictLoading(false);
        setConflictError(
          translateError(err, "Не удалось проверить, кто занят в это время"),
        );
      }
    }

    void loadDay();
    return () => {
      cancelled = true;
    };
  }, [familyId, date]);

  const draftInterval = useMemo(() => {
    const start = combineDateTime(date, startTime);
    const end = combineDateTime(date, endTime);
    if (!start || !end || end.getTime() <= start.getTime()) {
      return null;
    }
    return { startsAt: start.toISOString(), endsAt: end.toISOString() };
  }, [date, startTime, endTime]);

  const conflicts = useMemo(() => {
    if (!draftInterval) {
      return null;
    }
    return getPlanConflicts(
      dayPlans,
      draftInterval,
      currentUserId,
      editingPlan?.id,
    );
  }, [dayPlans, draftInterval, currentUserId, editingPlan?.id]);

  const orderedOtherConflicts = useMemo(() => {
    if (!conflicts) {
      return [];
    }
    const byUser = new Map(conflicts.others.map((group) => [group.userId, group.plans]));
    const ordered: Array<{ member: Member; plans: Plan[] }> = [];
    for (const member of members) {
      const plans = byUser.get(member.userId);
      if (plans && plans.length > 0) {
        ordered.push({ member, plans });
      }
    }
    return ordered;
  }, [conflicts, members]);

  function handleStartTimeChange(value: string) {
    setStartTime(value);
    const nextStart = timeToMinutes(value);
    const currentEnd = timeToMinutes(endTime);
    if (nextStart !== null && (currentEnd === null || currentEnd <= nextStart)) {
      setEndTime(defaultEndTimeFor(value));
    }
  }

  function toggleRide() {
    const next = !needsRide;
    setNeedsRide(next);
    if (next) {
      setNeedsCar(false);
    }
  }

  function toggleCar() {
    const next = !needsCar;
    setNeedsCar(next);
    if (next) {
      setNeedsRide(false);
    }
  }

  function validate(): string | null {
    const cleanTitle = cleanLine(title);
    if (!cleanTitle) {
      return "Напишите, что это за план";
    }
    if (cleanTitle.length > MAX_PLAN_TITLE) {
      return `Название плана — не длиннее ${MAX_PLAN_TITLE} символов`;
    }
    if (cleanLine(location).length > MAX_PLAN_LOCATION) {
      return `Место — не длиннее ${MAX_PLAN_LOCATION} символов`;
    }
    if (note.trim().length > MAX_PLAN_NOTE) {
      return `Заметка — не длиннее ${MAX_PLAN_NOTE} символов`;
    }
    if (!isValidISODate(date)) {
      return "Укажите дату плана";
    }
    const start = timeToMinutes(startTime);
    const end = timeToMinutes(endTime);
    if (start === null) {
      return "Укажите время начала";
    }
    if (end === null) {
      return "Укажите время окончания";
    }
    if (end <= start) {
      return "Время окончания должно быть позже начала — план не может закончиться в другой день";
    }
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    const start = combineDateTime(date, startTime);
    const end = combineDateTime(date, endTime);
    if (!start || !end) {
      setError("Проверьте дату и время");
      return;
    }

    const input: PlanInput = {
      title: cleanLine(title),
      location: cleanLine(location),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      needsRide,
      needsCar,
      note: note.trim(),
    };

    setBusy(true);
    setError(null);
    try {
      if (isEdit && editingPlan) {
        await updatePlan(editingPlan.id, input);
      } else {
        await createPlan(familyId, currentUserId, input);
      }
      onSaved(date);
    } catch (err) {
      setError(
        translateError(
          err,
          isEdit ? "Не удалось сохранить изменения" : "Не удалось создать план",
        ),
      );
      setBusy(false);
    }
  }

  const detailsConflictHint =
    draftInterval && conflicts && (conflicts.own.length > 0 || conflicts.others.length > 0);

  return (
    <Modal
      title={isEdit ? "Редактировать план" : "Новый план"}
      subtitle={
        isEdit
          ? "Измените детали — участники увидят обновлённое расписание"
          : "Отметьте, где вы будете и нужна ли помощь с дорогой"
      }
      onClose={() => {
        if (!busy) {
          onClose();
        }
      }}
      size="xl"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        {error && (
          <p role="alert" className={errorBoxClass}>
            {error}
          </p>
        )}

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Что за план
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={MAX_PLAN_TITLE}
            autoFocus
            autoComplete="off"
            placeholder="Например, тренировка по плаванию"
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Где
          <span className="relative block">
            <MapPinIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/35" />
            <input
              type="text"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              maxLength={MAX_PLAN_LOCATION}
              autoComplete="off"
              placeholder="Например, бассейн «Чайка»"
              className={`${inputClass} pl-9`}
            />
          </span>
        </label>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className="col-span-2 flex flex-col gap-1.5 text-sm font-medium sm:col-span-1">
            Дата
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Начало
            <span className="relative block">
              <ClockIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/35" />
              <input
                type="time"
                value={startTime}
                onChange={(event) => handleStartTimeChange(event.target.value)}
                step={900}
                className={`${inputClass} pl-9`}
              />
            </span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Окончание
            <input
              type="time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
              step={900}
              className={inputClass}
            />
          </label>
        </div>

        {draftInterval && (
          <p className="-mt-2 flex items-center gap-1.5 text-xs text-foreground/45">
            <ClockIcon className="h-3.5 w-3.5" />
            {formatDateLong(date, todayIso)} ·{" "}
            {formatTimeRange(draftInterval.startsAt, draftInterval.endsAt)}
            {formatPlanDuration(draftInterval.startsAt, draftInterval.endsAt)
              ? ` · ${formatPlanDuration(draftInterval.startsAt, draftInterval.endsAt)}`
              : ""}
          </p>
        )}

        <fieldset>
          <legend className="text-sm font-medium">Помощь с дорогой</legend>
          <p className="mt-0.5 text-xs leading-relaxed text-foreground/50">
            Выберите один вариант или оставьте оба выключенными, если помощь не нужна.
          </p>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              aria-pressed={needsRide}
              onClick={toggleRide}
              className={`${transportToggleBase} ${
                needsRide
                  ? "border-sky-500/60 bg-sky-500/10"
                  : "border-foreground/10 hover:border-foreground/20 hover:bg-foreground/[0.02]"
              }`}
            >
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  needsRide
                    ? "bg-sky-500/15 text-sky-600 dark:text-sky-300"
                    : "bg-foreground/5 text-foreground/50"
                }`}
              >
                <RouteIcon className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Нужно отвезти</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-foreground/55">
                  Кто-то из семьи отвезёт на машине
                </span>
              </span>
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                  needsRide
                    ? "border-sky-500 bg-sky-500 text-white"
                    : "border-foreground/20"
                }`}
                aria-hidden="true"
              >
                {needsRide && <CheckIcon className="h-3 w-3" />}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={needsCar}
              onClick={toggleCar}
              className={`${transportToggleBase} ${
                needsCar
                  ? "border-emerald-500/60 bg-emerald-500/10"
                  : "border-foreground/10 hover:border-foreground/20 hover:bg-foreground/[0.02]"
              }`}
            >
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  needsCar
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                    : "bg-foreground/5 text-foreground/50"
                }`}
              >
                <CarIcon className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Нужна машина</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-foreground/55">
                  Буду за рулём
                </span>
              </span>
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                  needsCar
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : "border-foreground/20"
                }`}
                aria-hidden="true"
              >
                {needsCar && <CheckIcon className="h-3 w-3" />}
              </span>
            </button>
          </div>
        </fieldset>

        <div aria-live="polite">
          {!draftInterval ? (
            <div className="flex items-start gap-2 rounded-xl border border-foreground/10 bg-foreground/[0.02] px-3.5 py-3 text-xs leading-relaxed text-foreground/50">
              <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />
              Укажите корректные дату и время — проверим, не пересекается ли план с
              планами семьи.
            </div>
          ) : conflictLoading ? (
            <div className="flex items-center gap-2 rounded-xl border border-foreground/10 bg-foreground/[0.02] px-3.5 py-3 text-xs text-foreground/50">
              <span
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-foreground/15 border-t-foreground/60"
                aria-hidden="true"
              />
              Проверяем, кто занят в это время…
            </div>
          ) : conflictError ? (
            <div className={`${warningBoxClass} flex items-start gap-2 text-xs`}>
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{conflictError}. План всё равно можно сохранить.</span>
            </div>
          ) : detailsConflictHint && conflicts ? (
            <div className="flex flex-col gap-2">
              {conflicts.own.length > 0 && (
                <div className={`${warningBoxClass} flex items-start gap-2.5 text-xs leading-relaxed`}>
                  <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">У вас в это время уже есть план:</p>
                    <ul className="mt-1 space-y-0.5">
                      {conflicts.own.map((plan) => (
                        <li key={plan.id}>
                          «{plan.title}» · {formatTimeRange(plan.startsAt, plan.endsAt)}
                          {transportNote(plan)}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-amber-800/75 dark:text-amber-300/75">
                      Сохранить можно, но планы пересекутся — проверьте, всё ли верно.
                    </p>
                  </div>
                </div>
              )}

              {orderedOtherConflicts.length > 0 && (
                <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.07] px-3.5 py-3 text-xs leading-relaxed text-sky-900 dark:text-sky-200">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <UsersIcon className="h-4 w-4" />
                    В это время заняты:
                  </p>
                  <ul className="mt-1.5 space-y-1.5">
                    {orderedOtherConflicts.map(({ member, plans }) => (
                      <li key={member.userId} className="flex items-start gap-2">
                        <MemberAvatar
                          name={member.displayName}
                          color={getMemberColor(members, member.userId)}
                          size="xs"
                          className="mt-0.5"
                        />
                        <span className="min-w-0">
                          <span className="font-medium">{member.displayName}</span>
                          {" — "}
                          {plans
                            .map(
                              (plan) =>
                                `${formatTimeRange(plan.startsAt, plan.endsAt)}, ${plan.title}${transportNote(plan)}`,
                            )
                            .join("; ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className={`${successBoxClass} flex items-start gap-2.5 text-xs leading-relaxed`}>
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                В это время у семьи нет других планов — время свободно.
              </span>
            </div>
          )}
        </div>

        <label className="flex flex-col gap-1.5 text-sm font-medium">
          <span>
            Заметка{" "}
            <span className="font-normal text-foreground/45">· необязательно</span>
          </span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={MAX_PLAN_NOTE}
            rows={2}
            placeholder="Что взять, с кем встреча, подробности…"
            className={`${inputClass} resize-y`}
          />
        </label>

        <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-1 flex flex-col-reverse gap-2 border-t border-foreground/10 bg-background/95 px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_24px_-18px_rgba(0,0,0,0.35)] backdrop-blur-sm sm:static sm:mx-0 sm:mb-0 sm:flex-row sm:justify-end sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className={secondaryButtonClass}
          >
            Отмена
          </button>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy
              ? "Сохраняем…"
              : isEdit
                ? "Сохранить изменения"
                : "Запланировать"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
