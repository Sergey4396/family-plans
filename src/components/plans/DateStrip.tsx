"use client";

import { useEffect, useMemo, useRef } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { DAYS_IN_STRIP, DAYS_SHIFT } from "@/lib/constants";
import {
  addDays,
  formatDateLong,
  formatDateWindow,
  getDayChip,
  localDateKey,
} from "@/lib/dates";
import { iconButtonClass } from "@/lib/styles";
import type { Plan } from "@/lib/types";

type DateStripProps = {
  windowStart: string;
  selectedDate: string;
  todayIso: string;
  plans: Plan[];
  loading?: boolean;
  onSelect: (dateIso: string) => void;
  onShiftWindow: (deltaDays: number) => void;
  onToday: () => void;
};

export default function DateStrip({
  windowStart,
  selectedDate,
  todayIso,
  plans,
  loading = false,
  onSelect,
  onShiftWindow,
  onToday,
}: DateStripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const days = useMemo(
    () => Array.from({ length: DAYS_IN_STRIP }, (_, index) => addDays(windowStart, index)),
    [windowStart],
  );
  const windowEndExclusive = useMemo(
    () => addDays(windowStart, DAYS_IN_STRIP),
    [windowStart],
  );

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const plan of plans) {
      const key = localDateKey(plan.startsAt);
      if (key) {
        map.set(key, (map.get(key) ?? 0) + 1);
      }
    }
    return map;
  }, [plans]);

  const todayInWindow = todayIso >= windowStart && todayIso < windowEndExclusive;
  const showTodayAction = !todayInWindow || selectedDate !== todayIso;

  // Держим выбранный день в видимой части полосы (например, после сдвига окна).
  useEffect(() => {
    const container = scrollRef.current;
    const chip = chipRefs.current[selectedDate];
    if (!container || !chip) {
      return;
    }
    const left = chip.offsetLeft;
    const right = left + chip.offsetWidth;
    if (left < container.scrollLeft || right > container.scrollLeft + container.clientWidth) {
      container.scrollTo({ left: Math.max(0, left - 12), behavior: "smooth" });
    }
  }, [selectedDate, windowStart]);

  return (
    <section
      aria-label="Выбор дня"
      className="rounded-2xl border border-foreground/10 bg-background p-2 sm:p-2.5"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => onShiftWindow(-DAYS_SHIFT)}
            aria-label="Предыдущие дни"
            title="Предыдущие дни"
            className={`${iconButtonClass} h-7 w-7`}
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <p className="min-w-0 truncate px-0.5 text-[11px] font-medium uppercase tracking-wider text-foreground/40">
            {formatDateWindow(windowStart, DAYS_IN_STRIP)}
            {loading && (
              <span className="ml-1.5 normal-case tracking-normal text-foreground/35">
                · обновляем…
              </span>
            )}
          </p>
          <button
            type="button"
            onClick={() => onShiftWindow(DAYS_SHIFT)}
            aria-label="Следующие дни"
            title="Следующие дни"
            className={`${iconButtonClass} h-7 w-7`}
          >
            <ChevronRightIcon className="h-4 w-4" />
          </button>
        </div>

        {showTodayAction && (
          <button
            type="button"
            onClick={onToday}
            className="shrink-0 rounded-full px-2 py-1 text-[11px] font-medium text-accent transition-colors hover:bg-accent/10"
          >
            <span className="sm:hidden">Сегодня</span>
            <span className="hidden sm:inline">К сегодняшнему дню</span>
          </button>
        )}
      </div>

      <div
        ref={scrollRef}
        className="fp-no-scrollbar relative overflow-x-auto"
      >
        <div className="flex w-max gap-1.5 px-0.5 py-0.5">
          {days.map((iso) => {
            const chip = getDayChip(iso);
            const active = iso === selectedDate;
            const isToday = iso === todayIso;
            const count = counts.get(iso) ?? 0;
            return (
              <button
                key={iso}
                ref={(node) => {
                  chipRefs.current[iso] = node;
                }}
                type="button"
                onClick={() => onSelect(iso)}
                aria-pressed={active}
                aria-label={`${formatDateLong(iso, todayIso)}, ${
                  count > 0 ? `${count} планов` : "планов нет"
                }`}
                className={`relative flex w-[58px] shrink-0 flex-col items-center rounded-xl px-1 pb-1.5 pt-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:w-[66px] ${
                  active
                    ? "bg-accent text-accent-contrast shadow-sm"
                    : isToday
                      ? "bg-accent/[0.07] text-foreground hover:bg-accent/[0.12]"
                      : "text-foreground/65 hover:bg-foreground/5 hover:text-foreground"
                }`}
              >
                <span
                  className={`text-[10px] font-medium uppercase leading-none tracking-wider ${
                    active
                      ? "text-accent-contrast/75"
                      : isToday
                        ? "text-accent"
                        : "text-foreground/40"
                  }`}
                >
                  {isToday ? "сегодня" : chip.weekday}
                </span>
                <span className="mt-1 text-lg font-semibold leading-none tabular-nums">
                  {chip.day}
                </span>
                <span
                  className={`mt-1 text-[10px] leading-none ${
                    active ? "text-accent-contrast/75" : "text-foreground/40"
                  }`}
                >
                  {chip.month}
                </span>
                {count > 0 ? (
                  <span
                    className={`mt-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold leading-none tabular-nums ${
                      active
                        ? "bg-accent-contrast/20 text-accent-contrast"
                        : "bg-accent/10 text-accent"
                    }`}
                  >
                    {count}
                  </span>
                ) : (
                  <span className="mt-1.5 h-4" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
