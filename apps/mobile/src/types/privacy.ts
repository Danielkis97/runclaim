export type PrivacyZoneType = "home" | "work" | "custom" | "military";

export type PrivacyZone = {
  id: number;
  center_lat: number;
  center_lng: number;
  radius_m: number;
  type: PrivacyZoneType;
  public_claims_allowed: boolean;
};

export type PrivacyZoneRequest = Omit<PrivacyZone, "id">;
