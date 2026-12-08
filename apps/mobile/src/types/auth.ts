export type PrivacyDefaultsPayload = {
  hideStartEnd: boolean;
  publicRoute: boolean;
  territoryPublicAnonymized: boolean;
};

export type AuthUser = {
  id: string;
  email: string;
  username: string;
  display_name?: string | null;
  movement_level?: string | null;
  privacy_mode?: string | null;
  onboarding_complete?: boolean;
  privacy_defaults?: PrivacyDefaultsPayload | null;
  tracking_profile?: string | null;
  avatar_url?: string | null;
  anonymous_leaderboard?: boolean;
  allow_spectators?: boolean;
  show_public_stats?: boolean;
  gps_retention_days?: number | null;
  weight_kg?: number | null;
  height_cm?: number | null;
  birth_year?: number | null;
  weekly_distance_goal_m?: number | null;
  weekly_run_count_goal?: number | null;
  region_code?: string | null;
  team_color?: "orange" | "teal" | "violet" | "yellow" | null;
  team_color_changed_at?: string | null;
  muted_push_categories?: string | null;
  bio?: string | null;
  pinned_activity_id?: string | null;
  is_admin?: boolean;
};

export type AuthResponse = {
  access_token: string;
  token_type: "bearer";
  user: AuthUser;
};
