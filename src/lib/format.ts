export function pluralRu(count: number, one: string, few: string, many: string): string {
  const mod10 = Math.abs(count) % 10;
  const mod100 = Math.abs(count) % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return one;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  }
  return many;
}

export function formatCount(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  return `${new Intl.NumberFormat("ru-RU").format(count)} ${pluralRu(count, one, few, many)}`;
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return "?";
  }
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

/** Простое склонение после числа без самого числа: 1 план, 2 плана, 5 планов. */
export function plansWord(count: number): string {
  return pluralRu(count, "план", "плана", "планов");
}

export function messagesWord(count: number): string {
  return pluralRu(count, "сообщение", "сообщения", "сообщений");
}

export function membersWord(count: number): string {
  return pluralRu(count, "участник", "участника", "участников");
}
