import {
  TIMELINE_DEFAULT_END,
  TIMELINE_DEFAULT_START,
} from "@/lib/constants";
import { localDateKey } from "@/lib/dates";
import type { Plan } from "@/lib/types";

export type TimelineLane = {
  /** Номер дорожки внутри строки участника (с нуля). */
  lane: number;
  /** Сколько дорожек занято в пересекающемся кластере. */
  laneCount: number;
};

export type TimelineLayout = {
  lanes: Map<string, TimelineLane>;
  /** Сколько дорожек нужно строке участника (минимум 1). */
  rowLanes: Map<string, number>;
};

function planStartMs(plan: Pick<Plan, "startsAt">): number {
  return new Date(plan.startsAt).getTime();
}

function planEndMs(plan: Pick<Plan, "endsAt">): number {
  return new Date(plan.endsAt).getTime();
}

/** Пересекаются ли интервалы (касание границ пересечением не считается). */
export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function plansOverlap(
  a: { startsAt: string; endsAt: string },
  b: { startsAt: string; endsAt: string },
): boolean {
  return intervalsOverlap(
    planStartMs(a),
    planEndMs(a),
    planStartMs(b),
    planEndMs(b),
  );
}

export function sortPlansByStart(plans: Plan[]): Plan[] {
  return [...plans].sort(
    (a, b) =>
      planStartMs(a) - planStartMs(b) ||
      planEndMs(a) - planEndMs(b) ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

export function filterPlansForDay(plans: Plan[], dayIso: string): Plan[] {
  return sortPlansByStart(
    plans.filter((plan) => localDateKey(plan.startsAt) === dayIso),
  );
}

/** ID планов, которые пересекаются с другим планом того же участника. */
export function getOverlappingPlanIds(plans: Plan[]): Set<string> {
  const ids = new Set<string>();
  const byUser = new Map<string, Plan[]>();

  for (const plan of plans) {
    const list = byUser.get(plan.userId);
    if (list) {
      list.push(plan);
    } else {
      byUser.set(plan.userId, [plan]);
    }
  }

  for (const list of byUser.values()) {
    const sorted = sortPlansByStart(list);
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (planStartMs(sorted[j]) >= planEndMs(sorted[i])) {
          continue;
        }
        if (plansOverlap(sorted[i], sorted[j])) {
          ids.add(sorted[i].id);
          ids.add(sorted[j].id);
        }
      }
    }
  }

  return ids;
}

/**
 * Раскладывает пересекающиеся планы одного участника по дорожкам,
 * чтобы в сетке дня они не перекрывали друг друга.
 */
export function layoutPlanLanes(plans: Plan[]): TimelineLayout {
  const lanes = new Map<string, TimelineLane>();
  const rowLanes = new Map<string, number>();
  const byUser = new Map<string, Plan[]>();

  for (const plan of plans) {
    const list = byUser.get(plan.userId);
    if (list) {
      list.push(plan);
    } else {
      byUser.set(plan.userId, [plan]);
    }
  }

  for (const [userId, list] of byUser) {
    const sorted = sortPlansByStart(list);
    let cluster: Plan[] = [];
    let clusterMaxEnd = Number.NEGATIVE_INFINITY;
    let maxLanesInUser = 1;
    const assignments: Array<{ id: string; lane: number }> = [];

    const flushCluster = () => {
      if (cluster.length === 0) {
        return;
      }
      const laneEnds: number[] = [];
      for (const plan of cluster) {
        const start = planStartMs(plan);
        const end = planEndMs(plan);
        let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start);
        if (lane === -1) {
          lane = laneEnds.length;
          laneEnds.push(end);
        } else {
          laneEnds[lane] = end;
        }
        assignments.push({ id: plan.id, lane });
      }
      const laneCount = Math.max(1, laneEnds.length);
      maxLanesInUser = Math.max(maxLanesInUser, laneCount);
      for (const item of assignments) {
        lanes.set(item.id, { lane: item.lane, laneCount });
      }
      assignments.length = 0;
      cluster = [];
      clusterMaxEnd = Number.NEGATIVE_INFINITY;
    };

    for (const plan of sorted) {
      const start = planStartMs(plan);
      const end = planEndMs(plan);
      if (cluster.length === 0 || start < clusterMaxEnd) {
        cluster.push(plan);
        clusterMaxEnd = Math.max(clusterMaxEnd, end);
      } else {
        flushCluster();
        cluster.push(plan);
        clusterMaxEnd = end;
      }
    }
    flushCluster();

    rowLanes.set(userId, maxLanesInUser);
  }

  return { lanes, rowLanes };
}

