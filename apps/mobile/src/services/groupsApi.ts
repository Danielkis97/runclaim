import { authFetch } from "./authFetch";

export type GroupStatus = "lobby" | "active" | "finished";

export type GroupMember = {
  user_id: string;
  username: string | null;
};

export type RunGroup = {
  id: number;
  name: string;
  creator_id: string;
  status: GroupStatus;
  invite_code: string;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  members: GroupMember[];
};

export async function createGroup(name: string): Promise<RunGroup> {
  const response = await authFetch("/groups", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error(`create_group_failed_${response.status}`);
  return (await response.json()) as RunGroup;
}

export async function joinGroupByCode(inviteCode: string): Promise<RunGroup> {
  const response = await authFetch("/groups/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ invite_code: inviteCode }),
  });
  if (!response.ok) throw new Error(`join_group_failed_${response.status}`);
  return (await response.json()) as RunGroup;
}

export async function startGroup(groupId: number): Promise<RunGroup> {
  const response = await authFetch(`/groups/${groupId}/start`, { method: "POST" });
  if (!response.ok) throw new Error(`start_group_failed_${response.status}`);
  return (await response.json()) as RunGroup;
}

export async function finishGroup(groupId: number): Promise<RunGroup> {
  const response = await authFetch(`/groups/${groupId}/finish`, { method: "POST" });
  if (!response.ok) throw new Error(`finish_group_failed_${response.status}`);
  return (await response.json()) as RunGroup;
}

export async function leaveGroup(groupId: number): Promise<void> {
  const response = await authFetch(`/groups/${groupId}/leave`, { method: "POST" });
  if (!response.ok && response.status !== 204) {
    throw new Error(`leave_group_failed_${response.status}`);
  }
}

export async function getGroup(groupId: number): Promise<RunGroup> {
  const response = await authFetch(`/groups/${groupId}`);
  if (!response.ok) throw new Error(`get_group_failed_${response.status}`);
  return (await response.json()) as RunGroup;
}

export async function myGroups(): Promise<RunGroup[]> {
  const response = await authFetch("/groups");
  if (!response.ok) throw new Error(`my_groups_failed_${response.status}`);
  const body = (await response.json()) as { items: RunGroup[] };
  return body.items;
}

export type GroupRecapParticipant = {
  user_id: string;
  username: string | null;
  distance_m: number;
  captures: number;
  co_captures: number;
};

export type GroupRecap = {
  group: {
    id: number;
    name: string;
    status: GroupStatus;
    started_at: string | null;
    ended_at: string | null;
    duration_seconds: number;
  };
  participants: GroupRecapParticipant[];
  totals: {
    distance_m: number;
    captures: number;
    co_captures: number;
    member_count: number;
  };
  mvp: string | null;
};

export async function getGroupRecap(groupId: number): Promise<GroupRecap> {
  const response = await authFetch(`/groups/${groupId}/recap`);
  if (!response.ok) throw new Error(`get_group_recap_failed_${response.status}`);
  return (await response.json()) as GroupRecap;
}
