"use client";

import { useEffect, useMemo, useState } from "react";
import MemberAvatar from "@/components/MemberAvatar";
import {
  AlertTriangleIcon,
  CarIcon,
  RouteIcon,
} from "@/components/icons";
import {
  TIMELINE_HEADER_HEIGHT,
  TIMELINE_LANE_GAP,
  TIMELINE_LANE_HEIGHT,
  TIMELINE_MIN_WIDTH_PX,
  TIMELINE_ROW_PAD,
} from "@/lib/constants";
import {
  formatDayTitle,
  localDateKey,
  localTimeLabel,
  minutesToTime,
  toISODate,
} from "@/lib/dates";
import { formatCount } from "@/lib/format";
import { getMemberColor, memberBlockStyle } from "@/lib/members";
import {
  getDayTransport,
  getOverlappingPlanIds,
  getTimelineRange,
  layoutPlanLanes,
  planMinutesInDay,
  sortPlansByStart,
} from "@/lib/plans";
import type { Member, Plan } from "@/lib/types";

type DayTimelineProps = {
  dayPlans: Plan[];
  members: Member[];
  selectedDate: string;
  todayIso: string;
  loading?: boolean;
  /** Данные не загрузились: не показываем «свободный день» и не вводим в заблуждение. */
  unavailable?: boolean;
  onOpenPlan: (plan: Plan) => void;
};

const chipNeutral =
  "inline-flex items-center gap-1.5 rounded-full bg-foreground/5 px-2.5 py-1 text-[11px] font-medium text-foreground/60";
const chipSky =
  "inline-flex items-center gap-1.5 rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300";
const chipEmerald =
  "inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300";
const chipWarning =
  "inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-300";