/** Границы сетки дня в минутах: 07:00–23:00, расширяются под планы дня. */
export function getTimelineRange(
  dayPlans: Plan[],
  dayIso: string,
): { startMin: number; endMin: number } {
  let startMin = TIMELINE_DEFAULT_START;
  let endMin = TIMELINE_DEFAULT_END;

  for (const plan of dayPlans) {
    const { startMin: planStart, endMin: planEnd } = planMinutesInDay(plan, dayIso);
    startMin = Math.min(startMin, Math.floor(planStart / 60) * 60);
    endMin = Math.max(endMin, Math.ceil(planEnd / 60) * 60);
  }

  return {
    startMin: Math.max(0, startMin),
    endMin: Math.min(24 * 60, Math.max(endMin, startMin + 60)),
  };
}

/** Положение плана внутри выбранного дня в минутах от его полуночи. */
export function planMinutesInDay(
  plan: Pick<Plan, "startsAt" | "endsAt">,
  dayIso: string,
): { startMin: number; endMin: number } {
  const start = new Date(plan.startsAt);
  const end = new Date(plan.endsAt);
  const startMin = start.getHours() * 60 + start.getMinutes();
  let endMin: number;

  if (localDateKey(plan.endsAt) === dayIso) {
    endMin = end.getHours() * 60 + end.getMinutes();
  } else if (localDateKey(plan.startsAt) === dayIso) {
    // План, растянутый за полночь, показываем до конца дня.
    endMin = 24 * 60;
  } else {
    endMin = startMin;
  }

  if (endMin <= startMin) {
    endMin = Math.min(24 * 60, startMin + 15);
  }

  return { startMin, endMin };
}

export type PlanConflicts = {
  /** Пересечения с собственными планами участника. */
  own: Plan[];
  /** Чужие планы, которые пересекаются с черновиком, по участникам. */
  others: Array<{ userId: string; plans: Plan[] }>;
};

/** С кем пересекается черновик плана (для подсказки в форме). */
export function getPlanConflicts(
  dayPlans: Plan[],
  draft: { startsAt: string; endsAt: string },
  currentUserId: string,
  excludePlanId?: string,
): PlanConflicts {
  const draftStart = new Date(draft.startsAt).getTime();
  const draftEnd = new Date(draft.endsAt).getTime();
  const own: Plan[] = [];
  const othersMap = new Map<string, Plan[]>();

  for (const plan of sortPlansByStart(dayPlans)) {
    if (plan.id === excludePlanId) {
      continue;
    }
    if (!intervalsOverlap(draftStart, draftEnd, planStartMs(plan), planEndMs(plan))) {
      continue;
    }
    if (plan.userId === currentUserId) {
      own.push(plan);
    } else {
      const list = othersMap.get(plan.userId);
      if (list) {
        list.push(plan);
      } else {
        othersMap.set(plan.userId, [plan]);
      }
    }
  }

  return {
    own,
    others: Array.from(othersMap, ([userId, plans]) => ({ userId, plans })),
  };
}

export type DayTransport = {
  rides: Plan[];
  cars: Plan[];
};

export function getDayTransport(dayPlans: Plan[]): DayTransport {
  return {
    rides: dayPlans.filter((plan) => plan.needsRide),
    cars: dayPlans.filter((plan) => plan.needsCar),
  };
}
