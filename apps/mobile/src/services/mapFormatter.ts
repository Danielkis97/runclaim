import type { TerritoryCell } from "../types/map";

export function statusLabel(status: TerritoryCell["status"]): string {
  if (status === "protected") return "Protected";
  if (status === "vulnerable") return "Vulnerable";
  if (status === "decayed") return "Decayed";
  if (status === "private") return "Private";
  return "Neutral";
}

export function ownerLabel(cell: TerritoryCell): string {
  if (cell.display_owner_label === "You" || cell.owner_is_current_user) return "Your territory";
  if (cell.display_owner_label === "Private" || cell.status === "private") return "Private";
  if (!cell.owner_user_id) return "Neutral";
  return cell.display_owner_label || "Other runner";
}

export function mapEmptyState(cellCount: number): string | null {
  return cellCount === 0 ? "No turf claimed here yet. Be the first to run it." : null;
}

export function mapFailureMessage(): string {
  return "Can't load the map right now. Try again in a moment.";
}
