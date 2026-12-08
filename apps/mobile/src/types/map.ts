export type TerritoryCellStatus = "protected" | "vulnerable" | "decayed" | "neutral" | "private";

export type Bbox = {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
};

export type TerritoryCell = {
  h3_cell_id: string;
  owner_user_id: string | null;
  owner_is_current_user: boolean;
  owner_team_color?: "orange" | "teal" | "violet" | "yellow" | null;
  owner_region_code?: string | null;
  display_owner_label: "You" | "Other runner" | "Private" | string;
  status: TerritoryCellStatus;
  captured_at: string | null;
  protected_until: string | null;
  current_multiplier: number;
  base_value: number;
  points_per_hour: number;
  lifetime_owner_count: number;
  privacy_status: string | null;
  boundary: Array<[number, number]>;
  center: { lat: number; lng: number };
};

export type MapSummary = {
  total_cells: number;
  own_cells: number;
  protected_cells: number;
  vulnerable_cells: number;
  decayed_cells: number;
  private_cells: number;
};
