import { authFetch } from "./authFetch";

export type SavedRouteListItem = {
  id: number;
  name: string;
  distance_m: number;
  source_activity_id: string | null;
  created_at: string;
};

export type SavedRoute = SavedRouteListItem & {
  polyline: Array<{ lat: number; lng: number }>;
};

export async function listSavedRoutes(): Promise<SavedRouteListItem[]> {
  const response = await authFetch("/saved-routes");
  if (!response.ok) throw new Error(`saved_routes_list_failed_${response.status}`);
  const body = (await response.json()) as { items: SavedRouteListItem[] };
  return body.items;
}

export async function getSavedRoute(routeId: number): Promise<SavedRoute> {
  const response = await authFetch(`/saved-routes/${routeId}`);
  if (!response.ok) throw new Error(`saved_route_get_failed_${response.status}`);
  return (await response.json()) as SavedRoute;
}

export async function saveRouteFromActivity(activityId: string, name: string): Promise<SavedRouteListItem> {
  const response = await authFetch("/saved-routes/from-activity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ activity_id: activityId, name }),
  });
  if (!response.ok) throw new Error(`save_from_activity_failed_${response.status}`);
  return (await response.json()) as SavedRouteListItem;
}

export async function deleteSavedRoute(routeId: number): Promise<void> {
  const response = await authFetch(`/saved-routes/${routeId}`, { method: "DELETE" });
  if (!response.ok && response.status !== 204) {
    throw new Error(`saved_route_delete_failed_${response.status}`);
  }
}
