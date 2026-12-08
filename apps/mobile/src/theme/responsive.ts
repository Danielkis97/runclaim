import { Platform, useWindowDimensions } from "react-native";

const BASE_WIDTH = 390;
const MIN_SCALE = 0.82;
const MAX_SCALE = 1.0;
const PHONE_FRAME_MAX = 480;

export type Responsive = {
  width: number;
  height: number;
  scale: number;
  isSmall: boolean;
  isLarge: boolean;
  fs: (base: number) => number;
  sp: (base: number) => number;
};

export function useResponsive(): Responsive {
  const { width, height } = useWindowDimensions();
  // On Web we render inside a PhoneFrame capped at PHONE_FRAME_MAX, so the
  // text scale should track the frame width, not the actual window.
  const effectiveWidth = Platform.OS === "web" ? Math.min(width, PHONE_FRAME_MAX) : width;
  const raw = effectiveWidth / BASE_WIDTH;
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, raw));
  return {
    width: effectiveWidth,
    height,
    scale,
    isSmall: effectiveWidth < 360,
    isLarge: effectiveWidth >= 420,
    fs: (base: number) => Math.round(base * scale),
    sp: (base: number) => Math.round(base * scale),
  };
}

export const PHONE_FRAME = {
  maxWidth: PHONE_FRAME_MAX,
  baseWidth: BASE_WIDTH,
} as const;
