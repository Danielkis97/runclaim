import type { Bbox, MapSummary, TerritoryCell } from "../types/map";
import { formatBboxParam } from "../utils/mapViewport";
import { authFetch } from "./authFetch";

export async function getCells(bbox: Bbox): Promise<TerritoryCell[]> {
  const response = await fetchJson<{ cells: TerritoryCell[] }>(`/map/cells?bbox=${encodeURIComponent(formatBbox(bbox))}`);
  return response.cells;
}

export async function getCellDetail(h3CellId: string): Promise<TerritoryCell> {
  return fetchJson<TerritoryCell>(`/map/cells/${encodeURIComponent(h3CellId)}`);
}

export async function getMapSummary(bbox: Bbox): Promise<MapSummary> {
  return fetchJson<MapSummary>(`/map/summary?bbox=${encodeURIComponent(formatBbox(bbox))}`);
}

export function formatBbox(bbox: Bbox): string {
  return formatBboxParam(bbox);
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await authFetch(path);
  if (!response.ok) throw new Error("backend_request_failed");
  return (await response.json()) as T;
}
