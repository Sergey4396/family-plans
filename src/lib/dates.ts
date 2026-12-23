const WEEKDAYS_SHORT = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const WEEKDAYS_FULL = [
  "воскресенье",
  "понедельник",
  "вторник",
  "среда",
  "четверг",
  "пятница",
  "суббота",
];
const MONTHS_GENITIVE = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];
const MONTHS_SHORT = [
  "янв",
  "фев",
  "мар",
  "апр",
  "май",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];

export type DayChip = {
  weekday: string;
  day: string;
  month: string;
};

/** Локальная дата в формате YYYY-MM-DD. */
export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return false;
  }
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/** Локальная полночь для даты YYYY-MM-DD. */
export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso);
  return toISODate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

/** Начало локальных суток в виде ISO-строки UTC (для запросов к Supabase). */
export function dayStartIso(iso: string): string {
  const date = parseISODate(iso);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0).toISOString();
}

/** Начало следующих локальных суток (эксклюзивная верхняя граница). */
export function nextDayStartIso(iso: string): string {
  return dayStartIso(addDays(iso, 1));
}

export function localDateKey(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? "" : toISODate(date);
}

/** «HH:mm» из ISO-строки в локальном времени. */
export function localTimeLabel(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** «10:00–11:30» в локальном времени. */
export function formatTimeRange(startsAt: string, endsAt: string): string {
  return `${localTimeLabel(startsAt)}–${localTimeLabel(endsAt)}`;
}

export function localDateInput(timestamp: string): string {
  return localDateKey(timestamp);
}

/** Минуты от полуночи для «HH:mm»; null при некорректном вводе. */
export function timeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

/** «HH:mm» из минут; 1440 → «24:00» (подпись конца суток). */
export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Локальные дата+время → Date; null, если дата или время некорректны. */
export function combineDateTime(dateIso: string, time: string): Date | null {
  if (!isValidISODate(dateIso)) {
    return null;
  }
  const minutes = timeToMinutes(time);
  if (minutes === null) {
    return null;
  }
  const [year, month, day] = dateIso.split("-").map(Number);
  return new Date(year, month - 1, day, Math.floor(minutes / 60), minutes % 60, 0, 0);
}

export function getDayChip(iso: string): DayChip {
  const date = parseISODate(iso);
  return {
    weekday: WEEKDAYS_SHORT[date.getDay()],
    day: String(date.getDate()),
    month: MONTHS_SHORT[date.getMonth()],
  };
}

/** «Сегодня, 23 декабря» / «Завтра, 24 декабря» / «23 декабря, вторник». */
export function formatDayTitle(iso: string, todayIso: string): string {
  const date = parseISODate(iso);
  const today = parseISODate(todayIso);
  const base = `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}${
    date.getFullYear() !== today.getFullYear() ? ` ${date.getFullYear()}` : ""
  }`;
  if (iso === todayIso) {
    return `Сегодня, ${base}`;
  }
  if (iso === addDays(todayIso, 1)) {
    return `Завтра, ${base}`;
  }
  if (iso === addDays(todayIso, -1)) {
    return `Вчера, ${base}`;
  }
  return `${base}, ${WEEKDAYS_FULL[date.getDay()]}`;
}

/** «23 декабря, вторник» (без «сегодня/завтра»). */
export function formatDateLong(iso: string, todayIso?: string): string {
  const date = parseISODate(iso);
  const today = todayIso ? parseISODate(todayIso) : null;
  const year =
    today && today.getFullYear() !== date.getFullYear() ? ` ${date.getFullYear()}` : "";
  return `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}${year}, ${WEEKDAYS_FULL[date.getDay()]}`;
}

/** Подпись окна дат: «22 дек — 4 янв». */
export function formatDateWindow(startIso: string, days: number): string {
  const start = parseISODate(startIso);
  const end = parseISODate(addDays(startIso, days - 1));
  const left = `${start.getDate()} ${MONTHS_SHORT[start.getMonth()]}`;
  const right = `${end.getDate()} ${MONTHS_SHORT[end.getMonth()]}`;
  if (start.getFullYear() !== end.getFullYear()) {
    return `${left} ${start.getFullYear()} — ${right} ${end.getFullYear()}`;
  }
  return `${left} — ${right}`;
}

/** Время сообщения в чате: «14:05», «вчера, 14:05», «23 дек, 14:05». */
export function formatChatTime(timestamp: string, todayIso: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const day = toISODate(date);
  const time = localTimeLabel(timestamp);
  if (day === todayIso) {
    return time;
  }
  if (day === addDays(todayIso, -1)) {
    return `вчера, ${time}`;
  }
  const month = MONTHS_SHORT[date.getMonth()];
  const year =
    date.getFullYear() !== parseISODate(todayIso).getFullYear() ? ` ${date.getFullYear()}` : "";
  return `${date.getDate()} ${month}${year}, ${time}`;
}

export function formatDurationMinutes(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  if (minutes === 0) {
    return "";
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return `${rest} мин`;
  }
  if (rest === 0) {
    return `${hours} ч`;
  }
  return `${hours} ч ${rest} мин`;
}

export function formatPlanDuration(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return "";
  }
  return formatDurationMinutes((end - start) / 60000);
}

/** Ближайшее время начала по умолчанию для нового плана на выбранный день. */
export function defaultStartTimeFor(dateIso: string, now: Date = new Date()): string {
  const todayIso = toISODate(now);
  if (dateIso !== todayIso) {
    return "10:00";
  }
  const minutes = now.getHours() * 60 + now.getMinutes();
  // Округляем вверх до 30 минут и берём хотя бы 10:00, если день ещё «утренний».
  const rounded = Math.ceil((minutes + 1) / 30) * 30;
  const start = Math.max(10 * 60, rounded);
  if (start > 22 * 60) {
    return "10:00";
  }
  return minutesToTime(start);
}

/** Время окончания по умолчанию: +1 час, но не позже 23:45. */
export function defaultEndTimeFor(startTime: string): string {
  const start = timeToMinutes(startTime);
  if (start === null) {
    return "11:00";
  }
  return minutesToTime(Math.min(23 * 60 + 45, start + 60));
}
