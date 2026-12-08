import { beforeEach, describe, expect, it, vi } from "vitest";
import { mapEmptyState, mapFailureMessage, ownerLabel, statusLabel } from "../services/mapFormatter";
import type { TerritoryCell } from "../types/map";

const cell: TerritoryCell = {
  h3_cell_id: "8a1",
  owner_user_id: "dev-user",
  owner_is_current_user: true,
  display_owner_label: "You",
  status: "protected",
  captured_at: "2026-01-01T00:00:00Z",
  protected_until: "2026-01-01T12:00:00Z",
  current_multiplier: 1,
  base_value: 1,
  points_per_hour: 1,
  lifetime_owner_count: 1,
  privacy_status: null,
  boundary: [[13.4, 52.5]],
  center: { lat: 52.5, lng: 13.4 },
};

describe("map api", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("builds bbox request for cells", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ cells: [cell] }) });
    vi.stubGlobal("fetch", fetchMock);
    const { getCells } = await import("../services/mapApi");

    const cells = await getCells({ minLng: 1, minLat: 2, maxLng: 3, maxLat: 4 });

    expect(cells[0].h3_cell_id).toBe("8a1");
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8000/map/cells?bbox=1%2C2%2C3%2C4");
  });

  it("handles backend failure", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
    const { getMapSummary } = await import("../services/mapApi");

    await expect(getMapSummary({ minLng: 1, minLat: 2, maxLng: 3, maxLat: 4 })).rejects.toThrow("backend_request_failed");
  });

  it("maps territory cell response", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => cell }));
    const { getCellDetail } = await import("../services/mapApi");

    expect((await getCellDetail("8a1")).center.lat).toBe(52.5);
  });
});

describe("map formatting", () => {
  it("formats status labels", () => {
    expect(statusLabel("protected")).toBe("Protected");
    expect(statusLabel("vulnerable")).toBe("Vulnerable");
    expect(statusLabel("decayed")).toBe("Decayed");
    expect(statusLabel("private")).toBe("Private");
  });

  it("formats owner labels", () => {
    expect(ownerLabel(cell)).toBe("Your territory");
    expect(ownerLabel({ ...cell, owner_user_id: "other", owner_is_current_user: false, display_owner_label: "Other runner" })).toBe("Other runner");
  });

  it("formats empty state", () => {
    expect(mapEmptyState(0)).toBe("No turf claimed here yet. Be the first to run it.");
    expect(mapEmptyState(2)).toBeNull();
  });

  it("formats backend failure message", () => {
    expect(mapFailureMessage()).toBe("Can't load the map right now. Try again in a moment.");
  });
});
