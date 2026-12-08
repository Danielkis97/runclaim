import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AuthUser } from "../types/auth";
import type { LocalUser, MovementLevel, PrivacyDefaults, SavedRouteFilter } from "../types/user";
import { logout as apiLogout, updateProfile } from "../services/authApi";
import { clearToken, saveToken } from "../services/tokenStorage";
import type { TrackingProfile } from "../services/trackingConfig";

const defaultPrivacy: PrivacyDefaults = {
  hideStartEnd: true,
  publicRoute: false,
  territoryPublicAnonymized: true,
};

type UserState = {
  user: LocalUser;
  authUser: AuthUser | null;
  accessToken: string | null;
  setAuth: (accessToken: string, authUser: AuthUser) => void;
  setAuthUser: (authUser: AuthUser) => void;
  clearAuth: () => void;
  logout: () => Promise<void>;
  completeOnboarding: (movementLevel: MovementLevel, privacyDefaults: PrivacyDefaults, teamColor?: "orange" | "teal" | "violet" | "yellow") => Promise<void>;
  setMovementLevel: (movementLevel: MovementLevel) => Promise<void>;
  setPrivacyDefaults: (privacyDefaults: PrivacyDefaults) => Promise<void>;
  setDebugMode: (enabled: boolean) => void;
  setDiagnosticsMode: (enabled: boolean) => void;
  setTrackingProfile: (profile: TrackingProfile) => Promise<void>;
  setTrackingConsent: (given: boolean) => void;
  setFakeGpsEnabled: (enabled: boolean) => void;
  setMapType: (mapType: "standard" | "satellite" | "hybrid" | "terrain") => void;
  setUnitSystem: (units: "metric" | "imperial") => void;
  setLanguage: (lang: "de" | "en") => void;
  setQuietHours: (start: string | undefined, end: string | undefined) => void;
  setTutorialSeen: (seen: boolean) => void;
  setCloudSyncEnabled: (enabled: boolean) => void;
  setVoiceCuesEnabled: (enabled: boolean) => void;
  setLastSeenChangelogVersion: (version: string) => void;
  addSavedRouteFilter: (filter: SavedRouteFilter) => void;
  removeSavedRouteFilter: (id: string) => void;
};

function mergeAuthIntoLocal(local: LocalUser, authUser: AuthUser): LocalUser {
  return {
    ...local,
    onboardingComplete: authUser.onboarding_complete ?? local.onboardingComplete,
    movementLevel: (authUser.movement_level as MovementLevel | undefined) ?? local.movementLevel,
    privacyDefaults: authUser.privacy_defaults ?? local.privacyDefaults,
    trackingProfile: (authUser.tracking_profile as TrackingProfile | undefined) ?? local.trackingProfile,
  };
}

