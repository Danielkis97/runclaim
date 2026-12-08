import { Platform, type View } from "react-native";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";

// Wraps react-native-view-shot + expo-sharing so screens don't need to deal
// with platform-specific quirks. On Web we fall back to a no-op + Linking
// would be the workaround — but the Web build is dev-only for now.
export async function shareActivityCard(viewRef: View | null): Promise<{ shared: boolean; reason?: string }> {
  if (!viewRef) return { shared: false, reason: "no_view" };
  if (Platform.OS === "web") return { shared: false, reason: "unsupported_platform" };
  try {
    const uri = await captureRef(viewRef, {
      format: "jpg",
      quality: 0.9,
      result: "tmpfile",
    });
    const available = await Sharing.isAvailableAsync();
    if (!available) return { shared: false, reason: "sharing_unavailable" };
    await Sharing.shareAsync(uri, {
      dialogTitle: "Run teilen",
      mimeType: "image/jpeg",
      UTI: "public.jpeg",
    });
    return { shared: true };
  } catch (error) {
    return { shared: false, reason: (error as Error).message };
  }
}
