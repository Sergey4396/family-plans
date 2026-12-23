"use client";

import MemberAvatar from "@/components/MemberAvatar";
import {
  AlertTriangleIcon,
  CarIcon,
  ClockIcon,
  MapPinIcon,
  MessageIcon,
  RouteIcon,
} from "@/components/icons";
import {
  formatPlanDuration,
  localTimeLabel,
} from "@/lib/dates";
import type { Plan } from "@/lib/types";

type PlanCardProps = {
  plan: Plan;
  authorName: string;
  color: string;
  isOwn: boolean;
  conflict: boolean;
  onOpen: (plan: Plan) => void;
};

export default function PlanCard({
  plan,
  authorName,
  color,
  isOwn,
  conflict,
  onOpen,
}: PlanCardProps) {
  const startLabel = localTimeLabel(plan.startsAt);
  const endLabel = localTimeLabel(plan.endsAt);
  const duration = formatPlanDuration(plan.startsAt, plan.endsAt);
  const messageCount = plan.messageCount;

  return (
    <article className="flex items-stretch gap-1.5 rounded-2xl border border-foreground/10 bg-background p-2.5 transition-colors hover:border-foreground/20 sm:p-3">
      <button
        type="button"
        onClick={() => onOpen(plan)}
        className="flex min-w-0 flex-1 items-start gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <span className="flex w-11 shrink-0 flex-col items-end pt-0.5 sm:w-12">
          <span className="text-sm font-semibold leading-none tabular-nums">
            {startLabel}
          </span>
          <span className="mt-1.5 text-[11px] leading-none tabular-nums text-foreground/40">
            {endLabel}
          </span>
        </span>

        <span className="flex min-w-0 flex-1 items-start gap-2.5">
          <MemberAvatar
            name={authorName}
            color={color}
            size="md"
            className="mt-0.5"
          />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="break-words text-sm font-semibold leading-snug">
                {plan.title}
              </span>
              {conflict && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                  <AlertTriangleIcon className="h-3 w-3" />
                  Наложение
                </span>
              )}
            </span>

            <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-foreground/50">
              <span className="font-medium text-foreground/65">
                {authorName}
                {isOwn ? " (вы)" : ""}
              </span>
              {plan.location && (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPinIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{plan.location}</span>
                </span>
              )}
              {duration && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <ClockIcon className="h-3.5 w-3.5" />
                  {duration}
                </span>
              )}
            </span>

            {(plan.needsRide || plan.needsCar) && (
              <span className="mt-2 flex flex-wrap items-center gap-1.5">
                {plan.needsRide && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    <RouteIcon className="h-3.5 w-3.5" />
                    Нужно отвезти
                  </span>
                )}
                {plan.needsCar && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <CarIcon className="h-3.5 w-3.5" />
                    Нужна машина
                  </span>
                )}
              </span>
            )}

            {plan.note && (
              <span className="mt-1.5 line-clamp-1 text-xs leading-relaxed text-foreground/45">
                {plan.note}
              </span>
            )}
          </span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => onOpen(plan)}
        aria-label={`Открыть план «${plan.title}» и чат события`}
        title="Открыть план и чат события"
        className="flex w-10 shrink-0 items-center justify-center self-stretch rounded-xl text-foreground/45 transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg bg-foreground/5">
          <MessageIcon className="h-4 w-4" />
          {messageCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-semibold leading-none text-accent-contrast">
              {messageCount > 99 ? "99+" : messageCount}
            </span>
          )}
        </span>
      </button>
    </article>
  );
}
