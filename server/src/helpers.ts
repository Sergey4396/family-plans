import { randomInt } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "./db";
import { HttpError } from "./http";

export type FamilyRole = "owner" | "member";

export type Membership = {
  familyId: string;
  role: FamilyRole;
};

export type FamilyDto = {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
};

export type MemberDto = {
  userId: string;
  role: FamilyRole;
  displayName: string;
  joinedAt: string;
};

export type PlanDto = {
  id: string;
  familyId: string;
  userId: string;
  title: string;
  location: string;
  startsAt: string;
  endsAt: string;
  needsRide: boolean;
  needsCar: boolean;
  note: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
};

export type ChatMessageDto = {
  id: string;
  userId: string;
  body: string;
  createdAt: string;
};

export type ValidatedPlanInput = {
  title: string;
  location: string;
  note: string;
  startsAt: Date;
  endsAt: Date;
};

export type PlanRow = {
  id: string;
  family_id: string;
  user_id: string;
  title: string;
  location: string;
  starts_at: Date | string;
  ends_at: Date | string;
  needs_ride: boolean;
  needs_car: boolean;
  note: string;
  created_at: Date | string;
  updated_at: Date | string;
  message_count?: number | string;
};

export type MessageRow = {
  id: string;
  user_id: string;
  body: string;
  created_at: Date | string;
};

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function toIso(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString();
}

export function cleanLine(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
}

/** Код приглашения «Семейных планов»: P + 7 символов без похожих (0/O, 1/I). */
export function generateInviteCode(): string {
  let code = "P";
  for (let i = 0; i < 7; i++) {
    code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  }
  return code;
}

export async function generateUniqueInviteCode(client?: PoolClient): Promise<string> {
  const runner = client ?? pool;
  for (let attempt = 0; attempt < 25; attempt++) {
    const code = generateInviteCode();
    const existing = await runner.query("select 1 from families where invite_code = $1", [code]);
    if ((existing.rowCount ?? 0) === 0) {
      return code;
    }
  }
  throw new HttpError(
    500,
    "invite_code_failed",
    "Не удалось создать код приглашения. Попробуйте ещё раз.",
  );
}

export function normalizeInviteCode(raw: unknown): string {
  return typeof raw === "string" ? raw.toUpperCase().replace(/\s+/g, "") : "";
}

export function parseFamilyName(raw: unknown): string {
  const name = cleanLine(raw);
  if (!name) {
    throw new HttpError(400, "invalid_family_name", "Введите название семьи");
  }
  if (name.length > 60) {
    throw new HttpError(
      400,
      "invalid_family_name",
      "Название семьи слишком длинное (максимум 60 символов)",
    );
  }
  return name;
}

export function parseMessageBody(raw: unknown): string {
  const body = typeof raw === "string" ? raw.trim() : "";
  if (!body) {
    throw new HttpError(400, "empty_message", "Введите сообщение");
  }
  if (body.length > 2000) {
    throw new HttpError(
      400,
      "message_too_long",
      "Сообщение слишком длинное (максимум 2000 символов)",
    );
  }
  return body;
}

export function parseLimit(raw: unknown, fallback = 500): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return Math.min(500, Math.max(1, Math.floor(value)));
}

