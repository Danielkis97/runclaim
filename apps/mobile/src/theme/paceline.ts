import { Platform } from "react-native";

export const PACE = {
  bg: "#0B0D12",
  surface: "#15181F",
  surface2: "#1D2230",
  border: "rgba(255,255,255,0.07)",
  borderHi: "rgba(255,255,255,0.14)",
  text: "#F5F2EE",
  textDim: "rgba(245,242,238,0.62)",
  textFaint: "rgba(245,242,238,0.32)",
  orange: "#FF6B1A",
  pink: "#FF3EA5",
  violet: "#7C5BFF",
  yellow: "#FFD93D",
  teal: "#3DD68C",
  danger: "#FF4D4D",
} as const;

const SYSTEM_DISPLAY = Platform.select({
  ios: "System",
  android: "sans-serif",
  default: "system-ui",
});
const SYSTEM_MONO = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "ui-monospace",
});

export const FONTS = {
  display: "InterTight_400Regular",
  displayMedium: "InterTight_500Medium",
  displaySemiBold: "InterTight_600SemiBold",
  displayBold: "InterTight_700Bold",
  displayExtraBold: "InterTight_800ExtraBold",
  displayBlack: "InterTight_900Black",
  displayBlackItalic: "InterTight_900Black_Italic",
  displayExtraBoldItalic: "InterTight_800ExtraBold_Italic",
  displayBoldItalic: "InterTight_700Bold_Italic",
  mono: "JetBrainsMono_400Regular",
  monoSemiBold: "JetBrainsMono_600SemiBold",
  monoBold: "JetBrainsMono_700Bold",
} as const;

export const FALLBACK_DISPLAY = SYSTEM_DISPLAY ?? "system-ui";
export const FALLBACK_MONO = SYSTEM_MONO ?? "monospace";

// Rounder corners across the board — softer, more "depth"/immersive feel.
// Bumped from the original tighter set (lg 18 / md 14 / sm 12 / icon 10 /
// xs 8 / chip 6); components that read these tokens get the new curve for free.
export const RADII = {
  pill: 999,
  lg: 24,
  md: 20,
  sm: 16,
  icon: 14,
  xs: 12,
  chip: 10,
} as const;

export const SHADOW_ORANGE = {
  shadowColor: PACE.orange,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.35,
  shadowRadius: 22,
  elevation: 12,
} as const;

// Softer shadow for orange CTA buttons (vs the 0.35 used on the Run FAB).
// Mirrors the boxShadow: 0 8px 22px rgba(255,107,26,0.30) from
// paceline-app.jsx:77.
export const SHADOW_ORANGE_SOFT = {
  shadowColor: PACE.orange,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.30,
  shadowRadius: 22,
  elevation: 8,
} as const;

// Neutral elevation for surface cards/tiles. On the near-black bg a soft dark
// drop shadow lifts the card off the page and gives the UI more depth without
// changing the colour palette.
export const SHADOW_CARD = {
  shadowColor: "#000000",
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.45,
  shadowRadius: 16,
  elevation: 5,
} as const;
