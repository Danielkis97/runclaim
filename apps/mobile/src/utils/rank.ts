export function formatRankMovement(before: number | null, after: number | null): string | null {
  if (before == null || after == null) return null;
  if (before === after) return "No rank change";
  const delta = before - after;
  return delta > 0 ? `#${before} -> #${after} - Up ${delta} ranks` : `#${before} -> #${after} - Down ${Math.abs(delta)} ranks`;
}