export function validatePlanInput(body: unknown): ValidatedPlanInput {
  const payload = (body ?? {}) as Record<string, unknown>;

  const title = cleanLine(payload.title);
  if (!title) {
    throw new HttpError(400, "invalid_title", "Напишите, что это за план");
  }
  if (title.length > 80) {
    throw new HttpError(
      400,
      "invalid_title",
      "Название плана — не длиннее 80 символов",
    );
  }

  const location = cleanLine(payload.location);
  if (location.length > 120) {
    throw new HttpError(400, "invalid_location", "Место — не длиннее 120 символов");
  }

  const note = typeof payload.note === "string" ? payload.note.trim() : "";
  if (note.length > 500) {
    throw new HttpError(400, "invalid_note", "Заметка — не длиннее 500 символов");
  }

  const startsRaw = payload.startsAt;
  const endsRaw = payload.endsAt;
  if (typeof startsRaw !== "string" || typeof endsRaw !== "string") {
    throw new HttpError(400, "invalid_time", "Укажите дату и время плана");
  }
  const startsAt = new Date(startsRaw);
  const endsAt = new Date(endsRaw);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    throw new HttpError(400, "invalid_time", "Проверьте дату и время");
  }
  if (endsAt.getTime() <= startsAt.getTime()) {
    throw new HttpError(
      400,
      "invalid_time",
      "Время окончания должно быть позже начала — план не может закончиться в другой день",
    );
  }
  if (endsAt.getTime() - startsAt.getTime() > 24 * 60 * 60 * 1000) {
    throw new HttpError(400, "invalid_time", "План не может длиться дольше 24 часов");
  }

  const needsRide = payload.needsRide === true;
  const needsCar = payload.needsCar === true;
  if (needsRide && needsCar) {
    throw new HttpError(
      400,
      "invalid_transport",
      "Нельзя одновременно выбрать «Нужно отвезти» и «Нужна машина»",
    );
  }

  return { title, location, note, startsAt, endsAt };
}

export function mapPlanRow(row: PlanRow): PlanDto {
  return {
    id: row.id,
    familyId: row.family_id,
    userId: row.user_id,
    title: row.title,
    location: row.location ?? "",
    startsAt: toIso(row.starts_at),
    endsAt: toIso(row.ends_at),
    needsRide: Boolean(row.needs_ride),
    needsCar: Boolean(row.needs_car),
    note: row.note ?? "",
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    messageCount: Number(row.message_count ?? 0),
  };
}

export function mapMessageRow(row: MessageRow): ChatMessageDto {
  return {
    id: row.id,
    userId: row.user_id,
    body: row.body,
    createdAt: toIso(row.created_at),
  };
}

export async function requireMembership(userId: string): Promise<Membership> {
  const result = await pool.query<{ family_id: string; role: FamilyRole }>(
    "select family_id, role from members where user_id = $1",
    [userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new HttpError(
      409,
      "no_family",
      "Вы не состоите в семье «Семейных планов». Создайте семью или присоединитесь по коду.",
    );
  }
  return { familyId: row.family_id, role: row.role };
}

export async function getFamilyForUser(
  userId: string,
): Promise<{ family: FamilyDto; role: FamilyRole } | null> {
  const result = await pool.query<{
    id: string;
    name: string;
    invite_code: string;
    owner_id: string;
    role: FamilyRole;
  }>(
    `select f.id, f.name, f.invite_code, f.owner_id, m.role
     from members m
     join families f on f.id = m.family_id
     where m.user_id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    family: {
      id: row.id,
      name: row.name,
      inviteCode: row.invite_code,
      ownerId: row.owner_id,
    },
    role: row.role,
  };
}

export async function listMembers(familyId: string): Promise<MemberDto[]> {
  const result = await pool.query<{
    user_id: string;
    role: FamilyRole;
    display_name: string;
    joined_at: Date | string;
  }>(
    `select m.user_id, m.role, u.display_name, m.joined_at
     from members m
     join users u on u.id = m.user_id
     where m.family_id = $1
     order by m.joined_at asc, m.user_id asc`,
    [familyId],
  );
  return result.rows.map((row) => ({
    userId: row.user_id,
    role: row.role,
    displayName: row.display_name,
    joinedAt: toIso(row.joined_at),
  }));
}

/** План доступен, только если смотрящий и автор плана сейчас в одной семье. */
export async function getAccessiblePlan(
  planId: string,
  userId: string,
): Promise<PlanRow> {
  if (!isUuid(planId)) {
    throw new HttpError(404, "plan_not_found", "План не найден — возможно, его уже удалили");
  }
  const result = await pool.query<PlanRow>(
    `select p.*
     from plans p
     join members me on me.family_id = p.family_id and me.user_id = $2
     join members author on author.family_id = p.family_id and author.user_id = p.user_id
     where p.id = $1`,
    [planId, userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new HttpError(404, "plan_not_found", "План не найден — возможно, его уже удалили");
  }
  return row;
}
