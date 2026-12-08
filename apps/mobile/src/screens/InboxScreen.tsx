import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { ErrorState } from "../components/ErrorState";
import { Card } from "../components/paceline/Card";
import { Chip } from "../components/paceline/Chip";
import { PrimaryButton } from "../components/PrimaryButton";
import type { RootStackParamList } from "../navigation/AppNavigator";
import { getInbox, markAllNotificationsRead, markNotificationRead, type Inbox, type InboxItem } from "../services/inboxApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = NativeStackScreenProps<RootStackParamList, "Inbox">;

const CATEGORY_LABEL: Record<string, string> = {
  achievement: "🏅 Badge",
  kudos: "👏 Kudos",
  territory_attack: "⚔ Angriff",
  goal_completed: "🎯 Ziel",
  default: "👥 Social",
};

const CATEGORY_COLOR: Record<string, string> = {
  achievement: PACE.yellow,
  kudos: PACE.orange,
  territory_attack: PACE.danger,
  goal_completed: PACE.teal,
  default: PACE.violet,
};

// Categories the filter chip rail exposes. Anything matching `default`
// (friend / spectator / group invite) goes under "Social".
const INBOX_FILTERS = [
  { key: "all", label: "ALL" },
  { key: "territory_attack", label: "ATTACK" },
  { key: "achievement", label: "ACHIEVE" },
  { key: "kudos", label: "KUDOS" },
  { key: "goal_completed", label: "GOAL" },
  { key: "default", label: "SOCIAL" },
] as const;

export function InboxScreen({ navigation }: Props) {
  const [data, setData] = useState<Inbox | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string>("all");

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await getInbox(100));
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

  async function onItemPress(item: InboxItem) {
    if (!item.read) {
      // Optimistic local mark — backend write fires in the background.
      setData((cur) => cur ? {
        ...cur,
        unread: Math.max(0, cur.unread - 1),
        items: cur.items.map((it) => it.id === item.id ? { ...it, read: true } : it),
      } : cur);
      markNotificationRead(item.id).catch(() => undefined);
    }
  }

  async function markAll() {
    setData((cur) => cur ? { ...cur, unread: 0, items: cur.items.map((it) => ({ ...it, read: true })) } : cur);
    try { await markAllNotificationsRead(); } catch { /* best effort */ }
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
          <Chip kind={data && data.unread > 0 ? "orange" : "ghost"}>
            {data && data.unread > 0 ? `${data.unread} ungelesen` : "Inbox"}
          </Chip>
        </View>

        <Text style={styles.title}>Push <Text style={styles.titleAccent}>history</Text>.</Text>

        {error && <ErrorState message={error} onRetry={load} />}

        {/* Category filter chip rail. Defaults to "all"; tapping a chip
            client-filters the list, no extra round-trip. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {INBOX_FILTERS.map((opt) => {
            const active = filter === opt.key;
            const count = opt.key === "all"
              ? (data?.items.length ?? 0)
              : (data?.items.filter((it) => it.category === opt.key).length ?? 0);
            return (
              <Pressable
                key={opt.key}
                onPress={() => setFilter(opt.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterLabel, active && styles.filterLabelActive]}>
                  {opt.label}
                </Text>
                {count > 0 && (
                  <Text style={[styles.filterCount, active && styles.filterLabelActive]}>{count}</Text>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        {data && data.items.length > 0 && (
          <PrimaryButton variant="ghost" onPress={markAll}>
            Alle als gelesen markieren →
          </PrimaryButton>
        )}

        {data && data.items.length === 0 && (
          <Card>
            <Text style={styles.muted}>Noch keine Benachrichtigungen. Lauf einen Run, dann passiert hier was.</Text>
          </Card>
        )}

        {(data?.items ?? []).filter((it) => filter === "all" || it.category === filter).map((item) => {
          const color = CATEGORY_COLOR[item.category] ?? PACE.text;
          return (
            <Pressable
              key={item.id}
              onPress={() => onItemPress(item)}
              style={[styles.row, !item.read && styles.rowUnread]}
            >
              <View style={[styles.colorBar, { backgroundColor: color }]} />
              <View style={{ flex: 1 }}>
                <View style={styles.rowHead}>
                  <Text style={[styles.rowCategory, { color }]}>
                    {CATEGORY_LABEL[item.category] ?? item.category.toUpperCase()}
                  </Text>
                  <Text style={styles.rowTime}>{formatRelative(item.created_at)}</Text>
                </View>
                <Text style={styles.rowTitle}>{item.title}</Text>
                <Text style={styles.rowBody}>{item.body}</Text>
              </View>
              {!item.read && <View style={styles.unreadDot} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function formatRelative(iso: string): string {
  const then = new Date(iso).getTime();
  const seconds = (Date.now() - then) / 1000;
  if (seconds < 60) return "jetzt";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PACE.bg },
  content: { padding: 18, gap: 10 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  back: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: PACE.surface, borderColor: PACE.border, borderWidth: 1 },
  backText: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5, textTransform: "uppercase" },
  title: { color: PACE.text, fontFamily: FONTS.displayBlackItalic, fontSize: 40, lineHeight: 42, letterSpacing: -1.3, marginTop: 6 },
  titleAccent: { color: PACE.orange },

  filterRow: { gap: 6, paddingRight: 8 },
  filterChip: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border, borderWidth: 1,
  },
  filterChipActive: { backgroundColor: PACE.orange, borderColor: PACE.orange },
  filterLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.8 },
  filterLabelActive: { color: "#0B0D12" },
  filterCount: { color: PACE.textDim, fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.5 },
  row: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: PACE.surface,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  rowUnread: { borderColor: PACE.orange, backgroundColor: "rgba(255,107,26,0.06)" },
  colorBar: { width: 4, borderRadius: 2 },
  rowHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  rowCategory: { fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.8 },
  rowTime: { color: PACE.textFaint, fontFamily: FONTS.mono, fontSize: 10 },
  rowTitle: { color: PACE.text, fontFamily: FONTS.displaySemiBold, fontSize: 14, marginTop: 4 },
  rowBody: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13, lineHeight: 18, marginTop: 2 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: PACE.orange, alignSelf: "center" },
  muted: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 13 },
  error: { color: PACE.danger, fontFamily: FONTS.displaySemiBold, fontSize: 13 },
});
