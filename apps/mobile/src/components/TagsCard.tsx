import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Card } from "./paceline/Card";
import { PrimaryButton } from "./PrimaryButton";
import { useToast } from "./Toast";
import { addActivityTag, listActivityTags, removeActivityTag, type ActivityTag } from "../services/activityTagsApi";
import { FONTS, PACE } from "../theme/paceline";

type Props = {
  activityId: string;
};

export function TagsCard({ activityId }: Props) {
  const { showToast } = useToast();
  const [tags, setTags] = useState<ActivityTag[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setTags(await listActivityTags(activityId));
    } catch {
      // best effort — silently keep previous state
    }
  }, [activityId]);

  useEffect(() => { refresh(); }, [refresh]);

  async function submit() {
    const name = draft.trim();
    if (!name || busy) return;
    setBusy(true);
    try {
      const created = await addActivityTag(activityId, name);
      // Only append if it wasn't a duplicate hit (server returns already_tagged=true on dup).
      setTags((prev) => prev.some((t) => t.id === created.id) ? prev : [...prev, created]);
      setDraft("");
    } catch (err) {
      showToast(`Tag fehlgeschlagen: ${(err as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(tag: ActivityTag) {
    Alert.alert(
      "Tag entfernen?",
      tag.name,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Entfernen",
          style: "destructive",
          onPress: async () => {
            try {
              await removeActivityTag(activityId, tag.id);
              setTags((prev) => prev.filter((t) => t.id !== tag.id));
            } catch (err) {
              showToast(`Entfernen fehlgeschlagen: ${(err as Error).message}`, "error");
            }
          },
        },
      ],
    );
  }

  return (
    <Card title={`Tags (${tags.length})`}>
      {tags.length === 0 ? (
        <Text style={styles.hint}>Noch keine Tags. Z.B. "Tempo" / "Recovery" / "Marathon-prep".</Text>
      ) : (
        <View style={styles.chipRow}>
          {tags.map((tag) => (
            <Pressable key={tag.id} onLongPress={() => confirmDelete(tag)} style={styles.chip}>
              <Text style={styles.chipLabel}>{tag.name}</Text>
              <Text style={styles.chipX}>×</Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Neues Tag…"
          placeholderTextColor={PACE.textFaint}
          style={styles.input}
          maxLength={40}
          autoCapitalize="none"
          onSubmitEditing={submit}
        />
        <PrimaryButton variant="secondary" disabled={busy || !draft.trim()} onPress={submit}>
          + Tag
        </PrimaryButton>
      </View>
      <Text style={styles.hint}>Long-press einen Tag, um ihn zu entfernen.</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  hint: { color: PACE.textDim, fontFamily: FONTS.display, fontSize: 12, lineHeight: 16, marginTop: 4 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: PACE.surface2,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipLabel: { color: PACE.text, fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  chipX: { color: PACE.textFaint, fontFamily: FONTS.displayBlack, fontSize: 14 },
  composer: { flexDirection: "row", gap: 8, marginTop: 8 },
  input: {
    flex: 1,
    backgroundColor: PACE.surface2,
    borderColor: PACE.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: PACE.text,
    fontFamily: FONTS.mono,
    fontSize: 13,
  },
});
