# Sanitizing Real Traces

Real traces contain private GPS data. Do not commit them.

Safe regression fixture options:

1. Manually create a simplified synthetic trace reproducing the failure.
2. Remove user identity.
3. Shift coordinates by a fixed offset.
4. Reduce coordinate precision.
5. Shift timestamps while preserving intervals.
6. Preserve the behavior pattern:
   - GPS jump
   - bad accuracy
   - loop closure issue
   - duplicate timestamps
   - background gap

Sanitized fixtures can go in:

```text
fixtures/traces/regression/
```

Each regression trace should have an expected outcome in a manifest.
