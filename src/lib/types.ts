export type FamilyRole = "owner" | "member";

export type Family = {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
};

export type Member = {
  userId: string;
  role: FamilyRole;
  displayName: string;
  joinedAt: string;
};

export type Plan = {
  id: string;
  familyId: string;
  /** Кто запланировал (и чьё это время). */
  userId: string;
  title: string;
  location: string;
  /** ISO-строка UTC. */
  startsAt: string;
  /** ISO-строка UTC. */
  endsAt: string;
  /** Нужно, чтобы кто-то из семьи отвёз. */
  needsRide: boolean;
  /** Нужна машина: участник за рулём сам. */
  needsCar: boolean;
  note: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
};

export type PlanInput = {
  title: string;
  location: string;
  startsAt: string;
  endsAt: string;
  needsRide: boolean;
  needsCar: boolean;
  note: string;
};

export type ChatMessage = {
  id: string;
  userId: string;
  body: string;
  createdAt: string;
};
