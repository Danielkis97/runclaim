import type { Bbox } from "../types/map";

export type MapRegion = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

export const DEFAULT_MAP_BBOX: Bbox = { minLng: 13.35, minLat: 52.45, maxLng: 13.48, maxLat: 52.56 };
export const MAP_FETCH_DEBOUNCE_MS = 450;

export function regionToBbox(region: MapRegion): Bbox {
  return {
    minLng: region.longitude - region.longitudeDelta / 2,
    minLat: region.latitude - region.latitudeDelta / 2,
    maxLng: region.longitude + region.longitudeDelta / 2,
    maxLat: region.latitude + region.latitudeDelta / 2,
  };
}

export function validateBbox(bbox: Bbox): boolean {
  return Number.isFinite(bbox.minLng) && Number.isFinite(bbox.minLat) && Number.isFinite(bbox.maxLng) && Number.isFinite(bbox.maxLat) && bbox.minLng < bbox.maxLng && bbox.minLat < bbox.maxLat && bbox.minLng >= -180 && bbox.maxLng <= 180 && bbox.minLat >= -90 && bbox.maxLat <= 90;
}

export function formatBboxParam(bbox: Bbox): string {
  return `${bbox.minLng},${bbox.minLat},${bbox.maxLng},${bbox.maxLat}`;
}