export default function DayTimeline({
  dayPlans,
  members,
  selectedDate,
  todayIso,
  loading = false,
  unavailable = false,
  onOpenPlan,
}: DayTimelineProps) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const plans = useMemo(
    () => sortPlansByStart(dayPlans.filter((plan) => localDateKey(plan.startsAt) === selectedDate)),
    [dayPlans, selectedDate],
  );

  // Если в планах остался автор, которого уже нет в списке участников,
  // показываем для него отдельную строку, чтобы план не пропал с сетки.
  const rows = useMemo(() => {
    const known = new Set(members.map((member) => member.userId));
    const extra: Member[] = [];
    for (const plan of plans) {
      if (!known.has(plan.userId)) {
        known.add(plan.userId);
        extra.push({
          userId: plan.userId,
          role: "member",
          displayName: "Бывший участник",
          joinedAt: "",
        });
      }
    }
    return [...members, ...extra];
  }, [members, plans]);

  const plansByMember = useMemo(() => {
    const map = new Map<string, Plan[]>();
    for (const plan of plans) {
      const list = map.get(plan.userId);
      if (list) {
        list.push(plan);
      } else {
        map.set(plan.userId, [plan]);
      }
    }
    return map;
  }, [plans]);

  const layout = useMemo(() => layoutPlanLanes(plans), [plans]);
  const overlappingIds = useMemo(() => getOverlappingPlanIds(plans), [plans]);
  const transport = useMemo(() => getDayTransport(plans), [plans]);
  const range = useMemo(() => getTimelineRange(plans, selectedDate), [plans, selectedDate]);
  const span = Math.max(60, range.endMin - range.startMin);

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let minute = range.startMin; minute <= range.endMin; minute += 60) {
      list.push(minute);
    }
    return list;
  }, [range.startMin, range.endMin]);

  const nowMinutes = now ? now.getHours() * 60 + now.getMinutes() : null;
  const showNow =
    now !== null &&
    nowMinutes !== null &&
    toISODate(now) === selectedDate &&
    nowMinutes >= range.startMin &&
    nowMinutes <= range.endMin;
  const nowPercent = showNow && nowMinutes !== null
    ? ((nowMinutes - range.startMin) / span) * 100
    : 0;

  const rowHeights = useMemo(() => {
    const map = new Map<string, number>();
    for (const member of rows) {
      const laneCount = Math.max(1, layout.rowLanes.get(member.userId) ?? 1);
      map.set(
        member.userId,
        TIMELINE_ROW_PAD * 2 +
          laneCount * TIMELINE_LANE_HEIGHT +
          (laneCount - 1) * TIMELINE_LANE_GAP,
      );
    }
    return map;
  }, [rows, layout]);

  function rowOwnerName(userId: string): string {
    return rows.find((member) => member.userId === userId)?.displayName ?? "Участник";
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-foreground/10 bg-background">
      <div className="flex flex-col gap-3 border-b border-foreground/10 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-foreground/40">
            Расписание по часам
          </p>
          <h2 className="mt-0.5 text-lg font-semibold tracking-tight sm:text-xl">
            {formatDayTitle(selectedDate, todayIso)}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {loading ? (
            <span className={chipNeutral}>
              <span
                className="h-3 w-3 animate-spin rounded-full border-2 border-foreground/15 border-t-foreground/60"
                aria-hidden="true"
              />
              Загружаем…
            </span>
          ) : unavailable ? (
            <span className={chipWarning}>
              <AlertTriangleIcon className="h-3.5 w-3.5" />
              Нет данных
            </span>
          ) : plans.length === 0 ? (
            <span className={chipNeutral}>Свободный день</span>
          ) : (
            <>
              <span className={chipNeutral}>
                {formatCount(plans.length, "план", "плана", "планов")}
              </span>
              {transport.rides.length > 0 && (
                <span className={chipSky}>
                  <RouteIcon className="h-3.5 w-3.5" />
                  Отвезти: {transport.rides.length}
                </span>
              )}
              {transport.cars.length > 0 && (
                <span className={chipEmerald}>
                  <CarIcon className="h-3.5 w-3.5" />
                  Машина: {transport.cars.length}
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <div className="flex">
        {/* Колонка участников */}
        <div className="w-[104px] shrink-0 border-r border-foreground/10 bg-foreground/[0.015] sm:w-[136px]">
          <div
            className="flex items-end border-b border-foreground/[0.07] px-3 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-foreground/35"
            style={{ height: TIMELINE_HEADER_HEIGHT }}
          >
            Кто
          </div>
          {rows.map((member) => (
            <div
              key={member.userId}
              className="flex items-center gap-2 border-b border-foreground/[0.06] px-3 last:border-b-0"
              style={{ height: rowHeights.get(member.userId) ?? 62 }}
            >
              <MemberAvatar
                name={member.displayName}
                color={getMemberColor(members, member.userId)}
                size="xs"
              />
              <span
                className="min-w-0 flex-1 truncate text-xs font-medium"
                title={member.displayName}
              >
                {member.displayName}
              </span>
            </div>
          ))}
        </div>

        {/* Сетка времени */}
        <div className="fp-timeline-scroll min-w-0 flex-1 overflow-x-auto">
          <div className="relative" style={{ minWidth: TIMELINE_MIN_WIDTH_PX }}>
            <div
              className="relative border-b border-foreground/[0.07]"
              style={{ height: TIMELINE_HEADER_HEIGHT }}
            >
              {hours.map((hour, index) => {
                const percent = ((hour - range.startMin) / span) * 100;
                const isFirst = index === 0;
                const isLast = index === hours.length - 1;
                return (
                  <span
                    key={hour}
                    className="absolute bottom-0 top-0"
                    style={{ left: `${percent}%` }}
                    aria-hidden="true"
                  >
                    <span className="absolute bottom-0 h-1.5 w-px bg-foreground/15" />
                    <span
                      className={`absolute top-1.5 text-[10px] tabular-nums text-foreground/40 ${
                        isFirst ? "" : isLast ? "-translate-x-full" : "-translate-x-1/2"
                      }`}
                    >
                      {minutesToTime(hour)}
                    </span>
                  </span>
                );
              })}
            </div>

            {showNow && (
              <div
                className="pointer-events-none absolute bottom-0 z-[5] w-px bg-red-500/70"
                style={{ left: `${nowPercent}%`, top: TIMELINE_HEADER_HEIGHT }}
                aria-hidden="true"
              >
                <span className="absolute -left-[3px] -top-1 h-[7px] w-[7px] rounded-full bg-red-500" />
              </div>
            )}

            <div className="relative">
              {rows.map((member) => {
                const memberPlans = plansByMember.get(member.userId) ?? [];
                const rowHeight = rowHeights.get(member.userId) ?? 62;
                return (
                  <div
                    key={member.userId}
                    className="relative border-b border-foreground/[0.06] last:border-b-0"
                    style={{ height: rowHeight }}
                  >
                    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                      {hours.map((hour) => (
                        <span
                          key={hour}
                          className="absolute bottom-0 top-0 w-px bg-foreground/[0.045]"
                          style={{ left: `${((hour - range.startMin) / span) * 100}%` }}
                        />
                      ))}
                    </div>

                    {memberPlans.map((plan) => {
                      const position = planMinutesInDay(plan, selectedDate);
                      const leftPercent =
                        ((position.startMin - range.startMin) / span) * 100;
                      const widthPercent =
                        ((position.endMin - position.startMin) / span) * 100;
                      const laneInfo = layout.lanes.get(plan.id) ?? {
                        lane: 0,
                        laneCount: 1,
                      };
                      const color = getMemberColor(members, plan.userId);
                      const conflict = overlappingIds.has(plan.id);
                      const showTitle = widthPercent >= 7;
                      const showTime = widthPercent >= 4.2;
                      const startLabel = localTimeLabel(plan.startsAt);
                      const endLabel = localTimeLabel(plan.endsAt);
                      const tooltip = `${plan.title} · ${startLabel}–${endLabel}${
                        plan.location ? ` · ${plan.location}` : ""
                      }${plan.needsRide ? " · нужно отвезти" : plan.needsCar ? " · нужна машина" : ""}${
                        conflict ? " · пересекается с другим планом" : ""
                      }`;

                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => onOpenPlan(plan)}
                          title={tooltip}
                          aria-label={tooltip}
                          className={`group absolute z-10 flex flex-col justify-center overflow-hidden rounded-lg border border-l-[3px] px-1.5 text-left text-foreground transition-shadow hover:z-20 hover:shadow-md focus-visible:z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
                            conflict
                              ? "ring-2 ring-red-500/60 ring-offset-1 ring-offset-background"
                              : ""
                          }`}
                          style={{
                            left: `${leftPercent}%`,
                            width: `${widthPercent}%`,
                            minWidth: 18,
                            top:
                              TIMELINE_ROW_PAD +
                              laneInfo.lane * (TIMELINE_LANE_HEIGHT + TIMELINE_LANE_GAP),
                            height: TIMELINE_LANE_HEIGHT,
                            ...memberBlockStyle(color),
                          }}
                        >
                          {showTitle ? (
                            <>
                              <span className="flex min-w-0 items-center gap-1">
                                {conflict && (
                                  <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0 text-red-500" />
                                )}
                                <span className="truncate text-[11px] font-semibold leading-tight">
                                  {plan.title}
                                </span>
                                {(plan.needsRide || plan.needsCar) && (
                                  <span className="ml-auto shrink-0 text-foreground/55">
                                    {plan.needsRide ? (
                                      <RouteIcon className="h-3.5 w-3.5" />
                                    ) : (
                                      <CarIcon className="h-3.5 w-3.5" />
                                    )}
                                  </span>
                                )}
                              </span>
                              {showTime && (
                                <span className="mt-0.5 truncate text-[10px] leading-tight tabular-nums text-foreground/55">
                                  {startLabel}–{endLabel}
                                  {plan.location ? ` · ${plan.location}` : ""}
                                </span>
                              )}
                            </>
                          ) : showTime ? (
                            <span className="flex min-w-0 items-center gap-1 text-[10px] font-semibold leading-tight tabular-nums text-foreground/75">
                              {conflict && (
                                <AlertTriangleIcon className="h-3 w-3 shrink-0 text-red-500" />
                              )}
                              <span className="truncate">{startLabel}</span>
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              {!loading && !unavailable && plans.length === 0 && rows.length > 0 && (
                <div className="pointer-events-none absolute inset-0 z-[8] flex items-center justify-center">
                  <span className="rounded-full border border-foreground/10 bg-background/90 px-3.5 py-1.5 text-xs text-foreground/55 shadow-sm backdrop-blur-sm">
                    Планов нет — все свободны
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {(transport.rides.length > 0 || transport.cars.length > 0) && (
        <div className="border-t border-foreground/10 px-4 py-3.5 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:gap-6">
            {transport.rides.length > 0 && (
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  <RouteIcon className="h-3.5 w-3.5" />
                  Нужно отвезти
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {transport.rides.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => onOpenPlan(plan)}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/[0.07] px-2.5 py-1 text-[11px] text-foreground/75 transition-colors hover:bg-sky-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: getMemberColor(members, plan.userId) }}
                        aria-hidden="true"
                      />
                      <span className="shrink-0 font-semibold tabular-nums text-foreground/80">
                        {localTimeLabel(plan.startsAt)}
                      </span>
                      <span className="truncate">
                        {rowOwnerName(plan.userId)} — {plan.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {transport.cars.length > 0 && (
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  <CarIcon className="h-3.5 w-3.5" />
                  Нужна машина
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {transport.cars.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => onOpenPlan(plan)}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/[0.07] px-2.5 py-1 text-[11px] text-foreground/75 transition-colors hover:bg-emerald-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: getMemberColor(members, plan.userId) }}
                        aria-hidden="true"
                      />
                      <span className="shrink-0 font-semibold tabular-nums text-foreground/80">
                        {localTimeLabel(plan.startsAt)}
                      </span>
                      <span className="truncate">
                        {rowOwnerName(plan.userId)} — {plan.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
