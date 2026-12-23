import { FALLBACK_MEMBER_COLOR, MEMBER_COLORS } from "@/lib/constants";
import type { Member } from "@/lib/types";

/** Цвет участника стабилен, пока состав семьи и порядок участников не меняются. */
export function getMemberColor(members: Member[], userId: string): string {
  const index = members.findIndex((member) => member.userId === userId);
  if (index === -1) {
    return FALLBACK_MEMBER_COLOR;
  }
  return MEMBER_COLORS[index % MEMBER_COLORS.length];
}

/** Мягкая подложка и рамка для карточек/блоков цвета участника. */
export function memberSoftStyle(color: string): {
  backgroundColor: string;
  borderColor: string;
} {
  return {
    backgroundColor: `${color}20`,
    borderColor: `${color}66`,
  };
}

/** Плашка на сетке дня: слева цветная полоса, фон и рамка — оттенки цвета участника. */
export function memberBlockStyle(color: string): {
  backgroundColor: string;
  borderColor: string;
  borderLeftColor: string;
} {
  return {
    backgroundColor: `${color}20`,
    borderColor: `${color}55`,
    borderLeftColor: color,
  };
}
