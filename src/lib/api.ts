import { apiRequest } from "@/lib/apiClient";
import type {
  ChatMessage,
  Family,
  FamilyRole,
  Member,
  Plan,
  PlanInput,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Семья «Семейных планов» (собственный API на Timeweb Cloud)
// ---------------------------------------------------------------------------

export async function loadMembership(): Promise<{
  family: Family;
  role: FamilyRole;
} | null> {
  return apiRequest("/api/family");
}

export async function fetchMembers(): Promise<Member[]> {
  return apiRequest("/api/family/members");
}

export async function createFamily(name: string): Promise<string> {
  const result = await apiRequest<{ familyId: string }>("/api/family", {
    method: "POST",
    body: { name },
  });
  return result.familyId;
}

export async function joinFamily(code: string): Promise<string> {
  const result = await apiRequest<{ familyId: string }>("/api/family/join", {
    method: "POST",
    body: { code },
  });
  return result.familyId;
}

export async function leaveFamily(): Promise<void> {
  await apiRequest("/api/family/leave", { method: "POST" });
}

export async function removeMember(userId: string): Promise<void> {
  await apiRequest(`/api/family/members/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

export async function regenerateInviteCode(): Promise<string> {
  const result = await apiRequest<{ inviteCode: string }>(
    "/api/family/regenerate-code",
    { method: "POST" },
  );
  return result.inviteCode;
}

export async function renameFamily(name: string): Promise<void> {
  await apiRequest("/api/family", { method: "PATCH", body: { name } });
}

export async function updateProfileName(name: string): Promise<void> {
  await apiRequest("/api/auth/profile", {
    method: "PATCH",
    body: { displayName: name },
  });
}

// ---------------------------------------------------------------------------
// Планы
// ---------------------------------------------------------------------------

export async function fetchPlans(
  fromIso: string,
  toIso: string,
  options: { withMessageCounts?: boolean } = {},
): Promise<Plan[]> {
  const params = new URLSearchParams({ from: fromIso, to: toIso });
  if (options.withMessageCounts === false) {
    params.set("withCounts", "false");
  }
  return apiRequest(`/api/plans?${params.toString()}`);
}

export async function createPlan(input: PlanInput): Promise<string> {
  const result = await apiRequest<{ id: string }>("/api/plans", {
    method: "POST",
    body: input,
  });
  return result.id;
}

export async function updatePlan(id: string, input: PlanInput): Promise<void> {
  await apiRequest(`/api/plans/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: input,
  });
}

export async function deletePlan(id: string): Promise<void> {
  await apiRequest(`/api/plans/${encodeURIComponent(id)}`, { method: "DELETE" });
}

// ---------------------------------------------------------------------------
// Чаты
// ---------------------------------------------------------------------------

const CHAT_PAGE_SIZE = 500;

export async function fetchPlanMessages(
  planId: string,
  limit: number = CHAT_PAGE_SIZE,
): Promise<ChatMessage[]> {
  return apiRequest(
    `/api/plans/${encodeURIComponent(planId)}/messages?limit=${limit}`,
  );
}

export async function sendPlanMessage(
  planId: string,
  body: string,
): Promise<ChatMessage> {
  return apiRequest(`/api/plans/${encodeURIComponent(planId)}/messages`, {
    method: "POST",
    body: { body },
  });
}

export async function deletePlanMessage(id: string): Promise<void> {
  await apiRequest(`/api/plan-messages/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function fetchGeneralMessages(
  limit: number = CHAT_PAGE_SIZE,
): Promise<ChatMessage[]> {
  return apiRequest(`/api/chat/messages?limit=${limit}`);
}

export async function sendGeneralMessage(body: string): Promise<ChatMessage> {
  return apiRequest("/api/chat/messages", { method: "POST", body: { body } });
}

export async function deleteGeneralMessage(id: string): Promise<void> {
  await apiRequest(`/api/chat/messages/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
