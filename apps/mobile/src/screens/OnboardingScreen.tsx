import { useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { ActivityModesHelp } from "../components/ActivityModesHelp";
import { BundeslandPicker } from "../components/BundeslandPicker";
import { TeamColorPicker } from "../components/TeamColorPicker";
import { ActivityTile } from "../components/paceline/ActivityTile";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { PaceMark } from "../components/paceline/PaceMark";
import { PrimaryButton } from "../components/PrimaryButton";
import { bundeslandName } from "../constants/bundeslaender";
import { updateProfile } from "../services/authApi";
import type { TeamColor } from "../services/teamsApi";
import { useUserStore } from "../store/userStore";
import type { MovementLevel, PrivacyDefaults } from "../types/user";
import type { ActivityKind } from "../components/paceline/ActivityTile";
import { FONTS, PACE, RADII } from "../theme/paceline";
import { useResponsive } from "../theme/responsive";

const LEVELS: Array<{ label: string; value: MovementLevel; blurb: string }> = [
  { label: "Walker", value: "walker", blurb: "Du gehst die meiste Zeit. Wir setzen entspannte Pace, Distanz und Wochenziele, kein Leistungsdruck." },
  { label: "Beginner jogger", value: "beginner_jogger", blurb: "Erste Läufe, oft mit Gehpausen. Ziele und Pace-Hinweise bleiben sanft und motivierend." },
  { label: "Casual runner", value: "casual_runner", blurb: "Du läufst regelmäßig zum Spaß. Ausgewogene Ziele, ohne dass es zum Training wird." },
  { label: "Ambitious runner", value: "ambitious_runner", blurb: "Du willst schneller und weiter werden. Strammere Wochenziele und schärfere Pace-Cues." },
  { label: "Competitive", value: "competitive", blurb: "Du jagst Bestzeiten und Plätze. Maximale Ziele, volle Stats, jede Sekunde zählt." },
];

const MODES: Array<{ kind: ActivityKind; label: string; sub: string; blurb: string }> = [
  { kind: "loop", label: "Loop", sub: "Capture turf", blurb: "Schließe eine Schleife und alle Felder im Innern gehören dir. Der einzige Modus, der Gebiet erobert." },
  { kind: "back", label: "Out & back", sub: "Streak + km", blurb: "Offene oder Hin-und-zurück-Strecken. Kein Capture, aber Distanz, Pace und deine Streak zählen weiter." },
  { kind: "free", label: "Free", sub: "Just run", blurb: "Du entscheidest erst beim Start. Die App wählt automatisch den richtigen Modus für deine Route." },
];

export function OnboardingScreen() {
  const completeOnboarding = useUserStore((state) => state.completeOnboarding);
  const { fs } = useResponsive();
  const [movementLevel, setMovementLevel] = useState<MovementLevel>("casual_runner");
  const [previewMode, setPreviewMode] = useState<ActivityKind>("loop");
  const [modesHelpOpen, setModesHelpOpen] = useState(false);
  const activeMode = MODES.find((m) => m.kind === previewMode) ?? MODES[0];
  const activeLevel = LEVELS.find((l) => l.value === movementLevel) ?? LEVELS[2];
  const [teamColor, setTeamColor] = useState<TeamColor | null>(null);
  const [homeRegion, setHomeRegion] = useState<string | null>(null);
  const [privacy, setPrivacy] = useState<PrivacyDefaults>({
    hideStartEnd: true,
    publicRoute: false,
    territoryPublicAnonymized: true,
  });

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.glowOrange} pointerEvents="none" />
        <View style={styles.glowViolet} pointerEvents="none" />

        <View style={styles.header}>
          <PaceMark size={32} />
          <Text style={styles.skipLabel}>Step 1 / 4</Text>
        </View>

        <View style={styles.titleBlock}>
          <Text style={[styles.title, { fontSize: fs(44), lineHeight: fs(46) }]}>Every step{"\n"}is a claim.</Text>
          <Text style={[styles.title, styles.titleAccent, { fontSize: fs(44), lineHeight: fs(46) }]}>Run yours.</Text>
        </View>
        <Text style={styles.body}>
          Close a loop to capture turf. Run open routes for streaks. Defend what&apos;s yours, it decays every twelve hours.
        </Text>

        <View style={styles.tilesRow}>
          <View style={styles.tiles}>
            {MODES.map((mode) => (
              <ActivityTile
                key={mode.kind}
                kind={mode.kind}
                label={mode.label}
                sub={mode.sub}
                active={previewMode === mode.kind}
                onPress={() => setPreviewMode(mode.kind)}
              />
            ))}
          </View>
          <Pressable onPress={() => setModesHelpOpen(true)} hitSlop={12} style={styles.helpBtn}>
            <Text style={styles.helpGlyph}>?</Text>
          </Pressable>
        </View>
        {/* Tap-driven explainer: shows what the picked mode does so the tiles
            feel responsive and the "what does this mean" question is answered
            inline, before the user ever needs the "?" deep-dive. */}
        <View style={styles.modeInfo}>
          <Text style={styles.modeInfoLabel}>{activeMode.label.toUpperCase()}</Text>
          <Text style={styles.modeInfoText}>{activeMode.blurb}</Text>
        </View>

        <Card>
          <Chip kind="ghost">Bewegungslevel</Chip>
          <Text style={styles.cardHint}>
            Wähle, wie du dich am ehesten beschreibst. Das stellt deine Ziele und Pace-Hinweise passend ein, du kannst es jederzeit im Profil ändern.
          </Text>
          <View style={styles.levels}>
            {LEVELS.map((level) => (
              <PrimaryButton
                key={level.value}
                variant={movementLevel === level.value ? "primary" : "secondary"}
                onPress={() => setMovementLevel(level.value)}
              >
                {level.label}
              </PrimaryButton>
            ))}
          </View>
          {/* What the selected level actually means. */}
          <View style={styles.levelInfo}>
            <Text style={styles.modeInfoText}>{activeLevel.blurb}</Text>
          </View>
        </Card>

        <Card>
          <Chip kind="ghost">Team-Farbe</Chip>
          <Text style={styles.cardHint}>
            Wähle dein Team. Deine Runs zählen für Solo, Team und Bundesland gleichzeitig, keine
            Boni für eine Farbe. Wechsel später nur 1x pro Woche möglich.
          </Text>
          <TeamColorPicker value={teamColor} onChange={setTeamColor} />
        </Card>

        <Card>
          <Chip kind="ghost">Privatsphäre</Chip>
          <Toggle label="Start / Ende verbergen" value={privacy.hideStartEnd} onValueChange={(value) => setPrivacy({ ...privacy, hideStartEnd: value })} />
          <Toggle label="Öffentliche Route" value={privacy.publicRoute} onValueChange={(value) => setPrivacy({ ...privacy, publicRoute: value })} />
          <Toggle label="Anonymes öffentliches Territorium" value={privacy.territoryPublicAnonymized} onValueChange={(value) => setPrivacy({ ...privacy, territoryPublicAnonymized: value })} />
        </Card>

        <Card>
          <Chip kind="ghost">Heimat-Bundesland</Chip>
          <Text style={styles.cardHint}>
            Optional: wähle dein Bundesland für die wöchentliche Bundesland-Battle. Deine Captures
            zählen für die Per-Capita-Wertung. Du kannst es später im Profil ändern (14-Tage-Sperre).
          </Text>
          {homeRegion && (
            <Text style={styles.regionSelected}>
              Gewählt: <Text style={styles.regionSelectedAccent}>{bundeslandName(homeRegion)}</Text>
            </Text>
          )}
          <BundeslandPicker selected={homeRegion} onSelect={setHomeRegion} />
          {homeRegion && (
            <Pressable onPress={() => setHomeRegion(null)} style={styles.regionClear}>
              <Text style={styles.regionClearLabel}>Auswahl aufheben (überspringen)</Text>
            </Pressable>
          )}
        </Card>

        <PrimaryButton
          onPress={async () => {
            completeOnboarding(movementLevel, privacy, teamColor ?? undefined);
            // Best-effort: submit region_code alongside the other onboarding data.
            // A fresh user has no cooldown, so this always succeeds. Skip on error
            // (user can set it later from EditProfile / BundeslandBattleScreen).
            if (homeRegion) {
              try {
                await updateProfile({ region_code: homeRegion });
              } catch {
                // offline or other — not fatal for onboarding
              }
            }
          }}
        >
          Start your journey →
        </PrimaryButton>
      </ScrollView>
      <ActivityModesHelp visible={modesHelpOpen} onClose={() => setModesHelpOpen(false)} />
    </SafeAreaView>
  );
}

