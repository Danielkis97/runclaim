import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useEffect, useMemo, useState } from "react";
import { Alert, Image, Pressable, SafeAreaView, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { BundeslandPicker } from "../components/BundeslandPicker";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { Field } from "../components/paceline/Field";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import { bundeslandName } from "../constants/bundeslaender";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { changePassword, requestAccountDeletion, updateProfile } from "../services/authApi";
import { humanizeAuthError } from "../services/authErrorMessages";
import { pickAvatar } from "../services/avatarPicker";
import { downloadMyData } from "../services/dataExport";
import { getAchievements } from "../services/fitnessApi";
import { connectHealth, getHealthStatus, importPastActivitiesFromHealth, type HealthStatus } from "../services/healthSync";
import { changeHomeRegion } from "../services/regionsApi";
import type { Achievement } from "../types/fitness";
import { useUserStore } from "../store/userStore";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "EditProfile">;

export function EditProfileScreen({ navigation }: Props) {
  const authUser = useUserStore((state) => state.authUser);
  const setAuthUser = useUserStore((state) => state.setAuthUser);
  const clearAuth = useUserStore((state) => state.clearAuth);
  const { showToast } = useToast();

  const initialDisplayName = authUser?.display_name ?? "";
  const initialEmail = authUser?.email ?? "";
  const initialUsername = authUser?.username ?? "";

  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [email, setEmail] = useState(initialEmail);
  const [username, setUsername] = useState(initialUsername);
  const [bio, setBio] = useState(authUser?.bio ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingBio, setSavingBio] = useState(false);

  async function saveBio() {
    if (savingBio) return;
    setSavingBio(true);
    try {
      const updated = await updateProfile({ bio: bio.trim() });
      setAuthUser(updated);
      showToast("Bio gespeichert.", "success");
    } catch (err) {
      showToast(humanizeAuthError((err as Error).message), "error");
    } finally {
      setSavingBio(false);
    }
  }

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [deleting, setDeleting] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [savingAnon, setSavingAnon] = useState(false);
  const [savingStats, setSavingStats] = useState(false);
  const [savingRetention, setSavingRetention] = useState(false);
  const anonymous = authUser?.anonymous_leaderboard ?? false;
  const showPublicStats = authUser?.show_public_stats ?? false;
  const retention = authUser?.gps_retention_days ?? null;

  // Fitness profile inputs — kept as strings so we can validate before commit.
  const [weightKg, setWeightKg] = useState(authUser?.weight_kg ? String(authUser.weight_kg) : "");
  const [heightCm, setHeightCm] = useState(authUser?.height_cm ? String(authUser.height_cm) : "");
  const [birthYear, setBirthYear] = useState(authUser?.birth_year ? String(authUser.birth_year) : "");
  const [weeklyDistanceKm, setWeeklyDistanceKm] = useState(
    authUser?.weekly_distance_goal_m ? String(Math.round(authUser.weekly_distance_goal_m / 1000)) : "",
  );
  const [weeklyRuns, setWeeklyRuns] = useState(
    authUser?.weekly_run_count_goal ? String(authUser.weekly_run_count_goal) : "",
  );
  const [savingFitness, setSavingFitness] = useState(false);

  // Heimat-Bundesland section
  const [showRegionPicker, setShowRegionPicker] = useState(false);
  const [savingRegion, setSavingRegion] = useState(false);

  async function handleRegionSelect(code: string) {
    if (savingRegion) return;
    setSavingRegion(true);
    try {
      await changeHomeRegion(code);
      const updated = await updateProfile({});
      setAuthUser(updated);
      setShowRegionPicker(false);
      showToast(`Heimat-Bundesland: ${bundeslandName(code)}`, "success");
    } catch (err) {
      const msg = (err as Error).message;
      if (msg === "region_change_cooldown") {
        showToast("Wechsel erst nach Ablauf der 14-Tage-Sperre möglich.", "error");
      } else {
        showToast(humanizeAuthError(msg), "error");
      }
    } finally {
      setSavingRegion(false);
    }
  }

  const [achievements, setAchievements] = useState<Achievement[]>([]);
  useEffect(() => {
    getAchievements().then(setAchievements).catch(() => setAchievements([]));
  }, []);

  const [healthStatus, setHealthStatus] = useState<HealthStatus>("unavailable");
  const [healthBusy, setHealthBusy] = useState(false);
  useEffect(() => {
    getHealthStatus().then(setHealthStatus).catch(() => setHealthStatus("unavailable"));
  }, []);

  async function connectHealthBtn() {
    setHealthBusy(true);
    try {
      const next = await connectHealth();
      setHealthStatus(next);
      if (next === "connected") showToast("Health verbunden.", "success");
      else if (next === "unavailable") showToast("Health benötigt einen EAS Dev Build.", "info");
    } finally {
      setHealthBusy(false);
    }
  }

  async function importFromHealth() {
    setHealthBusy(true);
    try {
      const result = await importPastActivitiesFromHealth();
      setHealthStatus(result.status);
      showToast(
        result.status === "unavailable"
          ? "Health benötigt einen EAS Dev Build."
          : `${result.imported} Aktivitäten importiert.`,
        "info",
      );
    } finally {
      setHealthBusy(false);
    }
  }

  const avatarUrl = authUser?.avatar_url ?? null;
  const initials = (authUser?.display_name ?? authUser?.username ?? "?").slice(0, 2).toUpperCase();

  async function chooseAvatar() {
    setSavingAvatar(true);
    try {
      const dataUri = await pickAvatar();
      if (!dataUri) return;
      const updated = await updateProfile({ avatar_url: dataUri });
      setAuthUser(updated);
      showToast("Avatar updated.", "success");
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSavingAvatar(false);
    }
  }

  async function exportData() {
    setExportBusy(true);
    try {
      const { size } = await downloadMyData();
      const kb = (size / 1024).toFixed(1);
      showToast(`Daten exportiert (${kb} KB).`, "success");
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setExportBusy(false);
    }
  }

  async function setRetention(days: number | null) {
    setSavingRetention(true);
    try {
      const updated = await updateProfile({ gps_retention_days: days });
      setAuthUser(updated);
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSavingRetention(false);
    }
  }

  async function toggleAnonymous(next: boolean) {
    setSavingAnon(true);
    try {
      const updated = await updateProfile({ anonymous_leaderboard: next });
      setAuthUser(updated);
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSavingAnon(false);
    }
  }

  async function toggleShowPublicStats(next: boolean) {
    setSavingStats(true);
    try {
      const updated = await updateProfile({ show_public_stats: next });
      setAuthUser(updated);
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSavingStats(false);
    }
  }

  async function saveFitness() {
    setSavingFitness(true);
    try {
      const update: Parameters<typeof updateProfile>[0] = {};
      if (weightKg) update.weight_kg = parseFloat(weightKg.replace(",", "."));
      if (heightCm) update.height_cm = parseInt(heightCm, 10);
      if (birthYear) update.birth_year = parseInt(birthYear, 10);
      if (weeklyDistanceKm) update.weekly_distance_goal_m = parseFloat(weeklyDistanceKm.replace(",", ".")) * 1000;
      if (weeklyRuns) update.weekly_run_count_goal = parseInt(weeklyRuns, 10);
      const updated = await updateProfile(update);
      setAuthUser(updated);
      showToast("Fitness-Profil aktualisiert.", "success");
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSavingFitness(false);
    }
  }

  async function removeAvatar() {
    setSavingAvatar(true);
    try {
      const updated = await updateProfile({ avatar_url: "" });
      setAuthUser(updated);
      showToast("Avatar removed.", "info");
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSavingAvatar(false);
    }
  }

  const profileChanged = useMemo(
    () => displayName.trim() !== initialDisplayName || email.trim() !== initialEmail || username.trim() !== initialUsername,
    [displayName, email, username, initialDisplayName, initialEmail, initialUsername],
  );

  async function saveProfile() {
    if (!profileChanged) {
      showToast("No changes to save.", "info");
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await updateProfile({
        display_name: displayName.trim() || undefined,
        email: email.trim() || undefined,
        username: username.trim() || undefined,
      });
      setAuthUser(updated);
      showToast("Profile updated.", "success");
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitPassword() {
    if (newPassword.length < 8) {
      showToast("New password must be at least 8 characters.", "error");
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword({ old_password: oldPassword, new_password: newPassword });
      setOldPassword("");
      setNewPassword("");
      showToast("Password updated.", "success");
    } catch (error) {
      showToast(humanizeAuthError((error as Error).message), "error");
    } finally {
      setSavingPassword(false);
    }
  }

  function confirmDelete() {
    Alert.alert(
      "Konto löschen?",
      "Wir schicken dir eine Mail mit einem Bestätigungslink. Erst nach Klick auf den Link wird das Konto gelöscht, so kann niemand mit Zugriff aufs entsperrte Handy dein Konto allein wegklicken.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Mail anfordern",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              await requestAccountDeletion();
              showToast("Wenn die Adresse stimmt, ist die Bestätigungsmail unterwegs.", "info");
              navigation.navigate("DeleteAccount", {});
            } catch (error) {
              showToast(humanizeAuthError((error as Error).message), "error");
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.editHeaderRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.editBackBtn}>
            <Text style={styles.editBackLabel}>← Back</Text>
          </Pressable>
          <Chip kind="ghost">Profil bearbeiten</Chip>
        </View>
        <Text style={styles.title}>Edit <Text style={styles.titleAccent}>profile</Text>.</Text>

        <Card title="Avatar">
          <View style={styles.avatarRow}>
            <Pressable onPress={chooseAvatar} disabled={savingAvatar} style={styles.avatarPressable}>
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitials}>{initials}</Text>
                </View>
              )}
            </Pressable>
            <View style={styles.avatarActions}>
              <PrimaryButton disabled={savingAvatar} variant="secondary" onPress={chooseAvatar}>
                {savingAvatar ? "Working →" : avatarUrl ? "Change →" : "Choose →"}
              </PrimaryButton>
              {avatarUrl && (
                <PrimaryButton disabled={savingAvatar} variant="ghost" onPress={removeAvatar}>
                  Remove
                </PrimaryButton>
              )}
            </View>
          </View>
        </Card>

        <Card title="Fitness-Profil">
          <Text style={styles.helpText}>
            Optional, wir nutzen Gewicht für Kalorienschätzung, Geburtsjahr für altersgerechte Herzfrequenz-Zonen.
          </Text>
          <View style={styles.fitnessRow}>
            <View style={{ flex: 1 }}>
              <Field
                editable={!savingFitness}
                keyboardType="decimal-pad"
                label="Gewicht (kg)"
                onChangeText={setWeightKg}
                placeholder="75"
                value={weightKg}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                editable={!savingFitness}
                keyboardType="number-pad"
                label="Größe (cm)"
                onChangeText={setHeightCm}
                placeholder="180"
                value={heightCm}
              />
            </View>
          </View>
          <Field
            editable={!savingFitness}
            keyboardType="number-pad"
            label="Geburtsjahr"
            onChangeText={setBirthYear}
            placeholder="1990"
            value={birthYear}
          />
          <Text style={styles.helpText}>Wochenziele (auf Home angezeigt):</Text>
          <View style={styles.fitnessRow}>
            <View style={{ flex: 1 }}>
              <Field
                editable={!savingFitness}
                keyboardType="decimal-pad"
                label="km / Woche"
                onChangeText={setWeeklyDistanceKm}
                placeholder="20"
                value={weeklyDistanceKm}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                editable={!savingFitness}
                keyboardType="number-pad"
                label="Läufe / Woche"
                onChangeText={setWeeklyRuns}
                placeholder="3"
                value={weeklyRuns}
              />
            </View>
          </View>
          <PrimaryButton disabled={savingFitness} onPress={saveFitness}>
            {savingFitness ? "Speichere →" : "Fitness-Profil speichern →"}
          </PrimaryButton>
        </Card>

        <Card title="Heimat-Bundesland">
          <Text style={styles.helpText}>
            Dein Bundesland für die wöchentliche Bundesland-Battle. Deine Captures zählen für die
            Per-Capita-Wertung. Wechsel ist nur alle 14 Tage möglich.
          </Text>
          {authUser?.region_code ? (
            <Text style={styles.regionCurrent}>
              Aktuell: <Text style={styles.regionCurrentAccent}>{bundeslandName(authUser.region_code)}</Text>
            </Text>
          ) : (
            <Text style={styles.helpText}>Noch kein Heimat-Bundesland gewählt.</Text>
          )}
          {showRegionPicker ? (
            <>
              <BundeslandPicker
                selected={authUser?.region_code ?? null}
                onSelect={handleRegionSelect}
                disabled={savingRegion}
              />
              <PrimaryButton variant="ghost" disabled={savingRegion} onPress={() => setShowRegionPicker(false)}>
                Abbrechen
              </PrimaryButton>
            </>
          ) : (
            <PrimaryButton variant="secondary" disabled={savingRegion} onPress={() => setShowRegionPicker(true)}>
              {authUser?.region_code ? "Heimat-Bundesland ändern →" : "Heimat-Bundesland wählen →"}
            </PrimaryButton>
          )}
        </Card>

        <Card title="Konto">
          <Field editable={!savingProfile} label="Display name" onChangeText={setDisplayName} placeholder="Display name" value={displayName} />
          <Field autoCapitalize="none" editable={!savingProfile} keyboardType="email-address" label="Email" onChangeText={setEmail} placeholder="you@example.com" value={email} />
          <Field autoCapitalize="none" editable={!savingProfile} hint="3-40 characters. Visible on leaderboards." label="Username" onChangeText={setUsername} placeholder="runner42" value={username} />
          <PrimaryButton disabled={savingProfile || !profileChanged} onPress={saveProfile}>
            {savingProfile ? "Saving →" : "Save profile →"}
          </PrimaryButton>
        </Card>

        <Card title="Bio">
          <Field
            editable={!savingBio}
            hint="Kurzer Text auf deinem öffentlichen Profil. Max 280 Zeichen."
            label="Über mich"
            onChangeText={setBio}
            placeholder="Lauf-Buddy in Berlin · Sub-4-Marathon im Visier"
            value={bio}
          />
          <PrimaryButton
            variant="secondary"
            disabled={savingBio || bio === (authUser?.bio ?? "")}
            onPress={saveBio}
          >
            {savingBio ? "Speichere →" : "Bio speichern →"}
          </PrimaryButton>
        </Card>

        <Card title="Password">
          <Field editable={!savingPassword} label="Current password" onChangeText={setOldPassword} placeholder="••••••••" secureTextEntry value={oldPassword} />
          <Field editable={!savingPassword} hint="Mindestens 8 Zeichen." label="Neues Passwort" onChangeText={setNewPassword} placeholder="••••••••" secureTextEntry value={newPassword} />
          <PrimaryButton disabled={savingPassword || oldPassword.length === 0 || newPassword.length === 0} onPress={submitPassword}>
            {savingPassword ? "Updating →" : "Update password →"}
          </PrimaryButton>
        </Card>

        <Card title="Health-Integration">
          <Text style={styles.helpText}>
            {healthStatus === "connected"
              ? "Verbunden mit Apple Health / Google Health Connect. Neue Runs werden automatisch dorthin synchronisiert."
              : healthStatus === "unavailable"
                ? "Benötigt einen EAS Dev Build (Expo Go zeigt keine Health-Module). Setup: docs/health-integration.md"
                : "Verbinde Apple Health (iOS) oder Google Health Connect (Android) damit RunClaim deine Aktivitäten in das System-Health-Konto schreibt und HR/Past-Activities lesen kann."}
          </Text>
          {healthStatus !== "connected" && (
            <PrimaryButton disabled={healthBusy} variant="secondary" onPress={connectHealthBtn}>
              {healthBusy ? "Verbinde →" : "Verbinden →"}
            </PrimaryButton>
          )}
          {healthStatus === "connected" && (
            <PrimaryButton disabled={healthBusy} variant="secondary" onPress={importFromHealth}>
              {healthBusy ? "Importiere →" : "Vergangene Runs importieren →"}
            </PrimaryButton>
          )}
        </Card>

        {achievements.length > 0 && (
          <Card title="Achievements">
            <Text style={styles.helpText}>
              {achievements.filter((a) => a.unlocked).length} / {achievements.length} freigeschaltet
            </Text>
            <View style={styles.badgesGrid}>
              {achievements.map((a) => (
                <View
                  key={a.key}
                  style={[
                    styles.badge,
                    a.unlocked ? tierStyles[a.tier] : styles.badgeLocked,
                  ]}
                >
                  <Text style={[styles.badgeTitle, !a.unlocked && styles.badgeTitleLocked]}>
                    {a.title}
                  </Text>
                  <Text style={[styles.badgeDesc, !a.unlocked && styles.badgeDescLocked]}>
                    {a.description}
                  </Text>
                </View>
              ))}
            </View>
          </Card>
        )}

        <Card title="Datenschutz">
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Anonym im Leaderboard</Text>
              <Text style={styles.toggleHint}>Andere sehen statt deinem Username eine zufällige Kennung.</Text>
            </View>
            <Switch
              value={anonymous}
              disabled={savingAnon}
              onValueChange={toggleAnonymous}
              trackColor={{ false: PACE.surface2, true: PACE.orange }}
              thumbColor={PACE.text}
            />
          </View>
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Statistiken öffentlich zeigen</Text>
              <Text style={styles.toggleHint}>Fremde sehen deine Lifetime-Statistiken im Profil. Freunde sehen sie immer.</Text>
            </View>
            <Switch
              value={showPublicStats}
              disabled={savingStats}
              onValueChange={toggleShowPublicStats}
              trackColor={{ false: PACE.surface2, true: PACE.orange }}
              thumbColor={PACE.text}
            />
          </View>
          <Text style={styles.privacyBody}>GPS-Daten automatisch löschen nach:</Text>
          <View style={styles.retentionRow}>
            {([30, 90, 365, null] as Array<number | null>).map((opt) => {
              const active = retention === opt;
              return (
                <PrimaryButton
                  key={opt ?? "forever"}
                  variant={active ? "primary" : "secondary"}
                  disabled={savingRetention}
                  onPress={() => setRetention(opt)}
                >
                  {opt === null ? "Nie" : opt === 365 ? "1 Jahr" : `${opt} Tage`}
                </PrimaryButton>
              );
            })}
          </View>
          <Text style={styles.privacyBody}>
            Du kannst dir jederzeit eine vollständige Kopie deiner Daten herunterladen (Art. 20 DSGVO).
          </Text>
          <PrimaryButton disabled={exportBusy} variant="secondary" onPress={exportData}>
            {exportBusy ? "Exportiere →" : "Meine Daten exportieren →"}
          </PrimaryButton>
        </Card>

        <Card title="Danger zone">
          <Text style={styles.dangerText}>
            Konto-Löschung läuft über Doppel-Opt-In: Mail anfordern → Link aus der Mail klicken → endgültig löschen. Aktivitäten, Captures, Punkte und Privacy-Zones werden dann unwiderruflich entfernt.
          </Text>
          <PrimaryButton disabled={deleting} variant="danger" onPress={confirmDelete}>
            {deleting ? "Sende Mail →" : "Konto löschen anfordern"}
          </PrimaryButton>
        </Card>
      </ScrollView>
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
    marginBottom: 8,
  },
  titleAccent: { color: PACE.orange },
  dangerText: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 20 },

  editHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  editBackBtn: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12,
    backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1,
  },
  editBackLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },

  heroRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  heroAvatarImage: {
    width: 68, height: 68, borderRadius: 34,
    borderColor: PACE.border, borderWidth: 1,
    backgroundColor: PACE.surface2,
  },
  heroKicker: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  heroName: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 26,
    letterSpacing: -0.6,
    lineHeight: 30,
  },
  heroBio: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 12,
    lineHeight: 16,
  },
  heroTiles: {
    flexDirection: "row",
    gap: 8,
  },
  heroTile: {
    flex: 1,
    backgroundColor: PACE.bg,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10, paddingHorizontal: 10,
  },
  heroTileLabel: {
    color: PACE.textFaint,
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.8,
    marginTop: 4,
  },
  sparklineWrap: { gap: 4 },
  heroProgressTrack: {
    height: 6, borderRadius: 3,
    backgroundColor: PACE.bg,
    overflow: "hidden",
  },
  heroProgressFill: { height: 6, backgroundColor: PACE.orange, borderRadius: 3 },
  heroProgressLabel: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.6,
  },

  avatarRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  avatarPressable: { borderRadius: 36 },
  avatarImage: {
    width: 72, height: 72, borderRadius: 36,
    borderColor: PACE.border, borderWidth: 1,
    backgroundColor: PACE.surface2,
  },
  avatarFallback: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: PACE.orange,
    alignItems: "center", justifyContent: "center",
  },
  avatarInitials: { color: "#0B0D12", fontFamily: FONTS.displayBlack, fontSize: 24 },
  avatarActions: { flex: 1, gap: 8 },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  toggleLabel: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  toggleHint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, marginTop: 2 },
  privacyBody: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, lineHeight: 18 },
  retentionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fitnessRow: { flexDirection: "row", gap: 10 },
  helpText: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, lineHeight: 17 },
  regionCurrent: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  regionCurrentAccent: { color: PACE.text, fontFamily: FONTS.displaySemiBold },
  badgesGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  badge: {
    flexBasis: "47%", flexGrow: 1,
    padding: 10, borderRadius: 14,
    borderWidth: 1,
  },
  badgeLocked: {
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    opacity: 0.55,
  },
  badgeTitle: { color: PACE.text, fontFamily: FONTS.displayBold, fontSize: 13 },
  badgeTitleLocked: { color: PACE.textDim },
  badgeDesc: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 11, marginTop: 2 },
  badgeDescLocked: { color: PACE.textFaint },
});

const tierStyles = StyleSheet.create({
  bronze: { backgroundColor: "rgba(205,127,50,0.12)", borderColor: "rgba(205,127,50,0.45)" },
  silver: { backgroundColor: "rgba(192,192,192,0.10)", borderColor: "rgba(192,192,192,0.45)" },
  gold: { backgroundColor: "rgba(255,215,0,0.12)", borderColor: "rgba(255,215,0,0.55)" },
  legendary: { backgroundColor: "rgba(255,62,165,0.12)", borderColor: "rgba(255,62,165,0.55)" },
});
