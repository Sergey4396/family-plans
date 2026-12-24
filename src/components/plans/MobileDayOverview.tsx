"use client";

import MemberAvatar from "@/components/MemberAvatar";
import DayTransportSummary from "@/components/plans/DayTransportSummary";
import {
  AlertTriangleIcon,
  CarIcon,
  RouteIcon,
} from "@/components/icons";
import { formatTimeRange } from "@/lib/dates";
import { formatCount } from "@/lib/format";
import { getMemberColor } from "@/lib/members";
import {
  getDayTransport,
  getOverlappingPlanIds,
  sortPlansByStart,
} from "@/lib/plans";
import type { Member, Plan } from "@/lib/types";

type MobileDayOverviewProps = {
  dayPlans: Plan[];
  members: Member[];
  currentUserId: string;
  onOpenPlan: (plan: Plan) => void;
};

/**
 * Мобильная сводка дня вместо горизонтальной сетки по часам: кто из семьи
 * занят и когда, плюс поездки и машина. Показывается только на экранах < lg.
 */
export default function MobileDayOverview({
  dayPlans,
  members,
  currentUserId,
  onOpenPlan,
}: MobileDayOverviewProps) {
  const plans = sortPlansByStart(dayPlans);

  const people = (() => {
    const known = new Set(members.map((member) => member.userId));
    const list = [...members];
    for (const plan of plans) {
      if (!known.has(plan.userId)) {
        known.add(plan.userId);
        list.push({
          userId: plan.userId,
          role: "member",
          displayName: "Бывший участник",
          joinedAt: "",
        });
      }
    }
    return list;
  })();

  const byUser = new Map<string, Plan[]>();
  for (const plan of plans) {
    const list = byUser.get(plan.userId);
    if (list) {
      list.push(plan);
    } else {
      byUser.set(plan.userId, [plan]);
    }
  }

  const overlappingIds = getOverlappingPlanIds(plans);
  const transport = getDayTransport(plans);
  const hasTransport = transport.rides.length > 0 || transport.cars.length > 0;

  return (
    <section
      aria-labelledby="mobile-day-overview-title"
      className="overflow-hidden rounded-2xl border border-foreground/10 bg-background"
    >
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-foreground/40">
            Сводка дня
          </p>
          <h2
            id="mobile-day-overview-title"
            className="mt-0.5 text-base font-semibold tracking-tight"
          >
            Кто занят
          </h2>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {overlappingIds.size > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2.5 py-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
              <AlertTriangleIcon className="h-3.5 w-3.5" />
              Наложения: {overlappingIds.size}
            </span>
          )}
          <span className="rounded-full bg-foreground/5 px-2.5 py-1 text-[11px] font-medium text-foreground/55">
            {formatCount(plans.length, "план", "плана", "планов")}
          </span>
        </div>
      </div>

      <ul className="divide-y divide-foreground/[0.06] px-4">
        {people.map((person) => {
          const personPlans = byUser.get(person.userId) ?? [];
          const color = getMemberColor(members, person.userId);
          const isMe = person.userId === currentUserId;
          return (
            <li key={person.userId} className="flex items-start gap-2.5 py-3">
              <MemberAvatar
                name={person.displayName}
                color={color}
                size="sm"
                className="mt-0.5"
              />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-1.5 text-sm font-medium">
                  <span className="break-words">{person.displayName}</span>
                  {isMe && (
                    <span className="text-[11px] font-normal text-foreground/45">
                      это вы
                    </span>
                  )}
                </p>

                {personPlans.length === 0 ? (
                  <p className="mt-1 text-xs text-foreground/40">
                    Свободно весь день
                  </p>
                ) : (
                  <ul className="mt-1.5 flex flex-col gap-1.5">
                    {personPlans.map((plan) => {
                      const conflict = overlappingIds.has(plan.id);
                      return (
                        <li
                          key={plan.id}
                          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-snug"
                        >
                          <span
                            className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-foreground/80"
                            style={{ backgroundColor: `${color}1c` }}
                          >
                            {formatTimeRange(plan.startsAt, plan.endsAt)}
                          </span>
                          <span className="min-w-0 break-words font-medium text-foreground/70">
                            {plan.title}
                          </span>
                          {conflict && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                              <AlertTriangleIcon className="h-3 w-3" />
                              наложение
                            </span>
                          )}
                          {plan.needsRide && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-sky-700 dark:text-sky-300">
                              <RouteIcon className="h-3 w-3" />
                              отвезти
                            </span>
                          )}
                          {plan.needsCar && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-300">
                              <CarIcon className="h-3 w-3" />
                              машина
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {hasTransport && (
        <div className="border-t border-foreground/10 px-4 py-3.5">
          <DayTransportSummary
            rides={transport.rides}
            cars={transport.cars}
            people={people}
            members={members}
            onOpenPlan={onOpenPlan}
          />
        </div>
      )}
    </section>
  );
}
