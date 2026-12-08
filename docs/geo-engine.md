# Geo Engine

## Route Cleaning

Input GPS points are sorted, deduplicated, checked for impossible isolated jumps, and converted into route metrics: distance, duration, moving duration, max speed, average speed, pause ratio, and GPS quality.

## Loop Detection

The engine accepts:

- normal closed loops
- irregular real-world loops
- self-intersecting routes where a valid polygon can be extracted

The engine rejects:

- open A-to-B routes
- out-and-back routes
- tiny loops below minimum area
- degenerate self-intersections

## Polygon Creation

Closed routes are converted to polygons. Self-intersecting routes use polygonization and choose the largest valid polygon for MVP. This is simplified and should be revisited with stronger multi-zone handling later.

## H3 Conversion

Valid polygons are converted to H3 cells using the configured resolution. Ownership scoring caps the number of cells scored per activity.

## Edge Cases

Phase 1.1 tests cover normal square loops, irregular park loops, open routes, out-and-back routes, GPS outliers, teleport jumps, unrealistic speed, walking/running minimums, bad GPS accuracy, figure-eight routes, tiny loops, large rural loops, privacy-zone placeholders, ownership protection, and decay boundaries.
