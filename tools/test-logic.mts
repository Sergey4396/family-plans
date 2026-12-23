import assert from "node:assert/strict";
import {
  addDays,
  combineDateTime,
  defaultEndTimeFor,
  defaultStartTimeFor,
  formatChatTime,
  formatDateLong,
  formatDateWindow,
  formatDayTitle,
  formatDurationMinutes,
  formatPlanDuration,
  formatTimeRange,
  isValidISODate,
  minutesToTime,
  timeToMinutes,
  toISODate,
} from "../src/lib/dates";
import {
  formatCount,
  getInitials,
  membersWord,
  messagesWord,
  plansWord,
  pluralRu,
} from "../src/lib/format";
import { getMemberColor } from "../src/lib/members";
import {
  filterPlansForDay,
  getDayTransport,
  getOverlappingPlanIds,
  getPlanConflicts,
  getTimelineRange,
  intervalsOverlap,
  layoutPlanLanes,
  planMinutesInDay,
} from "../src/lib/plans";
import type { Member, Plan } from "../src/lib/types";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

let nextId = 0;
function plan(
  userId: string,
  dayIso: string,
  start: string,
  end: string,
  extra: Partial<Plan> = {},
): Plan {
  nextId += 1;
  const [sy, sm, sd] = dayIso.split("-").map(Number);
  const [sh, sMin] = start.split(":").map(Number);
  const [eh, eMin] = end.split(":").map(Number);
  const startsAt = new Date(sy, sm - 1, sd, sh, sMin).toISOString();
  const endsAt = new Date(sy, sm - 1, sd, eh, eMin).toISOString();
  return {
    id: `p${nextId}`,
    familyId: "f1",
    userId,
    title: `План ${nextId}`,
    location: "",
    startsAt,
    endsAt,
    needsRide: false,
    needsCar: false,
    note: "",
    createdAt: new Date(2026, 11, 1, 9, 0, nextId).toISOString(),
    updatedAt: new Date(2026, 11, 1, 9, 0, nextId).toISOString(),
    messageCount: 0,
    ...extra,
  };
}

const members: Member[] = [
  { userId: "u1", role: "owner", displayName: "Анна", joinedAt: "2026-12-01T00:00:00Z" },
  { userId: "u2", role: "member", displayName: "Сергей", joinedAt: "2026-12-02T00:00:00Z" },
  { userId: "u3", role: "member", displayName: "Оля", joinedAt: "2026-12-03T00:00:00Z" },
];

console.log("Даты и время");
test("addDays переходит через месяц, год и 29 февраля", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addDays("2026-12-23", 13), "2027-01-05");
});
test("isValidISODate отсекает несуществующие даты", () => {
  assert.equal(isValidISODate("2026-12-23"), true);
  assert.equal(isValidISODate("2028-02-29"), true);
  assert.equal(isValidISODate("2026-02-29"), false);
  assert.equal(isValidISODate("2026-13-01"), false);
  assert.equal(isValidISODate("23.12.2026"), false);
});
test("timeToMinutes / minutesToTime", () => {
  assert.equal(timeToMinutes("09:30"), 570);
  assert.equal(timeToMinutes("23:45"), 1425);
  assert.equal(timeToMinutes("24:00"), null);
  assert.equal(timeToMinutes("9:5"), null);
  assert.equal(minutesToTime(570), "09:30");
  assert.equal(minutesToTime(1440), "24:00");
  assert.equal(minutesToTime(0), "00:00");
});
test("combineDateTime собирает локальное время и отклоняет мусор", () => {
  const date = combineDateTime("2026-12-24", "09:30");
  assert.ok(date);
  assert.equal(date.getFullYear(), 2026);
  assert.equal(date.getMonth(), 11);
  assert.equal(date.getDate(), 24);
  assert.equal(date.getHours(), 9);
  assert.equal(date.getMinutes(), 30);
  assert.equal(combineDateTime("2026-02-30", "10:00"), null);
  assert.equal(combineDateTime("2026-12-24", "25:00"), null);
});
test("Время по умолчанию для нового плана", () => {
  assert.equal(defaultStartTimeFor("2026-12-24", new Date(2026, 11, 24, 12, 10)), "12:30");
  assert.equal(defaultStartTimeFor("2026-12-24", new Date(2026, 11, 24, 9, 0)), "10:00");
  assert.equal(defaultStartTimeFor("2026-12-24", new Date(2026, 11, 24, 22, 40)), "10:00");
  assert.equal(defaultStartTimeFor("2026-12-25", new Date(2026, 11, 24, 12, 10)), "10:00");
  assert.equal(defaultEndTimeFor("10:00"), "11:00");
  assert.equal(defaultEndTimeFor("23:30"), "23:45");
  assert.equal(defaultEndTimeFor("23:45"), "23:45");
});
test("Подписи дней, окна и чата", () => {
  assert.equal(formatDayTitle("2026-12-23", "2026-12-23"), "Сегодня, 23 декабря");
  assert.equal(formatDayTitle("2026-12-24", "2026-12-23"), "Завтра, 24 декабря");
  assert.equal(formatDayTitle("2026-12-25", "2026-12-23"), "25 декабря, пятница");
  assert.equal(formatDayTitle("2027-01-02", "2026-12-23"), "2 января 2027, суббота");
  assert.equal(formatDateLong("2026-12-24", "2026-12-23"), "24 декабря, четверг");
  assert.equal(formatDateWindow("2026-12-23", 14), "23 дек 2026 — 5 янв 2027");
  assert.equal(formatDateWindow("2026-11-23", 14), "23 ноя — 6 дек");
  const sameDay = new Date(2026, 11, 24, 14, 5).toISOString();
  const prevDay = new Date(2026, 11, 23, 8, 7).toISOString();
  assert.equal(formatChatTime(sameDay, "2026-12-24"), "14:05");
  assert.equal(formatChatTime(prevDay, "2026-12-24"), "вчера, 08:07");
  assert.equal(formatChatTime(prevDay, "2026-12-25"), "23 дек, 08:07");
});
test("Длительность и диапазон времени", () => {
  assert.equal(formatDurationMinutes(45), "45 мин");
  assert.equal(formatDurationMinutes(60), "1 ч");
  assert.equal(formatDurationMinutes(90), "1 ч 30 мин");
  assert.equal(formatDurationMinutes(0), "");
  const p = plan("u1", "2026-12-24", "10:00", "11:30");
  assert.equal(formatPlanDuration(p.startsAt, p.endsAt), "1 ч 30 мин");
  assert.equal(formatTimeRange(p.startsAt, p.endsAt), "10:00–11:30");
  assert.equal(toISODate(new Date(p.startsAt)), "2026-12-24");
});

