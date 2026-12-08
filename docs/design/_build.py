"""Build a single self-contained paceline.html bundling every JSX file
from this directory plus React/ReactDOM/Babel from CDN.

Run with: python docs/design/_build.py
Outputs:
  - docs/design/paceline.html   (open offline in any browser)
  - docs/design/paceline.zip    (ZIP of the whole design folder for sharing)
"""
from __future__ import annotations

import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent

# Load order mirrors the existing index.html.
LOAD_ORDER = [
    "design-canvas.jsx",
    "ios-frame.jsx",
    "android-frame.jsx",
    "tweaks-panel.jsx",
    "shared.jsx",
    "claim.jsx",
    "paceline.jsx",
    "paceline-screens.jsx",
    "paceline-app.jsx",
    "paceline-postmap.jsx",
    "app.jsx",
]

# Note: we avoid the integrity= attributes used in the upstream index.html so
# the file Works(tm) when the user pins different versions or runs offline
# after a one-time fetch.
HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>RunClaim — PACELINE Design (self-contained)</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
<style>
  html, body { margin: 0; padding: 0; background: #f0eee9; font-family: 'Inter Tight', -apple-system, system-ui, sans-serif; }
  * { box-sizing: border-box; }
  #root { width: 100vw; height: 100vh; overflow: hidden; }
</style>
</head>
<body>
<div id="root"></div>

<template id="__bundler_thumbnail">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
  <rect width="200" height="200" fill="#0B0D12"/>
  <rect x="40" y="40" width="120" height="120" rx="22" fill="#FF6B1A"/>
  <g transform="translate(58,68) skewX(-18)">
    <rect x="0"  y="6"  width="10" height="36" rx="2" fill="#0B0D12"/>
    <rect x="14" y="3"  width="10" height="42" rx="2" fill="#0B0D12"/>
    <rect x="28" y="0"  width="10" height="48" rx="2" fill="#0B0D12"/>
    <rect x="42" y="-3" width="10" height="54" rx="2" fill="#0B0D12"/>
  </g>
</svg>
</template>

<script src="https://unpkg.com/react@18.3.1/umd/react.development.js" crossorigin="anonymous"></script>
<script src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.development.js" crossorigin="anonymous"></script>
<script src="https://unpkg.com/@babel/standalone@7.29.0/babel.min.js" crossorigin="anonymous"></script>
"""

TAIL = """
</body>
</html>
"""


def main() -> None:
    out_path = HERE / "paceline.html"
    zip_path = HERE / "paceline.zip"

    parts: list[str] = [HEAD]
    for name in LOAD_ORDER:
        src = HERE / name
        if not src.exists():
            raise SystemExit(f"missing: {src}")
        content = src.read_text(encoding="utf-8")
        # Inline <script> tags can't contain a literal `</script>`. Escape any
        # appearance — none expected in the current files, but cheap insurance.
        safe = content.replace("</script>", "<\\/script>")
        parts.append(
            f"\n<!-- ───────── {name} ───────── -->\n"
            f'<script type="text/babel" data-presets="react" data-source="{name}">\n'
            f"{safe}\n"
            "</script>\n"
        )
    parts.append(TAIL)

    out_path.write_text("".join(parts), encoding="utf-8")
    size_kb = out_path.stat().st_size / 1024
    print(f"wrote {out_path.relative_to(HERE.parent.parent)} ({size_kb:.1f} KiB)")

    # ZIP every source file in this directory (skip the bundled output and any
    # previous zips). Use ZIP_DEFLATED for a reasonable size.
    skip = {out_path.name, zip_path.name, "_build.py", "Test.zip"}
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(HERE.iterdir()):
            if path.is_file() and path.name not in skip:
                zf.write(path, arcname=path.name)
    zip_kb = zip_path.stat().st_size / 1024
    print(f"wrote {zip_path.relative_to(HERE.parent.parent)} ({zip_kb:.1f} KiB)")


if __name__ == "__main__":
    main()
