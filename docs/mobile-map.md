# Mobile Map

## Renderer

The mobile app uses `react-native-maps`:

- iOS → Apple Maps (`MKMapView`)
- Android → Google Maps

There is no Mapbox token, no `@rnmapbox/maps` dependency, and no API key required for MVP scale. The provider is selected automatically per-platform; the `mapType` toggle in user settings (`standard` / `satellite` / `hybrid`) feeds straight through to the native view.

## Data Flow

1. Map screen seeds its viewport from the user's last known region (or `DEFAULT_MAP_BBOX` for first launch).
2. `onRegionChangeComplete` debounces a request to `/map/cells` and `/map/summary` for the new bbox.
3. Cells are rendered as `Polygon` instances from backend-supplied H3 boundaries only; the client never synthesizes territory.
4. The cell-detail bottom sheet uses backend-safe fields (`owner_is_current_user`, `display_owner_label`, friendship/opt-in gates on usernames).

No exact GPS route geometry is ever exposed by the territory map. Polylines are only drawn on the live-tracking map (your own current activity) or on a route-detail screen for activities you own.

## Status Rendering

| State      | Treatment                                    |
|------------|----------------------------------------------|
| Mine       | orange fill, strongest opacity, solid border |
| Foreign    | red/orange fill, lower opacity               |
| Protected  | solid border accent                          |
| Vulnerable | highlighted border                           |
| Decayed    | muted opacity                                |
| Private    | muted/private treatment, label `Private`     |

Filter chips: `all` / `mine` / `vulnerable` / `protected` / `decayed`.

## Hex Grid Overlay

`HexGridOverlay` paints a faint background hex grid so the territory feels grid-quantised even in empty areas. Properties:

- Edge size is permanently `FIXED_EDGE_METERS = 66` (matches backend `H3_RESOLUTION = 10`). It never re-derives from the viewport, so the grid does not breathe as you zoom.
- Hex centres are snapped to a global lat/lng grid (multiples of the column / row step) so panning the map does not shift the pattern.
- The `lngPerMeter` calibration is anchored to `Math.round(centerLat)` (1° world bands), so sub-cell jitter from float math no longer animates polygon vertices on tiny pans (that was the "grid swims while panning" bug — fixed in commits `fe5081c` + `25e1353`).
- React `key`s are stable world-coordinates (`lat.toFixed(3),lng.toFixed(3)`), so the same geographic hex re-uses the same `Polygon` instance across re-renders.

### Moat around captured cells

H3 cells are not axis-aligned in lat/lng — they rotate slightly per icosahedron face. A pure-JS axis-aligned hex tiler can never match that rotation exactly. To prevent visible misalignment, `HexGridOverlay` expands every captured cell's bounding rect by `KNOWN_CELL_BUFFER_DEG ≈ 0.001°` (~110 m) and skips any background hex whose centre falls inside the expanded rect. The result is a ~1-hex moat around every captured cell, so the JS grid stays one ring away from H3-rendered polygons.

If no captured cells are visible (e.g. empty area, live tracking), the background grid fills the viewport normally.

### Prominent mode

The live-tracking map (`LiveTrackMap`) renders the hex grid in **prominent** mode — `prominent` prop sets stroke colour to orange and stroke width to `1.5`, so the grid is clearly visible against the otherwise empty live-tracking map. The same world anchoring + moat logic applies.

## Fallback Behavior

- No cells in viewport → `No claimed territory in this area yet.`
- Backend failure → `Territory map unavailable. Try again later.`
- Web target → `react-native-maps` is native-only; the web build shows an instructional placeholder.

The mobile client never synthesizes territory cells.
