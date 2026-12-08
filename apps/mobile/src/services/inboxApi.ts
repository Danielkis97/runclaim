import { authFetch } from "./authFetch";

export type InboxItem = {
  id: number;
  category: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  read: boolean;
  created_at: string;
};

export type Inbox = {
  unread: number;
  items: InboxItem[];
};

export async function getInbox(limit = 50): Promise<Inbox> {
  const response = await authFetch(`/notifications/inbox?limit=${limit}`);
  if (!response.ok) throw new Error(`inbox_failed_${response.status}`);
  return (await response.json()) as Inbox;
}

export async function markNotificationRead(id: number): Promise<void> {
  const response = await authFetch(`/notifications/inbox/${id}/read`, { method: "POST" });
  if (!response.ok && response.status !== 204) {
    throw new Error(`mark_read_failed_${response.status}`);
  }
}

export async function markAllNotificationsRead(): Promise<void> {
  const response = await authFetch("/notifications/inbox/read-all", { method: "POST" });
  if (!response.ok && response.status !== 204) {
    throw new Error(`mark_all_read_failed_${response.status}`);
  }
}
