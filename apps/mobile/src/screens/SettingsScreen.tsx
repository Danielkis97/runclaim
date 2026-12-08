import { useEffect, useState } from "react";
import * as Location from "expo-location";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Platform, SafeAreaView, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { Card, Row } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import { clearActivities } from "../services/activityStorage";
import { shareBulkExport } from "../services/gpxShare";
import { ImportTrackModal } from "../components/ImportTrackModal";
import { createPrivacyZone } from "../services/privacyZoneApi";
import { backgroundPermissionMessage, getBackgroundPermissionStatus, getCurrentPermissionStatus } from "../services/permissions";
import { TeamColorPicker } from "../components/TeamColorPicker";
import { updateProfile } from "../services/authApi";
import { humanizeAuthError } from "../services/authErrorMessages";
import { TRACKING_PROFILES, type TrackingProfile } from "../services/trackingConfig";
import type { TeamColor } from "../services/teamsApi";
import { useUserStore } from "../store/userStore";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "Settings">;

export function SettingsScreen({ navigation }: Props) {
  const { user, authUser, clearAuth, logout, setDebugMode, setDiagnosticsMode, setTrackingProfile, setFakeGpsEnabled, setMapType, setUnitSystem, setLanguage, setQuietHours, setCloudSyncEnabled, setVoiceCuesEnabled, setAuthUser } = useUserStore();
  const { showToast } = useToast();
  const [permission, setPermission] = useState("unknown");
  const [backgroundPermission, setBackgroundPermission] = useState("unknown");
  const [addingZone, setAddingZone] = useState(false);
  const [clearingActivities, setClearingActivities] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [teamSaving, setTeamSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [savingSpectators, setSavingSpectators] = useState(false);

  // Per-category push mutes. We keep the canonical list in this screen so
  // the order matches the toggle layout below.
  const PUSH_CATEGORIES: Array<{ key: string; label: string; hint: string }> = [
    { key: "achievement", label: "Achievements", hint: "Push bei neuem Badge oder Team-Challenge-Erfolg." },
    { key: "kudos", label: "Kudos", hint: "Push wenn Freunde reagieren." },
    { key: "territory_attack", label: "Territory-Angriff", hint: "Push wenn jemand deine Zellen erobert." },
    { key: "goal_completed", label: "Wochenziel", hint: "Push wenn dein Wochenziel erreicht ist." },
    { key: "streak_reminder", label: "Streak-Reminder", hint: "Push am Abend wenn deine Streak ohne Aktivität reißt." },
    { key: "goal_reminder", label: "Wochenziel-Reminder", hint: "Push am Sonntag wenn dein Wochenziel noch fehlt." },
    { key: "plan_reminder", label: "Workout-Plan-Reminder", hint: "Morgen-Push wenn für heute ein Workout geplant ist." },
    { key: "weekly_recap", label: "Wochen-Recap", hint: "Push jeden Montag mit deinem Wochen-Rückblick (Rang, Zellen, Distanz, Bundesland-Battle)." },
    { key: "season_result", label: "Saison-Ergebnis", hint: "Push am Monatsende mit deinen Saison-Auszeichnungen (Champion, Podium, Top-10)." },
    { key: "monthly_recap", label: "Monats-Recap", hint: "Push am Monatsanfang mit deinem Monats-Rückblick (Rang, Prestige, Trend vs. Vormonat)." },
    { key: "comeback_nudge", label: "Comeback-Erinnerung", hint: "Sanfter Push, wenn du eine Weile nicht gelaufen bist." },
    { key: "default", label: "Friends & Spectator-Anfragen", hint: "Push für Friend-Requests, Spectator und Group-Invites." },
  ];

  const mutedSet = new Set(
    (authUser?.muted_push_categories ?? "").split(",").map((c) => c.trim()).filter(Boolean),
  );

  async function togglePushCategory(key: string) {
    const next = new Set(mutedSet);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    try {
      const updated = await updateProfile({ muted_push_categories: [...next].join(",") });
      setAuthUser(updated);
    } catch {
      showToast("Push-Einstellung konnte nicht gespeichert werden.", "error");
    }
  }

  // Cooldown bookkeeping for the team-colour switch.
  const COOLDOWN_DAYS = 7;
  const lastChange = authUser?.team_color_changed_at ? new Date(authUser.team_color_changed_at).getTime() : null;
  const cooldownEnds = lastChange ? lastChange + COOLDOWN_DAYS * 24 * 3600 * 1000 : null;
  const cooldownActive = !!(authUser?.team_color && cooldownEnds && cooldownEnds > Date.now());
  const daysLeft = cooldownEnds ? Math.max(0, Math.ceil((cooldownEnds - Date.now()) / (24 * 3600 * 1000))) : 0;

  async function pickTeamColor(color: TeamColor) {
    if (teamSaving) return;
    if (color === authUser?.team_color) return;
    setTeamSaving(true);
    try {
      const updated = await updateProfile({ team_color: color });
      setAuthUser(updated);
      showToast("Team-Farbe gesetzt.", "success");
    } catch (err) {
      const message = (err as Error).message ?? "team_color_failed";
      if (message.includes("cooldown") || message.includes("429")) {
        showToast(`Cooldown läuft noch ${daysLeft} Tag(e).`, "error");
      } else {
        showToast("Team-Farbe konnte nicht gespeichert werden.", "error");
      }
    } finally {
      setTeamSaving(false);
    }
  }

  async function toggleAllowSpectators(next: boolean) {
    setSavingSpectators(true);
    try {
      const updated = await updateProfile({ allow_spectators: next });
      setAuthUser(updated);
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSavingSpectators(false);
    }
  }

  useEffect(() => {
    // expo-location isn't available on the web build; querying it there rejects
    // with an unhandled promise and leaves the permission rows stuck on "unknown".
    if (Platform.OS === "web") return;
    getCurrentPermissionStatus().then(setPermission).catch(() => undefined);
    getBackgroundPermissionStatus().then(setBackgroundPermission).catch(() => undefined);
  }, []);

  const activeProfile = user.trackingProfile ?? "balanced";

  async function addPrivacyZoneHere() {
    setAddingZone(true);
    try {
      const current = await Location.getCurrentPositionAsync({});
      await createPrivacyZone({
        center_lat: current.coords.latitude,
        center_lng: current.coords.longitude,
        radius_m: 500,
        type: "home",
        public_claims_allowed: false,
      });
      showToast("Privacy zone added at your current location.", "success");
    } catch {
      showToast("Could not add privacy zone.", "error");
    } finally {
      setAddingZone(false);
    }
  }

  async function clearLocalActivities() {
    setClearingActivities(true);
    try {
      await clearActivities();
      showToast("Local activities cleared.", "success");
    } finally {
      setClearingActivities(false);
    }
  }

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      // On success the auth state is cleared and this screen unmounts, so we
      // intentionally do NOT setState here (avoids a set-state-after-unmount warning).
    } catch {
      // Local clear failed (rare) — re-enable so the user can retry.
      setLoggingOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Chip kind="ghost">Einstellungen</Chip>
        <Text style={styles.title}>Dein <Text style={styles.titleAccent}>Setup</Text>.</Text>

        <Card title="Konto">
          <Row label="Angemeldet als" value={authUser?.username ?? "Unbekannt"} />
          <Row label="E-Mail" value={authUser?.email ?? "-"} />
          <PrimaryButton variant="secondary" onPress={() => navigation.navigate("Profile")}>Profil bearbeiten →</PrimaryButton>
          <PrimaryButton variant="ghost" onPress={() => navigation.navigate("PrivacyPolicy")}>Datenschutzerklärung →</PrimaryButton>
        </Card>

        <Card title="Cloud-Sync">
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Routen in der Cloud speichern</Text>
              <Text style={styles.hint}>
                Aus = Routen bleiben nur auf diesem Gerät. Friends-Feed, Capture und Strava-Sync
                sind dann inaktiv, dafür verlässt nichts dein Telefon.
              </Text>
            </View>
            <Switch
              value={user.cloudSyncEnabled ?? true}
              onValueChange={setCloudSyncEnabled}
              trackColor={{ false: PACE.borderHi, true: PACE.orange }}
            />
          </View>
        </Card>

        <Card title="Push-Kategorien">
          <Text style={styles.hint}>Aus = du bekommst Pushes dieser Art nicht mehr. Quiet Hours stummschalten alle Kategorien zusätzlich.</Text>
          {PUSH_CATEGORIES.map((cat) => (
            <View key={cat.key} style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleLabel}>{cat.label}</Text>
                <Text style={styles.hint}>{cat.hint}</Text>
              </View>
              <Switch
                value={!mutedSet.has(cat.key)}
                onValueChange={() => togglePushCategory(cat.key)}
                trackColor={{ false: PACE.borderHi, true: PACE.orange }}
              />
            </View>
          ))}
        </Card>

        <Card title="Voice-Ansagen">
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Sprach-Cues während Run</Text>
              <Text style={styles.hint}>
                Ansage bei jedem ganzen Kilometer, bei Pause / Resume, am Start und Ende.
              </Text>
            </View>
            <Switch
              value={user.voiceCuesEnabled ?? true}
              onValueChange={setVoiceCuesEnabled}
              trackColor={{ false: PACE.borderHi, true: PACE.orange }}
            />
          </View>
        </Card>

        <Card title="Spectator-Mode">
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Akzeptierte Spectator dürfen mitlaufen</Text>
              <Text style={styles.hint}>
                Aus = niemand kann deine Live-Position sehen (auch Gruppen-Mitglieder nicht). Standard: aus, du musst es aktiv einschalten.
              </Text>
            </View>
            <Switch
              value={authUser?.allow_spectators ?? false}
              disabled={savingSpectators}
              onValueChange={toggleAllowSpectators}
              trackColor={{ false: PACE.borderHi, true: PACE.orange }}
            />
          </View>
        </Card>

        <Card title="Team-Farbe">
          <Text style={styles.hint}>
            Wähle eine von vier Farben. Deine Runs zählen für Solo, Team und Bundesland gleichzeitig —
            keine Pay-to-Win-Boni für eine bestimmte Farbe. Wechsel ist auf 1x pro Woche begrenzt.
          </Text>
          <TeamColorPicker
            value={(authUser?.team_color ?? null) as TeamColor | null}
            onChange={pickTeamColor}
            disabled={cooldownActive || teamSaving}
          />
          {cooldownActive && (
            <Text style={styles.hint}>
              Cooldown, nächster Wechsel in {daysLeft} Tag{daysLeft === 1 ? "" : "en"}.
            </Text>
          )}
        </Card>

        <Card title="Strava">
          <Text style={styles.hint}>Verbinde deinen Strava-Account, um abgeschlossene Runs automatisch zu syncen.</Text>
          <PrimaryButton variant="secondary" onPress={() => navigation.navigate("StravaConnect")}>
            Strava verbinden →
          </PrimaryButton>
        </Card>

        <Card title="Tracking">
          <Row label="Qualitätsprofil" value={TRACKING_PROFILES[activeProfile].label} />
          <View style={styles.profileButtons}>
            {(["battery_saver", "balanced", "high_accuracy"] as TrackingProfile[]).map((profile) => (
              <PrimaryButton key={profile} variant={activeProfile === profile ? "primary" : "secondary"} onPress={() => setTrackingProfile(profile)}>
                {TRACKING_PROFILES[profile].label}
              </PrimaryButton>
            ))}
          </View>
          <Row label="Bewegungslevel" value={user.movementLevel.replace("_", " ")} />
          <Row label="Standort-Berechtigung" value={permission} />
          <Row label="Hintergrund-Standort" value={backgroundPermission} />
          <Text style={styles.hint}>{backgroundPermissionMessage(backgroundPermission as never)}</Text>
        </Card>

        <Card title="Karte">
          <Row label="Stil" value={(user.mapType ?? "standard").replace(/^./, (c) => c.toUpperCase())} />
          <View style={styles.profileButtons}>
            {(["standard", "satellite", "hybrid", "terrain"] as const).map((mt) => (
              <PrimaryButton
                key={mt}
                variant={(user.mapType ?? "standard") === mt ? "primary" : "secondary"}
                onPress={() => setMapType(mt)}
              >
                {mt.charAt(0).toUpperCase() + mt.slice(1)}
              </PrimaryButton>
            ))}
          </View>
        </Card>

        <Card title="Einheiten">
          <View style={styles.profileButtons}>
            <PrimaryButton
              variant={(user.unitSystem ?? "metric") === "metric" ? "primary" : "secondary"}
              onPress={() => setUnitSystem("metric")}
            >
              Metrisch (km)
            </PrimaryButton>
            <PrimaryButton
              variant={user.unitSystem === "imperial" ? "primary" : "secondary"}
              onPress={() => setUnitSystem("imperial")}
            >
              Imperial (mi)
            </PrimaryButton>
          </View>
        </Card>

        <Card title="Sprache · Language">
          <View style={styles.profileButtons}>
            <PrimaryButton
              variant={(user.language ?? "de") === "de" ? "primary" : "secondary"}
              onPress={() => setLanguage("de")}
            >
              Deutsch
            </PrimaryButton>
            <PrimaryButton
              variant={user.language === "en" ? "primary" : "secondary"}
              onPress={() => setLanguage("en")}
            >
              English
            </PrimaryButton>
          </View>
        </Card>

        <Card title="Ruhezeiten · Quiet Hours">
          <Text style={styles.hint}>Push-Benachrichtigungen bleiben in diesem Zeitraum stumm. Format HH:MM (24h).</Text>
          <Row label="Start" value={user.quietHoursStart || "—"} />
          <Row label="Ende" value={user.quietHoursEnd || "—"} />
          <View style={styles.profileButtons}>
            <PrimaryButton
              variant={user.quietHoursStart ? "secondary" : "primary"}
              onPress={() => setQuietHours(undefined, undefined)}
            >Aus</PrimaryButton>
            <PrimaryButton
              variant={user.quietHoursStart === "22:00" ? "primary" : "secondary"}
              onPress={() => setQuietHours("22:00", "07:00")}
            >22:00 → 07:00</PrimaryButton>
            <PrimaryButton
              variant={user.quietHoursStart === "23:00" ? "primary" : "secondary"}
              onPress={() => setQuietHours("23:00", "08:00")}
            >23:00 → 08:00</PrimaryButton>
          </View>
        </Card>

        <Card title="Privatsphäre">
          <Row label="Start/Ende verbergen" value={user.privacyDefaults.hideStartEnd ? "An" : "Aus"} />
          <Row label="Öffentliche Route" value={user.privacyDefaults.publicRoute ? "An" : "Aus"} />
          <PrimaryButton variant="secondary" onPress={() => navigation.navigate("PrivacyZones")}>
            Privacy-Zonen verwalten →
          </PrimaryButton>
        </Card>

        <Card title="Entwickler">
          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>Developer debug</Text>
            <Switch value={user.debugMode} onValueChange={setDebugMode} trackColor={{ false: PACE.surface2, true: PACE.orange }} thumbColor={PACE.text} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>Beta diagnostics</Text>
            <Switch value={Boolean(user.diagnosticsMode)} onValueChange={setDiagnosticsMode} trackColor={{ false: PACE.surface2, true: PACE.orange }} thumbColor={PACE.text} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>Fake GPS loop (30 m Quadrat)</Text>
            <Switch value={Boolean(user.fakeGpsEnabled)} onValueChange={setFakeGpsEnabled} trackColor={{ false: PACE.surface2, true: PACE.orange }} thumbColor={PACE.text} />
          </View>
          <Text style={styles.hint}>Beim Start liest die App einmal die echte Position und läuft dann ein 30 m × 30 m Quadrat ab, perfekt zum Testen der Hex-Capture ohne wirklich zu laufen.</Text>
          {user.diagnosticsMode && (
            <PrimaryButton variant="secondary" onPress={() => navigation.navigate("Diagnostics")}>Open diagnostics →</PrimaryButton>
          )}
        </Card>

        <Card title="Backup &amp; Export">
          <Text style={styles.hint}>
            Lade alle deine Activities als ZIP herunter. GPX f&uuml;r breite Kompatibilit&auml;t (Strava, Komoot), TCX f&uuml;r Garmin Connect mit Workout-Daten.
          </Text>
          <PrimaryButton variant="secondary" onPress={() => shareBulkExport("gpx").catch(() => showToast("Export fehlgeschlagen.", "error"))}>
            Alle Activities (GPX-ZIP)
          </PrimaryButton>
          <PrimaryButton variant="ghost" onPress={() => shareBulkExport("tcx").catch(() => showToast("Export fehlgeschlagen.", "error"))}>
            Alle Activities (TCX-ZIP)
          </PrimaryButton>
          <PrimaryButton variant="secondary" onPress={() => setImportOpen(true)}>
            GPX / TCX importieren →
          </PrimaryButton>
        </Card>

        {authUser?.is_admin && (
          <Card title="Admin">
            <Text style={styles.hint}>Du hast Admin-Rechte. Reports prüfen, User bannen.</Text>
            <PrimaryButton variant="secondary" onPress={() => navigation.navigate("AdminReports")}>
              Report queue →
            </PrimaryButton>
          </Card>
        )}

        <Card title="Gefahrenzone">
          <Text style={styles.hint}>Lokale Aktivitäten löschen entfernt die auf diesem Gerät gespeicherten Aufzeichnungen. Server-Daten bleiben unberührt.</Text>
          <PrimaryButton disabled={clearingActivities} variant="secondary" onPress={clearLocalActivities}>
            {clearingActivities ? "Lösche →" : "Lokale Aktivitäten löschen"}
          </PrimaryButton>
          <PrimaryButton variant="danger" onPress={handleLogout} disabled={loggingOut}>
            {loggingOut ? "Abmelden →" : "Abmelden"}
          </PrimaryButton>
        </Card>
      </ScrollView>
      <ImportTrackModal
        visible={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(activityId) => {
          setImportOpen(false);
          showToast("Import erfolgreich.", "success");
          navigation.navigate("RouteDetail", { activityId });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 20, gap: 14 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -1.2,
    marginTop: 4,
    marginBottom: 4,
  },
  titleAccent: { color: PACE.orange },
  profileButtons: { gap: 8 },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  toggleLabel: { color: PACE.text, fontFamily: FONTS.display, fontSize: 15 },
  hint: { color: PACE.textFaint, fontFamily: FONTS.mono, fontSize: 11, lineHeight: 16, letterSpacing: 0.4 },
});
