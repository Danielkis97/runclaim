import { authFetch } from "./authFetch";

export type ActivityTag = {
  id: number;
  name: string;
  created_at: string;
};

export async function listActivityTags(activityId: string): Promise<ActivityTag[]> {
  const response = await authFetch(`/activities/${encodeURIComponent(activityId)}/tags`);
  if (!response.ok) throw new Error(`tags_list_failed_${response.status}`);
  const body = (await response.json()) as { items: ActivityTag[] };
  return body.items;
}

export async function addActivityTag(activityId: string, name: string): Promise<ActivityTag> {
  const response = await authFetch(`/activities/${encodeURIComponent(activityId)}/tags`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error(`tag_add_failed_${response.status}`);
  return (await response.json()) as ActivityTag;
}

export async function removeActivityTag(activityId: string, tagId: number): Promise<void> {
  const response = await authFetch(
    `/activities/${encodeURIComponent(activityId)}/tags/${tagId}`,
    { method: "DELETE" },
  );
  if (!response.ok && response.status !== 204) {
    throw new Error(`tag_remove_failed_${response.status}`);
  }
}

export async function getTagDictionary(): Promise<Array<{ name: string; usage_count: number }>> {
  const response = await authFetch("/activities/tags/dictionary");
  if (!response.ok) throw new Error(`tag_dict_failed_${response.status}`);
  const body = (await response.json()) as { items: Array<{ name: string; usage_count: number }> };
  return body.items;
}
