export function formatPoints(points: number): string {
  return `${Math.round(points).toLocaleString("en-US")} pts`;
}

export function formatRank(rank: number | null): string {
  return rank == null ? "-" : `#${rank}`;
}

export function formatPointsPerHour(value: number): string {
  return `${value.toFixed(2)} pts/h`;
}
