import { useUserStore } from "../store/userStore";

const METERS_PER_MILE = 1609.344;
const FEET_PER_METER = 3.28084;

export type UnitSystem = "metric" | "imperial";

export function formatDistance(meters: number, units?: UnitSystem): string {
  const u = units ?? (useUserStore.getState().user.unitSystem ?? "metric");
  if (u === "imperial") {
    if (meters < METERS_PER_MILE * 0.1) {
      return `${Math.round(meters * FEET_PER_METER)} ft`;
    }
    return `${(meters / METERS_PER_MILE).toFixed(2)} mi`;
  }
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

// Hook variant: subscribes to the unit-system field so screens re-render when
// the user flips the toggle.
export function useFormatDistance(): (meters: number) => string {
  const u = useUserStore((state) => state.user.unitSystem ?? "metric");
  return (meters: number) => formatDistance(meters, u);
}
