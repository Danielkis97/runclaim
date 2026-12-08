import { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Card, Row } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { PrimaryButton } from "../components/PrimaryButton";
import { buildDiagnosticSummary, checkBackendHealth, formatApiBaseUrl, formatBackendStatus, type DiagnosticSummary } from "../services/diagnostics";
import { buildTraceExport, serializeTrace, traceFilename } from "../services/traceExport";
import { useActivityStore } from "../store/activityStore";
import { FONTS, PACE } from "../theme/paceline";

export function DiagnosticsScreen() {
  const currentActivity = useActivityStore((state) => state.currentActivity ?? state.latestFinishedActivity);
  const latestAnalysis = useActivityStore((state) => state.latestAnalysis);
  const [summary, setSummary] = useState<DiagnosticSummary | null>(null);
  const [traceJson, setTraceJson] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [checkingBackend, setCheckingBackend] = useState(false);

  useEffect(() => {
    buildDiagnosticSummary(currentActivity, latestAnalysis).then(setSummary);
  }, [currentActivity, latestAnalysis]);

  async function exportTrace() {
    const trace = await buildTraceExport(currentActivity, latestAnalysis);
    setTraceJson(trace ? serializeTrace(trace) : "No finished or active activity available.");
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Chip kind="ghost">Diagnostics</Chip>
        <Text style={styles.title}>Beta <Text style={styles.titleAccent}>signals</Text>.</Text>
        <Text style={styles.warning}>Trace exports contain location data. Only share them with trusted developers.</Text>

        <Card title="Connection">
          <Row label="API" value={formatApiBaseUrl()} />
          <Row label="Backend" value={backendOnline === null ? "Not checked" : formatBackendStatus(backendOnline)} />
          <PrimaryButton variant="secondary" disabled={checkingBackend} onPress={async () => {
            if (checkingBackend) return;  // ignore rapid re-taps while a check is in flight
            setCheckingBackend(true);
            try { setBackendOnline(await checkBackendHealth()); }
            finally { setCheckingBackend(false); }
          }}>
            Check backend →
          </PrimaryButton>
        </Card>

        <Card title="Activity">
          <Row label="State" value={summary?.activityState ?? "unknown"} />
          <Row label="Session" value={summary?.activeSessionId ?? "-"} />
          <Row label="Punkte" value={String(summary?.pointCount ?? 0)} />
          <Row label="Hintergrund-Punkte" value={String(summary?.backgroundPointCount ?? 0)} />
          <Row label="Last GPS" value={summary?.lastGpsTimestamp ?? "-"} />
          <Row label="Accuracy" value={summary?.lastGpsAccuracy != null ? String(summary.lastGpsAccuracy) : "-"} />
          <Row label="Provider" value={summary?.lastGpsProvider ?? "-"} />
          <Row label="Profil" value={summary?.trackingProfile ?? "balanced"} />
          <Row label="Unsynced" value={String(summary?.unsyncedActivityCount ?? 0)} />
          <Row label="Last backend status" value={summary?.lastAnalysisStatus ?? "-"} />
        </Card>

        <PrimaryButton onPress={exportTrace}>Export last activity trace →</PrimaryButton>
        {traceJson && (
          <View style={styles.codeBlock}>
            <Text style={styles.codeFilename}>{traceFilename()}</Text>
            <Text style={styles.codeText}>{traceJson}</Text>
          </View>
        )}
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
    marginBottom: 4,
  },
  titleAccent: { color: PACE.orange },
  warning: { color: PACE.yellow, fontFamily: FONTS.display, fontSize: 13, lineHeight: 19 },
  codeBlock: {
    backgroundColor: PACE.bg,
    borderColor: PACE.border, borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 6,
  },
  codeFilename: {
    color: PACE.orange,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  codeText: { color: PACE.textDim, fontFamily: FONTS.mono, fontSize: 11 },
});