console.log("Формат и склонения");
test("Склонение числительных", () => {
  assert.equal(pluralRu(1, "план", "плана", "планов"), "план");
  assert.equal(pluralRu(2, "план", "плана", "планов"), "плана");
  assert.equal(pluralRu(5, "план", "плана", "планов"), "планов");
  assert.equal(pluralRu(11, "план", "плана", "планов"), "планов");
  assert.equal(pluralRu(21, "план", "плана", "планов"), "план");
  assert.equal(pluralRu(22, "план", "плана", "планов"), "плана");
  assert.equal(plansWord(3), "плана");
  assert.equal(messagesWord(5), "сообщений");
  assert.equal(membersWord(1), "участник");
  assert.ok(formatCount(12, "план", "плана", "планов").includes("планов"));
});
test("Инициалы", () => {
  assert.equal(getInitials("Анна Мария"), "АМ");
  assert.equal(getInitials(" сергей "), "С");
  assert.equal(getInitials("   "), "?");
});
test("Цвета участников", () => {
  assert.equal(getMemberColor(members, "u1"), "#4f46e5");
  assert.equal(getMemberColor(members, "u3"), "#d97706");
  assert.equal(getMemberColor(members, "unknown"), "#64748b");
});

console.log("Пересечения и сетка дня");
test("intervalsOverlap: касание границ не пересечение", () => {
  assert.equal(intervalsOverlap(0, 10, 5, 15), true);
  assert.equal(intervalsOverlap(0, 10, 10, 20), false);
  assert.equal(intervalsOverlap(0, 20, 5, 10), true);
});
test("filterPlansForDay оставляет только нужный день и сортирует", () => {
  const a = plan("u1", "2026-12-24", "15:00", "16:00");
  const b = plan("u2", "2026-12-24", "09:00", "10:00");
  const c = plan("u3", "2026-12-25", "09:00", "10:00");
  const list = filterPlansForDay([a, c, b], "2026-12-24");
  assert.deepEqual(list.map((item) => item.id), [b.id, a.id]);
});
test("getOverlappingPlanIds: только свои пересечения", () => {
  const a = plan("u1", "2026-12-24", "09:00", "11:00");
  const b = plan("u1", "2026-12-24", "10:00", "12:00");
  const c = plan("u2", "2026-12-24", "09:00", "12:00");
  const d = plan("u1", "2026-12-24", "12:00", "13:00");
  const ids = getOverlappingPlanIds([a, b, c, d]);
  assert.deepEqual([...ids].sort(), [a.id, b.id].sort());
});
test("layoutPlanLanes раскладывает пересекающиеся планы по дорожкам", () => {
  const a1 = plan("u1", "2026-12-24", "09:00", "11:00");
  const a2 = plan("u1", "2026-12-24", "10:00", "12:00");
  const a3 = plan("u1", "2026-12-24", "11:00", "13:00");
  const b1 = plan("u2", "2026-12-24", "09:00", "10:00");
  const b2 = plan("u2", "2026-12-24", "10:00", "11:00");
  const a4 = plan("u1", "2026-12-24", "15:00", "16:00");
  const layout = layoutPlanLanes([a1, a2, a3, a4, b1, b2]);

  assert.equal(layout.rowLanes.get("u1"), 2);
  assert.equal(layout.rowLanes.get("u2"), 1);
  assert.deepEqual(layout.lanes.get(a1.id), { lane: 0, laneCount: 2 });
  assert.deepEqual(layout.lanes.get(a2.id), { lane: 1, laneCount: 2 });
  assert.deepEqual(layout.lanes.get(a3.id), { lane: 0, laneCount: 2 });
  assert.deepEqual(layout.lanes.get(a4.id), { lane: 0, laneCount: 1 });
  assert.deepEqual(layout.lanes.get(b1.id), { lane: 0, laneCount: 1 });
  assert.deepEqual(layout.lanes.get(b2.id), { lane: 0, laneCount: 1 });
});
test("layoutPlanLanes: три одновременных плана — три дорожки", () => {
  const a = plan("u1", "2026-12-24", "09:00", "12:00");
  const b = plan("u1", "2026-12-24", "09:30", "11:00");
  const c = plan("u1", "2026-12-24", "10:00", "10:30");
  const layout = layoutPlanLanes([a, b, c]);
  assert.equal(layout.rowLanes.get("u1"), 3);
  assert.equal(new Set([a, b, c].map((p) => layout.lanes.get(p.id)?.lane)).size, 3);
  for (const p of [a, b, c]) {
    assert.equal(layout.lanes.get(p.id)?.laneCount, 3);
  }
});
test("getTimelineRange по умолчанию 07:00–23:00 и расширяется под планы", () => {
  assert.deepEqual(getTimelineRange([], "2026-12-24"), { startMin: 420, endMin: 1380 });
  const early = plan("u1", "2026-12-24", "06:15", "07:30");
  assert.deepEqual(getTimelineRange([early], "2026-12-24"), { startMin: 360, endMin: 1380 });
  const late = plan("u2", "2026-12-24", "22:30", "23:50");
  assert.deepEqual(getTimelineRange([early, late], "2026-12-24"), {
    startMin: 360,
    endMin: 1440,
  });
  const night = plan("u3", "2026-12-24", "00:05", "01:00");
  assert.deepEqual(getTimelineRange([night], "2026-12-24"), {
    startMin: 0,
    endMin: 1380,
  });
});
test("planMinutesInDay считает минуты и обрезает ночной переход", () => {
  const p = plan("u1", "2026-12-24", "09:15", "10:45");
  assert.deepEqual(planMinutesInDay(p, "2026-12-24"), { startMin: 555, endMin: 645 });
  const night = plan("u1", "2026-12-24", "23:00", "23:30");
  const shifted = { ...night, endsAt: new Date(2026, 11, 25, 1, 0).toISOString() };
  assert.deepEqual(planMinutesInDay(shifted, "2026-12-24"), {
    startMin: 1380,
    endMin: 1440,
  });
});
test("getPlanConflicts разделяет свои и чужие планы и уважает исключение", () => {
  const ownOld = plan("u1", "2026-12-24", "10:00", "12:00");
  const other1 = plan("u2", "2026-12-24", "10:30", "12:30");
  const other2 = plan("u3", "2026-12-24", "09:00", "10:00");
  const free = plan("u2", "2026-12-24", "16:00", "17:00");
  const day = [ownOld, other1, other2, free];
  const draft = {
    startsAt: new Date(2026, 11, 24, 10, 0).toISOString(),
    endsAt: new Date(2026, 11, 24, 11, 0).toISOString(),
  };
  const conflicts = getPlanConflicts(day, draft, "u1");
  assert.deepEqual(conflicts.own.map((p) => p.id), [ownOld.id]);
  assert.equal(conflicts.others.length, 1);
  assert.equal(conflicts.others[0].userId, "u2");
  assert.deepEqual(conflicts.others[0].plans.map((p) => p.id), [other1.id]);

  // При редактировании собственный старый план не считается пересечением.
  const edited = getPlanConflicts(day, draft, "u1", ownOld.id);
  assert.equal(edited.own.length, 0);
  assert.equal(edited.others.length, 1);

  // Касание границ (12:00–12:30 и 12:30–13:00) не пересечение.
  const touching = getPlanConflicts(
    day,
    {
      startsAt: new Date(2026, 11, 24, 12, 30).toISOString(),
      endsAt: new Date(2026, 11, 24, 13, 0).toISOString(),
    },
    "u1",
  );
  assert.equal(touching.own.length, 0);
  assert.equal(touching.others.length, 0);
});
test("getDayTransport собирает флаги поездок и машины", () => {
  const r1 = plan("u1", "2026-12-24", "09:00", "10:00", { needsRide: true });
  const c1 = plan("u2", "2026-12-24", "10:00", "11:00", { needsCar: true });
  const n = plan("u3", "2026-12-24", "12:00", "13:00");
  const transport = getDayTransport([r1, c1, n]);
  assert.deepEqual(transport.rides.map((p) => p.id), [r1.id]);
  assert.deepEqual(transport.cars.map((p) => p.id), [c1.id]);
});

console.log(`\nГотово: ${passed} проверок пройдено.`);
