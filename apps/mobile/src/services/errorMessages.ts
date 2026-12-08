// Turns the raw error strings screens stash in their `error` state (API codes,
// fetch failures, "load_failed" fallbacks) into friendly, encouraging German
// copy. Screens pass `(err as Error).message` straight through, so without this
// a user sees things like "load_failed" or "authentication_required" on a
// failed load. Already-friendly sentences are passed through unchanged.

const FRIENDLY: Record<string, string> = {
  load_failed: "Konnte gerade nicht geladen werden, bitte erneut versuchen.",
  update_failed: "Konnte nicht gespeichert werden, bitte erneut versuchen.",
  ban_failed: "Aktion fehlgeschlagen, bitte erneut versuchen.",
  authentication_required: "Bitte melde dich erneut an.",
  invalid_token: "Deine Sitzung ist abgelaufen, bitte erneut anmelden.",
  token_revoked: "Deine Sitzung ist abgelaufen, bitte erneut anmelden.",
  account_banned: "Dieses Konto ist gesperrt.",
};

const GENERIC = "Etwas ist schiefgelaufen, bitte erneut versuchen.";
const OFFLINE = "Keine Verbindung, prüf dein Netz und versuch es nochmal.";

export function humanizeErrorMessage(raw: string | null | undefined): string {
  if (!raw) return GENERIC;
  const key = raw.trim();
  if (FRIENDLY[key]) return FRIENDLY[key];
  if (/network request failed|failed to fetch|networkerror|timeout|timed out/i.test(key)) {
    return OFFLINE;
  }
  // A bare snake_case / lowercase token with no spaces is an internal error
  // code, never something we want to show a user verbatim.
  if (/^[a-z0-9_.:-]+$/.test(key)) return GENERIC;
  return raw;
}
