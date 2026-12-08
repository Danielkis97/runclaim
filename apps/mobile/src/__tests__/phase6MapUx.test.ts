import { describe, expect, it } from "vitest";
import type { TerritoryCell } from "../types/map";
import { formatPointsPerHour } from "../services/pointsFormatter";
import { formatRankMovement } from "../utils/rank";
import { DEFAULT_MAP_BBOX, formatBboxParam, regionToBbox, validateBbox } from "../utils/mapViewport";
import { filterCells, getCellBorderColor, getCellFillColor, getCellOpacity, getStatusLabel } from "../utils/mapStyles";

function cell(status: TerritoryCell["status"], owner_user_id: string | null = "dev-user"): TerritoryCell {
  return {
    h3_cell_id: `${status}-${owner_user_id ?? "none"}`,
    owner_user_id,
    owner_is_current_user: owner_user_id === "dev-user",
    display_owner_label: owner_user_id === "dev-user" ? "You" : owner_user_id ? "Other runner" : "Private",
    status,
    captured_at: null,
    protected_until: null,
    current_multiplier: 1,
    base_value: 1,
    points_per_hour: 1,
    lifetime_owner_count: 1,
    privacy_status: status === "private" ? "private" : null,
    boundary: [[13.4, 52.5]],
    center: { lat: 52.5, lng: 13.4 },
  };
}

describe("map viewport helpers", () => {
  it("converts region to bbox", () => {
    expect(regionToBbox({ latitude: 10, longitude: 20, latitudeDelta: 2, longitudeDelta: 4 })).toEqual({ minLng: 18, minLat: 9, maxLng: 22, maxLat: 11 });
  });

  it("validates good bbox", () => {
    expect(validateBbox(DEFAULT_MAP_BBOX)).toBe(true);
  });

  it("rejects inverted bbox", () => {
    expect(validateBbox({ minLng: 2, minLat: 1, maxLng: 1, maxLat: 2 })).toBe(false);
  });

  it("rejects out of range bbox", () => {
    expect(validateBbox({ minLng: -181, minLat: 0, maxLng: 1, maxLat: 2 })).toBe(false);
  });

  it("formats bbox param", () => {
    expect(formatBboxParam({ minLng: 1, minLat: 2, maxLng: 3, maxLat: 4 })).toBe("1,2,3,4");
  });
});

describe("map status styles", () => {
  it("formats all status labels", () => {
    expect(getStatusLabel("protected")).toBe("Protected");
    expect(getStatusLabel("vulnerable")).toBe("Vulnerable");
    expect(getStatusLabel("decayed")).toBe("Decayed");
    expect(getStatusLabel("private")).toBe("Private");
  });

  it("maps own cell to strong fill", () => {
    expect(getCellFillColor(cell("protected"))).toBe("#22c55e");
  });

  it("maps vulnerable other cell to accent fill", () => {
    expect(getCellFillColor(cell("vulnerable", "other"))).toBe("#f59e0b");
  });

  it("maps decayed cell to muted opacity", () => {
    expect(getCellOpacity(cell("decayed"))).toBeLessThan(0.3);
  });

  it("maps vulnerable border distinctly", () => {
    expect(getCellBorderColor(cell("vulnerable"))).toBe("#fde68a");
  });
});

describe("map filters", () => {
  const cells = [cell("protected"), cell("vulnerable", "other"), cell("decayed"), cell("private")];

  it("filters all without private", () => {
    expect(filterCells(cells, "all")).toHaveLength(3);
  });

  it("filters mine", () => {
    expect(filterCells(cells, "mine").every((item) => item.owner_is_current_user)).toBe(true);
  });

  it("filters vulnerable", () => {
    expect(filterCells(cells, "vulnerable")).toEqual([cells[1]]);
  });

  it("filters protected", () => {
    expect(filterCells(cells, "protected")).toEqual([cells[0]]);
  });

  it("filters decayed", () => {
    expect(filterCells(cells, "decayed")).toEqual([cells[2]]);
  });
});

describe("phase 6 formatting", () => {
  it("formats rank movement up", () => {
    expect(formatRankMovement(12, 9)).toBe("#12 -> #9 - Up 3 ranks");
  });

  it("formats rank movement down", () => {
    expect(formatRankMovement(9, 12)).toBe("#9 -> #12 - Down 3 ranks");
  });

  it("formats missing rank movement as hidden", () => {
    expect(formatRankMovement(null, 9)).toBeNull();
  });

  it("formats points per hour", () => {
    expect(formatPointsPerHour(1.234)).toBe("1.23 pts/h");
  });
});
