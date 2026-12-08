/**
 * Lightweight string catalog. We don't pull in an i18n framework — the app
 * vocabulary is small enough that a key-value map with two language slices
 * covers the case and stays trivially refactorable.
 *
 * Usage:
 *   const t = useT();
 *   <Text>{t("settings.title")}</Text>
 *
 * When a key is missing in the active language the English fallback is
 * used; if both are missing, the key itself is returned so the gap is
 * obvious during dev.
 */

import { useUserStore } from "../store/userStore";

type Catalog = Record<string, string>;

const en: Catalog = {
  "common.home": "Home",
  "common.back": "Back",
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.delete": "Delete",
  "common.units.km": "km",
  "common.units.mi": "mi",
  "common.units.m": "m",
  "common.units.ft": "ft",
  "settings.title": "Settings",
  "settings.map.style": "Map style",
  "settings.units.section": "Units",
  "settings.units.metric": "Metric (km)",
  "settings.units.imperial": "Imperial (mi)",
  "settings.language.section": "Language",
  "settings.language.de": "Deutsch",
  "settings.language.en": "English",
  "settings.quietHours.section": "Quiet hours",
  "settings.quietHours.hint": "Push notifications stay muted between these times.",
  "settings.quietHours.start": "Start",
  "settings.quietHours.end": "End",
  "settings.quietHours.off": "Off",
  "friends.title": "Friends",
  "friends.add": "Add by username",
  "friends.send": "Send request",
  "routes.title": "Your routes",
  "home.todaysRun": "Today's run",
  "common.next": "Next →",
  "common.start": "Let's go →",
  "common.skip": "Skip",
  "tutorial.step": "Tutorial · Step",
  "tutorial.loop.chip": "Loop · Run",
  "tutorial.loop.title": "Run a loop,\nclaim the turf.",
  "tutorial.loop.body": "Close a route and the H3 hex cells inside become yours. 12 h of protection, then decay starts and others can overrun.",
  "tutorial.walk.chip": "Walk · Out & Back",
  "tutorial.walk.title": "Walk for the\nstreak.",
  "tutorial.walk.body": "Linear and out-and-back routes log distance, pace and weekly km. No capture, perfect on rest days and bad weather.",
  "tutorial.touch.chip": "Walk-Capture · Touch",
  "tutorial.touch.title": "Touch cells\nby walking.",
  "tutorial.touch.body": "Spend 30 s or 50 m inside a cell in Walk-Capture mode and it's yours. 0.5× score, 6 h protection, loop stays the strongest play.",
  "tutorial.capture.chip": "Capture · Defend",
  "tutorial.capture.title": "Hold what you\nclaim.",
  "tutorial.capture.body": "Cells decay 12 → 96 h. Run over your own cell to refresh protection. Others attacking will see a push, and so will you when you push back.",
  "tutorial.friends.chip": "Friends · Community",
  "tutorial.friends.title": "Friends keep\nyou moving.",
  "tutorial.friends.body": "Add friends, send kudos, share a route. The friends-only leaderboard is the quieter mode if global feels intense.",
  "tutorial.teams.chip": "Teams · Four colours",
  "tutorial.teams.title": "Pick a team\ncolour.",
  "tutorial.teams.body": "Orange, teal, violet or yellow. Your runs count for solo and team simultaneously. Switch costs a 1-week cooldown.",
  "tutorial.groups.chip": "Groups · Crew",
  "tutorial.groups.title": "Run with\nyour crew.",
  "tutorial.groups.body": "Create a group, share the invite code, everyone sees each other live on the map. Co-captures show up in every member's stats.",
};

const de: Catalog = {
  "common.home": "Home",
  "common.back": "Zurück",
  "common.save": "Speichern",
  "common.cancel": "Abbrechen",
  "common.delete": "Löschen",
  "common.units.km": "km",
  "common.units.mi": "mi",
  "common.units.m": "m",
  "common.units.ft": "ft",
  "settings.title": "Einstellungen",
  "settings.map.style": "Karten-Stil",
  "settings.units.section": "Einheiten",
  "settings.units.metric": "Metrisch (km)",
  "settings.units.imperial": "Imperial (mi)",
  "settings.language.section": "Sprache",
  "settings.language.de": "Deutsch",
  "settings.language.en": "Englisch",
  "settings.quietHours.section": "Ruhezeiten",
  "settings.quietHours.hint": "Push-Benachrichtigungen bleiben in diesem Zeitraum stumm.",
  "settings.quietHours.start": "Start",
  "settings.quietHours.end": "Ende",
  "settings.quietHours.off": "Aus",
  "friends.title": "Friends",
  "friends.add": "Per Username hinzufügen",
  "friends.send": "Anfrage senden",
  "routes.title": "Deine Routen",
  "home.todaysRun": "Heutiger Lauf",
  "common.next": "Weiter →",
  "common.start": "Los geht's →",
  "common.skip": "Überspringen",
  "tutorial.step": "Tutorial · Schritt",
  "tutorial.loop.chip": "Loop · Run",
  "tutorial.loop.title": "Lauf eine Schleife,\nerobere Land.",
  "tutorial.loop.body": "Schließe eine Route und alle H3-Hex-Zellen im Innern gehören dir. 12 h geschützt, danach bröckelt es, andere können dich überschreiben.",
  "tutorial.walk.chip": "Walk · Out & Back",
  "tutorial.walk.title": "Open Route,\nStreak weiter.",
  "tutorial.walk.body": "Lineare und Out-&-Back-Routen zählen Distanz, Pace, Wochen-km. Kein Capture, ideal für Ruhetage und schlechtes Wetter.",
  "tutorial.touch.chip": "Walk-Capture · Touch",
  "tutorial.touch.title": "Cells beim\nDurchlaufen claimen.",
  "tutorial.touch.body": "Ab 30 s Aufenthalt oder 50 m durchquerter Strecke gehört die Cell dir. 0.5× Score, 6 h Schutz, Loop bleibt der stärkere Modus.",
  "tutorial.capture.chip": "Capture · Verteidigen",
  "tutorial.capture.title": "Halten,\nwas du erobert hast.",
  "tutorial.capture.body": "Cells decayen 12 → 96 h. Lauf über eigene Cells, um den Schutz aufzufrischen. Angriffe lösen einen Push aus, auf beiden Seiten.",
  "tutorial.friends.chip": "Friends · Community",
  "tutorial.friends.title": "Freunde halten\ndich am Laufen.",
  "tutorial.friends.body": "Freunde adden, Kudos vergeben, Routen teilen. Das Friends-Leaderboard ist die ruhigere Variante neben dem globalen Board.",
  "tutorial.teams.chip": "Teams · Vier Farben",
  "tutorial.teams.title": "Wähle eine\nTeam-Farbe.",
  "tutorial.teams.body": "Orange, Teal, Violet oder Yellow. Deine Läufe zählen gleichzeitig Solo und Team. Wechsel hat 1-Wochen-Cooldown.",
  "tutorial.groups.chip": "Groups · Crew",
  "tutorial.groups.title": "Lauf mit\ndeiner Crew.",
  "tutorial.groups.body": "Gruppe erstellen, Code teilen, alle sehen sich live auf der Karte. Co-Captures landen in den Stats jedes Mitglieds.",
};

const CATALOGS: Record<"de" | "en", Catalog> = { de, en };

export function t(key: string, lang: "de" | "en" = "de"): string {
  return CATALOGS[lang][key] ?? CATALOGS.en[key] ?? key;
}

export function useT() {
  const lang = useUserStore((state) => state.user.language ?? "de");
  return (key: string) => t(key, lang);
}
