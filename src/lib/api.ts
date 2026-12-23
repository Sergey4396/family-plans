import { supabase } from "@/lib/supabase";
import type {
  ChatMessage,
  Family,
  FamilyRole,
  Member,
  Plan,
  PlanInput,
} from "@/lib/types";

function db() {
  if (!supabase) {
    throw new Error("Подключение к Supabase не настроено: проверьте .env.local");
  }
  return supabase;
}

function assertAffected(data: unknown[] | null, message: string): void {
  if (!data || data.length === 0) {
    throw new Error(message);
  }
}

// ---------------------------------------------------------------------------
// Профиль и семья «Семейных планов» (собственные таблицы fp_*)
// ---------------------------------------------------------------------------

export async function ensureProfile(): Promise<string> {
  const { data, error } = await db().rpc("fp_ensure_profile");
  if (error) {
    throw error;
  }
  return typeof data === "string" ? data : "";
}

type FamilyRow = {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
};

type MembershipRow = {
  role: FamilyRole;
  joined_at: string;
  fp_families: FamilyRow | FamilyRow[] | null;
};

export async function loadMembership(
  userId: string,
): Promise<{ family: Family; role: FamilyRole } | null> {
  const { data, error } = await db()
    .from("fp_members")
    .select("role, joined_at, fp_families!inner(id, name, invite_code, owner_id)")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }

  const row = data as unknown as MembershipRow;
  const familyRow = Array.isArray(row.fp_families) ? row.fp_families[0] : row.fp_families;
  if (!familyRow) {
    return null;
  }

  return {
    role: row.role,
    family: {
      id: familyRow.id,
      name: familyRow.name,
      inviteCode: familyRow.invite_code,
      ownerId: familyRow.owner_id,
    },
  };
}

type MemberRow = {
  user_id: string;
  role: FamilyRole;
  joined_at: string;
  fp_profiles: { display_name: string } | Array<{ display_name: string }> | null;
};

export async function fetchMembers(familyId: string): Promise<Member[]> {
  const { data, error } = await db()
    .from("fp_members")
    .select("user_id, role, joined_at, fp_profiles(display_name)")
    .eq("family_id", familyId)
    .order("joined_at", { ascending: true });

  if (error) {
    throw error;
  }

  return ((data ?? []) as unknown as MemberRow[]).map((row) => {
    const profile = Array.isArray(row.fp_profiles) ? row.fp_profiles[0] : row.fp_profiles;
    return {
      userId: row.user_id,
      role: row.role,
      displayName: profile?.display_name?.trim() || "Участник",
      joinedAt: row.joined_at,
    };
  });
}

export async function createFamily(name: string): Promise<string> {
  const { data, error } = await db().rpc("fp_create_family", { p_name: name });
  if (error) {
    throw error;
  }
  return data as string;
}

export async function joinFamily(code: string): Promise<string> {
  const { data, error } = await db().rpc("fp_join_family", { p_code: code });
  if (error) {
    throw error;
  }
  return data as string;
}

export async function leaveFamily(familyId: string): Promise<void> {
  const { error } = await db().rpc("fp_leave_family", { p_family_id: familyId });
  if (error) {
    throw error;
  }
}

export async function removeMember(familyId: string, userId: string): Promise<void> {
  const { error } = await db().rpc("fp_remove_member", {
    p_family_id: familyId,
    p_user_id: userId,
  });
  if (error) {
    throw error;
  }
}

export async function regenerateInviteCode(familyId: string): Promise<string> {
  const { data, error } = await db().rpc("fp_regenerate_invite_code", {
    p_family_id: familyId,
  });
  if (error) {
    throw error;
  }
  return data as string;
}

export async function renameFamily(familyId: string, name: string): Promise<void> {
  const { data, error } = await db()
    .from("fp_families")
    .update({ name })
    .eq("id", familyId)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Не удалось переименовать семью");
}

