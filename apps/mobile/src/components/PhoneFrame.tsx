import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { PACE } from "../theme/paceline";
import { PHONE_FRAME } from "../theme/responsive";

type Props = { children: ReactNode };

// On native (iOS/Android) we simply render the children. On Web we wrap the
// app in a centred phone-sized frame so the layout matches what users actually
// see on their devices — running the bundle stretched across a 1920px desktop
// gives a misleading preview.
export function PhoneFrame({ children }: Props) {
  if (Platform.OS !== "web") return <>{children}</>;
  return (
    <View style={styles.page}>
      <View style={styles.frame}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: "#05060A",
    alignItems: "center",
    justifyContent: "center",
  },
  frame: {
    width: "100%",
    maxWidth: PHONE_FRAME.maxWidth,
    height: "100%",
    maxHeight: 960,
    backgroundColor: PACE.bg,
    overflow: "hidden",
    // Border + shadow only show up when the window is wider than the frame —
    // the frame fills the window edge-to-edge on mobile-width browsers.
    borderRadius: 28,
    borderColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 0.55,
    shadowRadius: 48,
    elevation: 12,
  },
});
