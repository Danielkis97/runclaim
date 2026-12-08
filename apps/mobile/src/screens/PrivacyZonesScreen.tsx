import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";
import { Alert, Platform, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { PrimaryButton } from "../components/PrimaryButton";
import { useToast } from "../components/Toast";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { createPrivacyZone, deletePrivacyZone, getPrivacyZones } from "../services/privacyZoneApi";
import type { PrivacyZone, PrivacyZoneType } from "../types/privacy";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "PrivacyZones">;

const TYPE_LABEL: Record<PrivacyZoneType, string> = {
  home: "Zuhause",
  work: "Arbeit",
  custom: "Custom",
  military: "Restricted",
};

export function PrivacyZonesScreen({ navigation }: Props) {
  const { showToast } = useToast();
  const [zones, setZones] = useState<PrivacyZone[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [zoneType, setZoneType] = useState<PrivacyZoneType>("home");
  const [radius, setRadius] = useState("500");

  const load = useCallback(async () => {
    setError(null);
    try {
      setZones(await getPrivacyZones());
    } catch (err) {
      setError((err as Error).message || "load_failed");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  async function addHere() {
    // expo-location is a native module — unavailable on the Expo web build,
    // where these calls throw and surface an opaque "Fehler: …" toast.
    if (Platform.OS === "web") {
      showToast("Privacy-Zonen brauchen Standortzugriff, nur in der App verfügbar.", "error");
      return;
    }
    const parsedRadius = Math.max(50, Math.min(5000, parseInt(radius, 10) || 500));
    setBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        showToast("Standort-Berechtigung benötigt.", "error");
        return;
      }
      const here = await Location.getCurrentPositionAsync({});
      await createPrivacyZone({
        center_lat: here.coords.latitude,
        center_lng: here.coords.longitude,
        radius_m: parsedRadius,
        type: zoneType,
        public_claims_allowed: false,
      });
      showToast("Privacy-Zone hinzugefügt.", "success");
      await load();
    } catch (err) {
      showToast(`Fehler: ${(err as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(zone: PrivacyZone) {
    Alert.alert(
      "Privacy-Zone löschen?",
      `${TYPE_LABEL[zone.type] ?? zone.type} · ${zone.radius_m} m Radius`,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Löschen",
          style: "destructive",
          onPress: async () => {
            try {
              await deletePrivacyZone(zone.id);
              setZones((prev) => prev.filter((z) => z.id !== zone.id));
            } catch (err) {
              showToast(`Löschen fehlgeschlagen: ${(err as Error).message}`, "error");
            }
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PACE.orange} colors={[PACE.orange]} />}
      >
        <View style={styles.headerRow}>
          <Pressable onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Chip kind="ghost">Privacy-Zones</Chip>
        </View>

        <Text style={styles.title}>Privacy <Text style={styles.titleAccent}>zones</Text>.</Text>
        <Text style={styles.subtitle}>
          Aktivitäten innerhalb dieser Zonen werden nicht als Cell-Capture veröffentlicht. Sinnvoll für Zuhause, Arbeit und sensible Orte.
        </Text>

        {error && <ErrorState message={error} onRetry={load} />}

        <Card title="Neue Zone hier">
          <Text style={styles.label}>Typ</Text>
          <View style={styles.typeRow}>
            {(["home", "work", "custom"] as PrivacyZoneType[]).map((t) => (
              <Pressable
                key={t}
                onPress={() => setZoneType(t)}
                style={[styles.typeChip, zoneType === t && styles.typeChipActive]}
              >
                <Text style={[styles.typeChipLabel, zoneType === t && styles.typeChipLabelActive]}>
                  {TYPE_LABEL[t].toUpperCase()}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>Radius (50–5000 m)</Text>
          <TextInput
            value={radius}
            onChangeText={setRadius}
            keyboardType="numeric"
            style={styles.input}
            maxLength={4}
          />
          <PrimaryButton disabled={busy} onPress={addHere}>
            {busy ? "Erstelle →" : "Hier eine Zone setzen →"}
          </PrimaryButton>
        </Card>

        <Card title={`Aktive Zonen (${zones.length})`}>
          {zones.length === 0 ? (
            <Text style={styles.muted}>Noch keine Zonen.</Text>
          ) : (
            zones.map((zone) => (
              <View key={zone.id} style={styles.zoneRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.zoneTitle}>{TYPE_LABEL[zone.type] ?? zone.type}</Text>
                  <Text style={styles.zoneMeta}>
                    {zone.radius_m} m · {zone.center_lat.toFixed(4)}, {zone.center_lng.toFixed(4)}
                  </Text>
                </View>
                <Pressable style={styles.deleteBtn} onPress={() => confirmDelete(zone)}>
                  <Text style={styles.deleteGlyph}>×</Text>
                </Pressable>
              </View>
            ))
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 36, lineHeight: 40, letterSpacing: -1.2, marginTop: 6 },
  titleAccent: { color: PACE.orange },
  subtitle: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 20 },
  label: { color: PACE.textFaint, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 1, textTransform: "uppercase", marginTop: 4 },
  typeRow: { flexDirection: "row", gap: 6, marginTop: 4 },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderColor: PACE.border,
    borderWidth: 1,
    backgroundColor: PACE.surface,
  },
  typeChipActive: { borderColor: PACE.orange, backgroundColor: "rgba(255,107,26,0.12)" },
  typeChipLabel: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  typeChipLabelActive: { color: PACE.orange },
  input: {
    backgroundColor: PACE.surface2,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: PACE.text,
    fontFamily: FONTS.mono,
    fontSize: 14,
    marginVertical: 6,
  },
  zoneRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  zoneTitle: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14 },
  zoneMeta: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11, marginTop: 2 },
  deleteBtn: { paddingHorizontal: 10, paddingVertical: 4 },
  deleteGlyph: { color: PACE.danger, fontFamily: FONTS.displayBlack, fontSize: 22 },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
});