export async function updateProfileName(userId: string, name: string): Promise<void> {
  const { data, error } = await db()
    .from("fp_profiles")
    .update({ display_name: name, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .select("user_id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Не удалось сохранить имя");
}

// ---------------------------------------------------------------------------
// Планы
// ---------------------------------------------------------------------------

const PLAN_SELECT =
  "id, family_id, user_id, title, location, starts_at, ends_at, needs_ride, needs_car, note, created_at, updated_at";

type PlanRow = {
  id: string;
  family_id: string;
  user_id: string;
  title: string;
  location: string | null;
  starts_at: string;
  ends_at: string;
  needs_ride: boolean | null;
  needs_car: boolean | null;
  note: string | null;
  created_at: string;
  updated_at: string;
};

function mapPlanRow(row: PlanRow, counts: Map<string, number>): Plan {
  return {
    id: row.id,
    familyId: row.family_id,
    userId: row.user_id,
    title: row.title,
    location: row.location ?? "",
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    needsRide: Boolean(row.needs_ride),
    needsCar: Boolean(row.needs_car),
    note: row.note ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messageCount: counts.get(row.id) ?? 0,
  };
}

async function fetchPlanMessageCounts(planIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (planIds.length === 0) {
    return counts;
  }

  const CHUNK = 120;
  // RLS сам отдаёт только сообщения доступных планов, дополнительный фильтр не нужен.
  const chunks: string[][] = [];
  for (let offset = 0; offset < planIds.length; offset += CHUNK) {
    chunks.push(planIds.slice(offset, offset + CHUNK));
  }
  const results = await Promise.all(
    chunks.map((chunk) =>
      db().from("fp_plan_messages").select("plan_id").in("plan_id", chunk),
    ),
  );
  for (const result of results) {
    if (result.error) {
      throw result.error;
    }
    for (const row of (result.data ?? []) as unknown as Array<{ plan_id: string }>) {
      counts.set(row.plan_id, (counts.get(row.plan_id) ?? 0) + 1);
    }
  }
  return counts;
}

/** Планы семьи, начинающиеся в интервале [fromIso, toIso). */
export async function fetchPlans(
  familyId: string,
  fromIso: string,
  toIso: string,
  options: { withMessageCounts?: boolean } = {},
): Promise<Plan[]> {
  const { data, error } = await db()
    .from("fp_plans")
    .select(PLAN_SELECT)
    .eq("family_id", familyId)
    .gte("starts_at", fromIso)
    .lt("starts_at", toIso)
    .order("starts_at", { ascending: true });
  if (error) {
    throw error;
  }

  const rows = (data ?? []) as unknown as PlanRow[];
  const counts =
    options.withMessageCounts === false
      ? new Map<string, number>()
      : await fetchPlanMessageCounts(rows.map((row) => row.id));
  return rows.map((row) => mapPlanRow(row, counts));
}

export async function createPlan(
  familyId: string,
  userId: string,
  input: PlanInput,
): Promise<string> {
  const { data, error } = await db()
    .from("fp_plans")
    .insert({
      family_id: familyId,
      user_id: userId,
      title: input.title.trim(),
      location: input.location.trim(),
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      needs_ride: input.needsRide,
      needs_car: input.needsCar,
      note: input.note.trim(),
    })
    .select("id")
    .single();
  if (error) {
    throw error;
  }
  return (data as { id: string }).id;
}

export async function updatePlan(id: string, input: PlanInput): Promise<void> {
  const { data, error } = await db()
    .from("fp_plans")
    .update({
      title: input.title.trim(),
      location: input.location.trim(),
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      needs_ride: input.needsRide,
      needs_car: input.needsCar,
      note: input.note.trim(),
    })
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "План не найден — возможно, его уже удалили");
}

export async function deletePlan(id: string): Promise<void> {
  const { data, error } = await db()
    .from("fp_plans")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "План уже удалён");
}

// ---------------------------------------------------------------------------
// Чаты
// ---------------------------------------------------------------------------

type MessageRow = {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
};

function mapMessageRow(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    userId: row.user_id,
    body: row.body,
    createdAt: row.created_at,
  };
}

const MESSAGE_SELECT = "id, user_id, body, created_at";
const CHAT_PAGE_SIZE = 500;

function normalizeMessageBody(raw: string): string {
  const clean = raw.trim();
  if (!clean) {
    throw new Error("Введите сообщение");
  }
  return clean;
}

/** Последние сообщения чата события (в хронологическом порядке). */
export async function fetchPlanMessages(
  planId: string,
  limit: number = CHAT_PAGE_SIZE,
): Promise<ChatMessage[]> {
  const { data, error } = await db()
    .from("fp_plan_messages")
    .select(MESSAGE_SELECT)
    .eq("plan_id", planId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) {
    throw error;
  }
  return ((data ?? []) as unknown as MessageRow[]).map(mapMessageRow).reverse();
}

export async function sendPlanMessage(
  planId: string,
  userId: string,
  body: string,
): Promise<ChatMessage> {
  const clean = normalizeMessageBody(body);
  const { data, error } = await db()
    .from("fp_plan_messages")
    .insert({ plan_id: planId, user_id: userId, body: clean })
    .select(MESSAGE_SELECT)
    .single();
  if (error) {
    throw error;
  }
  return mapMessageRow(data as unknown as MessageRow);
}

export async function deletePlanMessage(id: string): Promise<void> {
  const { data, error } = await db()
    .from("fp_plan_messages")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Сообщение уже удалено");
}

/** Последние сообщения общего чата семьи (в хронологическом порядке). */
export async function fetchGeneralMessages(
  familyId: string,
  limit: number = CHAT_PAGE_SIZE,
): Promise<ChatMessage[]> {
  const { data, error } = await db()
    .from("fp_general_messages")
    .select(MESSAGE_SELECT)
    .eq("family_id", familyId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) {
    throw error;
  }
  return ((data ?? []) as unknown as MessageRow[]).map(mapMessageRow).reverse();
}

export async function sendGeneralMessage(
  familyId: string,
  userId: string,
  body: string,
): Promise<ChatMessage> {
  const clean = normalizeMessageBody(body);
  const { data, error } = await db()
    .from("fp_general_messages")
    .insert({ family_id: familyId, user_id: userId, body: clean })
    .select(MESSAGE_SELECT)
    .single();
  if (error) {
    throw error;
  }
  return mapMessageRow(data as unknown as MessageRow);
}

export async function deleteGeneralMessage(id: string): Promise<void> {
  const { data, error } = await db()
    .from("fp_general_messages")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    throw error;
  }
  assertAffected(data as unknown[] | null, "Сообщение уже удалено");
}
