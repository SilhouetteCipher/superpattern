# Super Pattern

Field-based pattern generator that exports smooth, closed SVG curves for Plasticity/CAD.

Run: `python3 serve.py` in this folder, then open http://localhost:5173.

**How it works:** motif generators emit primitives (tapered strokes, bulbs, dots) → an implicit field blends them
(order-independent smooth union, clearance carve around dots) → sparse marching squares → vertices projected
onto the exact surface → G1 cubic Bézier fit (tolerance in mm) → SVG in mm units, absolute `M/C/Z` paths only.

**Controls:** double-click to drop a field point · drag point to move · drag the white grip to set radius ·
Delete removes · drag empty space to pan · scroll to zoom · R randomize · M mutate · N nodes · V field · F fit · ⌘Z / ⇧⌘Z.

Add new motifs in `js/generators.js` (registry: `SP.generators[id] = { schema, generate(p) }`); layout, field and export are shared.

**Generators:** Molecule · Dash Grid · Turing · Marble · Dot Grid · Carved · Polygon Ring · Line Paths ·
Glyph Grid · Op Art · Rays · Voronoi · Truchet · Halftone · Tile Grid · Shape Tiles · Capsule Grid · Knotwork ·
Spoke Ring · Line Hatch · Quad Grid · Tri Glyph · **Sci-Fi:** Hull Panels · Panel Lines · Hull Seams · Stepped Lines · Greebles · Hull Markings · Conduits · HUD Rings · Hex Plating · Readout
(plus the nightly Explorations tab). Presets are grouped by generator; "Coasters board" holds one preset per pin
(underlays in `ref/pins/`, kept local — they're other people's artwork). Sample exports: `exports/pins/`.

**Render** (any generator): *Outline* turns shapes into strokes of a set width; *Invert* cuts the pattern out of a
rectangular or circular blank (coaster-ready).

**3D mapping** (panel section of the same name): load a STEP body, project the current pattern onto one side
of it, and download STEP again — either the body with the pattern *cut out* (to a depth or right through), or
an *inlay*: body with pockets + the inlay that fills them, as two named parts (one combined file, or body and
inlay separately) for multi-colour printing. With *Seamless tile* on, the pattern repeats across the whole
target; otherwise it is placed once. *Largest flat face* keeps it on the biggest flat face of the chosen side
with an edge margin (a phone-case back); *Whole side* follows curved surfaces at a constant depth. The 3D view
previews the placement live; **Build 3D** does the real CAD work.

The CAD kernel (OpenCascade) runs locally behind `serve.py` and needs a one-off setup in this folder:
`uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r requirements-3d.txt`.
Everything else works without it. Code: `js/map3d.js` (view, panel, pattern trace), `step3d.py` (kernel worker,
one process per request), `serve.py` (`/api/3d/*`).

**Reference images** (`ref/`, used as underlays and pin thumbnails) aren't in the repo — they're other people's
artwork. The app works without them; drop your own images into `ref/pins/pinNN.jpg` to get the underlays back.
