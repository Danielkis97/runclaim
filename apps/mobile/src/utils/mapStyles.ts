import type { TerritoryCell, TerritoryCellStatus } from "../types/map";

export type MapFilter = "all" | "mine" | "vulnerable" | "protected" | "decayed";
export type MapViewMode = "default" | "team" | "region";

const TEAM_COLOR_HEX: Record<string, string> = {
  orange: "#FF6B1A",
  teal: "#3DD68C",
  violet: "#7C5BFF",
  yellow: "#FFD700",
};

export function getStatusLabel(status: TerritoryCellStatus): string {
  if (status === "protected") return "Protected";
  if (status === "vulnerable") return "Vulnerable";
  if (status === "decayed") return "Decayed";
  if (status === "private") return "Private";
  return "Neutral";
}

export function getCellFillColor(cell: TerritoryCell, mode: MapViewMode = "default", meColor?: string | null, meRegion?: string | null): string {
  if (cell.status === "private") return "#64748b";
  if (mode === "team") {
    if (cell.owner_team_color) return TEAM_COLOR_HEX[cell.owner_team_color] ?? "#64748b";
    return "#475569";
  }
  if (mode === "region") {
    if (cell.owner_region_code && meRegion && cell.owner_region_code === meRegion) return "#22c55e";
    if (cell.owner_region_code) return "#7C5BFF";
    return "#475569";
  }
  if (cell.owner_is_current_user) return "#22c55e";
  if (cell.status === "vulnerable") return "#f59e0b";
  if (cell.status === "decayed") return "#64748b";
  return "#ef4444";
}

export function getCellBorderColor(cell: TerritoryCell): string {
  if (cell.status === "vulnerable") return "#fde68a";
  if (cell.status === "protected") return "#bbf7d0";
  if (cell.status === "decayed") return "#94a3b8";
  return "#e2e8f0";
}

export function getCellOpacity(cell: TerritoryCell): number {
  if (cell.status === "private") return 0.22;
  if (cell.status === "decayed") return 0.28;
  if (cell.owner_is_current_user) return 0.52;
  return 0.38;
}

export function filterCells(cells: TerritoryCell[], filter: MapFilter): TerritoryCell[] {
  if (filter === "all") return cells.filter((cell) => cell.status !== "private");
  if (filter === "mine") return cells.filter((cell) => cell.owner_is_current_user && cell.status !== "private");
  return cells.filter((cell) => cell.status === filter);
}
