import { useMemo } from "react";
import { Polygon } from "react-native-maps";
import { PACE } from "../theme/paceline";
import type { Bbox, TerritoryCell } from "../types/map";

type LatLng = { latitude: number; longitude: number };

type Props = {
  bbox: Bbox | null;
  cells: TerritoryCell[];
  cellLimit?: number;
  // When the hex grid is the only thing on the map (e.g. live tracking on
  // an otherwise empty area) the default near-invisible 3 % fill makes it
  // look like the overlay isn't rendering. Pass `prominent` so the lines
  // are clearly visible.
  prominent?: boolean;
};

const SQRT3 = Math.sqrt(3);
const METERS_PER_LAT_DEGREE = 111_320;
const DEFAULT_LIMIT = 600;
// Matches backend H3_RESOLUTION = 10 (edge ~65.9 m at the equator). Single
// fixed value so the grid never resizes when the user zooms; the hex centres
// are anchored to absolute world coordinates and pan 1:1 with the native
// map (each polygon carries its own lat/lng).
const FIXED_EDGE_METERS = 66;
// Hide the JS background grid in a ~1-hex moat around every H3-captured
// cell. H3 cells rotate slightly per icosahedron face, so the axis-aligned
// JS grid can't tile cleanly with them; expanding each cell's hit-rect
// keeps the misalignment hidden without losing the grid for empty areas.
const KNOWN_CELL_BUFFER_DEG = 0.001;

/**
 * Faint hex grid overlay rendered as native react-native-maps polygons.
 *
 *  - Edge size is permanently FIXED_EDGE_METERS — never re-derived from the
 *    viewport. Same hex at the same world coordinate at every zoom level.
 *  - Hex centres are snapped to a global lat/lng grid (multiples of the
 *    column/row step) so panning never shifts the pattern.
 *  - If the viewport bbox would contain more than `cellLimit` hexes we
 *    return [] (no overlay) instead of stretching the grid to fit. The user
 *    just zooms in until the grid shows up.
 *
 * Backend cells passed in via `cells` skip the neutral hex underneath them
 * so the parent map's owner-coloured polygons paint cleanly on top.
 */
export function HexGridOverlay({ bbox, cells, cellLimit = DEFAULT_LIMIT, prominent = false }: Props) {
  const polygons = useMemo(() => {
    if (!bbox) return [];
    return buildHexGrid(bbox, FIXED_EDGE_METERS, cellLimit);
  }, [bbox?.minLat, bbox?.maxLat, bbox?.minLng, bbox?.maxLng, cellLimit]);

  if (polygons.length === 0) return null;

  const knownRects = cells.map((c) => {
    const r = boundingBoxOf(c.boundary);
    return {
      minLat: r.minLat - KNOWN_CELL_BUFFER_DEG,
      maxLat: r.maxLat + KNOWN_CELL_BUFFER_DEG,
      minLng: r.minLng - KNOWN_CELL_BUFFER_DEG,
      maxLng: r.maxLng + KNOWN_CELL_BUFFER_DEG,
    };
  });
  const fillColor = prominent ? "rgba(255,107,26,0.06)" : "rgba(245,242,238,0.03)";
  const strokeColor = prominent ? "rgba(255,107,26,0.55)" : PACE.border;
  const strokeWidth = prominent ? 1.5 : 0.4;

  return (
    <>
      {polygons.map((coords) => {
        const center = coords[0];
        if (knownRects.some((rect) => contains(rect, center))) return null;
        // Stable world-coordinate key so React reuses the SAME Polygon
        // instance for the SAME geographic hex across re-renders. Rounded
        // to 3 decimals (~111 m) so any sub-cell jitter from float math
        // doesn't change the key. FIXED_EDGE_METERS=66 means hex centres
        // are spaced ~99-114 m apart, so 3-decimal precision still
        // uniquely identifies every visible cell.
        const key = `${center.latitude.toFixed(3)},${center.longitude.toFixed(3)}`;
        return (
          <Polygon
            key={key}
            coordinates={coords}
            fillColor={fillColor}
            strokeColor={strokeColor}
            strokeWidth={strokeWidth}
          />
        );
      })}
    </>
  );
}

