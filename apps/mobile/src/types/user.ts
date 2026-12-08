export type MovementLevel = "walker" | "beginner_jogger" | "casual_runner" | "ambitious_runner" | "competitive";

export type PrivacyDefaults = {
  hideStartEnd: boolean;
  publicRoute: boolean;
  territoryPublicAnonymized: boolean;
};

export type LocalUser = {
  id: string;
  movementLevel: MovementLevel;
  privacyDefaults: PrivacyDefaults;
  onboardingComplete: boolean;
  debugMode: boolean;
  diagnosticsMode?: boolean;
  trackingProfile?: "battery_saver" | "balanced" | "high_accuracy";
  // GDPR Art. 6(1)(a): informed consent for collecting location data on this
  // device. We keep this device-local because the user must consent again on
  // a fresh install (system permission is also required per-device).
  trackingConsentGiven?: boolean;
  // Dev-mode flag: when set, native tracking ignores real GPS and walks a
  // 30 m × 30 m square loop starting from the user's current position. Lets
  // us validate the capture pipeline on a real device without moving.
  fakeGpsEnabled?: boolean;
  // Map tile preference. Applies to LiveTrackMap, TerritoryMap, RoutePreview.
  mapType?: "standard" | "satellite" | "hybrid" | "terrain";
  // Distance / pace unit preference.
  unitSystem?: "metric" | "imperial";
  // UI language. App is German-first; "en" switches stringified labels to English.
  language?: "de" | "en";
  // Do-not-disturb window for push notifications (24h HH:MM). When the
  // current time on the device falls inside [start, end], the notification
  // handler suppresses display (high-priority territory attacks still
  // arrive but are muted).
  quietHoursStart?: string;
  quietHoursEnd?: string;
  // Whether the user has completed the in-app onboarding tour.
  tutorialSeen?: boolean;
  // When false, finished activities stay on the device only — no backend push,
  // no backend analysis, no Friends-feed visibility, no Strava sync. Default
  // is true (cloud sync on) so the core capture / leaderboard loop works out
  // of the box. Users who want the privacy story turn it off in Settings.
  cloudSyncEnabled?: boolean;
  // TTS announcements during a run (start, every full km, pause/resume,
  // finish). Default true; users can mute via Settings.
  voiceCuesEnabled?: boolean;
  // Most recent changelog version the user has seen. When the bundled app
  // version is newer, we show the What's-New modal once.
  lastSeenChangelogVersion?: string;
  // Saved filter presets for the Routes screen. Lets the user re-apply a
  // common filter combo ("Tempo Q1", "All walks") without retyping.
  savedRouteFilters?: SavedRouteFilter[];
};

export type SavedRouteFilter = {
  id: string;
  name: string;
  tag?: string;
  activityType?: string;
  minDistanceM?: number;
  maxDistanceM?: number;
  fromDate?: string;
  toDate?: string;
};
