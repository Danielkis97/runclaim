# Offline Map Tiles

**Status:** Not implemented. `react-native-maps` (the library we use) does
**not** support offline tile caching out of the box — it always hits the
OS-level tile provider (Apple Maps on iOS, Google Maps on Android).

To deliver true offline maps we need to swap the map library.

## Option A — `@maplibre/maplibre-react-native` (recommended)

MapLibre is the open-source fork of Mapbox GL Native. It supports MBTiles
files and `offlineManager.createPack(...)` for bounded-region downloads.

Trade-offs:
- Big native dep — requires EAS Dev Build (no Expo Go support).
- Tile source: pick a free vector provider (Stadia Maps, MapTiler Free,
  OpenFreeMap) or self-host MBTiles on the backend.
- We'd rewrite NativeTerritoryMap + LiveTrackMap on top of MapLibre. The
  Polygon / Marker / Polyline APIs are similar but not identical — call it
  ~1 day of focused refactor.

Setup sketch:

```powershell
cd apps/mobile
npx expo install @maplibre/maplibre-react-native
npx expo prebuild
```

```typescript
import MapLibreGL from "@maplibre/maplibre-react-native";

MapLibreGL.setAccessToken(null);              // no token needed for free tile providers
MapLibreGL.offlineManager.createPack({
  name: "berlin-pack",
  styleURL: "https://api.maptiler.com/maps/streets-v2/style.json?key=YOUR_KEY",
  bounds: [[13.10, 52.34], [13.76, 52.68]],
  minZoom: 10,
  maxZoom: 16,
});
```

## Option B — Custom raster tiles via `react-native-maps` UrlTile

`react-native-maps` supports `<UrlTile/>` for custom tile servers. We could
host our own raster tile server (e.g. via tileserver-gl) and let the
device download tiles into the system HTTP cache. Not "true offline" — the
cache will be evicted under memory pressure — but works without swapping
the library.

```jsx
<UrlTile
  urlTemplate="https://tiles.runclaim.com/{z}/{x}/{y}.png"
  maximumZ={17}
/>
```

## Recommendation

Defer until the app actually ships to users who run in poor-coverage
areas. The MVP's "open the app, run a loop in the city" use case is
served fine by Apple/Google Maps.

When we tackle it, **Option A (MapLibre + Stadia Maps free)** is the
better long-term path because:
- Vector tiles cache cleanly into MBTiles bundles
- Stadia free tier permits commercial use up to 200 k requests/month
- We get true offline (Option B is best-effort)

## Related issues

- Health/Watch integration also needs an EAS Dev Build (see
  `docs/health-integration.md`). Both swaps are best done in the same
  cutover so we only EAS-build once.
