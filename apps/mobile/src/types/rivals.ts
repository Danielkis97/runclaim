export type RivalSummary = {
  user_id: string;
  username: string;
  anonymous: boolean;
  taken_from_me: number;
  taken_by_me: number;
  net: number;
  last_clash_at: string | null;
};

export type RivalsOverview = {
  nemesis: RivalSummary | null;
  rivals: RivalSummary[];
};

export type ReclaimTargets = {
  cells: string[];
  count: number;
  center: { lat: number; lng: number } | null;
};

export type RivalDetail = {
  rival: RivalSummary;
  reclaim: ReclaimTargets;
};