function buildHexGrid(
  bbox: Bbox,
  edgeMeters: number,
  limit: number,
): LatLng[][] {
  const centerLat = (bbox.minLat + bbox.maxLat) / 2;
  const centerLng = (bbox.minLng + bbox.maxLng) / 2;
  // Snap the reference latitude used for the lng-per-meter calculation to
  // a 1-degree world grid (~111 km). Without this, every viewport pan
  // changes rLng by a tiny amount (~1e-6°), the same hex gets new vertex
  // coordinates each render, and react-native-maps smoothly animates the
  // polygon — which the user sees as the "grid moving" bug. Snapping makes
  // the per-meter scale stable across any pan within the same degree-band.
  const referenceLat = Math.round(centerLat);
  const lngPerMeter = 1 / (METERS_PER_LAT_DEGREE * Math.cos((referenceLat * Math.PI) / 180));
  const latPerMeter = 1 / METERS_PER_LAT_DEGREE;

  const rLng = edgeMeters * lngPerMeter;
  const rLat = edgeMeters * latPerMeter;

  const colStep = 1.5 * rLng;
  const rowStep = SQRT3 * rLat;
  if (colStep <= 0 || rowStep <= 0) return [];

  // Pad the viewport by half its size on every edge so cells don't visibly
  // pop in/out at the edges as the user pans. The cells themselves stay at
  // their world coordinates — only the rendered SET expands.
  const padLng = (bbox.maxLng - bbox.minLng) * 0.5;
  const padLat = (bbox.maxLat - bbox.minLat) * 0.5;
  let paddedMinLng = bbox.minLng - padLng;
  let paddedMaxLng = bbox.maxLng + padLng;
  let paddedMinLat = bbox.minLat - padLat;
  let paddedMaxLat = bbox.maxLat + padLat;

  // Snap start to a multiple of step so the grid stays anchored to the world
  // (panning the map no longer shifts the hex centres around the viewport).
  let startLng = Math.floor((paddedMinLng - rLng) / colStep) * colStep;
  let startLat = Math.floor((paddedMinLat - rLat) / rowStep) * rowStep;
  let endLng = paddedMaxLng + rLng;
  let endLat = paddedMaxLat + rLat;

  // Hard cap: if the padded viewport would exceed `limit` cells, shrink the
  // rendered area to a centered square of cells until we fit. We always
  // render *something* — never bail out entirely, since the design wants
  // the grid sticky to the map at every zoom level.
  let expectedCols = Math.ceil((endLng - startLng) / colStep);
  let expectedRows = Math.ceil((endLat - startLat) / rowStep);
  if (expectedCols * expectedRows > limit) {
    // Pick the largest centered square that still fits the limit, then
    // re-snap to the world grid for consistency.
    const side = Math.floor(Math.sqrt(limit));
    const halfLng = (side / 2) * colStep;
    const halfLat = (side / 2) * rowStep;
    startLng = Math.floor((centerLng - halfLng - rLng) / colStep) * colStep;
    startLat = Math.floor((centerLat - halfLat - rLat) / rowStep) * rowStep;
    endLng = centerLng + halfLng + rLng;
    endLat = centerLat + halfLat + rLat;
  }

  // Derive the column index from the world-anchored startLng so the
  // odd/even row offset stays consistent. Using bbox.minLng here would
  // drift the offset pattern by one row whenever the bbox edge crossed a
  // column boundary — which is exactly the "grids swim while panning" bug.
  const colIndexAtStart = Math.round(startLng / colStep);

  const out: LatLng[][] = [];
  for (let lng = startLng, ci = 0; lng < endLng; lng += colStep, ci++) {
    const worldCol = colIndexAtStart + ci;
    const offset = ((worldCol % 2) + 2) % 2 === 1 ? rowStep / 2 : 0;
    for (let lat = startLat + offset; lat < endLat; lat += rowStep) {
      out.push(hexAround(lat, lng, rLat, rLng));
      if (out.length >= limit) return out;
    }
  }
  return out;
}

function hexAround(centerLat: number, centerLng: number, rLat: number, rLng: number): LatLng[] {
  const vertices: LatLng[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i;
    vertices.push({
      latitude: centerLat + Math.sin(angle) * rLat,
      longitude: centerLng + Math.cos(angle) * rLng,
    });
  }
  return vertices;
}

type Rect = { minLat: number; maxLat: number; minLng: number; maxLng: number };

function boundingBoxOf(boundary: Array<[number, number]>): Rect {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [lng, lat] of boundary) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  return { minLat, maxLat, minLng, maxLng };
}

function contains(rect: Rect, point: LatLng): boolean {
  return point.latitude >= rect.minLat && point.latitude <= rect.maxLat && point.longitude >= rect.minLng && point.longitude <= rect.maxLng;
}
