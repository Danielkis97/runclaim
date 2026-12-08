export type BetaLogEvent = {
  event: string;
  at: string;
  data?: Record<string, unknown>;
};

const coordinateKeys = new Set(["lat", "lng", "latitude", "longitude"]);

export function sanitizeLogData(data: Record<string, unknown> = {}): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([key]) => !coordinateKeys.has(key)));
}

export function createBetaLog(event: string, data?: Record<string, unknown>): BetaLogEvent {
  return { event, at: new Date().toISOString(), data: sanitizeLogData(data) };
}
