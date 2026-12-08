import type { LeaderboardEntry, LeaderboardKind } from "../types/leaderboard";

export function leaderboardLabel(kind: LeaderboardKind): string {
  if (kind === "daily") return "Täglich";
  if (kind === "weekly") return "Wöchentlich";
  if (kind === "monthly") return "Monatlich";
  if (kind === "walking") return "Gehen";
  return "Laufen";
}

export function isCurrentUserEntry(entry: LeaderboardEntry, currentUserId?: string | null): boolean {
  return Boolean(currentUserId && entry.user_id === currentUserId);
}

export function leaderboardEmptyState(count: number): string | null {
  return count === 0 ? "No entries yet. Run a loop to land on the board." : null;
}

export function leaderboardFailureMessage(): string {
  return "Can't load the board right now. Try again in a moment.";
}

export function rankMovement(before: number | null, after: number | null): string | null {
  if (before == null || after == null) return null;
  const diff = before - after;
  if (diff === 0) return "No rank change";
  return diff > 0 ? `+${diff} ranks` : `${diff} ranks`;
}
