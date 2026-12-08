import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chip } from "../components/paceline/Chip";
import { FONTS, PACE } from "../theme/paceline";

// Inline-rendered short version of docs/gdpr/privacy-policy-de.md. The full
// document is the source of truth and is shipped with the repo for legal
// review; this screen is the user-visible summary referenced from the
// Settings menu and the registration age-gate consent text.
export function PrivacyPolicyScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Chip kind="ghost">Datenschutz</Chip>
        <Text style={styles.title}>Wie wir{"\n"}<Text style={styles.titleAccent}>deine Daten</Text> behandeln.</Text>
        <Text style={styles.body}>
          Diese Übersicht fasst zusammen, welche personenbezogenen Daten wir verarbeiten, warum, und welche Rechte du hast. Die vollständige Datenschutzerklärung gemäß Art. 13/14 DSGVO liegt im Projekt-Repository unter <Text style={styles.mono}>docs/gdpr/privacy-policy-de.md</Text>.
        </Text>

        <Section title="Was wir verarbeiten">
          <Bullet>E-Mail, Username, optionaler Anzeigename und Avatar</Bullet>
          <Bullet>Standortdaten während aktiven Trackings (mit deiner Zustimmung)</Bullet>
          <Bullet>Aktivitätsmetriken wie Distanz, Pace, Capture-Events</Bullet>
          <Bullet>Bei OAuth-Login: Provider-ID + E-Mail (keine Tokens)</Bullet>
        </Section>

        <Section title="Warum wir es verarbeiten">
          <Bullet>Account-Verwaltung (Vertrag, Art. 6 Abs. 1 lit. b DSGVO)</Bullet>
          <Bullet>GPS-Tracking + Capture (deine Einwilligung, Art. 6 Abs. 1 lit. a DSGVO)</Bullet>
          <Bullet>App-Sicherheit (Anti-Cheat, legitimes Interesse)</Bullet>
        </Section>

        <Section title="Wie lange wir es behalten">
          <Bullet>Account und Aktivitäts-Summary: bis du dein Konto löschst</Bullet>
          <Bullet>Rohe GPS-Punkte: gemäß deiner Einstellung unter Profile → Datenschutz (30, 90, 365 Tage oder unbegrenzt)</Bullet>
          <Bullet>Passwort-Reset-Tokens: maximal 1 Stunde</Bullet>
          <Bullet>Nach Konto-Löschung: vollständige Löschung binnen 30 Tagen</Bullet>
        </Section>

        <Section title="Mit wem wir teilen">
          <Bullet>Mit niemandem ohne deine Einwilligung, außer Hosting-Provider als Auftragsverarbeiter</Bullet>
          <Bullet>Kein Analytics, kein Werbe-SDK, keine Tracker</Bullet>
          <Bullet>Apple / Google nur falls du dich darüber anmeldest</Bullet>
        </Section>

        <Section title="Deine Rechte (Art. 15-22 DSGVO)">
          <Bullet>Auskunft + Datenkopie: Profile → Datenschutz → „Meine Daten exportieren"</Bullet>
          <Bullet>Berichtigung: Profile → Account</Bullet>
          <Bullet>Löschung: Profile → Konto löschen</Bullet>
          <Bullet>Beschwerde bei der Datenschutz-Aufsichtsbehörde deines Bundeslandes</Bullet>
          <Bullet>Widerruf der Einwilligung jederzeit</Bullet>
        </Section>

        <Section title="Sicherheit">
          <Bullet>Passwörter mit PBKDF2-200k-iter und Salt gehasht</Bullet>
          <Bullet>JWT-Token mit HMAC-SHA256</Bullet>
          <Bullet>EXIF-Daten werden beim Avatar-Upload entfernt</Bullet>
          <Bullet>TLS in Production, Datenbank-Verschlüsselung at Rest</Bullet>
        </Section>

        <Section title="Mindestalter">
          <Bullet>Die App ist für Nutzer ab 16 Jahren (Art. 8 DSGVO)</Bullet>
        </Section>

        <View style={styles.disclaimer}>
          <Text style={styles.disclaimerText}>
            ⚠️ Diese Version ist eine MVP-Vorlage. Vor offiziellem Launch wird der vollständige Text juristisch geprüft. Verantwortlicher, Impressum und Hosting-Standort sind dann ergänzt.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.bullets}>{children}</View>
    </View>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.bulletRow}>
      <Text style={styles.bulletDot}>·</Text>
      <Text style={styles.bulletText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 20, gap: 16, paddingBottom: 48 },
  title: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -1.2,
    marginTop: 4,
  },
  titleAccent: { color: PACE.orange },
  body: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 14, lineHeight: 21 },
  mono: { fontFamily: FONTS.mono, fontSize: 12, color: PACE.text },
  section: { gap: 6 },
  sectionTitle: {
    color: PACE.text,
    fontFamily: FONTS.displayBlackItalic,
    fontSize: 18,
    letterSpacing: -0.4,
  },
  bullets: { gap: 4, paddingLeft: 4 },
  bulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  bulletDot: { color: PACE.orange, fontFamily: FONTS.displayBlack, fontSize: 18, lineHeight: 19, width: 10 },
  bulletText: { flex: 1, color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 19 },
  disclaimer: {
    marginTop: 12,
    padding: 14,
    backgroundColor: "rgba(255,107,26,0.08)",
    borderColor: "rgba(255,107,26,0.35)",
    borderWidth: 1,
    borderRadius: 16,
  },
  disclaimerText: {
    color: PACE.textDim,
    fontFamily: FONTS.display,
    fontSize: 12,
    lineHeight: 18,
  },
});