export const useUserStore = create<UserState>()(
  persist(
    (set, get) => ({
      user: {
        id: "local_user",
        movementLevel: "casual_runner",
        privacyDefaults: defaultPrivacy,
        onboardingComplete: false,
        debugMode: false,
        diagnosticsMode: false,
        trackingProfile: "balanced",
        trackingConsentGiven: false,
        fakeGpsEnabled: false,
        mapType: "standard",
        unitSystem: "metric",
        language: "de",
        quietHoursStart: undefined,
        quietHoursEnd: undefined,
        tutorialSeen: false,
      },
      authUser: null,
      accessToken: null,
      setAuth: (accessToken, authUser) => {
        saveToken(accessToken);
        // Backend is the source of truth — pull the persisted settings into
        // the local user as soon as we sign in, so a device that already
        // configured the account on another phone doesn't redo onboarding or
        // overwrite the user's saved privacy/tracking preferences.
        set((state) => ({
          accessToken,
          authUser,
          user: mergeAuthIntoLocal(state.user, authUser),
        }));
      },
      setAuthUser: (authUser) =>
        set((state) => ({
          authUser,
          user: mergeAuthIntoLocal(state.user, authUser),
        })),
      clearAuth: () => {
        clearToken();
        set({ accessToken: null, authUser: null });
      },
      logout: async () => {
        // Revoke server-side FIRST (still holds the stored token), then clear
        // locally. clearAuth stays the pure local-only path (used after
        // account deletion, where the account no longer exists to revoke).
        await apiLogout();
        await clearToken();
        set({ accessToken: null, authUser: null });
      },
      completeOnboarding: async (movementLevel, privacyDefaults, teamColor) => {
        // Flip local state first so the UI reacts immediately even if we're
        // offline; the backend sync runs in the same tick but is best-effort.
        set((state) => ({ user: { ...state.user, movementLevel, privacyDefaults, onboardingComplete: true } }));
        if (!get().accessToken) return;
        try {
          const updated = await updateProfile({
            onboarding_complete: true,
            movement_level: movementLevel,
            privacy_defaults: privacyDefaults,
            ...(teamColor ? { team_color: teamColor } : {}),
          });
          set((state) => ({ authUser: state.authUser ? { ...state.authUser, ...updated } : updated }));
        } catch {
          // No connection / 4xx — keep the local flag, sync will be retried
          // next time the user changes the profile or signs back in.
        }
      },
      setMovementLevel: async (movementLevel) => {
        set((state) => ({ user: { ...state.user, movementLevel } }));
        if (!get().accessToken) return;
        try {
          const updated = await updateProfile({ movement_level: movementLevel });
          set((state) => ({ authUser: state.authUser ? { ...state.authUser, ...updated } : updated }));
        } catch { /* offline, local flip stands, will resync next time */ }
      },
      setPrivacyDefaults: async (privacyDefaults) => {
        set((state) => ({ user: { ...state.user, privacyDefaults } }));
        if (!get().accessToken) return;
        try {
          const updated = await updateProfile({ privacy_defaults: privacyDefaults });
          set((state) => ({ authUser: state.authUser ? { ...state.authUser, ...updated } : updated }));
        } catch { /* offline, local flip stands */ }
      },
      setDebugMode: (debugMode) => set((state) => ({ user: { ...state.user, debugMode } })),
      setDiagnosticsMode: (diagnosticsMode) => set((state) => ({ user: { ...state.user, diagnosticsMode } })),
      setTrackingConsent: (given) => set((state) => ({ user: { ...state.user, trackingConsentGiven: given } })),
      setFakeGpsEnabled: (enabled) => set((state) => ({ user: { ...state.user, fakeGpsEnabled: enabled } })),
      setMapType: (mapType) => set((state) => ({ user: { ...state.user, mapType } })),
      setUnitSystem: (unitSystem) => set((state) => ({ user: { ...state.user, unitSystem } })),
      setLanguage: (language) => set((state) => ({ user: { ...state.user, language } })),
      setQuietHours: (quietHoursStart, quietHoursEnd) => set((state) => ({ user: { ...state.user, quietHoursStart, quietHoursEnd } })),
      setTutorialSeen: (tutorialSeen) => set((state) => ({ user: { ...state.user, tutorialSeen } })),
      setCloudSyncEnabled: (cloudSyncEnabled) => set((state) => ({ user: { ...state.user, cloudSyncEnabled } })),
      setVoiceCuesEnabled: (voiceCuesEnabled) => set((state) => ({ user: { ...state.user, voiceCuesEnabled } })),
      setLastSeenChangelogVersion: (lastSeenChangelogVersion) =>
        set((state) => ({ user: { ...state.user, lastSeenChangelogVersion } })),
      addSavedRouteFilter: (filter) =>
        set((state) => ({
          user: {
            ...state.user,
            savedRouteFilters: [
              ...(state.user.savedRouteFilters ?? []).filter((f) => f.id !== filter.id),
              filter,
            ],
          },
        })),
      removeSavedRouteFilter: (id) =>
        set((state) => ({
          user: {
            ...state.user,
            savedRouteFilters: (state.user.savedRouteFilters ?? []).filter((f) => f.id !== id),
          },
        })),
      setTrackingProfile: async (trackingProfile) => {
        set((state) => ({ user: { ...state.user, trackingProfile } }));
        if (!get().accessToken) return;
        try {
          const updated = await updateProfile({ tracking_profile: trackingProfile });
          set((state) => ({ authUser: state.authUser ? { ...state.authUser, ...updated } : updated }));
        } catch { /* offline, local flip stands */ }
      },
    }),
    {
      name: "runclaim.user",
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
