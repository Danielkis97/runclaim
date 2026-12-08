import { authFetch } from "./authFetch";

export type UserProfileRecentActivity = {
  id: string;
  type: string;
  started_at: string | null;
  distance_m: number;
  duration_seconds: number;
  analysis_status: string;
  kudo_count: number;
  i_gave_kudos: boolean;
  my_reaction: string | null;
};

export type UserProfile = {
  id: string;
  username: string;
  avatar_url: string | null;
  bio?: string | null;
  pinned_activity_id?: string | null;
  is_self: boolean;
  is_friend: boolean;
  anonymous: boolean;
  // Whether the owner opted into public stats. Lifetime is null when the
  // viewer (a non-friend stranger) isn't allowed to see the numbers.
  stats_public: boolean;
  lifetime: {
    distance_m: number;
    run_count: number;
    captures: number;
    cells_held: number;
  } | null;
  recent_activities: UserProfileRecentActivity[];
  prestige: {
    achievements: { key: string; title: string; tier: "bronze" | "silver" | "gold" | "legendary" }[];
    season_award_count: number;
    region_titles: { count: number; recent: { period_label: string; region_name: string }[] };
  };
};

export async function getUserProfile(userId: string): Promise<UserProfile> {
  const response = await authFetch(`/users/${encodeURIComponent(userId)}/profile`);
  if (!response.ok) throw new Error(`profile_failed_${response.status}`);
  return (await response.json()) as UserProfile;
}
