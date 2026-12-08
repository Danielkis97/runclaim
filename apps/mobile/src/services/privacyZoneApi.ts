import type { PrivacyZone, PrivacyZoneRequest } from "../types/privacy";
import { authFetch } from "./authFetch";

export async function getPrivacyZones(): Promise<PrivacyZone[]> {
  const response = await authFetch("/privacy-zones");
  if (!response.ok) throw new Error("privacy_zones_failed");
  return (await response.json()) as PrivacyZone[];
}

export async function createPrivacyZone(payload: PrivacyZoneRequest): Promise<PrivacyZone> {
  const response = await authFetch("/privacy-zones", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error("privacy_zone_create_failed");
  return (await response.json()) as PrivacyZone;
}

export async function deletePrivacyZone(zoneId: number): Promise<void> {
  const response = await authFetch(`/privacy-zones/${zoneId}`, { method: "DELETE" });
  if (!response.ok) throw new Error(`privacy_zone_delete_failed_${response.status}`);
}
