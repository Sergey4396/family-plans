export const MAX_FAMILY_NAME = 60;
export const MAX_PLAN_TITLE = 80;
export const MAX_PLAN_LOCATION = 120;
export const MAX_PLAN_NOTE = 500;
export const MAX_MESSAGE_LENGTH = 2000;

/** Сколько дней показываем в полосе дат и на сколько сдвигаем окно стрелками. */
export const DAYS_IN_STRIP = 14;
export const DAYS_SHIFT = 7;

/** Границы сетки дня по умолчанию (в минутах от полуночи): 07:00–23:00. */
export const TIMELINE_DEFAULT_START = 7 * 60;
export const TIMELINE_DEFAULT_END = 23 * 60;
export const TIMELINE_MIN_WIDTH_PX = 860;
export const TIMELINE_HEADER_HEIGHT = 30;
export const TIMELINE_ROW_PAD = 8;
export const TIMELINE_LANE_HEIGHT = 46;
export const TIMELINE_LANE_GAP = 6;

/** Цвета участников: назначаются по порядку в списке семьи. */
export const MEMBER_COLORS = [
  "#4f46e5",
  "#e11d48",
  "#d97706",
  "#059669",
  "#0284c7",
  "#7c3aed",
  "#ea580c",
  "#0d9488",
];

export const FALLBACK_MEMBER_COLOR = "#64748b";
