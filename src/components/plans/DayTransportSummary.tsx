"use client";

import { CarIcon, RouteIcon } from "@/components/icons";
import { localTimeLabel } from "@/lib/dates";
import { getMemberColor } from "@/lib/members";
import type { Member, Plan } from "@/lib/types";

type DayTransportSummaryProps = {
  rides: Plan[];
  cars: Plan[];
  /** Все участники, включая возможных авторов-бывших участников. */
  people: Member[];
  /** Актуальный состав семьи — для цветов участников. */
  members: Member[];
  onOpenPlan: (plan: Plan) => void;
};

export default function DayTransportSummary({
  rides,
  cars,
  people,
  members,
  onOpenPlan,
}: DayTransportSummaryProps) {
  if (rides.length === 0 && cars.length === 0) {
    return null;
  }

  function ownerName(userId: string): string {
    return people.find((person) => person.userId === userId)?.displayName ?? "Участник";
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:gap-6">
      {rides.length > 0 && (
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-300">
            <RouteIcon className="h-3.5 w-3.5" />
            Нужно отвезти
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {rides.map((plan) => (
              <button
                key={plan.id}
                type="button"
                onClick={() => onOpenPlan(plan)}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/[0.07] px-2.5 py-1.5 text-[11px] text-foreground/75 transition-colors hover:bg-sky-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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
                  {ownerName(plan.userId)} — {plan.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {cars.length > 0 && (
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            <CarIcon className="h-3.5 w-3.5" />
            Нужна машина
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {cars.map((plan) => (
              <button
                key={plan.id}
                type="button"
                onClick={() => onOpenPlan(plan)}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/[0.07] px-2.5 py-1.5 text-[11px] text-foreground/75 transition-colors hover:bg-emerald-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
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
                  {ownerName(plan.userId)} — {plan.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