function Toggle({ label, value, onValueChange }: { label: string; value: boolean; onValueChange: (value: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: PACE.surface2, true: PACE.orange }}
        thumbColor={PACE.text}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 22, paddingTop: 20, paddingBottom: 48, gap: 18, flexGrow: 1 },
  glowOrange: {
    position: "absolute",
    right: -180,
    top: -120,
    width: 400,
    height: 400,
    borderRadius: 200,
    backgroundColor: "rgba(255,107,26,0.18)",
  },
  glowViolet: {
    position: "absolute",
    left: -150,
    bottom: 100,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: "rgba(124,91,255,0.12)",
  },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  skipLabel: {
    color: PACE.textDim,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  titleBlock: { marginTop: 14, gap: 4 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 44,
    lineHeight: 44,
    letterSpacing: -1.4,
  },
  titleAccent: { color: PACE.orange },
  body: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 14,
    lineHeight: 22,
  },
  tiles: { flexDirection: "row", gap: 8, flex: 1 },
  tilesRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  helpBtn: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1,
    alignItems: "center", justifyContent: "center",
  },
  helpGlyph: { color: PACE.textDim, fontFamily: FONTS.displayBlack, fontSize: 14, lineHeight: 16 },
  modeInfo: {
    backgroundColor: "rgba(255,107,26,0.07)",
    borderColor: "rgba(255,107,26,0.22)",
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  modeInfoLabel: {
    color: PACE.orange,
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1.2,
  },
  modeInfoText: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 19 },
  levelInfo: {
    borderTopColor: PACE.border,
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 2,
  },
  levels: { gap: 8 },
  toggle: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardHint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 19, marginBottom: 4 },
  regionSelected: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  regionSelectedAccent: { color: PACE.teal, fontFamily: FONTS.displaySemiBold },
  regionClear: { alignItems: "center", paddingVertical: 6 },
  regionClearLabel: { color: PACE.textFaint, fontFamily: FONTS.display, fontSize: 12 },
  toggleLabel: { color: PACE.text, fontFamily: FONTS.display, fontSize: 15 },
});
