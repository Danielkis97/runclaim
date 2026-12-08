// Bundled changelog. Each entry's `version` is compared semver-ish (string
// compare works for sequential 0.x.y releases; switch to a proper compare
// when we cross 1.0). The most recent entry sits at the top — the modal
// renders entries with version > user.lastSeenChangelogVersion.

export type ChangelogEntry = {
  version: string;
  date: string;
  title: string;
  bullets: string[];
};

export const APP_VERSION = "0.4.0";

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "0.4.0",
    date: "2026-05-26",
    title: "Reminders, TCX, Shake-Feedback, Search",
    bullets: [
      "Streak- und Wochenziel-Reminder per Push (abends bzw. Sonntag).",
      "TCX-Export neben GPX plus Bulk-Export aller Activities als ZIP (Settings → Backup).",
      "Shake-to-Report Beta-Feedback, Telefon kurz schütteln öffnet einen Bug-Report.",
      "Suchfeld + Filter (Tag, Datum, Distanz) in der Routes-Ansicht.",
    ],
  },
  {
    version: "0.3.0",
    date: "2026-05-25",
    title: "Admin, Sentry, Achievement-Fortschritt",
    bullets: [
      "Admin-Dashboard für die Report-Queue (Mobile).",
      "Sentry-Integration (opt-in via SENTRY_DSN).",
      "Achievement-Fortschritt mit Balken + 'Nearly there'-Sortierung.",
    ],
  },
  {
    version: "0.2.0",
    date: "2026-05-23",
    title: "Group-Runs + Joint Capture",
    bullets: [
      "Group-Lobby mit Invite-Code und Live-Map.",
      "Co-Capture-Credits wenn Crew-Member nahe einer Capture sind.",
      "Touch-Capture (Walk-Mode), Zellen durch Hindurchlaufen claimen.",
    ],
  },
];

export function unseenEntries(lastSeenVersion: string | undefined): ChangelogEntry[] {
  if (!lastSeenVersion) {
    // First launch ever — don't blast the user with the full history;
    // mark them as having seen everything below the newest entry.
    return [];
  }
  return CHANGELOG.filter((entry) => entry.version > lastSeenVersion);
}
