import { authFetch } from "./authFetch";

export type RouteListItem = {
  id: string;
  type: string;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number;
  distance_m: number;
  avg_speed_kmh: number;
  anti_cheat_score: number;
  analysis_status: string;
  is_valid_for_capture: boolean;
};

export type RouteDetailPoint = {
  lat: number;
  lng: number;
  timestamp: string | null;
  accuracy_m: number | null;
  speed_mps: number | null;
};

export type RouteDetail = RouteListItem & {
  points: RouteDetailPoint[];
};

export type RouteFilter = {
  tag?: string;
  activityType?: string;
  minDistanceM?: number;
  maxDistanceM?: number;
  fromDate?: string;
  toDate?: string;
};

export async function listRoutes(limit = 50, offset = 0, filter: RouteFilter = {}): Promise<RouteListItem[]> {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (filter.tag) params.append("tag", filter.tag);
  if (filter.activityType) params.append("activity_type", filter.activityType);
  if (filter.minDistanceM !== undefined) params.append("min_distance_m", String(filter.minDistanceM));
  if (filter.maxDistanceM !== undefined) params.append("max_distance_m", String(filter.maxDistanceM));
  if (filter.fromDate) params.append("from_date", filter.fromDate);
  if (filter.toDate) params.append("to_date", filter.toDate);
  const response = await authFetch(`/activities?${params.toString()}`);
  if (!response.ok) throw new Error(`routes_list_failed_${response.status}`);
  const body = (await response.json()) as { items: RouteListItem[] };
  return body.items;
}

export async function getRoute(activityId: string): Promise<RouteDetail> {
  const response = await authFetch(`/activities/${encodeURIComponent(activityId)}`);
  if (!response.ok) throw new Error(`route_detail_failed_${response.status}`);
  return (await response.json()) as RouteDetail;
}

export type PublicRoute = {
  id: string;
  owner_id: string;
  owner_username: string;
  type: string;
  distance_m: number;
  duration_seconds: number;
  avg_pace_sec_km: number;
  points: Array<{ lat: number; lng: number; timestamp: string | null }>;
};

export async function getPublicRoute(ownerId: string, activityId: string): Promise<PublicRoute> {
  const response = await authFetch(
    `/activities/public/${encodeURIComponent(ownerId)}/${encodeURIComponent(activityId)}`,
  );
  if (!response.ok) throw new Error(`public_route_failed_${response.status}`);
  return (await response.json()) as PublicRoute;
}

export type Split = {
  index: number;
  distance_m: number;
  duration_s: number;
  avg_speed_mps: number;
  avg_pace_sec_km: number;
  pace_zone: 1 | 2 | 3 | 4 | 5;
  partial: boolean;
  started_at: string | null;
};

export type SplitsResponse = {
  splits: Split[];
  fastest_index: number | null;
};

export async function getActivitySplits(activityId: string): Promise<SplitsResponse> {
  const response = await authFetch(`/activities/${encodeURIComponent(activityId)}/splits`);
  if (!response.ok) throw new Error(`splits_failed_${response.status}`);
  return (await response.json()) as SplitsResponse;
}

export async function fetchActivityGpx(activityId: string): Promise<string> {
  const response = await authFetch(`/activities/${encodeURIComponent(activityId)}/gpx`);
  if (!response.ok) throw new Error(`gpx_export_failed_${response.status}`);
  return await response.text();
}

export async function fetchActivityTcx(activityId: string): Promise<string> {
  const response = await authFetch(`/activities/${encodeURIComponent(activityId)}/tcx`);
  if (!response.ok) throw new Error(`tcx_export_failed_${response.status}`);
  return await response.text();
}

export async function fetchBulkExport(fmt: "gpx" | "tcx"): Promise<Uint8Array> {
  const response = await authFetch(`/activities/export-bulk?fmt=${fmt}`);
  if (!response.ok) throw new Error(`bulk_export_failed_${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

export async function importTrack(content: string): Promise<{ imported: boolean; activity_id: string; point_count: number }> {
  const response = await authFetch("/activities/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`import_failed_${response.status}: ${detail.slice(0, 120)}`);
  }
  return (await response.json()) as { imported: boolean; activity_id: string; point_count: number };
}
