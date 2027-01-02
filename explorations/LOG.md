# Explorations log

Generators added by the scheduled `superpattern-explorations` task. One per run; each lives in `js/<id>.js`
and appears under the **Explorations** tab. Sample exports: `explorations/<id>.svg`.

---

## 2026-10-14 — `knotwork` · Knotwork

**Territory:** Celtic knotwork (pattern tradition / grid construction rules).

**Idea.** The grid-and-breaks construction for Celtic plaits (George & Iain Bain's method, as explained by
Andrew Glassner and taught via Andy Sloss's grid). A lattice of crossing sites sits at the midpoints between
primary grid dots; strands run diagonally from site to site. At each site the two strands either cross, or a
*break* — a wall along a grid line, horizontal or vertical — turns both strands back on themselves. The
board edge is always a wall, so every strand closes into a loop. Over/under alternates along every strand:
the column parity of the site decides which diagonal family is on top, and walls on grid lines preserve the
alternation. In the relief, the under-strand is cut back around each crossing so the bands read as woven
with a real gap.

**How the code realises it.** `generateBoard` builds the site lattice (i+j odd on a 2·cols × 2·rows integer
grid, so corners are never sites), assigns a wall to each site from the chosen break pattern (random breaks,
panels, nested rings, or a plain plait, mirrored for symmetry; field points add extra breaks), then traces
each strand as a permutation cycle over (site, port) states. Crossings are straight diagonals; turns are a
single symmetric cubic between link midpoints with handles along the diagonals (G1 with the straight runs),
its depth capped so the apex stays half a strand plus half the gap off the wall. Under-crossings are removed
by arc length (strand width + gap), splitting each loop into round-capped strokes; uncrossed loops stay
closed. Output is strokes only, so the shared field/contour/Bézier pipeline gives clean closed outlines.

**Params.** Grid: `cols`, `rows`, `margin` · Breaks: `pattern` (random / panels / rings / plait),
`density`, `period` (panel size), `doors` (gaps in panel/ring walls), `hBias`, `symmetry`
(none / mirror / quad), `seed` · Strand: `width` (× strand spacing), `gap` (mm at crossings and walls),
`sharp` (turn sharpness), `fillet` · Field points: `fieldBreak`, `fieldWidth`.

**Presets.** Knotwork (random breaks, quad symmetry) · Knot panels (8×8, walled 2×2 panels with doors) ·
Knot rings (nested rectangular walls with doors, softer turns).

**Inspiration.**
- https://www.thinkythings.org/knotwork/knotwork-sloss.html (Andy Sloss' grid-tile method)
- https://parabola.unsw.edu.au/sites/default/files/2024-02/vol58_no1_7.pdf (Bain grid method, as explained by Glassner)
- https://dspace.zcu.cz/bitstream/11025/10604/1/Doyle.pdf (Celtic Canvas: computational knotwork)
- https://woodworkersinstitute.com/?p=58350 (Celtic relief carving: the target look for a relief)

---

## 2026-10-15 — `hankin` · Hankin Stars

**Territory:** Islamic geometric star patterns / girih strapwork (construction rule, not knotwork).

**Idea.** E. H. Hankin's "polygons in contact" method, as formalised by Craig Kaplan. Start from a tiling
by regular polygons. From the midpoint of every edge, send two rays into each adjacent tile, each leaning
away from the edge by a *contact angle* θ. Each ray stops where it meets its partner from the neighbouring
edge of the same tile, so every tile corner grows one star point; then the tiling is erased. Because both
tiles use the same θ at a shared midpoint, the rays continue straight across the edge, and the bands run
unbroken through the lattice: squares give 8-fold stars, 4.8.8 gives the classic octagon stars, 4.6.12 and
3.12.12 give 12-fold rosettes. Kaplan's *contact offset* δ splits each midpoint into two points so a tile's
two rays from one edge cross in an X (doubled, interlaced-looking strapwork). Sweeping θ across the board
gives a Huff-style parquet deformation that morphs one star family into another.

**How the code realises it.** `generateBoard` places six periodic tilings (square, hex, 4.8.8, 3.6.3.6,
4.6.12, 3.12.12), each defined as lattice vectors plus regular polygons (n, centre, rotation) at edge length
1, scaled to `size` mm, rotated, and repeated to cover the board. For each tile corner it intersects the two
inward rays (θ evaluated at each edge midpoint from base angle + linear sweep + field points); if the rays
are near-parallel or miss, it falls back to the closed-form meeting point on the corner bisector,
`d = (1+δ)·(L/2)·sin θ / sin(θ + α/2)`. Each star point becomes one 3-point stroke (S1 → P → S2) of constant
band radius; optional tile edges are deduped and added as thinner strokes. The shared field smooth-unions
crossings and joins, and the margin rectangle clips the board edge flat.

**Params.** Tiling: `tiling`, `size` (edge mm), `rotate`, `margin` · Stars: `angle` (contact angle),
`delta` (contact offset), `sweep` (θ change across board), `sweepDir` · Bands: `width` (mm), `frame`
(keep tile edges), `frameW`, `fillet` · Field points: `fieldAngle`.

**Presets.** Hankin stars (4.8.8, θ 67.5°) · Rosette lattice (4.6.12 dodecagon rosettes) · Star sweep (hex,
offset 0.22, θ sweeping 52° ± 16° left→right).

**Inspiration.**
- https://cs.uwaterloo.ca/~csk/publications/Papers/kaplan_2005.pdf (Kaplan, Islamic Star Patterns from Polygons in Contact)
- https://archive.bridgesmathart.org/2008/bridges2008-21.html (Hankin's polygons-in-contact grid method, Bridges 2008)
- https://arxiv.org/pdf/1809.09270 (Next Generation of Star Patterns — limits of the method)
- https://en.wikipedia.org/wiki/Islamic_geometric_patterns (girih and carved strapwork traditions)

---

## 2026-10-16 — `spacefill` · Space Fill

**Territory:** Space-filling curves / Lindenmayer systems (fractal curve construction, not a tiling or knot).

**Idea.** The classic space-filling curves (Hilbert, Moore, Peano, and Gosper's hexagonal "flowsnake"),
each defined as an L-system rewrite rule and walked by a turtle on a unit grid, then drawn as one wide,
winding band. The Moore curve is the closed-loop relative of Hilbert's, so its band is a single closed ring
that splits the board into two interlocking combs. That gives the figure/ground ambiguity explored in Bridges
papers on Peano tilings, and it works well as an inlay or a cut-out. Corners are rounded so the meander reads
as one smooth groove, not a staircase. Optional parallel tracks double the band into a channel. Seeded
breaks cut it into runs, which suits the flowsnake.

**How the code realises it.** `generateBoard` rewrites the axiom `order` times (capped per curve: Hilbert 6,
Moore 5, Peano 3, Gosper 4 so the pitch stays printable). A turtle turns 90° (60° for Gosper) and emits
unit-step vertices. The path is rotated and scaled so the curve plus half a pitch fits the board minus the
margin. Each corner is replaced by a quadratic blend whose control point is the corner, cut back
`corner × ½ pitch` along both legs (G1 with the straight legs; corner = 1 turns every U-turn into a smooth
arch). Repeated points are dropped so offsets stay defined. Closed curves wrap the first and last corner.
Seeded breaks remove single steps; runs shorter than `minRun` are dropped, so there are no tiny islands.
Tracks are miter-offset copies, with spacing limited so the outer tracks stay clear of the next run. When a
track would come out under ~0.6 mm, the generator falls back to fewer tracks. Width is a fraction of the
pitch, scaled by a linear gradient and by field points. Radius never drops below 0.3 mm (0.6 mm wide). Output
is strokes only.

**Params.** Curve: `curve` (hilbert / moore / peano / gosper), `order`, `rotate`, `margin` · Band: `width`
(× pitch), `corner`, `tracks`, `trackGap`, `fillet` · Breaks: `breaks`, `minRun`, `seed` · Swell: `grad`,
`gradAngle`, `fieldWidth`.

**Presets.** Moore loop (order 4, one closed band) · Hilbert tracks (order 4, twin parallel tracks, fully
rounded) · Flowsnake runs (Gosper order 3, broken into runs, width swelling upward).

**Inspiration.**
- https://archive.bridgesmathart.org/2008/bridges2008-123.html (Peano-curve tilings with Escher-like foreground/background ambiguity)
- https://archive.bridgesmathart.org/2024/bridges2024-319.html (The Art of Space-Filling Domino Curves)
- https://arxiv.org/pdf/1311.2868 (the complete set of homogeneous 2D Hilbert curves: variants and textures)
- https://hackage-origin.haskell.org/package/spacefill (Hilbert / Moore / Peano / Gosper generators; Moore as the closed variant)
- https://creators.vice.com/en/article/53wye5/machine-draws-famous-mathematicians-with-the-math-they-invented (Will Gallia's pen-plotted space-filling portraits)

---

## 2026-10-17 — `maze` · Maze

**Territory:** Mazes and labyrinths (graph-carving algorithms on square and polar grids, not a tiling, knot or curve).

**Idea.** A perfect maze is a spanning tree of a grid of cells: there is exactly one route between any two
cells. Jamis Buck's "growing tree" carver covers a family of algorithms with one rule. Keep a list of active
cells, take one, carve into a random unvisited neighbour, and drop the cell when it has none. Always taking
the newest cell gives the recursive backtracker (long, winding corridors). Taking a random one gives a
Prim-like maze (short, bushy dead ends). The same carver runs on a circular *theta* grid: concentric rings
whose cell counts double outward whenever the cells grow about twice as wide as they are tall, so cells
stay roughly square. Braiding knocks dead ends through into loops. For relief work the useful property is
that the walls of a perfect maze form one tree hanging off the frame, so the wall relief is one connected
piece. Drawn the other way round, the passage tree itself becomes a branching, coral-like shape.

**How the code realises it.** `generateBoard` builds a neighbour graph (square: E/S/W/N; theta: cw/out/ccw/in,
with ring counts `n_i = n_{i-1}·round(2πi / n_{i-1})`) and runs the growing tree with a seeded RNG.
`branch` is the chance of picking a random active cell instead of the newest. `straight` is the chance of
carving on in the direction the cell was entered. `braid` links a fraction of dead ends to a neighbour,
preferring another dead end. In *Walls* mode, square walls are merged into collinear runs along each grid
line (with per-cell vertices so width can vary). Theta walls become arc runs on each ring radius (sampled at
≤2 mm chords; a fully closed ring becomes one closed loop) plus radial walls on each cell's ccw side. The
round stroke caps give rounded wall ends, and the field's smooth union fillets the T-junctions. *Passages*
mode draws the carved links between cell centres; theta links run along ring midlines and drop radially to
the parent ring. Doors open the left and right frame (square) or one outer cell (theta, with the centre as
the goal). Wall radius is `width × cell / 2`, swelled by field points, clamped to 0.85 of the cell (so
corridors never close) and to at least 0.3 mm. Output is strokes only.

**Params.** Grid: `grid` (square / theta), `cols`, `rows` (rings for theta), `margin` · Carve: `branch`,
`straight`, `braid`, `doors`, `seed` · Draw: `draw` (walls / passages), `width` (× cell), `fillet`,
`fieldWidth`.

**Presets.** Maze (15×15 square, backtracker-ish, walls with entrance and exit) · Theta maze (10 rings,
straighter corridors) · Maze coral (18×18 passages, branchy, lightly braided, thick filleted tree).

**Inspiration.**
- https://educative.io/courses/mazes-for-programmers/understanding-polar-grids (Buck's polar/theta grid subdivision)
- https://rubyevents.org/talks/twisty-little-passages (Jamis Buck, "Twisty Little Passages": hex, polar and other cell shapes)
- https://pypi.org/project/the-maze-py/ (port of the Mazes for Programmers algorithms and grids)
- https://history.siggraph.org/?p=115338 (Xu & Kaplan, Image-guided maze construction: mazes as tone and texture)
- https://pzwiki.wdka.nl/mediadesign/User:Alessia/Pen_plot_this_maze!‧ (plottable maze generator, the mazes-as-artefacts angle)

---

## 2026-10-18 — `streamlines` · Streamlines

**Territory:** Flow fields / scientific flow visualisation (evenly spaced streamline placement, not a tiling, knot, curve or maze).

**Idea.** Tyler Hobbs-style flow fields drawn with Jobard & Lefer's 1997 evenly-spaced-streamlines algorithm,
so the curves never overlap and are spaced evenly across the board. The vector field is designed, not
random: a uniform drift plus a few seeded singularities. Each singularity is a source or sink rotated by a
*spin* angle toward a vortex, so 0° gives magnet-style field lines, 90° gives whirlpools and anything in
between gives spirals. A smooth noise field twists the direction on top. Lines start and stop where the flow
converges or diverges, which gives the fingerprint and wood-grain look. Field points add extra vortices you
can drag around. For relief work, each line is a band that thins wherever a neighbour comes close, so there
is always a minimum gap between bands, and the free ends taper like brush strokes.

**How the code realises it.** `generateBoard` builds `vel(x, y)` = drift + Σ singularities (radial unit
vector rotated by spin, magnitude `s·L / (r + core) `) + field-point vortices, then rotates it by
`noise·π·n(x, y)` (seeded quintic gradient noise). The greedy Jobard–Lefer loop goes like this. Trace a
streamline both ways from a seed with midpoint RK2 (step ≤ 1 mm). Stop at the margin, near a singularity,
within `test × spacing` of another line (uniform-grid lookup), or on self-approach. If a line returns to its
own start with the same heading, it closes into a ring. New seeds are tried one spacing to either side of
every finished line. When the queue drains, the board is scanned in seeded random order for holes to restart
from. Lines shorter than 2.5 spacings are dropped. Band radius per point is
`min(width·spacing/2, (d_nearest − gap)/2)`, lightly smoothed and never above that bound. Open ends get a
sine taper over `taper` mm. Points thinner than 0.3 mm radius (0.6 mm wide) are trimmed, splitting the band
there, and short leftovers are discarded, so there are no hairlines or specks. Centrelines stay inside
margin + band radius, so nothing is clipped. Output is strokes only.

**Params.** Flow: `field` (mixed / swirl / dipoles / noise), `count`, `spin`, `flow` (drift), `angle`,
`noise`, `seed` · Lines: `spacing` (mm), `test` (stop distance × spacing), `margin` · Band: `width`
(× spacing), `taper` (mm), `gap` (min mm), `fillet` · Field points: `fieldSpin` (points → vortex strength).

**Presets.** Streamlines (three mixed singularities with spin 70°: fingerprint whorls in a drift) · Flow drift
(noise only: Hobbs-style combed grain with long tapers) · Magnet lines (two dipole pairs, spin 0°: iron-filing
field lines).

**Inspiration.**
- https://www.tylerxhobbs.com/words/flow-fields (Tyler Hobbs, Flow Fields: the generative-art technique)
- https://www.cg.tuwien.ac.at/courses/Visualisierung1/2015W/exercises/Streamlines_Jobard&Lefer.pdf (Jobard & Lefer, evenly spaced streamlines)
- https://github.com/The-Erebor-Foundry/lefer (library for non-overlapping, evenly spaced flow-field curves)
- https://se.mathworks.com/matlabcentral/fileexchange/59476-evenly-spaced-streamlines (tapered evenly spaced streamline styles)
- https://infiniteimages.toledomuseum.org/?p=431 (Fidenza: flow-field curves as finished artwork)

---

## 2026-10-19 — `multigrid` · Multigrid

**Territory:** Quasicrystal / aperiodic rhombus tilings (de Bruijn's multigrid dual method; the quasi-periodic
cousin of the periodic strapwork in Hankin Stars, built by a wholly different rule).

**Idea.** N. G. de Bruijn showed that a Penrose rhombus tiling is the dual of a *pentagrid*: five families of
equally spaced parallel lines at 72° to each other, each shifted by an offset γ. Every crossing of two lines is
one rhombus, and the four cells round the crossing are its four corners. Because the construction only needs
the star of line directions, the same rule gives the whole family of n-fold quasicrystal tilings: 4 families
at 45° give the Ammann–Beenker squares and 45° rhombi, 6 at 30° the twelvefold tiling, 7 and 9 the odd-fold
ones, and 3 at 60° the periodic rhombille as a sanity check. Equal offsets of ½ give an exact 2n-fold centre
(the classic Penrose "cartwheel" look); other equal offsets give the generalised Penrose tilings, and a little
seeded scatter breaks the symmetry into an irregular but still matched pattern. The angle class of each
rhombus (which pair of families made it) is known, so fat-only, thin-only or alternate-class selections pick
out the stars and rings that are hidden in the full tiling. For relief work every tile is inset by half a gap
and its corners rounded, so the result is a field of closed convex pads; the edge mode draws the same tiling
as one strapwork lattice.

**How the code realises it.** `generateBoard` builds n unit vectors e_m at angles 2π·m/s (n = s for odd s,
s/2 for even s), draws offsets γ_m = shift + scatter·(seeded ±½), and for every family pair (i, j) and every
line pair (k_i, k_j) within reach solves the 2×2 system for the crossing z. The rhombus corners are
Σ_{m≠i,j} ⌈z·e_m − γ_m⌉·e_m + (k_i + a)·e_i + (k_j + b)·e_j for a, b ∈ {0, 1}, scaled by the edge length and
placed about the (movable) tiling centre. The reach uses f(z) ≈ (n/2)·z to cover the board's farthest corner.
*Tiles* mode keeps the chosen classes (or a seeded fraction), insets each rhombus by gap/2 plus the field
shrink, drops any whose remaining inradius is under 0.5 mm, and makes its SDF as an exact convex-polygon
distance of the shrunk core minus the corner radius (a tile the radius swallows becomes a disc). Tiles are
binned by edge length so the field evaluation looks at ≤ 9 bins, and the whole set is clipped to a rounded
board rectangle or a circle with a soft max. *Edges* mode dedupes the rhombus edges by rounded endpoints and
emits each as a band of constant radius, clipped by the shared margin rectangle or trimmed to the circle.

**Params.** Grid: `fold` (5 Penrose / 6 rhombille / 7 / 8 Ammann–Beenker / 9 / 11 / 12 / 16), `size` (edge mm),
`rotate`, `shift` (grid offset), `scatter`, `centreX`, `centreY`, `seed` · Tiles: `draw` (tiles / edges),
`select` (all / fat / thin / alternate / random), `fill`, `gap`, `round`, `width` (band mm), `fillet` ·
Board: `outline` (board / circle), `margin`, `edgeRound`, `fieldShrink`.

**Presets.** Penrose tiles (5-fold, offset ½: tenfold cartwheel of rounded rhombi) · Ammann stars (8-fold,
thin rhombi only in a circle: eight-point stars) · Twelvefold strapwork (12-fold edge lattice) · Sevenfold
scatter (random offsets, 70 % of tiles kept, soft corners: a pebble mosaic).

**Inspiration.**
- https://ar5iv.labs.arxiv.org/html/2004.10128 (multigrid construction of n-fold rhombus tilings; offset conditions for regularity and global symmetry)
- https://www.ams.org/featurecolumn/archive/ribbons.html (AMS feature column: Penrose tilings and de Bruijn's pentagrid duality)
- https://physics.emory.edu/~weeks/software/exquasi.html (Eric Weeks' generalised dual method program and pictures)
- https://physicsworld.com/a/islamic-quasicrystals-predate-penrose-tiles/ (Lu & Steinhardt: girih tiles and Penrose-like patterns at Darb-i Imam)
- https://mathematicians.org.uk/projects/penrose-tiles/ (laser-cut Penrose tiles in oak and walnut: the relief/cut-out angle)
- https://github.com/jesusfreke/pynrose (pynrose: Penrose tilings as SVG for laser and CNC)

---

## 2026-10-20 — `guilloche` · Guilloché

**Territory:** Guilloché / rose-engine "engine turning" (ornamental-turning craft rule; concentric but built by a
phased-cam construction, unlike the radial Rays/Spokes/Polygon Ring motifs or the concentric Op Art stripes).

**Idea.** A rose engine rocks the workpiece against a *rosette* cam while it turns, so the cutter traces a lobed
circle r(θ) = R + A·cos(n·θ + φ). The pattern is cut one pass at a time: each pass steps the radius out by one
*pitch* and the index plate shifts the rosette's phase by a fraction of a lobe. The whole look comes from how
that phase is indexed. Advancing it by a fixed fraction every pass twists the lobes into spirals; alternating by
half a lobe makes neighbouring passes bulge into each other so the space between them breaks into the lattice
of grains called *barleycorn* (grain d'orge); cutting every pass twice, phased a little either side of the
barleycorn phase, chains lenses along each ring for a *basketweave*. Deeper cams toward the rim are a linear
amplitude ramp, and the eccentric offset-circle guilloché of watch dials is a centre that walks across the
passes.

**How the code realises it.** `generateBoard` counts the passes that fit (inscribed circle inside the margin,
or out to the far corner with the margin rectangle as `clip` for board fill) and emits each pass as one closed
polyline of constant radius `width / 2` (chords ≤ 0.7 mm, ≥ 16 samples per lobe). Lobe shaping is
sign(c)·|c|^q with q = e^(1.2·sharp), which keeps the zero crossings and extrema in place while pointing or
squaring the lobes. The amplitude of each pass is `amp × pitch` times the ramp, capped at 0.3 of the lobe's arc
length so the innermost passes stay gently waved instead of folding into a spiky knot; field points scale it
locally. Phases: phased = k·step·2π, barleycorn = (k mod 2)·π, crossed = barleycorn ± step·2π. The band is
capped at 0.8 pitch so passes never weld into a disc, and the centre drift is capped so the bunched side keeps
≥ 0.8 mm between bands. Output is strokes only, so the field's smooth union fillets every crossing and the
G1 Bézier fit gives closed curves.

**Params.** Rosette: `pattern` (phased / barleycorn / crossed), `lobes`, `amp` (× pitch), `sharp`,
`phaseStep` (lobes per pass), `rotate` · Passes: `pitch` (mm), `rIn`, `fit` (circle / board), `margin`,
`ampRamp`, `drift` (mm) · Band: `width` (mm), `fillet` · Field points: `fieldAmp`.

**Presets.** Barleycorn (12 lobes, half-lobe alternation: the grain lattice) · Rose engine twist (8 pointed
lobes phased 0.07 lobe per pass with the amplitude ramping outward) · Basketweave (16 lobes cut twice at
±0.14 lobe, filling the board) · Eccentric dial (6 soft lobes alternating, centre drifting 14 mm).

**Inspiration.**
- https://en.wikipedia.org/wiki/Rose_engine_lathe (rosette cam + rocking headstock = Spirograph in metal)
- https://barringtonwatchwinders.com/pages/guilloche (rosette count, amplitude, click-plate indexing between passes)
- https://www.the-sot.org/Forum/Q.A._RoseEngine_Basketweave_Barleycorn.pdf (Society of Ornamental Turners: phase the rosette by a half, quarter or third of a bump between rows for basketweave and barleycorn)
- https://MathWorld.Wolfram.com/GuillochePattern.html (guilloché as nested sinusoids between inner and outer envelopes)
- https://www.creighton.edu/fileadmin/user/archives/docs/RiggeSJCuspidalRosettes.pdf (Rigge 1919, the rosette as the polar curve a + b·sin nθ with an initial phase)
- https://community.carbide3d.com/t/guilloche-spirograph-vector-generator/20227 (CNC makers hunting for a vector guilloché generator: the cut-out/relief angle)

---

## 2026-10-21 — `chladni` · Chladni

**Territory:** Acoustics / cymatics — the sand figures of a vibrating plate (a physics rule: nodal lines of
standing-wave modes; not a tiling, knot, curve, maze, flow field or lathe construction).

**Idea.** Bow a plate dusted with sand and the grains hop off the moving antinodes and settle along the nodal
lines, the still curves of the standing wave. For a rectangular plate the (n, m) mode is a product of cosines
(free edges) or sines (pinned edges), and the classic centre-driven Chladni figures are the *difference* of a
mode and its transpose: cos(nπx/W)·cos(mπy/H) − cos(mπx/W)·cos(nπy/H) = 0. One `mix` knob slides from that
difference (−1) through the single mode (0, a plain grid of cells) to the sum (+1). A circular plate clamped at
its rim has modes J_n(z·r/R)·cos(nθ) with z the m-th zero of the Bessel function J_n — n nodal diameters and
m − 1 nodal circles — mixed with the transposed (m, n) mode the same way. The figure is drawn three ways: the
nodal *lines* as sand ridges of a set width, the *plates* between the lines inset by a set gap, or every other
plate (one sign of the mode).

**How the code realises it.** `generateBoard` returns an `evalFn` (implicit field) rather than primitives.
The mode f(x, y) is evaluated on the plate inside the margin (so the plate's own edges are the board outline:
a rounded rectangle or the inscribed circle). J_n is computed by Bessel's integral with a midpoint rule
(spectrally convergent, sample count ∝ n + x), the zeros by scan-and-bisect, and the radial profile is
tabulated on 1024 samples and interpolated so the marching grid stays cheap. Dividing f by its numerical
gradient, f/|∇f| (central differences, 0.04 mm step, capped at ±60 mm), gives an approximate signed distance
in mm to the nodal set; lines are |d| − w/2, plates are g/2 − |d|, alternate plates g/2 − d. Near a crossing
f ≈ x·y so this pseudo-distance rounds every plate corner and band junction on its own; the outline is
combined by smooth max with the `fillet`, and field points add to f (`fieldWarp`) to bend the nodal lines
locally. Degenerate inputs are clamped: n = m drops the mix (the difference form would vanish everywhere),
pinned edges force n, m ≥ 1, and the (0, 0) flat plate becomes (0, 1).

**Params.** Plate: `plate` (free / pinned / circle), `n`, `m`, `mix`, `rotate` (circle) · Draw: `draw`
(plates / lines / alt), `width` (mm), `gap` (mm), `fillet` · Board: `margin`, `edgeRound`, `fieldWarp`.

**Presets.** Chladni plates (free 5 × 2 difference, plates with a 2.6 mm gap) · Sand lines (7 × 2 difference
as 2.4 mm nodal ridges) · Drumhead (circle, 6 diameters and 4 rings, alternate plates: a dartboard of wedges)
· Pinned lattice (sin modes 4 × 6 summed, plates with a 3 mm gap and 12 mm board corners).

**Inspiration.**
- https://paulbourke.net/geometry/chladni/ (square-plate difference equation, free-plate product form, circular plate J_n(Kr)·cos nθ with K = Z_nm/R)
- https://barbegenerativediary.com/en/tutorials/how-to-create-a-chladni-figure-with-processing/ (the cos·cos − cos·cos nodal equation as a generative sketch)
- https://en.wikipedia.org/wiki/Cymatics (sand settling on the nodal lines; plate shape and frequency set the figure)
- https://www.raster.art/artwork/interference-by-phaust/about (Interference: a generative series built on the Chladni equations)
- https://vbn.aau.dk/en/publications/the-chladni-wall (The Chladni Wall: 2D Chladni patterns turned into relief sculpture)
- https://elysiatools.com/en/visualizations/chladni-cymatics-plate (interactive square/circular plate explorer)

## 2026-10-22 — `hitomezashi` · Hitomezashi

**Territory:** Japanese sashiko embroidery — hitomezashi, the "one-stitch" running-stitch rule (a textile
construction rule with a recent mathematical literature; not a tiling, knot, curve, maze, flow field, lathe
construction or plate mode).

**Idea.** Every grid line carries a single bit. Along the line the running stitch covers every other unit
segment, and the bit says which parity it starts on. Where lines cross, each lattice point ends up with exactly
one stitch in every direction, so on the square grid the stitches chain into forced staircase strands (every
lattice point is an L-turn, never a crossing) that close into loops or run off the board, and the regions they
bound are 2-colourable — the classic two-tone embroidery read: colour(i, j) = i·j + Σv + Σh + i + j (mod 2) flips
exactly where a stitch is crossed. On the triangular grid three line families meet at every lattice point, so the
strands branch into nets and the regions become a crazy paving of triangles, trapezia and hexagonal cells. The
bits come from a seeded coin with a chosen share of 1s, a mirrored coin (lines k and −k−1 share a bit, so the
pattern is symmetric about both board axes), a word (vowels = 1, as in Ayliean MacDonald's Numberphile
demonstration), or the digits of π (odd = 1).

**How the code realises it.** `generateBoard` returns an `evalFn` (implicit field) like Chladni. The grid is
centred on the board (square lines at (k + ½)·cell so the centre is a cell; triangular lines through the centre,
spaced cell·√3/2) and may be rotated; bit arrays are built per line family over the index range that covers the
board's corners, so rectangular boards work. The field is an exact distance to the stitch set: for a point only
the two nearest lines of each family matter, and on a line only the unit segment under the point and its two
neighbours (alternation guarantees one of them is a stitch). A polynomial smooth-min between the families
(`round`, mm) rounds the convex corners of every region, while the inset gap rounds the concave ones; the result
is clamped at zero so the two-colour read stays continuous across a stitch. Draw modes: regions of one colour
(g/2 − colour·d, with `swap` picking the other class; triangular grids fall back to every region since odd-degree
vertices can't be 2-coloured), every region inset (g/2 − d), or the strands themselves (d − w/2), optionally
broken into individual stitches by pulling each stitch end back by (gap + w)/(2·sin θ/2) so the clear distance
between round caps is exactly `stitchGap`. Field points widen the strands / gaps (`fieldGain`), and the plate's
rounded-rectangle outline is combined by smooth max.

**Params.** Grid: `grid` (square / triangle), `cell` (mm), `angle` · Stitch bits: `source` (random / mirror /
word / pi), `word`, `ratio`, `shift`, `seed` · Draw: `draw` (regions / cells / strands), `swap`, `gap`, `width`,
`stitchGap`, `round` · Board: `margin`, `edgeRound`, `fillet`, `fieldGain`.

**Presets.** Hitomezashi (seeded coin, 9 mm stitches, two-colour regions) · Vowel regions (bits from the word
HITOMEZASHI, 7.5 mm) · Running stitch (π digits, strands broken into 12 mm dashes with a 1.4 mm gap) · Mirrored
sashiko (mirrored coin, every region inset, symmetric) · Triangle net (triangular grid, branching strands).

**Inspiration.**
- https://numberphile.com/videos/hitomezashi-stitch-patterns (Ayliean MacDonald: the rule, bits from vowels and digits of π, the triangular-grid extension)
- https://arxiv.org/abs/2201.03461 (Defant & Kravitz, Loops and Regions in Hitomezashi Patterns: forced strands, 2-colourable regions, loop statistics)
- https://arxiv.org/abs/2208.14428 (Extensions of Hitomezashi Patterns: triangular grid, long-stitch variants)
- https://arxiv.org/abs/2208.12580 (Seaton & Hayes, Mathematical specification of hitomezashi designs: binary-word encoding and duality)
- https://archive.bridgesmathart.org/2024/bridges2024-227.pdf (Attainable symmetry in generalized hitomezashi patterns — the mirrored-bit construction)
- https://resources.wolframcloud.com/FunctionRepository/resources/HitomezashiStitchPattern/ (odd/even parity per line as a generator input)

---

## 2026-10-23 — `hyperbolic` · Hyperbolic

**Territory:** Hyperbolic geometry — regular {p, q} tilings of the Poincaré disc, the construction behind Escher's
Circle Limit woodcuts (a reflection-group rule; not a Euclidean tiling, knot, curve, maze or flow).

**Idea.** In the hyperbolic plane any regular polygon tiles with any vertex valence as long as (p − 2)(q − 2) > 4:
heptagons three to a vertex, pentagons four to a vertex, squares five or six to a vertex. Drawn in the Poincaré
disc, straight lines become circular arcs that meet the rim at right angles and congruent tiles shrink toward the
rim, so infinitely many fit in one circle. The construction is the (2, p, q) triangle group: one right triangle
with angles π/p (tile centre), π/q (tile vertex) and π/2 (edge midpoint) is reflected across its own sides, over
and over, and the copies tile the disc without gaps. Its hypotenuses are the tile edges, the centre–midpoint legs
are the dual tiling {q, p}, and all three sides together are the kaleidoscope. Triangles are 2-colourable by the
parity of the reflections that made them (Circle Limit IV's angels and devils); {p, q} tiles are 2-colourable when
q is even. A Möbius map moves the seed so the disc is centred on a tile, a vertex or an edge midpoint.

**How the code realises it.** `generateBoard` places the seed triangle from the hyperbolic law of cosines
(cosh OB = cot(π/p)·cot(π/q), cosh OC = cos(π/q)/sin(π/p), cosh BC = cos(π/p)/sin(π/q), Poincaré radius
tanh(d/2)), optionally re-centres it with z ↦ (z − a)/(1 − āz), rotates it, then breadth-first reflects it across
its sides (a circle inversion in the geodesic through two vertices, or a mirror when that geodesic is a diameter),
deduplicating by centroid and tracking three parities. Generation stops at the Euclidean radius where a cell's
inscribed circle would drop below `minEdge` mm (lengths scale by (1 − r²)/2), never below ~2 gaps, and one layer
beyond; everything outside that radius becomes a solid rim, so there are no hairlines or specks. Triangle sides
are deduplicated, then sides lying on the same geodesic are chained into one arc (keeping the parity per
half-edge, since cells alternate along a mirror line) so the corner rounding only fires between arcs on different
geodesics. The field is the exact distance to the arcs, found through a uniform grid of bins in which every arc
is registered wherever it can be within the distance cap; a polynomial smooth-min between arcs rounds the convex
corners of each cell and the inset gap or band width rounds the concave ones. The parity of the cell at a point
is read from the nearest arc (which always bounds the containing cell) and the side of it the point is on. Styles:
every cell inset by a gap, alternate cells (checkerboard; falls back to all cells when the colouring does not
exist), or the edges as bands. The disc is `min(w, h)/2 − margin`, so rectangular boards get a centred disc.

**Params.** Tiling: `p`, `q`, `draw` (tiles / dual / kaleidoscope), `centre` (tile / vertex / edge), `rotate` ·
Detail: `minEdge` (smallest tile, mm), `rim` (mm) · Draw: `style` (cells / alt / lines), `gap`, `width`, `round`
(mm) · Board: `margin`, `fillet`, `fieldGain` (points widen the gap or band).

**Presets.** Heptagon disc ({7, 3}, inset cells) · Circle limit ({6, 4} kaleidoscope, alternate triangles, centred
on a vertex) · Pentagon lattice ({5, 4} edges as bands, centred on an edge) · Square swarm ({4, 6} alternate
tiles, rotated 45°).

**Inspiration.**
- https://en.wikipedia.org/wiki/Circle_Limit_III (Escher's hyperbolic woodcuts: the Poincaré disc as finished artwork)
- https://www.d.umn.edu/~ddunham/dunbrid06.pdf (Douglas Dunham, families of Circle Limit III-style patterns from {p, q} tilings)
- https://en.wikipedia.org/wiki/Triangle_group (the (2, p, q) reflection group that generates a regular tiling)
- https://en.wikipedia.org/wiki/Uniform_tilings_in_hyperbolic_plane (Schläfli {p, q} and the (p − 2)(q − 2) > 4 condition)
- https://openprocessing.org/sketch/429029 (reflect each pixel in the mirror circles and colour by parity of the reflection count)
- https://dmitrybrant.com/?p=104 (hyperbolic tessellations by repeated circle inversion in the Poincaré disc)
- https://archive.bridgesmathart.org/2001/bridges2001-247.html (Hyperbolic Islamic Patterns: ornament carried into the hyperbolic plane)
- https://arxiv.org/pdf/2309.10844 (HyperTiling: {p, q} lattice generation and the first-shell radius formula)

---

## 2026-10-24 — `phyllotaxis` · Phyllotaxis

**Territory:** Botanical pattern formation — spiral phyllotaxis, the seed-head rule of sunflowers, daisies and pine
cones (a growth rule from biology, not a tiling, knot, curve, maze, flow field, quasicrystal, engine-turning, plate
mode, stitch rule or hyperbolic tiling).

**Idea.** Vogel's model: seed n sits at radius c·n^spread and angle n·α. With spread ½ and α the golden angle
(360°/φ² ≈ 137.508°) every seed owns the same area, the disc packs evenly, and the eye picks out two families of
secondary spirals (parastichies) winding opposite ways whose counts are consecutive Fibonacci numbers; the
visible pair changes with radius (8/13 → 13/21 → 21/34) exactly as it does on a real seed head. Other angles
give other families (99.5° gives Lucas numbers), and a near-rational angle collapses the head into straight arms.
Three numbers, the angle, the exponent and the count, are the whole genome; everything visible follows. The same
lattice is drawn four ways: seeds (discs), scales (tapered capsules pointing outward, around, or along a spiral
family, which gives pine cones and daisies), Voronoi cells (phyllotaxis is literally the Voronoi tiling of a
spiral lattice), and parastichy bands.

**How the code realises it.** `generateBoard` builds the lattice in unit scale, measures every seed's real
nearest-neighbour distance with a bin grid, and scales the lattice so the outermost seed plus its own reach just
fits the disc (or the board's half-diagonal when filling the whole board, so rectangular boards fill to the
corners). Seeds are blobs of radius `size × d/2`, clamped so neighbours never touch. Scales are two-point strokes
of length `elong × d` with radii `[half, half × taper]`, so the shared pipeline draws teardrops; orientation is
radial, tangential, or toward seed n + k. Cells return an `evalFn`: the nearest seed is found through a 5×5 bin
neighbourhood and the field is the soft-min of signed distances to the bisectors with every other nearby seed
(`round` is the soft-min radius, so corners round themselves), inset by half the gap and closed by the disc or
rectangle outline with a gap-wide margin. Parastichy bands connect seed n to n + k. In auto mode each seed's k is
its one or two shortest steps to a later seed (second not a multiple of the first, and no step longer than 1.8
neighbour distances, so the rim gets no chords), which follows the visible families as they change outward; a
fixed step draws one Fibonacci family (plus the next number up as its partner). Band half-width follows the
family's *lateral* spacing, (area of the seed's annular slice) / (step length), clamped to half that spacing, so
bands of one family never merge and a family fades where it stops being visible instead of filling solid.
Segments sharing an endpoint are chained into longer strokes. Nothing narrower than 0.6 mm is emitted; field
points scale seed size, scale size, band width or cell gap through `fieldGain`.

**Params.** Lattice: `angle` (divergence °), `count`, `spread` (growth exponent), `hole` (skip centre seeds),
`rotate`, `mirror` · Draw: `draw` (seeds / scales / cells / spirals), `size`, `elong`, `taper`, `orient`,
`gap`, `round`, `auto` (follow visible families), `step`, `both`, `width` · Board: `clip` (disc / whole board),
`margin`, `fillet`, `fieldGain`.

**Presets.** Sunflower (golden-angle seeds) · Pine cone (radial teardrop scales) · Seed cells (Voronoi tiling of
the lattice) · Fibonacci bands (one 13-family, fingerprint whorl) · Parastichy lattice (both visible families as
crossing bands) · Lucas daisy (99.5°, scales along the 18-family, filling the whole board).

**Inspiration.**
- https://en.wikipedia.org/wiki/Golden_angle (the golden angle and Vogel's planar model)
- https://algorithmicbotany.org/papers/abop/abop-ch4.pdf (Prusinkiewicz & Lindenmayer, *The Algorithmic Beauty of Plants*, ch. 4: phyllotaxis models)
- https://arxiv.org/pdf/1301.7568 (On geodesics of phyllotaxis: phyllotaxis as the Voronoi tiling of a spiral lattice; parastichy transitions)
- https://arxiv.org/pdf/1608.05824 (Phyllotaxis, disk packing and Fibonacci numbers)
- https://arxiv.org/pdf/1301.4190 (Pushed pattern-forming fronts and optimal packing: smooth parastichy transitions)
- https://openprocessing.org/sketch/6898/ (Fermat-spiral sketches on OpenProcessing, the generative-art angle)

---

## 2026-10-25 — `weave` · Weave

**Territory:** Textile structure — the handloom draft (threading, tie-up, treadling) and the binary drawdown
it produces. This is a cloth-construction rule, not a tiling, knot, curve, maze, flow field, quasicrystal,
engine-turning pass, plate mode, stitch rule, hyperbolic tiling or growth pattern.

**Idea.** A woven cloth is fully described by a draft. Warp thread i is drawn through shaft T(i), pick j presses
treadle R(j), and the tie-up U says which shafts each treadle lifts, so warp i is on top at pick j exactly when
U[R(j)][T(i)] is set (the matrix product F = R · Uᵀ · T). Some well-known structures fall out of small changes
to the three tables. Plain weave is two shafts. Twill is a circulant m-up/n-down tie-up on a straight draw.
Herringbone reverses the threading every few ends at a broken (offset) seam. Diamond / bird's-eye point-draws
both threading and treadling. Satin lifts one shaft per pick, stepping by a number coprime to the shaft count.
Basket groups the threads of plain weave in twos or threes. A random draft uses a seeded tie-up with
random-walk threading and treadling, as handweavers' networked drafts do. In the relief, each *float* (a run
where one thread stays on top) is a raised pillow, and the gaps where it dives under the crossing thread give
woven cloth its look.

**How the code realises it.** `generateBoard` builds the draft from `structure` and returns `up(i, j)`. The
draft is centred on the board so point and broken draws mirror about the middle. The grid is
floor(W / pitch) × floor(H / pitch) cells within the margin, so rectangular boards fill properly. Warp floats
are runs of up-cells in each column, and weft floats are runs of down-cells in each row. Each float is one
tapered stroke. Its round tips stop `gap` short of the edge of the crossing thread (or of an imagined one past
the cloth edge), and its radius rises from `pinch` × half-width at the tips to the full half-width over about
half a pitch (a smoothstep under a square root), which gives a pillow or lens. Thread half-width is capped at
(pitch − gap) / 2, so parallel threads never touch. Every float is therefore its own closed island: on every
test the shape count equalled the stroke count. Random drafts break floats longer than 6 cells. `ripple`
displaces the whole cloth through one smooth sine field, and its amplitude is capped at 4 % of the wavelength
so local strain stays ≤ 25 % and clearances stay ≥ 0.6 mm. Field points thicken or thin threads through
`fieldGain`, still capped by the room between threads. Nothing narrower than 0.6 mm is emitted.

**Params.** Draft: `structure` (plain / basket / twill / herringbone / diamond / satin / random draft), `up`,
`down`, `block` (reverse every n ends), `group` (basket), `shafts` (satin / random), `flip` (Z twill), `seed` ·
Threads: `pitch`, `width` (× room), `gap`, `pinch` (float end taper), `faces` (warp and weft / warp floats only
/ weft floats only) · Ripple: `ripple`, `rippleLen` · Board: `margin`, `fillet`, `fieldGain`.

**Presets.** 2/2 twill (the default diagonal cloth) · Herringbone (warp floats only, so the chevrons read
clearly) · Bird's-eye diamond (point-drawn 2/2) · Rippled basket (2×2 hopsack bent by a gentle ripple) ·
Satin floats (5-shaft satin, weft floats only: staggered long bars).

**Inspiration.**
- https://www.blackmountaincollege.org/journal/volume-15/blazejack/ (weaving drafts as notation: threading, tie-up, treadling and drawdown)
- https://www2.cs.arizona.edu/patterns/weaving/webdocs/mo/D/FabricAnalysis.pdf (Fabric analysis, from drawdown to draft: the tie-up loop as an algorithm)
- https://ulp.cs.arizona.edu/patterns/weaving/webdocs/gre_seqd.pdf (threading and treadling sequences as generative inputs)
- https://archive.bridgesmathart.org/2024/bridges2024-235.pdf (Bridges 2024: weaves as binary grids, twills as circulant matrices)
- https://pyweaving.readthedocs.io/en/latest/_modules/pyweaving/generators/twill.html (pyweaving's twill generator: rotating tie-up window)
- https://observablehq.com/@galopin/the-art-of-weaving (the (i + j) mod N rule for twill drawdowns)
- https://www.lumberjocks.com/posts/2025039 (hand-carved basket-weave relief, rounding the tops of the floats: the target look for a relief)

---

## 2026-10-26 — `seigaiha` · Seigaiha

**Territory:** Japanese seigaiha ("blue ocean wave") and the Art Deco fish-scale fan: a *layering* rule, where
rows of identical scales overlap and each new row hides part of the one behind (not a tiling, knot, curve, maze,
weave or radial construction).

**Idea.** Identical scales sit on an offset grid. In the classic proportion the horizontal pitch is one diameter,
alternate rows shift by half a pitch, and rows sit R/2 apart. They are laid down row by row with each row in front
of the last, so every scale loses its lower part to the scales in front. What is left is a crest of nested arches
whose feet tuck under the two scales below. Fill each scale with concentric rings and you get the wave. Fill it
with radial ribs under a rim and you get the Deco fan. You can also mix the two by row, checkerboard or seeded
coin flip. The outline can be made taller or flatter and drawn up to a pointed ogee top, which turns the waves
into fish scales or roof tiles. A looser row step opens the overlap into separate scales.

**How the code realises it.** The occlusion is computed, not painted on. `generateBoard` lays out every scale
whose outline touches the margin rectangle, and gives each one a list of the scales in front of it (later rows
within reach). Each ring is the outline scaled about the centre. Each rib is a straight run along one outline
direction. Rings and ribs are sampled about every 1.2 mm. A sample survives only if it sits at least `gap` plus
its own half-width outside every scale in front (measured as signed distance to a 120-gon of that scale's
outline) and inside the margin. Run ends are refined by bisection, and each visible run is emitted as a
round-capped stroke. So cut ends stand exactly `gap` off the scale in front, and the board edge never leaves a
sliver. Runs shorter than a band width are dropped. Ring pitch and band half-width are linked so neighbouring
rings keep at least 0.6 mm between them in the outline's narrowest direction, and bands are never thinner than
0.6 mm. A solid centre is a circle of radius a/2 drawn with half-width a/2, so it gets cut like any ring. Ribs
start at the radius where neighbours are one band plus one gap apart, with fewer ribs if that radius is too far
out. Field points thicken or thin the bands, capped so the gaps still hold. "Fans open downward" mirrors the
whole build.

**Params.** Scales: `size` (radius mm), `pitch` (× diameter), `rowStep` (× radius), `aspect`, `point`, `flip` ·
Fill: `fill` (rings / ribs / alternate rows / checkerboard / random), `rings`, `ribs`, `hub`, `seed` · Bands:
`weight`, `gap` (tuck gap mm), `margin`, `fillet`, `fieldGain`.

**Presets.** Seigaiha waves (classic 5-ring wave) · Deco fans (16 ribs under a rim, looser rows) · Ogee scales
(tall pointed scales, rings and fans on alternate rows).

**Inspiration.**
- https://levelup.gitconnected.com/how-to-create-seigaiha-pattern-using-p5-js-code-b9061b28b81e (seigaiha as offset rows of concentric circles)
- https://www.toptal.com/designers/subtlepatterns/seigaiha/ (the classic proportions)
- https://inkscape.org/zh-hans/~Damry/%E2%98%85seamless-fish-scale-or-fan-pattern-in-inkscape (fish-scale/fan unit and its symmetry)
- https://design.tutsplus.com/tutorials/how-to-create-an-art-deco-pattern-in-illustrator--cms-107702 (Art Deco fish-scale fan construction)

---

## 2026-10-27 — `growth` · Growth

**Territory:** Generative simulation — differential line growth (a physical/biological growth rule, not a tiling,
knot, curve construction, flow field or reaction–diffusion).

**Idea.** Differential growth as described by Anders Hoff (inconvergent) and Jason Webb: a closed line of nodes
is relaxed under three rules — each node is pulled toward the midpoint of its neighbours (smoothness), pushed
away from every node within a set radius (folds keep their distance), and any edge that grows too long is split
(new material). Material arrives faster than repulsion can spread it, so the loop buckles and folds into
brain-coral meanders that pack whatever boundary it is grown in. Hoff's "shepherding" adds extra random splits
weighted toward already-curved nodes, which pushes the growth into tighter lobes and fingers. Unlike Turing
(a field that is thresholded), the result is always a single unbroken band per seed, so it exports as one closed
ring of material with one hole per loop — ideal for a relief or a cut-out.

**How the code realises it.** `generateBoard` seeds loops (one small centre ring, scattered seed rings plus one per
field point, or one big ring just inside the boundary that can only buckle inward). Each step builds a
counting-sort uniform grid (cell = spacing), computes smoothing + repulsion + seeded jitter for every node with a
Jacobi update and a capped move, and pushes nodes back inside a signed-distance boundary (rounded rectangle or
ellipse fitted to the board's actual width and height). Edges longer than half a spacing are split, plus ~0.6 %
curvature-biased random splits per step. Growth stops when total line length reaches Fill × area ÷ spacing (or a
9000-node / 2500-step cap), then 40 non-growing steps settle the spacing. Each loop becomes a closed stroke whose
radius is limited by the nearest non-adjacent node minus the gap (so neighbouring folds never touch), optionally
tapered from oldest to newest nodes ("Swell"), smoothed and floored at 0.3 mm (0.6 mm bands). The whole result is
memoised on params + board + field points, so dragging render/export settings doesn't rerun the simulation
(0.1–1.7 s per run in Node depending on spacing and board size).

**Params.** Growth: Start from (centre / scattered seeds / boundary ring), Seeds, Fill, Spacing (mm), Curvature bias,
Wiggle, Seed · Bounds: Shape (rounded rectangle / ellipse), Margin · Band: Width (× spacing), Swell, Min gap, Fillet.

**Presets.** Brain coral (defaults) · Buckled frame (boundary ring, strong curvature bias, swell) · Coral colonies
(scattered seeds in an ellipse, 5 mm spacing).

**Inspiration.**
- https://inconvergent.net/2016/shepherding-random-growth
- https://medium.com/@jason.webb/exploring-2d-differential-growth-with-javascript-1843fd51b0ce
- https://docs.cycling74.com/learn/articles/geom-differential.growth
- https://www.raster.art/artwork/spaghetti-bones-by-joshua-bagley/about

## 2026-10-28 — `packing` · Circle Pack

**Territory:** Packing problems — greedy circle packing, the generative-art staple (Tyler Hobbs' QQL, endless
Processing sketches) and the Koebe–Thurston idea of a packing as a *tangency graph* (not a tiling, lattice, curve,
flow field or growth simulation).

**Idea.** Fill a region with non-overlapping circles by always taking the roomiest hole next: big circles claim the
open space first and smaller ones fill what's left, so the board packs densely Apollonian-style with a guaranteed
gap between every pair. The circles themselves are only the skeleton; the look comes from how they are read —
discs, rings, concentric targets, rings packed again inside with smaller rings, or a tangency network where every
ring is bridged to the neighbours it nearly touches, turning the packing into one connected froth (ideal for a
cut-out: it exports as a single piece).

**How the code realises it.** `generateBoard` runs a seeded best-of-24-candidates packer: each round samples points,
computes each one's largest feasible radius (signed distance to the board rectangle or disc, minus the distance to
every placed circle and the gap), caps it by a size profile (uniform, big centre, big edge, left→right or
top→bottom ramp, blended by strength and scaled by field points), and accepts the best one ≥ the minimum radius;
200 failed rounds in a row ends the packing. Rings are closed polylines of constant radius whose outer edge sits on
the circle; a circle too small to keep a ≥ 0.6 mm hole becomes a disc instead. Concentric steps inward by band +
spacing and finishes with a centre dot when one fits. Nested packs each ring's interior once more (up to 80
children, radius ≤ half the free interior). Network bridges every pair within 1.6× the gap, centreline to
centreline, then ties any circle left without a bridge to its nearest neighbour. Defaults pack 93 circles on a
200 mm board in a few ms; the default network exports as one path with 122 loops.

**Params.** Packing: Max circles, Largest radius, Smallest radius, Gap, Size profile, Profile strength, Seed ·
Draw: Draw (discs / rings / concentric / nested / network), Band width, Ring spacing, Bridge width ·
Board: Fill (whole board / disc), Margin, Merge, Points → grow.

**Presets.** Bubble froth (defaults: tangency network) · Target pack (concentric rings, big in the centre) ·
Nested bubbles (nested rings in a disc).

**Inspiration.**
- https://www.tylerxhobbs.com/words (Tyler Hobbs' essays; QQL's circle-packing algorithm)
- https://www.holo.mg/?p=48083 (QQL: Analogs — paintings from Hobbs' circle-packing outputs)
- https://talk.observablehq.com/t/packing-circles-into-polygons/5612 (packing circles into polygons, after Hobbs)
- https://kxvin.pages.dev/experiments-in-circle-packing (generative variations: grow-until-touching, nested packings)
- https://www.r-bloggers.com/2015/07/graph-based-circle-packing/ (packings as tangency graphs, Koebe–Thurston / Collins–Stephenson)
- https://www.mpda.upc.edu/s/MPDA_Master_Thesis_-_Weston_Porter_-_Generation_and_Assembly_of_Polymorphic_Fixed_Radius_Circle_Pack.pdf (tangent connections realised as physical bridges)

---

## 2026-10-29 — `meander` · Meander

**Territory:** Classical border ornament — the Greek key (meander fret) and the Aegean Bronze-Age running spiral /
Vitruvian "running dog" scroll (a frieze construction rule, not a tiling, knot, maze or space-filling curve).

**Idea.** A classic Greek key is a *double spiral*: the line winds in, turns back at the centre and winds out again
between its own coils, so each unit is symmetric under a half-turn about its centre. That makes the square key and
the round running spiral the same structure, one with square corners and one with round ones. Units chain along a
band in two ways: *alternate* (every other unit mirrored, joined by short links along the top and bottom, as in
the classic frieze) or *running* (all units the same way round, joined by a drop between keys or an S-wave between
spirals, the "running dog"). Bands stack to fill the board, edged with rails if wanted.

**How the code realises it.** On a unit grid the inward half of a key is a turtle walk with leg lengths n, n−1, …, 1,
turning clockwise each time (n = Key legs). One more half step reaches the half-turn centre, and the outward half is
the inward half rotated 180° about it. Every pair of parallel legs ends up exactly one unit apart, entering bottom-left
and leaving top-right for any n ≥ 2. Corners are optionally replaced by quarter arcs (≤ ½ unit). The round unit uses two
Archimedean arms, 2 units of radius per turn and interleaved half a turn apart, so neighbouring coils stay 1 unit
apart. They join through a cubic S at the eye, and the outer ends always sit at top and bottom so links run
horizontally. Alternate chains reverse every other spiral's handedness and join them with straight top or bottom
links. Running chains join top-to-bottom with a cubic S-wave, pitch 2R + 1.5 units. `generateBoard` fits as many units
as the band length allows (width is linear in the count), stacks rows top to bottom with a row gap (mixing key and
spiral rows if chosen), centres everything, and can reverse or flip alternate rows or turn bands vertical for tall
boards. Each band is one long round-capped stroke and each rail one more, so the export is a handful of long closed
outlines: the default board exports as 12 paths. Half-width is clamped so lines are ≥ 0.6 mm wide with ≥ 0.6 mm between
them. The harness measured a worst-case gap of 1.3 mm across 25 random sets and 27 targeted variants on square,
wide and tall boards.

**Params.** Key: Style (Greek key / running spiral / alternate rows), Key legs, Spiral turns, Chain (alternate /
running), Spread, Corner round · Line: Grid unit, Line weight · Rows: Rails, Row gap, Alternate rows (same / run the
other way / upside down), Vertical bands · Board: Margin, Merge, Points → weight.

**Presets.** Greek key frieze (defaults: 4-leg alternate key with rails) · Running dog (running spiral wave) · Key
and spiral courses (key rows alternating with spiral rows, every other row reversed).

**Inspiration.**
- https://theedkins.co.uk/jo/greekkey/turns.htm (Jo Edkins: Greek keys as double spirals; "turns" belong to the generator)
- https://theedkins.co.uk/jo/greekkey/intro.htm (Greek key styles and generators)
- https://homepages.math.uic.edu/~kauffman/Meander.pdf (Kappraff, Radović & Jablan: key patterns derived from a prototile and op-tile)
- https://www.designingbuildings.co.uk/wiki/Vitruvian_scroll (the running dog / Vitruvian wave as a frieze motif)
- https://www.britannica.com/art/running-dog-pattern (running-dog pattern)

---

## 2026-10-30 — `tracery` · Tracery

**Territory:** Gothic architecture — window tracery, the mason's compass-and-straightedge setting-out of the
window head (a European medieval construction rule; not a tiling, knot, curve, maze, flow field, lathe, plate,
stitch, growth, packing or frieze rule, and unlike Hankin Stars it is built from arcs struck off a springing line,
not from polygons in contact).

**Idea.** A Gothic window is a two-centred pointed arch over n lights: both arcs are struck with one radius from
centres on the springing line (radius = span gives the equilateral arch), and the whole head is built from the same
compass settings. Three historical heads are read as rules. *Intersecting / Y-tracery* (c. 1300): every mullion and
jamb branches into two arcs of the same radius as a j-light arch, so the bars cross in lozenges and run on to the
window edge — j = lights gives the classic intersecting head, j = 1 the Y-tracery lancets. *Reticulated* (early
14th c.): the net of ogee-ended lozenges — a honeycomb of pointed hexagons one light wide whose vertical sides
continue the mullions and whose upper sides are S-curves meeting in a point. *Perpendicular panel* tracery: mullions
run straight up to the arch, transoms cross them, and every panel is capped with a small pointed head. Then the
geometrical-tracery step: wherever a pocket in the head is large enough, a foiled roundel is set into it, tangent to
its neighbours.

**How the code realises it.** `generateBoard` divides the board into `windows` arches of span W. The arch radius is
`arch`·W (clamped so the rise fits the board; a square head keeps the same springing height and is cut flat by the
lintel). `sdWin` is the window's signed distance (rectangle below the springing, the two arch discs above) and
every bar is a polyline clipped against it, with run ends bisected onto the exact boundary. Intersecting bars are
24-point arcs of radius j·s (s = light width) from each mullion foot, drawn for 60° so partner arcs meet in a point
or leave the window. The reticulated net stacks rows of height `vert`·s + 0.29·s, every other row offset half a
light; each upper side is one cubic from the vertical's top (vertical tangent) to the apex (arriving 17° off
vertical), which gives the reverse curve. Panels get transoms at `transom`·s pitch and equilateral heads under each
transom. Roundels are found by a largest-empty-circle search: distance to the frame and every bar segment is
sampled on a grid, strict local maxima are refined by pattern search, plateaus (tall lights, oblong panels) and
circles that would sit below the springing are rejected, and overlapping finds are deduped. Each surviving pocket
gets a ring plus 3–6 lobes tangent inside it; the lobes are 12% larger than the tangent-lobe radius so neighbours
overlap and the cusps are sharp, and each lobe's outer arc runs cusp to cusp so the foil is one closed stroke.
Field points scale bar weight. Bars are round-capped strokes ≥ 0.6 mm; the default board exports as 31 closed paths.

**Params.** Window: Windows across, Lights, Arch radius (× span), Head (pointed / square), Margin · Tracery: Style
(intersecting / reticulated / panels), Branch span (lights), Lozenge height, Panel height · Foils: Roundels (none,
ring, trefoil … sexfoil), Smallest pocket (mm) · Bars: Bar width, Mullion width, Merge, Points → weight.

**Presets.** Intersecting tracery (3 lights, full intersecting head, quatrefoils) · Reticulated net (4 lights,
trefoil-foiled lozenges) · Perpendicular panels (4 lights, cinquefoil panels under a low arch).

**Inspiration.**
- https://en.wikipedia.org/wiki/Tracery (plate, bar, geometrical, intersecting, reticulated, curvilinear and panel tracery)
- https://en.wikipedia.org/wiki/Reticulated_tracery (the touching-circle grid and ogee lozenges)
- https://www.lookingatbuildings.org.uk/styles/medieval/walls-and-windows/gothic-windows-and-tracery/decorated-tracery.html (intersecting mullions: same radius, different centres)
- https://makezine.com/article/craft/fine-art/follow-this-process-to-create-the-perfect-gothic-arch-or-reuleaux-triangle/ (two-centred arch construction)
- https://fridlington.co.uk/how-to-draw-a-trefoil (trefoil in a circle: three lobe circles on an equilateral triangle)

## 2026-10-31 — `jigsaw` · Jigsaw

**Territory:** Die-cutting / puzzle manufacture — the jigsaw tab rule (a cutting construction, not a tiling, knot,
curve, maze or growth process).

**Idea.** A jigsaw puzzle is a grid whose every interior edge has been replaced by a tab: in the edge's own frame
(u along, v across) the cut is three cubic Béziers — shoulder, bulb, shoulder — with the neck at ±t of the centre
and the bulb reaching 3t across, the construction used by the classic browser puzzle generators (Draradech's
`gen_d()`, and jigsawR after it). Five small jitters per tab (shoulder lifts a/e, shift b, lift c, skew d) make
every piece unique, and each tab flips to one side or the other so pieces get a mix of knobs and slots. The code
builds a vertex lattice over the board frame (any aspect; rows default to match the columns), optionally *warps*
the interior vertices so the cut lines wander, and emits one polyline per interior edge; a *rings* layout instead
builds the concentric puzzle — a centre disc and rings of sector pieces, each arc split at the spoke angles of both
rings it separates so a tab only lands in a gap long enough for it. The pieces are then the field: gap/2 minus the
distance to the nearest cut line (binned segments), with a soft-min across the two nearest lines so each piece's
corners round off, smooth-clipped to a rounded-rectangle or circular frame. Tab size is clamped so the neck always
survives the gap and corner rounding. The export is one closed outline per piece — a cuttable puzzle, or a
pebbled relief with the *wave* and *straight* cuts.

**Params.** Layout: `style` (grid / concentric rings), `cols`, `rows` (0 = match board aspect), `rings`, `warp`,
`outline` (rectangle / circle), `margin`, `outerRound`. Tabs: `edge` (tab and slot / wave / straight), `tab` (%),
`jitter` (%), `pattern` (random / alternate / all one way), `seed`. Finish: `gap`, `round`.

**Presets.** Jigsaw puzzle · Wandering cuts · Concentric puzzle · Crazed glass.

**Inspiration.**
- https://gist.github.com/Draradech/35d36347312ca6d0887aa7d55f366e30 — the three-Bézier tab with a/b/c/d/e jitter
- https://community.glowforge.com/t/jigsaw-puzzle-generator/9284 — how the tab curve is read and laser-cut
- https://pjt222-jigsawr.hf.space/ — jigsawR: rectangular, hexagonal and concentric puzzles, tab size / jitter / separation ranges
- https://docs.rs/jigsaw_puzzle_generator — the same edge as three cubic segments
- https://github.com/proceduraljigsaw/CircleGridPuzzle — circle-grid puzzle cutting

---

## 2026-11-01 — `venation` · Venation

**Territory:** Algorithmic botany — leaf venation by space colonization (a biological pattern-formation rule, not a
tiling, knot, curve, maze, packing or line-growth process).

**Idea.** Runions et al.'s model of how veins pattern a leaf: free space is represented by scattered auxin sources;
every source attracts the closest vein node within its reach, every attracted node grows one short step toward the
average direction of its sources, and sources are consumed once a vein gets within the kill distance. Veins race into
empty space, fork where sources pull two ways and stop when the space is used up, so the gaps between veins stay even.
The code dart-throws seeded sources at least one *spacing* apart inside the bounds (leaf, ellipse or rounded
rectangle; the leaf is a pointed ovate outline laid along the longer board axis), seeds roots (the leaf base with an
optional pre-grown midrib, several along the bottom edge, the centre, or spread round the rim growing inward; field
points add roots), and runs the colonization loop with an incremental nearest-node grid. A *sweep* bias leans growth
toward the tip (or outward/inward for centre/rim roots) so side veins angle like a real leaf instead of leaving the
midrib square-on; *wiggle* adds seeded jitter. Twigs shorter than 0.9 spacing are pruned, then widths follow the pipe
model (Murray's law, exponent 2.6): tips get the tip width and every junction r = (Σ rᵢⁿ)^(1/n), capped at the max
width. The tree is split into chains (each follows its thickest child; side branches start at their junction),
smoothed, and emitted as tapered strokes. *Join tips* bridges each vein end to the nearest unrelated vein (or the
rim) ahead of it, turning the open tree into the looped areoles of a leaf skeleton, so the cut-out is one connected
piece. An optional rim band traces the outline.

**Params.** Bounds: `bound` (leaf / ellipse / rounded rectangle), `leafW`, `margin`, `rim`. Roots: `root` (base /
bottom edge / centre / around the rim), `roots`, `midrib`. Growth: `spacing`, `sweep`, `wiggle`, `join`, `seed`.
Veins: `tipW`, `maxW`, `fillet`.

**Presets.** Leaf skeleton · Willow herringbone · Radial veins · Kelp forest.

**Inspiration.**
- https://algorithmicbotany.org/papers/runionsa.th2008.html — Adam Runions' thesis: space colonization for venation and trees
- https://www.algorithmicbotany.org/papers/colonization.egwnp2007.html — Runions, Lane & Prusinkiewicz, the 3D tree extension (kill / influence radii)
- https://generative-art-site.pages.dev/space_colonization — open vs closed venation, and links to JS/Processing implementations

---

## 2026-11-02 — `automaton` · Automaton

**Territory:** Complexity science / computation — Wolfram's one-dimensional elementary cellular automata (a
discrete update rule run in time, not a tiling, knot, curve, maze, packing or growth simulation).

**Idea.** A row of cells evolves one generation per row: each cell's next state is read from the 8-bit rule
number, indexed by its own state and its two neighbours'. The space-time diagram is the pattern — Rule 30's
chaotic triangles (the Conus textile shell, and the cladding panels of Cambridge North station), Rule 90's
Sierpinski gasket, Rule 110's gliders. The code evolves the rule on a grid of square cells centred within the
margin (columns and rows follow the board's real width and height), top to bottom or out from the middle row in
both directions for a mirrored read, then draws the live cells as one exact signed-distance field: separate
rounded tiles (inset so gaps stay ≥ 0.6 mm), joined tiles (bridges to orthogonal neighbours, full 2×2 blocks filled
solid so no pinholes, diagonal neighbours never pinch at a corner), horizontal runs as rounded bars, or a lineage
network where each live cell links to the live cell above it — or, if that one is dead, to both live diagonal
parents, a choice that makes crossing links impossible so there are no slivers. Field points grow the cells,
capped so gaps never close.

**Params.** Rule (22 curated rules + custom 0–255), row ends (wrap / dead), first row (one centre cell, a few
cells, seeded random, mirrored random), live cells, density, skip generations, seed, cell size, generations run
(down / out from the middle), margin, draw (tiles / joined / runs / lineage), tile size, link width, node size,
corner round, merge, points → grow.

**Presets.** Rule 30 cladding · Sierpinski lineage · Rule 110 barcode · Mirrored rule 150.

**Inspiration.**
- https://stemgeeks.net/@femdev/learn-creative-coding-47-cellular-automata-wolframs-elementary-rules
- https://kindatechnical.com/cellular-automata/generative-art-with-cellular-automata.html
- https://cavac.at/cavacopedia/Rule%2030 (Conus textile shell; Cambridge North station panels)
- https://forum.drawbot.com/post/172 (1D CA patterns from a random seed, rules 106 and 73)
- https://www.openprocessing.org/sketch/59527

## 2026-11-03 — `iceray` · Ice Ray

**Territory:** Chinese architectural lattice — the "cracked ice" (bingliè) window grilles catalogued by Daniel
Sheets Dye and formalised as a shape grammar by George Stiny (a recursive division rule, not a tiling, knot,
curve, Voronoi diagram or packing).

**Idea.** Stiny's ice-ray grammar has one rule, x → div(x): take any polygon of the window and lay a stick
between two of its sides, dividing it into two polygons. Applied again and again from the window frame it
yields the irregular triangles, quadrilaterals and pentagons of ice cracking on still water. The code keeps a
list of convex pieces and always divides the one most over its target size: it groups the piece's edges into
sides (so an arc of a circular frame counts as one side), picks two sides — non-adjacent for a proper split,
adjacent for an occasional corner cut, or an arc with itself for a disc's first near-diameter stick — places the
stick's ends near the middles of those sides, and accepts the division only if both children keep a fair share
of the area, stay chunky (minimum width over diameter), are at least a stick width plus 1.2 mm wide, carry no
angle sharper than the limit and no more than the allowed number of sides. A piece that can't be split after
60 tries is finished. Target size shrinks toward the centre and near field points. Mirror symmetry builds a
half or quarter frame with the seams as sticks and reflects the result, as most catalogued windows are
symmetric. The field is the jigsaw rule: half the stick width minus the distance to the nearest stick, soft-min
over the two nearest so every corner rounds, clipped to the frame inset by the frame bar — drawn either as the
pieces (rounded cells) or as the lattice itself (sticks and frame bar, filleted at junctions).

**Params.** Outline (rounded square / circle), margin, outline corner, frame bar, symmetry (none / mirror /
both ways); piece size, smaller at centre, stick spread, balance, corner cuts, chunkiness, most sides
(quads / pentagons / hexagons / any), sharpest angle, keep off corners, seed; draw (pieces / lattice), stick
width, corner round, field points → finer.

**Presets.** Cracked ice window · Ice-ray screen · Frost at the centre · Mirrored pane.

**Inspiration.**
- https://history.siggraph.org/artwork/george-stiny-ice-rays (Stiny's x → div(x) rule; CNC-milled ice-rays)
- https://journals.sagepub.com/doi/10.1068/b040089 (Stiny 1977, "Ice-Ray: A Note on the Generation of Chinese Lattice Designs")
- https://web.mit.edu/haldane/www/icerays/index.html (Haldane's classification of ice-ray grammars)
- https://shape.design.gatech.edu/Research/Projects/2018_Tilings/index.html (Shape Computation Lab, Chengtu window exercise)
- https://diogocosta738.github.io/chineselattice.html (Diogo Costa's generators from Dye's book)
- https://journal.hep.com.cn/foar/EN/abstract/article/2095-2635/31534 (Rian 2022, fractal ice-ray lattices)

---

## 2026-11-04 — `spirolateral` · Spirolateral

**Territory:** Recreational mathematics / turtle geometry — Frank Odds' spirolaterals (a drawing *rule*, not a
tiling, knot, curve-fill, maze, lattice or growth process).

**Idea.** A turtle walks segments of length 1, 2, 3 … n, turning by a fixed angle after each; the cycle of n moves
repeats until the turtle is home, facing its first heading. Reversing some turns (turning the other way) gives a
second family of figures from the same order and angle. Square spirolaterals sit on graph paper, 60°/120° ones on
isometric paper, and 72°/144°/45°/135° give pentagonal, star and octagonal figures. Closure is not guaranteed: the
net turn per cycle must be a non-zero whole fraction of 360°, and even then (Krawczyk) some figures drift away.

**How the code realises it.** `generateBoard` lays out a cols × rows grid of cells (any board aspect, inside a
margin). `walk()` turns in exact integer degrees, repeats the cycle 360 / gcd(net turn, 360) times, and only accepts
the figure if the position has returned to the origin; `figure()` otherwise nudges to the nearest closing order
(±1, ±2, ±3), re-draws random reversal sets, and finally drops reversals. Layouts: the same figure in every cell; a
table in the spirit of Odds' charts (order steps along each row, row r reverses turn r); a seeded random figure per
cell; or one large figure. Each figure is rotated, optionally mirrored or quarter-turned on a checker, fitted to the
cell, its corners replaced by quadratic arcs (Krawczyk's "vertices as control points for arcs"), and emitted as one
closed stroke. Band width is clamped to 70 % of a unit step so lattice-parallel runs keep a gap, never under 0.6 mm;
field points can grow the band.

**Params.** Rule: turn angle (90/60/120/72/144/45/135), order, max order, reversed turns (none / last / every
other / seeded random), seed. Layout: layout mode, columns, rows, fill cell, rotation, alternate cells (none /
mirror / quarter-turn), margin. Band: width (mm), corner round, merge, points → grow.

**Presets.** Spirolateral grid (3 × 3 order-5 squares) · Odds' chart (4 × 4 table, orders 3–6) · Hexagonal rosette
(one order-7 60° figure) · Pentagonal sampler (random 72° figures, mirrored on a checker).

**Inspiration.**
- https://en.wikipedia.org/wiki/Spirolateral
- https://www.mi.sanu.ac.rs/vismath/krawczyk/spdesc01.htm (Krawczyk — Introduction to Spirolaterals)
- https://www.mi.sanu.ac.rs/vismath/krawczyk/spdesc02.htm (Properties: closure, the 360° test and its failures)
- https://www.mi.sanu.ac.rs/vismath/krawczyk/spdesc03.htm (Reversing turns)
- https://www.mi.sanu.ac.rs/vismath/krawczyk/spdesc05.htm (Spirolaterals as artwork — arcs from vertices)
- https://blog.doublehelix.csiro.au/spirolaterals

---

## 2026-11-05 — `wallpaper` · Wallpaper

**Territory:** Mathematics of symmetry — the 17 plane crystallographic ("wallpaper") groups, used as a kaleidoscope
(a symmetry rule, not a tiling, knot, curve, growth process or traditional ornament).

**Idea.** Every repeating flat pattern belongs to one of exactly 17 symmetry groups (Fedorov 1891, Pólya 1924),
made of translations, rotations of order 2, 3, 4 or 6, mirrors and glide reflections. The generator draws a small
seeded motif once in a single lattice cell (spline strands, closed loops, or sprigs with a bulb at the tip, plus
optional beads). It then copies the motif with every operation of the chosen group and repeats the result over the
lattice to fill the board. Each operation is the group's general position from the International Tables, written in
fractional lattice coordinates as x′ = M·x + t (the centred groups add the (½, ½) centring). The motif is converted
into the cell's basis, transformed and converted back, so every copy is an exact isometry. Where a strand crosses a
mirror or rotation centre it meets its own copy, and the smooth union fuses them into one symmetric shape. This is
where the kaleidoscope effect comes from. The lattice type follows the group (oblique, rectangular, centred, square,
hexagonal), is centred on the board, can be rotated, and is clipped to the board margin, so rectangular boards fill
fully. The harness checks that all 17 operation sets are closed under composition, modulo lattice translations.

**Params.** Symmetry: group (all 17, labelled with IUC and Conway orbifold names), cell size, cell aspect
(rectangular/oblique groups), cell angle (p1/p2), rotate. Motif: style (strands/loops/sprigs), strands, bends per
strand, reach (× cell), beads, bead radius, seed. Finish: band width (≥ 0.6 mm), taper, fillet/fuse, margin,
field points → thicker.

**Presets.** Square kaleidoscope (p4m strands), Hex loops (p6m loops), Glide sprigs (pgg sprigs with beads).

**Inspiration.**
- https://en.wikipedia.org/wiki/Wallpaper_group
- https://www.d.umn.edu/~ddunham/bridges15.pdf (Dunham & Shier: random motifs in a fundamental region, extended by the group)
- https://www.d.umn.edu/~ddunham/dunicgg16.pdf
- https://hackage.haskell.org/package/wallpaper/docs/Recipes-Wallpaper.html (Rosenbluth's wallpaper recipes)
- https://arxiv.org/pdf/1704.00676 (one parametric function rendering all 17 groups)

## 2026-11-06 — `gears` · Gear Train

**Idea.** Mechanical drawing instead of ornament: a board of spur gears that actually mesh. Every gear shares one
module m (pitch diameter ÷ teeth), so any two can run together. The train grows one gear at a time. A new gear of
n teeth (pitch radius m·n/2) is set tangent to a parent's pitch circle at a seeded random bearing, and is kept only
if its tip circle stays clear of every other gear and of the board. As placements start failing, the tooth-count
pick narrows toward the small end so late gears fill the gaps. Its rotation is then solved for mesh. The parent's
tooth phase φ at the contact bearing is mirrored (ccw on one pitch circle is cw on the other) and shifted half a
pitch, so a parent tooth always lands in a gap. "Turn" rotates the first gear and the whole train follows in step.
Teeth use standard proportions (20° pressure angle, dedendum 1.25 m). Each tooth is a chain of capsules whose
widths follow the exact involute tooth thickness 2r·(s/2R + inv αp − inv αr). That width is held constant below the
base circle, and the tip is trimmed so meshing gears keep the gap under each tip too. Bodies are solid discs or
rim-hub-spoke wheels, with an optional axle bore carved out. The field's exponential smooth union sums every nearby
stroke and can bridge a narrow mesh, so Merge is capped at gap/4. The harness checks this through the full
pipeline: with solid bodies and no bore, every gear contours to exactly one island. That held over 60 seed and
setting combinations, including extreme module, gap and merge values. "Sprawl" picks a winding chain (grow from the
newest gear) or a bushy cluster (grow from any gear). "Crop at the board" lets gears run off the edge, clipped to
the margin.

**Params.** Train: module (mm), fewest/most teeth, max gears, chain ↔ cluster, turn (teeth), seed. Teeth: mesh gap,
gear spacing (between gears that don't mesh). Body: solid / rim-hub-spokes, spokes, rim/spoke width, axle bore.
Board: edges (whole gears / crop), margin, merge, field points → bigger gears.

**Presets.** Clockwork (spoked wheels, m 3), Fine train (150-gear cap, m 1.8, solid discs with small bores, cropped
at the board edge), Gear chain (m 4, four-spoke wheels grown as a single winding chain).

**Inspiration.**
- https://arxiv.org/pdf/2212.14409 (a mathematical overview of gear design: involute, base circle, meshing)
- https://www.engineering.iastate.edu/~gkstarns/me325/gears_1.pdf (pitch/base radius, module, addendum 1 m and dedendum 1.25 m)
- https://gist.github.com/Sphinxxxx/a0718cfd9c0d182695c6870ed7b94116 (involute gear meshing demo with tooth-count sliders)
- https://chris0jeky.github.io/CV_and_Portfolio/Portfolio/projects/gear-train-problem.html (meshing constraint: centre distance = sum of pitch radii)
- https://www.instructables.com/25D-Laser-Cut-Gears (laser-cut gears as decorative relief)
- https://github.com/ankit8697/Generative-Gears (gears as a generative-art motif)

---

## 2026-11-07 — `kumiko` · Kumiko

**Territory:** Japanese woodworking — kumiko, the shoji-screen lattice of fitted strips (a joinery construction rule,
not the hitomezashi stitch rule, Hankin's star strapwork, the ice-ray cracking grammar or a symmetry-group kaleidoscope).

**Idea.** The joiner builds a kumiko panel in two stages. First the *jigumi*, a base grid of strips half-lapped into
equilateral triangles. Then an insert is pressed into every triangle cell, and the insert decides the motif. Three
arms from the corners to the centre give *asanoha* (hemp leaf). Arms from the centre to the side midpoints give
*kikkō* (tortoise-shell hexagons). Panels often mix two inserts, or fade from one to another across the screen. The
generator takes the rule, not any particular panel: a triangle lattice, a library of cell inserts, and a mixing rule.

**How the code realises it.** `generateBoard` lays lattice vertices a·e1 + b·e2 around the board centre, which
is a hexagon centre. The grid can be turned 90°. Each up triangle lays its three jigumi edges, and every edge
belongs to exactly one up triangle, so none is doubled. Every cell (up and down) then lays its insert:
- asanoha (corners → centroid)
- kikkō (centroid → side midpoints)
- asanoha with a ring (plus a small inner triangle scaled about the centroid)
- pinwheel (three cevians from each corner to the next side at fraction t, each running to its farther crossing,
  which forms Routh's inner triangle)
- nested medial triangle
- plain

The mix rule picks the first or second insert per cell:
- up/down alternation
- hexagon flowers: the six cells around every third lattice vertex, since (a − b) ≡ 0 mod 3 hits exactly one
  corner of every triangle
- hashed random cells
- a dithered linear fade or a fade out from the centre
- field points, which pull cells to the second insert

The field follows the ice-ray rule. It is the signed distance to the nearest strip, minus that strip's half-width
(jigumi and insert strips have separate widths), soft-min'd across the two nearest strips to round every opening.
It is unioned with an optional frame band and clipped to a rounded-rectangle or circular panel that follows the
board's real width and height. Strip segments are binned on a half-cell grid.

**Verification.** The harness ran the defaults plus 25 random parameter sets, on square and 260×140 boards, with
the first 8 random sets run through the full contour → SVG pipeline. Every run produced finite output, and every
subpath was closed.

**Params.** Panel: outline (rounded rectangle / circle), margin, frame bar. Jigumi: triangle side, grid turn, grid
strip width. Tsukeko: insert, second insert, mix (single / up-down / hexagon flowers / random cells / fade across /
fade from centre), second-insert share, ring/pinwheel size, insert strip width, seed. Finish: opening round, field
points → second insert.

**Presets.**
- Asanoha shoji: hemp-leaf flowers among plain hexagons.
- Tortoise to hemp: kikkō fading to asanoha across the panel.
- Pinwheel rose: a circular panel, asanoha at the centre and pinwheel cells outward.

**Inspiration.**
- https://www.instructables.com/How-to-Make-Asanoha-Kumiko-Japanese-Woodworking (asanoha on a triangular jigumi)
- https://www.bigsandwoodworking.com/kuruma-kikko/ (kikkō variants built from two repeated pieces)
- https://www.bigsandwoodworking.com/asa-no-ha-coffee-table/ (asanoha panels in furniture)
- https://www.finewoodworking.com/2019/02/05/how-to-create-kumiko-at-the-tablesaw (cutting 60° triangular gridwork)
- https://musubikiln.com/blogs/glossary/kumiko (pattern names: asanoha, kikkō, goma, sakura)
- https://www.tanihata.co.jp/english/products/category/auspicious-omens-motifs/ (traditional kumiko motif catalogue)

---

## 2026-11-08 — `circuit` · Circuit

**Territory:** Electronics / PCB layout — the octilinear routing rules of printed-circuit-board design (a
manufacturing design rule, not a maze carver, flow field, space-filling curve or lattice).

**Idea.** Circuit-board "trace art" looks the way it does because of a few routing rules. Copper runs only at
0°, 45° and 90°. Bends are 45° mitres, never right angles. Traces keep a clearance from each other and never
cross on one layer. Parallel nets travel as buses that bend together. Every free end lands on a round pad or
a drilled via, and chips fan their pins out into the board. The generator takes those rules, not any particular
board or artwork, and routes seeded random nets with them. The result reads as electronics, and it suits a relief
or cut-out: uniform-width bands, round pads, a ring around every hole, and no hairlines.

**How the code realises it.** `generateBoard` lays a square node grid at `pitch`, fitted to the board's real width
and height inside the margin. It keeps two occupancy maps: one for nodes, and one for grid squares a diagonal has
crossed. A step is legal only if its target node is free and, when it is diagonal, its square hasn't already
been crossed by another diagonal, so copper can never touch or cross.

Chips go down first. Each is a rectangle of nodes, at least two nodes clear of other chips, drawn as a closed
rounded-rectangle stroke with a pin-1 dot inside. Every node along its long sides becomes a pinned trace start
heading outward.

Nets are random walks. A walk keeps straight with probability `straight` and otherwise turns 45° left or right,
but only after two straight steps, so each bend has room to be mitred. When the straight step is blocked it tries
to bend round. It stops when it is boxed in or reaches a length drawn from [`minLen`, `maxLen`]. Walks are marked
tentatively and ripped up if they come out shorter than `minLen`. A bus lead can spawn up to `bus` lanes,
alternating either side of it. Each lane replays the lead's move sequence from a translated start, so the lanes
stay parallel through every bend, and each lane stops at its first blocked step.

Bends are replaced by a quadratic blend cut back `corner × pitch/2` along both legs (G1 with the straight runs).
Free ends get pads. In via mode a pad also gets a hole carved with a `cuts` stroke, with radius limited to
`pad − 0.6 mm` so the copper ring stays at least 0.6 mm wide. Field points scale the pads.

Sizes are clamped against the pitch for the tightest case. Parallel diagonals one node apart sit pitch/√2 apart,
and a pad can sit beside a diagonal at the same distance. Every gap is therefore at least 0.6 mm and every trace
is at least 0.6 mm wide. Output is strokes, blobs and cuts, so the shared field, contour and Bézier pipeline
produces clean closed outlines.

**Verification.** The Node harness ran the defaults plus 25 random parameter sets (a third of them on a 260×140
board). All outputs were finite, inside the board, and gave the same result on a repeat run. The defaults and
five random sets went through the full field → contour → SVG pipeline, and every subpath closed (M count = Z
count). The page loaded in headless Chrome with no JS errors.

**Params.** Grid: `pitch`, `margin`, `seed` · Routing: `density`, `straight`, `minLen`, `maxLen`, `bus`
(lanes), `chips` · Copper: `trace` (width mm), `pad` (diameter mm), `ends` (pads / vias / mixed / round),
`hole` (via drill mm), `corner` (bend rounding) · Field points: `fieldPad`.

**Presets.** Circuit board (mixed pads and vias, buses, two chips) · Data bus (wide 6-lane buses, long straight
runs, no chips) · Via field (coarse pitch, short wiggly nets, all drilled vias, three chips).

**Inspiration.**
- https://www.framer.com/marketplace/components/circuit-traces/ (8-direction lattice walk with occupancy rules: the trace-art look)
- https://www.raster.art/artwork/bright-circuits-by-adriz/about (Bright Circuits: generative boards following real routing rules — 45°/90° turns, track spacing, no overlaps, vias between layers)
- https://blog.quilter.ai/octilinear-trace-routing (why designers prefer octilinear 45°/135° routing)
- https://globals.ieice.org/en_transactions/fundamentals/10.1587/transfun.E94.A.2510/_p (single-layer trunk routing with minimal 45° segments)

---

## 2026-11-09 — `chainmail` · Chainmail

**Territory:** Armour and jewellery craft — maille (chainmail) weaves. This is a linking rule for closed rings,
not a tiling, a knot strand, a textile draft or a packing.

**Idea.** Maille is made entirely of closed rings, and each weave is a rule for which rings pass through which.
Japanese weaves lie flat. Large rings sit on a lattice and small connector rings join neighbouring large rings.
That gives 4-in-1 on a square lattice and 6-in-1 on a triangular one, and a 3-link "hex lace" is the honeycomb
variant. A connector stands on edge, so from above it reads as an ellipse across the link. In European 4-in-1,
alternate rows of rings lean opposite ways, and each ring passes through two rings in the row above and two in
the row below. Two linked rings cross twice: one wire passes over at the first crossing and under at the second.
In a relief, that over/under is what makes a pattern of loops read as mail, so the generator cuts the under-wire
back around each crossing, as Knotwork does. Every piece stays a smooth round-ended band, which is good for
cutting or printing. The look is drawn from the weave rules, not from any particular artwork.

**How the code realises it.** `generateBoard` builds a list of rings, each a closed elliptical polyline with arc
lengths. Japanese weaves place large rings (Ø `size`) on the lattice at a pitch of `spacing` × diameter, never
closer than wire + gap. The lattice can be rotated, and only rings whose whole outline fits inside the margin are
kept. Each lattice edge between two kept rings gets a connector ellipse along the link. Its half-length reaches
`link` × R past each large ring's wire, and its width is `flat` × length, never less than wire + 0.6 mm so the
hole stays open. European rows use ellipses (`flat` = minor/major) leaning ±`lean`. The in-row pitch keeps
neighbours clear by wire + gap, and the row pitch shrinks as `link` grows so diagonal neighbours overlap deeply.

Next it intersects every nearby pair of rings, segment against segment. For each pair it ranks the crossings by
their signed side of the line joining the two centres and alternates over/under down that ranking, so a linked
pair always gets one crossing each way. `chirality` flips the ranking, or alternates it by link direction. Where
a ring is under, its arc is removed for `wire/2 / sin θ + wire/2 + gap` either side of the crossing, which keeps
the round end `gap` clear of the over-wire even at shallow angles. Overlapping cut intervals are merged cyclically.
The pieces left are resampled with exact end points, and pieces shorter than 1.5 × wire are dropped so no crumbs
are left. Uncut rings stay closed loops. Missing rings (`holes`, seeded) and field points (`fieldHoles`) remove
large rings, and their connectors go with them. Output is plain strokes at constant radius, with a small fillet.

**Verification.** The Node harness ran the defaults, each weave, and 25 random parameter sets (a third of them on
a 260×140 board). All outputs were non-empty, finite, inside the board, and the same on a repeat run. Each weave,
the three presets and a field-point case went through the full field → contour → SVG pipeline, and every subpath
closed (M count = Z count). Rendered previews were checked by eye. The first European rule (sign of the side) left
some pairs unlinked, which is why the ranked rule replaced it. The page loaded in headless Chrome with no JS errors.

**Params.** Weave: `weave` (Japanese 6-in-1 / Japanese 4-in-1 / Hex lace / European 4-in-1), `size` (ring Ø mm),
`spacing`, `link` (reach / overlap), `flat` (roundness), `lean` (European), `rotate` · Wire: `wire` (mm), `gap`
(crossing gap mm), `chirality` · Layout: `margin`, `holes`, `seed` · Field points: `fieldHoles`.

**Presets.** Japanese mail (6-in-1 defaults) · Moth-eaten links (Japanese 4-in-1 with seeded missing rings) ·
Hauberk (European 4-in-1, rounder rings, light lean).

**Inspiration.**
- https://www.mailleartisans.org/articles/articledisplay.php?key=645 (M.A.I.L. on Japanese weaves and minimum aspect ratios)
- https://moaatt2.github.io/test-blog/chainmail_posts/japanese_6_in_1.html (Japanese 6-in-1: large and small ring sizes)
- https://www.chainmaillers.com/resources/european-4-in-1.44 (European 4-in-1: each ring through four others, alternating rows)
- https://www.instructables.com/How-to-make-Japanese-6-1-Maille-Armor (how the flat Japanese mesh goes together)

---

## 2026-11-10 — `scroll` · Scrollwork

**Territory:** Scroll ornament: the Māori kōwhaiwhai koru (pītau), the classical acanthus rinceau and the fern
crozier, built with a curve-*drawing* rule from computational aesthetics (Xu & Mould's magnetic curves). It is not
a tiling, a knot, a flow field, a growth simulation or a turtle walk.

**Idea.** A charged particle moving at constant speed through a magnetic field turns at a rate set by the field
strength. If the field strengthens as the particle travels, the curvature rises steadily and the path winds into a
spiral. Ruskin called this kind of curve the most beautiful, because its curvature always changes. When curvature
only ever increases, each osculating circle sits inside the previous one (the Tait–Kneser theorem), so a scroll can
never cross itself. Kōwhaiwhai uses one stencil element, the koru: a stem that curls into a round bulb. Koiri are
koru that branch off one another, turning back and forth. The traditional rule is that a bulb never touches a stem.
The generator takes those rules (spiral, bulb, branch, alternate sense, keep clear), not any particular painting.

**How the code realises it.** `trace` integrates κ(s) = e^(Curl·s/R)/R with a midpoint step of 0.4 mm. The scroll
stops when its radius of curvature reaches the eye (bulb + gap/2), when it hits the margin, or when it comes within
`gap` of anything already placed or of its own earlier coils. Clearance is checked against a uniform disc grid that
stores each point's stroke radius. The stroke tapers from `width` to half of it. The end gets a bulb blob as large
as the clearance allows, up to `bulb`. Each finished scroll buds children at arc steps of `buds` × R from its convex
side. A child leaves at `angle` with radius `child` × R and 80% of the parent's local width. It curls the opposite
way (an S, the koiri), the same way (nested hooks) or at random, down to `depth` levels, grown breadth-first. Buds
too short to read (under ½R or 4 widths) are thrown away so nothing reads as a bump. There are three root modes:

- **Free:** dart-thrown seeds, each grown both ways into an S-scroll, so no blunt stub ends. Field points add seeds.
- **Fronds:** roots rise from the bottom edge. A "pre" stretch of near-zero curvature (curvature falls off five
  times faster before the spiral starts) gives a tall stem, which then rolls over into a crozier.
- **Vine:** sine stems in rows. Every crest gets a bud on its convex side, so scrolls alternate above and below,
  as in a rinceau. All stems are placed before any scroll grows, so no row gets crowded out.

Results are memoised on the params, board size and field points. Rectangular boards are respected throughout.

**Verification.** The Node harness ran the defaults in all three modes, a 300×120 board and 25 random parameter
sets drawn from the `rand` ranges. All outputs were non-empty and finite, stayed inside the board, and never went
below a 0.3 mm half-width. Free, Fronds and Vine went through field → contour → SVG with every subpath closed and
no NaNs. Previews were rendered to PNG and checked by eye. Tuning came from those previews:

- The curl rate was lowered so scrolls wind about 1.5–2 turns.
- Free roots became S-scrolls.
- Frond stems were straightened and stopped leaning into each other.
- The minimum bud length was raised.

The page served with 200s and loaded in headless Chrome with no console errors.

**Params.** Roots: `layout` (Free S-scrolls / Fronds / Vine stems), `count` (roots or rows), `size` (scroll radius mm),
`margin`, `seed` · Scrolls: `curl` (curl rate), `depth`, `child` (child scale), `buds` (bud spacing × radius),
`angle` (branch angle), `sense` (child curl: opposite / same / mixed) · Stroke: `width`, `bulb`, `gap`, `fillet`.

**Presets.** Koru scrolls (Free, defaults) · Rinceau vine (three vine rows of S-scrolls) · Fern fronds (six croziers
budding koru along their stems).

**Inspiration.**
- https://diglib.eg.org/items/5da6061c-e7e8-4967-a2e1-f9c23978a92a (Xu & Mould, "Magnetic Curves: Curvature-Controlled Aesthetic Curves Using Magnetic Fields", CAe 2009)
- https://gigl.scs.carleton.ca/papers/artn-cae.pdf (the paper's PDF: particle tracing, rising curvature, branching)
- https://www.gwern.net/docs/www/medium.com/7bd8bde613014cbb3fa8aabed5733ebbb8709c50.html (Lopyrev, "Computer-generated Floral Ornament Based on Magnetic Curves")
- https://anzaae.nz/wp-content/uploads/2024/02/Kowhaiwhaiforbeginners.pdf (kōwhaiwhai for beginners: koru/pītau, stencil and symmetry)
- https://te-kete-ako.pages.dev/handouts/kowhaiwhai-pattern-template-level3.html (koiri, rauru and the bulb-never-touches-the-stem convention)
- https://github.com/annayudovin/PDN-ScrollGeneratorPlugin (a different approach to scroll ornament: a tree of packed circles)

## 2026-11-11 — `conformal` · Conformal

**Territory:** Complex analysis — conformal maps of a square lattice, the transform behind conformal grid plots and
the twisted Droste effect (a map rule; not a Euclidean tiling, knot, curve, maze or flow, and unlike Hyperbolic it
is not a reflection group).

**Idea.** A conformal map preserves angles, so a small square stays a small square however much it is bent: tiles
change size and swing round the poles, but never shear. The generator runs the map from the board into lattice
space, W(z) says which lattice cell every board point lands in. Six functions give six families of curve nets:
log z (rings and spokes, or a spiral), alternating pole pairs (the Apollonian circle net of bipolar coordinates at
order 1), Cassini ovals, confocal ellipses and hyperbolae, the inversion 1/z (circles tangent at a point) and zⁿ
(hyperbola nets). The logarithm is multivalued, so a seam-free lattice needs one circuit of a pole to be a lattice
vector: W = κ·log ζ with κ = (B − iA)/2π sends the 2πi of a circuit to the vector (A, B). `divs` and `spiral` are
therefore integers. A + B is forced even for the checkerboard and A even for bands, so the colours close too.

**How the code realises it.** `generateBoard` returns an implicit field. At each sample it evaluates W and the
local scale |W′|, measures a rounded tile (or diamond, or band) in lattice units and converts to mm by 1/|W′|, so
the gap between tiles is the same number of mm everywhere and the outline is one clean closed curve per tile. Tiles
cannot shrink without limit, so each sample finds its tile's true centre by Newton's method on W(z) − W(z₀), using
logs of ratios so it never crosses a branch cut, and tiles are dropped by their measured size at that centre. Every
sample in a tile gets the same answer, so a tile leaves whole and nothing is cut to a sliver. Poles can carry a
solid cap with clearance kept round it; bands get a cap sized automatically to where they are wide enough. Clipped
edge tiles must keep their centre well inside the outline, or a "Whole tiles only" edge can be chosen instead. The
|W′| floor keeps the field sane at zeros of W′ (the saddles at the centre of the higher-order maps).

**Verification.** The Node harness ran nine map/pattern combinations, a 300×120 board and 25 random parameter sets
from the `rand` ranges. All outputs were non-empty and finite, stayed inside the board, and every path closed (the
sample SVG has 200 closed paths). After fixes no loop in any run is under 1.5 mm². Tuning from previews
and the tiny-loop report:

- Pole spread now scales with board width, so wide boards use their full length.
- Newton gives up gracefully beside zeros of W′, where tiles are huge and there is nothing to drop.
- Clipped edge tiles must have their centre inside by 0.18 of a cell, and the clip corner is rounded.
- Caps under 1 mm are treated as no cap.

The page served with 200s and loaded in headless Chrome with no console errors.

**Params.** Map: `map`, `order`, `spread`, `angle` · Lattice: `divs`, `spiral`, `drift` · Tiles: `pattern`
(checker / every tile / diamonds / bands), `gap`, `round`, `minTile`, `cap` · Board: `edge`, `margin`, `fieldGain`.

**Presets.** Apollonian checker (defaults) · Log spiral checker · Cassini paving.

**Inspiration.**
- https://archive.bridgesmathart.org/2023/bridges2023-113.pdf (Bridges 2023: mapping tilings through complex functions such as 1/z and log z)
- https://www.sqrt.ch/Buch/schachexp (conformal mapping of a checkerboard)
- https://3d-xplormath.org/j/docs/en/3dxm.gallery.ConformalMaps.ATG.html (Cartesian and polar conformal grids in a gallery of maps)
- https://rosetta.to/u/3blue1brown/how-and-why-to-take-a-logarithm-of-an-image (taking a logarithm, the twisted Droste / Print Gallery construction)
- https://users.mai.liu.se/hanlu09/complex/domain_coloring.html (domain colouring and grid views of analytic functions)

## 2026-11-12 — `karesansui` · Karesansui

**Territory:** Japanese dry landscape gardens (karesansui) — the gardener's raking rule for gravel round rock groups
(a landscape/craft practice, not a tiling, knot, curve, maze, flow field or plate mode).

**Idea.** In a Zen rock garden the stones sit in small groups, the gravel round each group is raked into concentric
rings that follow the stones' outline like ripples round an island, and beyond the rings the rake is pulled in long
parallel lines across the whole garden that stop short where they meet the outermost ring. Some gardens rake gentle
waves instead of straight lines, or let the rings spread until the ripples of neighbouring groups meet.

**How the code realises it.** A board generator returning an implicit field. Rock groups are placed by seeded dart
throwing (spacing relaxed if the garden is crowded); each group is a main stone plus smaller companion stones leaning
on it, every stone a circle with a two-harmonic wobble. D, the distance to the nearest group, is a smooth minimum of
the groups, so the rings of nearby groups fuse into one rounded offset outline instead of crossing. Rings are the
bands where D lands on firstGap + w/2 + j·pitch, measured in mm by dividing by |∇D| so they keep their width through
the blends. Raked lines are bands of the rotated, optionally sine-waved coordinate (normalised by its slope, with the
wave height capped so the steep flanks never pinch the gravel between lines under 0.6 mm), cut back with a fillet
wherever D is inside the ring zone plus a gap. "Ripples" mode lets the rings run on across the whole garden; "Plain"
leaves the open gravel smooth. An optional raised edging frame runs round the outline with the raking stopped short
of it, and field points drop extra stones. Ridge width is clamped to pitch − 0.6 mm so no slit is a hairline.

**Params.** Rocks: seed, rock groups, stones per group, rock size, irregularity, rocks (raised / hidden). Rake: rake
pitch, ridge width, rings per group, gap to stone, ring merge. Gravel: open gravel (raked lines / ripples / plain),
line angle, wave height, wavelength, gap to rings. Board: edging frame, margin, outline corner, fillet, points → extra
rocks.

**Presets.** Raked garden (defaults: three groups, straight lines), Rippling stones (four single stones, ripples fill
the garden), Wave rake (two three-stone groups, waved lines, edging frame).

**Inspiration.**
- https://japanesegardens.jp/elements/gravel-patterns/ (raked gravel patterns: straight lines as still water, rings as ripples, waves)
- https://www.buildajapanesegarden.com/wp-content/uploads/2018/10/How-to..-rake-patterns-in-a-Zen-garden.pdf (how the rings and lines are raked, and where lines stop)
- https://www.huffingtonpost.com/entry/zen-rock-gardens_us_9158716 (rocks in subgroups, circular raking round each, straight lines beyond)
- https://superhivemarket.com/products/zenrake-procedural-zen-garden-patterns (ZenRake: procedural raking in Blender, the generative angle)

---

## 2026-11-13 — `bond` · Brick Bond

**Territory:** Masonry and paving: the bricklayer's bonds. These are placement rules for one rectangle size, so that
no joint runs straight through the work. It isn't a textile drawdown (Weave), a random tile grid or a cut-line
puzzle.

**Idea.** Every bond is a lattice: a cell of one to n rectangles repeated by two translation vectors. The wall
bonds lay courses of stretchers (length L) and headers (L/2). *Running* shifts each course by a fraction of a
brick (0 gives stack bond). *English* alternates a stretcher course with a header course. *Flemish* alternates
stretcher and header within a course, and the next course shifts by half a period so every header sits centred
on the stretcher below. *Garden wall* uses the same rule with three stretchers to each header. The paving bonds
use L × W pavers. *Basketweave* packs n pavers into a square and gives alternate squares a quarter turn.
*Herringbone* is a staircase with cell vectors (W, W) and (L + W, W − L), so each paver's end butts against the
side of the next. *Pinwheel* rings four pavers round a half-size square. The harness checks that every cell
tiles the plane exactly. The lattice is turned by `angle` (45° gives the classic herringbone floor). Each brick
is a rounded-rectangle SDF inset by half the joint, found through spatial bins, and clipped to the frame. A cut
brick is dropped when less than `trim` % of it is left inside the frame, which stops slivers at the edge. Wear
shrinks bricks at random, and more strongly near field points. Missing bricks leaves gaps. An optional border
bar frames the work for coasters.

**Params:** bond, brick length, length : width, course offset, angle, pinwheel centre block · joint, corner round,
wear, missing bricks, field points → wear, seed · outline (rounded rectangle / circle), margin, outline corner,
border, keep cut bricks ≥ %.

**Presets:** Herringbone floor · Basketweave coaster · Weathered Flemish wall · Pinwheel paving.

**Inspiration:**
- https://architextures.org/stories/brick-bonds
- https://emis.univie.ac.at/journals/NNJ/Didactics-Reid.html (Reid, "The Mathematics of Brick Patterns", symmetry groups of brick bonds)
- https://www.designingbuildings.co.uk/wiki/Types_of_brick_bonding
- https://www.hgtv.com/gardening/landscaping-and-hardscaping/brick-patterns-for-walkways

## 2026-11-14 — `lissajous` · Lissajous

**Territory:** Physics and instruments: oscilloscope Lissajous figures and the pendulum harmonograph. This is the
figure two perpendicular oscillations trace when they are added together. It isn't a rolling-circle rosette
(Guilloché), a turtle walk (Spirolateral) or a standing-wave field (Chladni).

**Idea.** A spot moves by x = sin(a·t + δ), y = sin(b·t). With whole-number frequencies the figure closes after
one period. The ratio a : b sets the lobes across and down, and is reduced first, so 4 : 2 draws the same curve as
2 : 1. The phase δ morphs the figure from an open arc (δ = 0 with a or b even) to the woven, symmetric figure
(δ = 90°). Shifting t by π / b turns δ by a·π / b and only flips y, so 180° / b covers every distinct figure; the
phase sweep uses that span. A *harmonograph* is the same rule with pendulums that lose energy. The amplitude
decays by e^(−decay) each period and b is detuned slightly, so each pass lands inside and turned from the one
before, and the figure spirals in. It is drawn for `periods` periods and cut off at 30 % of full size, before the
centre clogs into a solid knot. Each figure is one tapered stroke, scaled into its cell by its rotated bounding
box. The band is capped at a third of the gap between neighbouring lobes (≈ π / 2·max(a, b) of the half-size)
and between harmonograph passes, so gaps stay open. *Swell* thickens the band where the pen slows at the turning
points, like ink pooling on a plotter. There are four layouts: one large figure, the same figure in every cell,
a Lissajous table (a steps along each row, b down each column, the classic chart) and a phase sweep (one ratio,
δ stepping cell by cell). Board generator, so it respects rectangular boards. The harness ran the defaults, 25
random parameter sets and every preset through the full field → contour → SVG pipeline: all paths are closed,
with no islands under 2 mm².

**Params:** frequency a, frequency b, phase δ · periods, decay per period, detune b · layout, columns, rows, fill
cell, rotation, margin · band width, swell at turns, merge, field points → grow.

**Presets:** Lissajous table · Harmonograph spiral · Phase sweep.

**Inspiration:**
- https://chameleontk.github.io/code-challanges/week2_lissajous_curve_table/index.html (Lissajous curve table)
- https://barbegenerativediary.com/en/tutorials/lissajous-figures-exploring-patterns-born-of-waves-and-vibrations/
- https://jmsallan.netlify.app/blog/liisajous-curves (grids over ratio and phase)
- https://paulbourke.net/geometry/harmonograph
- https://www.bit-101.com/2017/2022/11/coding-curves-05-harmonographs/

## 2026-11-15 — `arctic` · Arctic

**Territory:** Statistical mechanics and combinatorics: random tilings and the arctic circle theorem (Jockusch,
Propp and Shor). This is a sampling rule, the Markov chain physicists use for crystals. It isn't a fixed tiling
(Multigrid, Brick Bond), a growth process (Growth, Venation) or a symmetry construction (Wallpaper).

**Idea.** A lozenge tiling of an a × b × c hexagon is a heap of unit cubes in a box, seen from the corner (a
plane partition). A domino tiling of the Aztec diamond is its two-tile cousin. Both are sampled with Glauber
dynamics: pick a random site and try the one local move there. For lozenges that means adding or removing a cube
(three lozenges rotating round a vertex) when the heap stays monotone. For dominoes it means turning a 2 × 2 pair a
quarter turn. Run long enough from a frozen start (empty box, all-horizontal dominoes), every tiling becomes
equally likely. The corners lock into frozen, bricked regions, and only inside the inscribed circle is the tiling
disordered. *Melt* stops the chain early, so the crystal is caught half-thawed. *Bias* weights the moves (per cube,
or per vertical domino), squashing the circle into an ellipse or a heap. A third kind fills the whole
(rectangular) board with dominoes: a uniform random brick texture with no frozen corners. The cube heap is
projected isometrically. The wall faces come from the height differences between neighbouring columns. Tiles are
rotated, fitted into the margin box and drawn as one SDF: convex polygons with each edge inset by half the joint
and corners rounded. Tiles thinner than 0.5 mm inradius are dropped. Tile families can be thinned. *Drop one*
hides the cube tops (or vertical dominoes) for a strong 3-D read. Lozenges can also be drawn as *strands*:
non-crossing lattice paths through the two wall families, which are the contour lines h = k + ½ of the heap. They
are chained, Chaikin-smoothed and capped at a third of the strand spacing, so neighbouring strands never merge.
Board generator, so it respects rectangular boards. The harness ran the defaults and 25 random parameter sets
(square and rectangular boards), plus all three presets through the full field → contour → SVG pipeline. Every
path is closed, with no NaNs.

**Params:** tiling (lozenge hexagon / Aztec diamond / domino rectangle), order, box depth, melt, bias, seed ·
draw (tiles / strands), show (all / drop one family / one family / alternate classes), joint, corner round,
strand width, rotate, margin, field points → shrink.

**Presets:** Cube heap · Arctic circle · Heap contours.

**Inspiration:**
- https://arxiv.org/abs/math/9801068 (Jockusch, Propp, Shor — Random domino tilings and the arctic circle theorem)
- https://arxiv.org/abs/1310.5844 (Laslier & Toninelli — Lozenge tilings, Glauber dynamics and macroscopic shape)
- https://arxiv.org/pdf/2207.01444 (mixing time of the lozenge tiling Glauber dynamics)
- https://math.uni.lu/eml/assets/reports/2022/arctic.pdf (student report on simulating the arctic circle)
- https://cp4space.hatsya.com/?p=3528 (cp4space — random tilings, shuffling and the arctic circle)

---

## 2026-11-16 — `bzwaves` · BZ Waves

**Territory:** Chemistry and excitable media: the Belousov–Zhabotinsky reaction, the chemical oscillator whose
waves form rotating spirals and expanding target rings in a thin dish. This is a wave-propagation rule (phase
singularities and front annihilation). It isn't a stationary Turing pattern (Turing), a warped stripe field
(Marble), the nodal lines of a standing wave (Chladni) or a flow field (Streamlines).

**Idea.** In an excitable medium, every pacemaker sends out a wave each period. A *target* source makes
concentric rings. A *spiral* source is a broken front rotating round a phase singularity, so its crests form an
m-armed Archimedean spiral of constant pitch λ. Opposite-chirality spirals are born in counter-rotating pairs.
When two waves meet head-on they annihilate, so the dish splits into domains, one per source. On each boundary,
both fronts arrive at the same moment, so the crests from the two sides join into the V-shaped collision cusps
you see in photos of the reaction.

**How the code realises it.** Board generator returning an SDF (`evalFn`), like Chladni. Each source i has a
wave phase `Φ_i = r_i/λ − s_i·m_i·θ_i/2π + o_i` (s = ±1 chirality, m arms, m = 0 for targets), and crests sit
where Φ_i is a whole number. Any curve where frac(Φ_i) = frac(Φ_j) is a valid steady collision boundary. The
code takes Δ_ij = 0, where Δ_ij is Φ_i − Φ_j with each angle measured from the direction to the other source
(so the branch cuts point away, behind the cores). It is shifted by a whole number of periods to sit near the
middle, so crests meet *exactly* on the boundary. A point belongs to the source with the smallest max_j Δ_ij,
and the binding neighbour j defines the boundary distance `ρ = Δ_ij / |∇Δ_ij|` (analytic gradient). Bands are
`|frac(Φ)| < duty/2`, turned into a pseudo-distance in mm by dividing by `|∇Φ| = √(1/λ² + (m/2πr)²)`. A round
core (≈ 0.24λ, growing with arm count) covers the pinch at each spiral centre. *Merge* takes
`min(max(band_i, ρ), max(band_j, −ρ))`, a continuous field, so the fronts fuse. *Seam* insets both domains by
half a gap, giving cells of spirals separated by grooves. Sources are placed by seeded dart throwing at least
(m_i + m_j)/2 + 1.2 wavelengths apart, so no branch cut ever reaches a boundary. Front width and gap are clamped
to ≥ 0.6 mm. The margin outline (rounded rectangle or circle) is a smooth max, so the board's real width and
height are respected. Field points can become extra spiral cores (chirality from the point's sign) and/or
thicken the fronts. The harness ran the defaults and 25 random parameter sets (square and 260 × 140 boards),
plus all three presets through field → contour → SVG. Output was non-empty everywhere, with no NaNs and every
subpath closed with Z. Known roughness: in *seam* mode, a seam that runs nearly along a band can chop it into a
dashed row of short pieces, and triple junctions can be untidy.

**Params.** Sources: `kind` (spirals and targets / spirals / counter-rotating pairs / targets), `count`, `arms`,
`seed` · Waves: `wavelength` (mm), `width` (front width × λ), `core` (× λ), `collide` (merge / seam), `seam`
(mm), `fillet` · Board: `frame` (rounded rectangle / circle), `margin`, `edgeRound` · Field points:
`fieldCores`, `fieldThick`.

**Presets.** BZ waves (five mixed sources, fused cusps) · Spiral pairs (two counter-rotating pairs whose
double spirals merge into one front) · Target rings (six pacemakers in a circular plate).

**Inspiration.**
- https://neurophysics.ucsd.edu/courses/physics_173_273/bz_paper.PDF (the BZ reaction as a pattern-forming chemical oscillator)
- https://physics.aps.org/articles/v12/148 (Physics: designer BZ wave sources and their interacting wave patterns)
- https://woosterdigital.org/BZ-history/items/show/205 (Müller & Plesser: the rotating chemical spiral as an Archimedean spiral)
- https://link.aps.org/accepted/10.1103/PhysRevE.83.056213 (spiral fronts of constant pitch; the tip as a phase singularity)
- https://arxiv.org/pdf/2111.13434 (counter-rotating spiral pairs and their annihilation)
- https://www.raster.art/artwork/belousov-zhabotinsky-scroll-by-jonathan-mccabe/about (BZ as generative art: Jonathan McCabe)

## 2026-11-17 — `kagome` · Kagome

**Territory:** Basketry and textile structure: the Japanese *kagome* / *mutsume-ami* ("six-eyed weave"), the
triaxial interlace of bamboo baskets, cane chair seats and sieves. It is a three-direction weave with hexagonal
holes. It isn't a two-direction loom draft (Weave), a lattice of joinery bars (Kumiko), a knot diagram
(Knotwork, Knots) or a strapwork star pattern (Hankin).

**Idea.** Three families of straight strips run at 60° to each other. With the families offset so that no three
strips meet at a point, the crossings form the trihexagonal (kagome) net: hexagonal holes, each ringed by six
triangles. The weave rule is a single line: family k always passes *over* family k + 1 (mod 3). Along any strip
the crossings alternate between the other two families, so every strip goes over, under, over, under. That is
the classic self-bracing triaxial interlace, and it is why each triangle shows a little pinwheel.

**How the code realises it.** Board generator, built like Weave. Family k lies on the lines
`n_k·(x − c) = (i + o_k)·pitch` with unit normals 120° apart. Since n₀ + n₁ + n₂ = 0, three lines are concurrent
only when the offsets sum to an integer. Shifting one family by *triangle split* (0.5 = true kagome with equal
triangles, smaller = lopsided triangles) pulls each triple point apart into an up and a down triangle. A strip of
family k dives under family k + 2 exactly at its crossings with that family, which are evenly spaced
(2·pitch/√3) and solved in closed form. So each strip is cut into pieces running from one under-crossing to the
next, and each piece carries the strip over one family-(k+1) crossing in its middle. Each tip stops at
`(r_over + gap + r_tip) / (sin 60° · (1 − strain))` along the strip. That is the distance at which the round
tip clears the edge of the strip it dives under by `gap`, measured across the 60° crossing, using that strip's
actual radius at the crossing. The pillow profile ramps the radius at 0.55 mm/mm, slower than the tip moves away
from the crossing strip (≥ sin 60° · 0.75). As a result, every piece is its own closed island with guaranteed
clearance.

Strip width is budgeted from both constraints. Parallel strips must stay `gap` apart, and the tip cut must leave
more than half of each piece visible, so the weave still reads as over/under. *Omit strips* (seeded) removes
whole strips. This opens bigger, irregular holes, and the pieces that would have dived under a removed strip
simply join, which gives a "mad weave" look. *Ripple* (two crossed sines) or *Dome* (radial pull-in
`v·(1 − b|v|²/R²)`) bends the whole weave through one smooth map. Its strain is capped at 0.25 × amount, and
that strain is paid for up front in every clearance. Pieces are sampled densely, warped, then trimmed against a
rectangle, circle or flat-topped hexagon frame. The frame is a signed distance; each cut end is moved by
interpolation onto the point where its disc is tangent to the frame, or to the rim band plus `gap` when *Rim
band* is on, and stubs shorter than 3 r are dropped. Field points thicken strips, capped at the parallel-strip
room. The harness ran the defaults, 25 random sets (square and 260 × 140 boards) and the three presets. On
every run the raw strokes were finite and inside the board, with a measured minimum clearance between different
pieces of ≥ gap (within sampling) and a minimum half-width ≥ 0.3 mm. Field → contour → SVG gave exactly one
closed loop per piece (two for the rim), every subpath ending in Z.

**Params.** Lattice: `pitch` (mm), `shift` (triangle split), `angle`, `omit`, `seed` · Strips: `width`
(× room), `gap` (mm), `pinch` (tip pinch) · Warp: `warp` (flat / ripple / dome), `warpAmt` · Frame: `shape`
(board / circle / hexagon), `rim`, `margin`, `fillet`, `fieldGain`.

**Presets.** Kagome basket (the plain hexagonal weave filling the board) · Domed sieve (a round woven tray with
a rim, bulging in the middle) · Mad weave (lopsided triangles, missing strips and a ripple in a hexagon).

**Inspiration.**
- https://www.mlit.go.jp/tagengo-db/common/001550738.docx (Japanese bamboo weaving glossary: mutsume-ami, strips in three directions with hexagonal openings)
- https://www.entoten.com/2023/03/27/basket-weave-patterns-kikko-ajiro-and-mutsume/ (kikko, ajiro and mutsume basket weaves)
- https://archive.bridgesmathart.org/2023/bridges2023-337.pdf (Gailiunas, Bridges 2023: kagome as the rectified triangular/hexagonal tiling)
- https://me.bme.hu/sites/default/files/page/Baskets.pdf (the geometry of triaxial baskets: the (3.6.3.6) net and defects)
- https://arxiv.org/pdf/2011.12327 (Baek et al., smooth triaxial weaving with naturally curved ribbons: the warped-weave angle)
- https://nationalbasketry.org/triaxial-weaving-exploring-the-hexagon-mad-weave/ (triaxial weaving: the hexagon and mad weave)

---

## 2026-11-18 — `kirigami` · Kirigami

**Territory:** Mechanical metamaterials and laser-cut flexures: the rotating-unit auxetic cut patterns of kirigami
(Grima & Evans' rotating squares and triangles; Rafsanjani & Bertoldi's laser-cut perforated sheets). This is a
*mechanism* rule, not a tiling, packing, weave or lattice of bars. One hinge angle sets the shape of every cut, and
grading it across the sheet is how "programmable" kirigami gets different stretch in different places.

**Idea.** Slit a sheet so that it falls apart into rigid units (squares on a square lattice, or triangles on a
honeycomb of centres), still joined corner to corner by small hinges. Pull it and every unit turns, neighbours in
opposite senses, and the slits open into diamond (or star / hexagon) holes. One angle β describes the mechanism:
the angle between a unit's hinge corner and the line to the neighbour it is hinged to. β = 180°/n is the closed
sheet, where units sit edge to edge and the slits are just the cut. β = 0 is fully open, where units touch only at
their tips (for triangles, this is the kagome net).

**How the code realises it.** Board generator (SDF `evalFn`, like Brick Bond). Unit centres sit on a fixed lattice
of pitch P, on sublattices with sign σ = ±1 (a chequerboard for squares; the two honeycomb sublattices for
triangles). A unit's hinge corner for the neighbour in direction φ sits at angle φ − σβ. Its circumradius is
P / (2 cos β), so the corners of two hinged units meet exactly half-way between their centres. Each corner is used
by exactly one neighbour, and the alternating turns fall out of the sign. The opening u = 1 − β·n/180° is graded per
unit: uniform, linear (along *grade angle*, scaled to the frame's extent in that direction), radial, concentric
rings, or seeded smooth noise (four plane waves), plus field points. Units therefore shrink and turn as their holes
open. Each unit is the regular polygon shrunk by half the cut width plus the corner round, then rounded (exact
polygon SDF − r). Each hinge is a capsule joining the two rounded corners' centres, smooth-unioned, so the sheet
stays one connected piece. An optional centre hole is punched only where it leaves a ≥ 0.8 mm wall. Units are
clipped to a rounded-rectangle or circle outline. When there is a rim, they run into it and fuse; without one,
units keeping too little of themselves inside the frame are dropped. The harness ran the defaults, 25 random sets
(200², 300 × 150 and 150 × 260 boards) and all three presets through field → contour → SVG. Every run gave finite
output and non-empty geometry, and every subpath ended in Z. Loop counts matched the holes expected from the
lattice: about one hole per square unit, one per two triangles, plus one per punched centre.

**Params.** Lattice: `lattice` (rotating squares / rotating triangles), `pitch` (mm), `angle` · Opening: `open`,
`openEnd`, `grade` (uniform / linear / radial / rings / noise), `gradeAngle`, `waves`, `seed`, `fieldGain` ·
Cuts: `kerf` (cut width, mm), `hinge` (hinge width, mm), `round`, `hole` · Frame: `shape`, `margin`,
`outerRound`, `rim`.

**Presets.** Kirigami sheet (rotating squares in a rimmed square, closed slits in the middle opening to diamonds at
the edge) · Opening triangles (rotating triangles in a circle, opening from three-armed slits to kagome holes left to
right) · Flex rings (45° squares with punched centres, opening and closing in concentric rings).

**Inspiration.**
- https://arxiv.org/pdf/1612.05988 (Rafsanjani & Pasini, bistable auxetic metamaterials from rotating units with laser-cut perforations)
- https://fabacademy.org/2018/labs/fablabulb/FAB14_workshop_bistable.html (parametric SVG generator for laser-cut rotating square / triangle units: unit length, hinge gap, cut size)
- https://arxiv.org/pdf/2206.00153 (planar kirigami as generalized continua: the rotating-squares mechanism and its slit opening angle as a field)
- https://segaviv.github.io/papers/hinged_kirigami/hinged_kirigami.pdf (hinged kirigami: computational design of rotating-unit cut patterns)
- https://materialdistrict.com/article/cutting-patterns-give-kirigami-materials-new-mechanical-properties/ (cut patterns giving kirigami sheets new mechanical properties)
- https://pubmed.ncbi.nlm.nih.gov/35160560/ (rotating squares laser-slit into an auxetic compound fabric: open area vs. cell size)

---

## 2026-11-19 — `reptile` · Rep-Tiles

**Territory:** Recreational mathematics / aperiodic order: rep-tiles and substitution tilings (Golomb's
self-replicating shapes; Conway and Radin's pinwheel). This is a dissection rule, not a lattice, a multigrid
or a stochastic crack grammar.

**Idea.** A rep-tile can be cut into smaller copies of itself. Cut every piece again and again and you get a
substitution tiling. Five tiles are built in: Conway's **pinwheel** triangle (legs 1:2 → 5 copies at 1/√5,
each turned by the irrational arctan ½, so the pieces end up in infinitely many orientations), the **chair**
L-tromino (4 half-size copies), the **sphinx** hexiamond (4 copies), the **30-60-90** triangle (3 copies at
1/√3) and the **right isosceles** triangle (2 copies at 1/√2). The branches don't all stop at the same
depth. Each piece splits only while it is larger than a target size. That target can shrink toward the
centre, sweep across the board (doubling or halving per unit) or tighten round field points, and a seeded
chance keeps some pieces whole a level early. Scales mix the way they do in Hobbs-style recursive
subdivision, but every piece keeps the rep-tile's shape and the T-junctions follow the substitution rule.

**How the code realises it.** Each prototile is a canonical polygon plus its children, listed as vertex lists
in the same vertex order. That order carries orientation and mirroring, and each child's affine map is
recovered from its first three vertices. The sphinx dissection was found by an exhaustive exact-cover search
over half-size sphinxes on the triangular lattice; there is exactly one. The pinwheel uses the altitude cut
plus a midpoint split of the larger remainder. The largest inscribed circle of each prototile is sampled once.
It places the first supertile over the board (that circle scaled to the board's half-diagonal, rotated by
`rotate`) and sets the smallest piece that can still hold a cell after the groove eats in. A breadth-first
queue applies the child maps and culls pieces off the board. Rendering follows the Ice Ray field rule: half
the groove width minus the distance to the nearest edge, soft-min across the two nearest edge *lines*.
Collinear edges share an id, so a big piece's side and the small pieces along it don't double up, and only
real corners get rounded. Each edge's groove can widen with its piece size (`hier`). The result is clipped by
a rounded-square or circular window with an optional frame bar. It is drawn as rounded cells, or inverted as
a lattice of bars.

**Params.** Tile: `tile` (pinwheel / chair / sphinx / kite (30-60-90) / halves), `rotate`, `shape`,
`margin`, `frame` · Subdivide: `cell` (target piece size mm), `centre`, `sweep`, `keep`, `seed` · Finish:
`draw` (pieces / lattice), `gap` (groove mm), `hier` (wider grooves round big pieces), `round`,
`fieldGain`.

**Presets.** Pinwheel (default: pinwheel triangles, finer toward the centre) · Chair fractal (L-trominoes
nesting into a dense core, wider grooves round the big chairs) · Kite lattice (30-60-90 triangles drawn as a
framed bar lattice, with star-like hubs where the triangles meet).

**Inspiration.**
- https://chaimgoodmanstrauss.com/?p=1586 (Goodman-Strauss, The Pinwheel Tiling)
- https://arxiv.org/abs/math/9712263 (Sadun, Some Generalizations of the Pinwheel Tiling)
- https://tilings.math.uni-bielefeld.de/glossary (Tilings Encyclopedia: substitution rules, chair, sphinx)
- https://demonstrations.wolfram.com/RecursiveExercisesIVRepTiles/ (recursive rep-tile dissections)
- https://ox.github.io/2020/11/02/subdiv-1.html (recursive subdivision for pen plotting, with a depth cap)
- https://tylerxhobbs.com/essays/2018/executing-generative-art-with-a-plotter (Hobbs on plotter subdivision work)

---

## 2026-11-20 — `logcabin` · Log Cabin

**Territory:** Textile tradition: American patchwork, the Log Cabin quilt block and its named settings. The
first quilting entry in the log. It is a block-and-setting rule, not a brick bond, a Truchet tile set or a
subdivision.

**Idea.** A Log Cabin block starts from a centre square ("the hearth"). Each round adds one strip ("log") to
every side, so the block spirals outward. Logs on two adjacent sides are light and on the other two dark, so
the block splits on its diagonal into a light and a dark triangle of nested L's. The quilt's design comes
from how the blocks are turned. **Barn Raising** gives concentric diamonds. **Straight Furrow** gives diagonal
stripes. **Streak of Lightning** gives zigzags. **Diamonds** turns every 2 × 2 group's dark corners inward.
**Windmill** turns the four blocks of a group a quarter turn each. **Light & dark** turns every block the same
way. Two well-known variants are built in. Curvy log cabin cuts the dark logs wider than the light ones, so the
centre drifts toward the light corner and the straight bands read as curves. Courthouse Steps puts light logs
on top and bottom and dark logs left and right.

**How the code realises it.** It is a board generator returning a signed-distance `evalFn`, like Brick Bond.
Blocks of side S fill the board's real width and height: the column count is set and rows follow from the
aspect, with optional sashing between blocks and an optional border bar hugging the quilt. Each block is built
in a local frame with its dark corner at bottom-left. Rounds append top/right (light, width w(1 − curve)) and
bottom/left (dark, width w(1 + curve)), then the block is recentred. `darkCorner(setting, i, j)` picks the
dark corner per block. Barn raising uses the diamond ring ⌊|u|⌋ + ⌊|v|⌋ and the quadrant. Furrow uses the
parity of i − j. Lightning mirrors odd columns of the furrow rule. Diamonds and windmill index into the 2 × 2
group. The local frame is mirrored onto that corner; courthouse blocks transpose instead. Each log is an
axis-aligned rounded box inset by half the seam. A round's two dark logs can be joined into one L, made as its
bounding box minus a rounded notch grown by the seam. That gives a filleted inside corner rather than a soft-min
bulge. Only dark logs and the centre (square, circle or none) are raised by default. Light logs can be
raised too, or raised and slimmer so the halves still read. A seeded `shuffle` turns some blocks at random,
and field points add to `curve` locally. Logs thinner than 0.6 mm after the seam are dropped.

**Params.** Quilt: setting, block (log cabin / courthouse steps), blocks across, rounds, centre size, random
turns, seed · Logs: curve (dark : light width), field points → curve, seam, corner round, join dark pairs,
light logs (off / raised / slimmer), centre shape · Frame: margin, sashing, border.

**Presets.** Barn raising (default: 6 × 6 blocks, four rounds, concentric diamonds of dark L's) · Curvy furrows
(straight furrow with dark logs 40 % wider, circular hearths, border bar) · Courthouse windmill (courthouse
steps blocks with slimmer raised light logs, windmill-turned, sashing between blocks).

**Inspiration.**
- https://en.wikipedia.org/wiki/Log_Cabin_(quilt_block) (the block, its centre square and the named settings)
- https://internationalquiltmuseum.org/node/759 (International Quilt Museum, Design Dynamics of Log Cabin Quilts: settings and transparency)
- https://www.internationalquiltmuseum.org/node/578 (Log Cabin, Barn Raising setting)
- https://www.museum.state.il.us/muslink/art/htmls/ks_piece_logcourt.html (Courthouse Steps block)
- https://www.asg.org/log-cabin-quilt-whats-in-a-block/ (American Sewing Guild: light/dark halves and settings)
- https://www.quiltingboard.com/8453599-post3.html (curvy log cabin: dark logs wider than light ones)
- https://makezine.com/2014/06/18/libs-elliots-quilts-designed-by-code (Libs Elliott: quilts designed with code)

---

## 2026-11-21 — `whirls` · Whirls

**Territory:** Recreational mathematics and op-art geometry: pursuit curves ("four bugs") drawn as nested-polygon
whirls, and Dániel Erdély's spidron. The first pursuit / spidron entry in the log. It is a nesting rule inside
each tile, not a substitution tiling (Rep-Tiles), a polygon ring (Polygon Ring) or a subdivision.

**Idea.** Put a bug on every corner of a polygon and let each crawl a fraction t of the way toward its neighbour.
The new corners make a smaller polygon, turned a little. Repeating this nests polygon inside polygon, and the
corners trace logarithmic spirals into the centre. Every step leaves a ring of corner triangles. Tile the board
with squares, triangles or hexagons, flip the spin on alternate tiles, and you get the classic checkerboard of
left- and right-handed whirls whose spirals run on across the tile edges. The spidron rule comes from Erdély's
doodle: inside a hexagon, join every corner to the after-next one. The hexagram leaves a hexagon turned 30° and
scaled 1/√3, ringed by equilateral and 30-30-120 triangles. Repeating that inward gives six spiral arms of
alternating triangles, and spidron hexagons tile the plane.

**How the code realises it.** It is a board generator returning a signed-distance `evalFn`, like Hitomezashi and
Ice Ray. `makeTiles` covers the plate's real width and height, rotated, with squares (checkerboard parity),
triangles (up/down parity) or flat-top hexagons (a three-colouring, so two classes flip). It can also inscribe one
big triangle, square, pentagon, hexagon or octagon. Per tile, the whirl rule places the inner corners at t along
each edge (1 − t for flipped tiles). The spidron rule turns the tile about its centroid by π/n plus a skew, scales
it by a ratio (clamped so the corners stay inside), and joins each inner corner to the two outer corners it sits
between. For a hexagon at ratio 1/√3 this is Erdély's construction exactly. Before a ring is accepted, every
triangle it creates is measured. If the smallest inradius cannot hold a ≥ 0.6 mm hole between half-strokes
(lines) or a ~2 mm cell inside the half-gap (cells), recursion stops for that tile. So there are no hairline
slivers at the centres. What is left is the core polygon: open, or a solid boss. Depth can also fall off with
distance from the board centre. All edges go into a bucket grid padded by the largest possible reach, so the
field is an exact, 1-Lipschitz distance to the edge set. A polynomial smooth-min between edges rounds every
corner, clamped at 0. Two draw modes: a lattice of strokes with an optional frame, or every triangle as its own
inset cell. In cells mode the plate edge counts as an edge too, so cut cells are inset rather than left as
slivers. Field points widen the strokes or gaps.

**Params.** Tiling: tiles (squares, triangles, hexagons, one big 3/4/5/6/8-gon), tile size, rotate · Rule: rule
(pursuit whirl / spidron), creep fraction, inner scale, skew, alternate spin per tile, max depth, depth falloff to
edge · Draw: draw (lattice / cells), line width or cell gap, corner rounding, core (open / solid boss), frame width
· Board: margin, outline corner, edge fillet, points → widen.

**Presets.** Pursuit squares (default: 50 mm squares, t = 0.18, alternating spin, about seven nested squares per
tile) · Spidron honeycomb (40 mm hexagons, Erdély's 1/√3 ratio, same hand everywhere) · Hexagon vortex (one big
hexagon, t = 0.08, about 20 rings with a solid boss, six spiral arms) · Triangle whirl cells (60 mm triangles,
t = 0.22, every triangle a raised rounded cell).

**Inspiration.**
- https://archive.bridgesmathart.org/2015/bridges2015-175.html (Bridges 2015, "Fun with Whirls": nested polygons approximating pursuit curves, base polygon and spacing variations)
- https://www.sciencenews.org/article/art-pursuit (Science News, "Art of Pursuit": John Sharp's four-bug whirls and variations)
- https://pypi.org/project/whirls/1.0/ (whirls tessellation: joining points a fraction along each edge, logarithmic-spiral corners)
- https://en.wikipedia.org/wiki/Spidron (spidron: alternating equilateral and 30-30-120 triangles; hexagonal spidrons tile the plane)
- https://demonstrations.wolfram.com/TilingWithSpidrons/ (Wolfram Demonstrations, Tiling with Spidrons)
- https://www.sciencebuddies.org/science-fair-projects/project_ideas/Math_p043.shtml (spidron construction: join alternate hexagon corners, repeat inward)

## 2026-11-22 — `tsp` · TSP Art

**Idea.** The continuous-line technique behind "TSP Art" (Bosch & Herman; Kaplan & Bosch, Bridges 2005): stipple a tone map with dots, treat the dots as cities, and draw the travelling-salesman tour through them. An optimal tour never crosses itself, so the whole drawing is one simple closed curve, which makes a single closed band in Plasticity with one outer and one inner outline. Tone shows as how tightly the line meanders.

**How the code does it.** `js/tsp.js` is a board generator. A tone function (radial vignette, ripples, seeded Gaussian blobs, two-octave value noise, linear ramp, stripes, or flat), plus any field points on the board, is shaped by a contrast exponent and mapped to a local dot spacing between "Dense" and "Sparse". A variable-radius Bridson Poisson-disc sampler places the cities inside a rounded-rectangle or ellipse bound. The tour starts in Hilbert-curve order, is shortened by 2-opt over each city's 8 nearest neighbours with a don't-look-bit queue, and then an uncrossing pass grid-bins every edge and applies a 2-opt swap to any pair that still intersects. Each swap shortens the tour, so the pass terminates with a simple curve. Six relaxation steps push vertices off non-adjacent edges that pass closer than half the local spacing, and then the tour is uncrossed again. Chaikin corner cutting rounds the loop. The band radius is clamped where the line returns near itself (a neighbour that is much closer in space than along the curve) so that runs keep at least "Min gap" apart. The result is memoised on params, board and field points.

**Params.** Tone: tone map, feature size, angle, contrast, invert · Stipple: dense spacing, sparse spacing, seed · Bounds: shape, margin · Line: width, rounding passes, min gap, fillet.

**Presets.** TSP vignette (defaults), TSP ripples (ellipse, concentric ripples), TSP mottled (value noise, bolder line).

**Inspiration.**
- https://cs.uwaterloo.ca/~csk/publications/Papers/kaplan_bosch_2005.pdf
- https://cs.uwaterloo.ca/~csk/other/tsp/
- https://wiki.evilmadscientist.com/TSP_art
- https://archive.bridgesmathart.org/2022/bridges2022-57.pdf
- https://ursinus-cs271-f2022.github.io/CoursePage/Assignments/HW6_TSPArt

---

## 2026-11-23 — `ogee` · Ogee

**Territory:** Textile and wallpaper ornament: the ogival ("ogee") lattice of Ottoman lampas and velvets, Italian
brocades and Victorian trellis papers, built by M. C. Escher's edge-modification rule for tessellations. This is a
lattice-deformation rule, not a star construction, knot, scale layering or polygon tiling.

**Idea.** Start from a diamond lattice (a square grid stretched tall) and replace every edge with the same curve.
Escher's rule says a tile stays a tile if added area on one side of an edge is taken from the other. An edge that
is point-symmetric about its midpoint (an S-curve) satisfies that under the half-turn that swaps the two cells it
separates, so one curve serves both cells. Laid with mirrored normals on the two edge families, every cell bulges
out at its side corners and pinches into a pointed tip top and bottom: the onion-dome ogee. Bulge 0 gives the plain
diamond trellis; negative bulge turns the onions sideways; sweeping the bulge down the board is a parquet deformation
from diamonds to onions. Swapping the S for a double wave or a triangle wave gives wavy or faceted trellises. Cells
are filled the way the textiles do it, with nested outlines and a centre motif.

**How the code realises it.** `generateBoard` sizes the lattice from `cols` across the board (inside the margin)
and `aspect`, and walks lattice vertices V(i, j) = (cx + (i−j)·w/2, cy + (i+j)·h/2). Each cell owns the two edges
leaving its bottom vertex, so every edge is drawn exactly once as a 17-point band (sideways offset
`bulge · L · profile(t)`, with bulge evaluated at the edge midpoint from base + vertical sweep + field points, so
shared edges always agree). For filled cells the outline is assembled from its four edges. Because scaling a pinched
outline is not an offset, each nested ring's scale is found by bisection: the largest scale whose band stays one
clear `ringGap` (plus a quarter of the fillet, the smooth union's reach) off the band outside it. The same measured
fit sizes the centre dot or the vertical lens. Rings stop when the opening inside would close up. Fill can be all
cells, alternate rows, diagonals, or a seeded half. The board is clipped at the margin, with an optional frame bar.
Output is strokes and blobs only, so the shared field, contour and Bézier pipeline makes the closed outlines.

**Params.** Lattice: `cols`, `aspect`, `margin`, `frame` · Curve: `profile` (ogee / wave / facet), `bulge`,
`sweep` · Bands: `width`, `fillet` · Cell fill: `rings`, `ringGap`, `motif` (none / dot / lens), `pattern`
(all / rows / diagonals / random), `seed` · Field points: `fieldBulge`.

**Presets.** Ogee trellis (onion cells, one ring and a lens) · Diamond to onion (bulge sweeping 0 → 0.2 down the
board, big centre dots) · Wave lattice rings (double-wave edges, three nested rings in alternate rows).

**Inspiration.**
- https://www.metmuseum.org/art/collection/search/445264 (Ottoman textile fragment: the ogival lattice as the emblematic Ottoman silk layout)
- https://www.clevelandart.org/print/art/1915.666 (lattice layouts framing blossoms in Ottoman silks)
- https://mathstat.slu.edu/escher/index.php/Tessellations_by_Recognizable_Figures (Escher's edge-deformation rule on parallelogram lattices)
- https://cs.uwaterloo.ca/~csk/publications/Papers/kaplan_salesin_2004.pdf (Kaplan & Salesin: edge shapes and the symmetries they must keep)

---

## 2026-11-24 — `chamber` · Bubble Chamber

**Territory:** Particle physics: the bubble chamber photographs of the 1950s–80s (a physics rule for charged tracks
in a magnetic field; not a flow field, tiling, spiral ornament or growth rule).

**Idea.** In a bubble chamber a uniform magnetic field bends every charged particle onto a circle of radius
R = p / qB, so the charge sets the turning sense and the momentum sets how tight it turns. Beam particles enter in
parallel and cross nearly straight. A few interact at a vertex and burst into a forward spray of secondaries.
Energy loss shrinks R as the particle travels: light electrons lose fast enough to wind into inward spirals, pions
barely slow and leave long arcs, and slow recoil protons range out in a few centimetres, swelling as they ionise
harder. Knock-on electrons (delta rays) curl off the fast tracks. Neutral particles leave no track, so a photon shows
up as an e⁺e⁻ pair curling apart in opposite senses, and a V⁰ as a "V" of two opposite charges, both displaced from
the vertex. Jared Tarbell's 2003 *Bubble Chamber* showed how well these rules make generative art; this generator
takes the physics, not his drawing.

**How the code realises it.** `generateBoard` integrates each track with θ' = q/R and R' = −loss (step ≈ 6% of R,
0.25–1.2 mm), with per-kind loss: beams 0, pions 4% of the electron loss, electrons `spiral`, protons 0.7. Beams are
spread evenly across the board perpendicular to `angle`, entering at the box edge (slab intersection). The share set
by `events` is cut at a vertex 10–65% along, where a burst spawns `mult` secondaries in a forward cone. Each is an
electron with probability `leptons`, otherwise a pion of random charge; 60% of bursts add a recoil proton. Momenta are
log-uniform and scale with the board. Neutrals fly 14–48 mm unseen from a random vertex, then convert (pair) or
decay (V⁰). Delta rays are placed along beams and pions as a Poisson process (`deltas` per 100 mm). Relief rules: a
track ends when R < 1.5 × width, or once it has turned 270° and the next turn would come within width + gap
(2πR·loss < width + gap), so spirals never touch themselves. The crossing mode sets what a track may run into. With
"Stop, but cross beams" (default) secondaries end on meeting any earlier non-beam track; "Stop at every track" also
stops at beams; "Tracks cross" is the photographic look. The test uses a spatial hash at width + gap, skipping the
parent track for the first run-out. Field points add interaction vertices (stronger points throw more tracks).
Output is strokes (protons swell toward their end) and vertex bulbs, with the fillet set to 0.3 × width.

**Params.** Chamber: `beams`, `angle`, `field` (magnetic field), `events` (share of beams that interact), `mult`
(multiplicity), `seed` · Particles: `spiral` (electron energy loss), `leptons` (electron share), `deltas` (per
100 mm), `neutrals` (pairs and V⁰ decays), `crossing` · Tracks: `width`, `ionise` (proton swell), `gap`, `margin`.

**Presets.** Bubble chamber (defaults: six beams, sprays that stop at each other) · Electron spirals (three beams,
mostly electrons, strong energy loss, many pair conversions) · Beam photograph (ten beams, tracks crossing freely,
weaker field).

**Inspiration.**
- https://en.wikipedia.org/wiki/Bubble_chamber (how the chamber works, p = qBr)
- https://prancer.physics.louisville.edu/classes/111/bubble_chambers/BCwebsite/articles/bc_spirals.pdf (why electrons spiral)
- https://hst-archive.web.cern.ch/archiv/HST2005/bubble_chambers/BCwebsite/gallery/gal2_12.htm (delta rays)
- https://educational-resources.web.cern.ch/sites/default/files/documents/20180811_JW_Student_worksheet_solutions_Bubble_%20chamber_pictures.pdf (reading tracks: pairs, V⁰s, vertices)
- https://www.artnome.com/news/2020/8/24/interview-with-generative-artist-jared-tarbell (Tarbell's Bubble Chamber as generative art)

---

## 2026-11-25 — `physarum` · Physarum

**Territory:** Agent-based biology: the slime mould *Physarum polycephalum* and its emergent transport networks (a
swarm/stigmergy rule, not a branching tree like Venation, a reaction–diffusion like Turing, or a cell partition like
Voronoi).

**Idea.** Jeff Jones's 2010 multi-agent model of Physarum. A population of particle agents lives on a trail grid.
Each agent has three sensors: one straight ahead and one a sensor angle to each side, all a sensor distance away.
Every step it turns toward the strongest trail by a turn angle, moves one cell and deposits trail. The grid then
diffuses and decays. Only one agent may occupy a cell, so agents that find their way blocked pick a new heading.
This positive feedback condenses the swarm into a web of veins that slowly coarsens as small loops starve. Its cell
size follows the sensor distance, and its texture follows the sensor and turn angles. Food sources deposit trail
every step, so veins form between them the way the real mould links oat flakes into a near-Steiner network. Sage
Jenson's write-up made the model a generative-art staple; this generator takes the rule, not anyone's renders.

**How the code realises it.** `generateBoard` rasterises the bounds (rounded rectangle or ellipse, inset by margin
and rim) onto a grid of cells about 1 mm across, coarsened so large boards stay under 90k cells. It seeds `density`%
of the cells with agents: scattered, in a central disc, or on a ring facing inward. It then runs `steps` iterations
of sense / turn / move-with-exclusion / deposit, followed by a 3×3 mean diffusion and `decay`. Food (seeded
sources at least two sensor lengths apart, plus every field point) adds `foodStr` × the agent deposit around each
source per step. Extraction for CAD comes next. The trail is blurred twice and normalised by its 97th percentile,
leaving food halos out so food can't wash out the network. It is thresholded at `thresh`, and specks smaller than
three sensor lengths are dropped. Zhang–Suen thinning reduces it to a one-cell skeleton, which is traced into a graph
(nodes are cells without exactly two neighbours; pure loops are handled too). Spurs shorter than `prune` are cut,
and "Loops only" strips every dead end, falling back to the pruned tree if no loop survives. Pieces with too little
total vein are removed. Edges that meet end to end at a two-way joint are merged so no end-cap bumps sit mid-vein.
Each vein is Laplacian-smoothed (12 passes), and its width follows the local trail strength between `minW` and
`maxW`, averaged along the vein and pulled halfway to its mean. Food sources that a vein reaches become round nodes
of `nodeW`. An optional rim stroke encloses the bounds. Results are memoised.

**Params.** Bounds: `bound`, `margin`, `rim` · Agents: `start`, `density` (population %), `sensorA`, `sensorD` (mm),
`turnA`, `steps`, `decay`, `seed` · Food: `food` (count), `foodStr`, `nodeW` · Veins: `thresh`, `prune`, `loops`,
`minW`, `maxW`, `fillet`.

**Presets.** Slime mould (defaults: scattered start, 7 mm sensors, irregular polygonal web with tapering spurs) ·
Slime lace (ellipse, 5 mm sensors, dense population, loops only — a fine closed lace) · Oat-flake network (seven
food nodes, narrow 22.5° sensors, longer run, veins linking the nodes).

**Inspiration.**
- https://uwe-repository.worktribe.com/output/985963/influences-on-the-formation-and-evolution-of-physarum-polycephalum-inspired-emergent-transport-networks (Jones, the agent model and its parameters)
- https://arxiv.org/abs/1503.06579v1 (Jones, emergence and evolution of complex transport networks from low-level behaviours)
- https://arxiv.org/pdf/2204.01256.pdf (Monte Carlo Physarum Machine, Elek et al., a probabilistic generalisation)
- https://sagejenson.com/physarum (Sage Jenson's Physarum essay, the model as generative art)
- https://skillingbeck.github.io/works/loopnova (a generative piece built on Jones's algorithm)
- https://www.github.com/pietromoro/physarum (open implementation following Jones and Jenson)

## 2026-11-26 — `escher` · Escher Tiles

**Territory:** Tessellation theory: M. C. Escher's regular divisions of the plane and Heesch's tiling types, the
"Escher trick" (deform a polygon's edges under a symmetry rule so every tile stays congruent). This is a rule about
deforming lattice edges, unlike Jigsaw (Bézier tab-and-slot cuts), Wallpaper (a motif copied in a kaleidoscope),
Multigrid (rhombus quasi-tilings) or Ogee (S-curved diamond trellis).

**Idea.** Start from a square or hexagonal lattice and replace every edge with one curve. Each edge is drawn in its
own frame as v(u) = Σ cₖ sin(kπu) · sin²(πu): the sin² envelope pins both ends to the lattice vertex and makes the
curve leave it tangent to the straight edge, so neighbouring curves never cross at a corner. The *edge rule* picks
the harmonics. Free edges use every k (Heesch's T edge, moved whole by translation). S edges use only even k, so
v(1−u) = −v(u): a C edge, turned 180° about its midpoint. Mirror edges use only odd k. The *lattice rule* decides
which curve goes on which edge and which way round:
- square translation: two curves, run left→right and bottom→top
- square glide: every other column of vertical edges is mirrored (TGTG), so neighbouring columns are mirror images
- square 4-fold: one curve, every edge run from its even vertex to its odd one, so a quarter turn about any corner maps the tiling onto itself
- hex translation: three curves, one per direction
- hex 3-fold: one curve on every edge, always run from the up-Y vertex to the down-Y vertex

The bend is eased back in 15 % steps until no two edges come closer than gap + 1.2 mm, except near a vertex they
share. Without this, a tile's tip can be pinched off into a lens. The tiles are the field: gap/2 minus the distance
to the nearest edge, soft-min'd across the two nearest edges to round corners. Border options:
- *Fit squares to frame* (default): an unturned square grid snaps to the frame and the border edges stay straight.
- *Whole tiles only*: keeps the tiles whose undeformed corners all lie inside the frame. The side of the nearest edge
  tells which tile a point is in, so the piece's outline is the tessellation itself.
- *Clip to frame*: cuts at the frame, which leaves slivers. Use Min island to clean them up.

Optional eye holes (only in whole tiles) and an inset groove that follows each tile's edge. Headless checks: 25
random parameter sets in whole and fit modes all gave exactly one closed outline per tile, with no specks, no
merged tiles and no NaNs.

**Params.** Lattice: symmetry (square translation / glide / 4-fold, hex translation / 3-fold), tile size, rotate,
border. Edges: edge rule (free / S / mirror), wiggles (harmonics), bend %, seed. Details: eye hole, groove inset,
groove width. Finish: gap, corner round, margin, frame corner.

**Presets.**
- Escher squares (defaults): 4-fold squares with S edges, fitted to the frame.
- Glide birds: glide squares with mirror edges, turned 14°, whole tiles, eye holes. Neighbouring columns face
  opposite ways, like Escher's birds.
- Spun stars: 3-fold hexes with free edges, whole tiles, eyes.
- Inlaid hexes: translation hexes with S edges and an inset groove.

Sample: `explorations/escher.svg` (Glide birds).

**Inspiration.**
- https://isohedral.ca/isohedral-tiles-tilings-and-notations/ (Kaplan, isohedral tiles and Heesch notation)
- https://cs.uwaterloo.ca/~csk/other/phd/kaplan_diss_full_print.pdf (Kaplan's dissertation: Heesch types and the Escher trick)
- https://cs.uwaterloo.ca/~csk/publications/Papers/kaplan_salesin_2004.pdf (Kaplan & Salesin, Escherization)
- https://en.wikipedia.org/wiki/Regular_Division_of_the_Plane (Escher's regular-division drawings)
- https://ics.uci.edu/~eppstein/junkyard/escher.html (Eppstein's Geometry Junkyard, Escher tilings)
- https://www.aramcoworld.com/articles/2023/escher-alhambra-infinity (Escher and the Alhambra tilings)

---

## 2026-11-27 — `snowflake` · Snow Crystal

**Territory:** Crystallography and atmospheric physics: how snow crystals grow, and Nakaya's diagram of their
habits. This is a crystal-growth rule on a hexagonal lattice. It is not a tiling, a branching tree or a
reaction–diffusion stripe.

**Idea.** Clifford Reiter's local cellular model of snow crystal growth. Each cell of a hexagonal lattice holds an
amount of water *s*, and a cell is ice once *s* ≥ 1. Cells that are ice or touch ice are *receptive*. On each step
they keep their water and gain γ (vapour arriving from the third dimension). The other cells diffuse their water:
u' = u + α/2·(mean of the six neighbours − u), where receptive cells count as 0. The far field is held at the
background vapour level β. Starting from a single frozen cell, diffusion-limited tips race the γ-fed faces. The
outcome follows the Nakaya diagram: low β gives stellar dendrites and ferns, while higher β and γ give fern
plates and sectored plates with pockets. The lattice makes every flake exactly D6-symmetric, and a little seeded
noise in β makes flakes slightly uneven, like real ones.

**How the code realises it.** `generateBoard` lays out flakes and grows each one with the automaton on an axial
hex grid. The cell size is fixed in mm, so the lattice radius fits the flake. To save time, only a window 24 cells
beyond the growth front is stepped. Outside that window the vapour stays at β, which acts as Reiter's outer
boundary moving outward with the front. Growth stops when the front is 2 cells from the rim. For relief work the
ice set is then *closed* on the lattice (dilate, then erode, by 1–3 rings), so the one-cell combs of side
branches fuse into solid vanes. A flood fill fills any trapped water pocket under ~40 mm². The ice hexagons are
rasterised at cell/3, blurred by σ (Roundness) and thresholded. The result becomes a pseudo-distance by dividing by
the step slope 1/(σ√2π), as in Turing.

Blurring can thin a one-cell neck below the threshold, so a second image stores the distance to the lattice
*bonds* between neighbouring ice cells. These bonds are smooth-unioned in at radius ≥ 0.33 mm, which keeps every
flake in one piece. There are three layouts:
- *Single*: one crystal filling the board.
- *Snowfall scatter*: dart-thrown flakes of mixed sizes and rotations, each with jittered β and γ.
- *Nakaya grid*: β rises left → right and γ rises bottom → top, so one board charts the habits.

Simulations are cached by their inputs. Headless checks: 2 × 25 random parameter sets on square and 300×160
boards gave exactly one closed outline per flake, no specks (< 2 mm²) and no NaNs.

**Params.** Growth: vapour level β, vapour feed γ, diffusion α, asymmetry. Layout: layout (single / scatter /
Nakaya grid), flakes, variation, gap, margin, seed. Ice: ice cell (mm), fuse branches (cells), roundness
(× cell), thickness. Field points: points → thickness.

**Presets.**
- Stellar dendrite (defaults: β 0.4, γ 0.001, 0.8 mm cells): six feathered arms with side branches.
- Fern plate (β 0.5, γ 0.003): broad fern-like sectors joined by a hexagonal web with six pockets.
- Snowfall: 14 scattered flakes of mixed size, each grown with its own β and γ.

Sample: `explorations/snowflake.svg` (Stellar dendrite).

**Inspiration.**
- https://webbox.lafayette.edu/~reiterc/mvp/sfn/sfn_pp.pdf (Reiter, A local cellular model for snow crystal growth)
- https://klein.mit.edu/research/highschool/primes/materials/2014/Li-Jessica.pdf (Li & Schaposnik, analysis and extension of Reiter's model)
- https://itp.uni-frankfurt.de/~gros/StudentProjects/Projects_2020/projekt_yan_huck (cellular automaton model for snow crystal growth, worked example)
- https://arxiv.org/pdf/2306.13087 (Libbrecht, A Taxonomy of Snow Crystal Growth Behaviors: quantifying the Nakaya diagram)
- https://arxiv.org/pdf/1211.5555 (Libbrecht, overarching features of snow crystal growth: plates vs columns, supersaturation and branching)

---

## 2026-11-28 — `kleinian` · Kleinian

**Territory:** Complex dynamics and group theory: Kleinian (Schottky) groups of Möbius maps and their limit sets,
the subject of Mumford, Series and Wright's *Indra's Pearls*. This is a group-action rule. It differs from the
hyperbolic tilings (one reflection triangle group in the Poincaré disc) and from Circle Pack (greedy random packing).

**Idea.** Place 2n circles round a ring and pair each with the circle opposite it. Each pair defines a Möbius map
that sends the outside of one circle onto the inside of its partner. Its inverse does the reverse. Applying all
reduced words in these generators carries every circle into smaller copies nested inside the others: three (or
2n − 1) copies inside each circle, then more inside each of those, converging on the group's limit set. When
neighbouring circles touch (the "kissing" Schottky case), Möbius maps preserve every tangency, so the copies stay
strung together into chains of pearls. With a gap between the circles the chains break into separate clusters,
the Cantor-dust case. A twist angle θ on each pair's map slides the nested copies round inside their parent.

**How the code realises it.** `generateBoard` puts 2n circles on a unit ring. Their radii alternate between two
sizes whose sum is `kiss` × the neighbour spacing, so `kiss = 1` makes them tangent. Circle i is paired with
i + n by `T_i(z) = c_i + r_i r_j e^{iθ} / (z − c_j)`. `T_i` and `T_{i+n}` share the constant, so they are
mutually inverse. A depth-first walk composes 2×2 complex matrices, which are rescaled each step so they never
overflow. It takes each child image with the *Indra's Pearls* formula: the inverse of the pole in the circle maps
to the new centre. A child is walked on only if its radius stays at or above `minR` mm. Copies near a tangency
shrink fastest, so each child is judged on its own. *Rings* mode draws every copy as a closed band set just
inside its circle, so the bands of tangent copies touch and fuse. Band width tapers with copy size and is never
below 0.6 mm. A copy too small to keep a 0.6 mm hole becomes a solid disc. Sub-cutoff copies of at least 0.8 mm
radius are kept as crumbs that sit against their parent's band. *Pearls* mode draws the disjoint cover of the
limit set at that resolution: the leaves, plus the sub-cutoff children of non-leaves, each shrunk by a gap. The
figure is scaled to the board's shorter side minus the margin (and minus the frame band, if one is on). Output is
strokes and blobs only.

**Params.** Group: `pairs` (2–4), `kiss` (tangency), `spread` (alternate circle size), `twist`, `twist2`,
`rotate` · Detail: `minR` (smallest circle, mm), `depth` · Draw: `draw` (rings / pearls), `width`, `skip` (hide
the outer 0–2 levels), `taper`, `gap` · Board: `margin`, `frame`, `fillet`, `fieldGain` (field points widen the
bands).

**Presets.** Indra's pearls (four kissing circles, plain) · Pearl chains (six circles, twisted 20°, outer ring
hidden, so the chains float) · Uneven lace (alternating big/small circles, ±30° twists, framed).

**Inspiration.**
- https://en.wikipedia.org/wiki/Indra%27s_Pearls_(book) (Mumford, Series & Wright: Schottky groups and kissing circle chains)
- https://epsln.github.io/blog/indraspearl_pt1 (implementing the depth-first word search over Möbius maps)
- https://euclid.nmu.edu/~joshthom/research/schottky/schottky_overview.html (Schottky group limit sets: dust versus curves)
- https://demonstrations.wolfram.com/LimitSetsForSchottkyGroups/ (interactive Schottky limit sets)
- https://archive.bridgesmathart.org/2017/bridges2017-467.html (Bridges 2017: inversive fractals for art)

---

## 2026-11-29 — `knit` · Knit

**Territory:** Textile structure: hand knitting, with the knitter's stitch chart and Aran cable crossings. This
is a loop-and-chart rule. It differs from Weave (warp and weft interlacing on a loom draft), Kagome (triaxial
basketry strips) and Chainmail (linked rigid rings), because the only unit here is one loop seen from the front
(a knit) or from the back (a purl).

**Idea.** A knitting chart is a grid with one cell per stitch, and each cell is either knit or purl. The face of a
knit stitch shows as a "V" (the two legs of the loop meet at the bottom), and Vs in a column nest into each other.
A purl shows the back of the loop as a horizontal bump. The well-known textures are simple rules on the cell
indices: rib (columns), garter (purl ridges every few rows), seed (checkerboard), moss (two-row checkerboard),
basketweave (blocks), and diamond and chevron brocades. There is also a seeded motif mirrored both ways. A cable
is the one move that breaks the grid. A panel of two knit ropes sits between purl gutters, and every few rows the
ropes swap sides, with one passing in front of the other (C4F / C4B in a pattern). Aran knitting sets cable
panels on a textured ground.

**How the code realises it.** `generateBoard` fits whole stitches to the board's width and height, using the stitch
width and the row-height ratio. It maps the columns to background, purl gutter or cable, and centres the cable
panels. Each knit V is two leaf-shaped tapered legs sharing a tip. The leg radius comes from the gauge: parallel
legs one row apart sit `H·a/√(a²+L²)` apart, and the radius leaves `gap` between them. A V reaches up into the
row above only when that stitch is also a knit it can nest into. Otherwise it is trimmed along the same slope, so
purl neighbours always keep the gap. Purl bumps are arched bars, sized to leave `gap` above and below, that
alternate smile and frown by row. A cable rope follows a centre path that swings across in a smoothstep over
2·rope + 2 rows. Its stitches sit one row pitch apart *along the path's arc length*, and each is a rigid rotation
of the stitch onto the path's tangent, so the Vs lean through the cross and stay nested. The front rope of each
crossing goes into `post` (unioned last). A carve band of half-width rope/2 + gap/2 runs along its path in
`cuts`, so the back rope dips under it with a real gap. Back-rope stitches that the band would mostly swallow are
dropped, so no slivers are left. When field points are present they flip knit ↔ purl, which embosses shapes
into the chart. Output is strokes only, plus cuts and post strokes. The default 200 mm board gives 414 closed
paths, the smallest about 18 mm².

**Params.** Chart: `chart` (12 patterns), `block`, `seed` · Cables: `cables`, `ropeW` (stitches per rope),
`cableGap`, `twist` (rows between crosses), `cross` (left / right / alternate / mirror neighbours) · Stitches:
`gauge` (stitch width mm), `rowRatio`, `depth` (V nesting), `yarn` (fullness), `gap` · Board: `margin`,
`fillet`, `fieldFlip`.

**Presets.** Aran cables (2-over-2 cables in mirrored pairs on moss) · Diamond brocade (knit diamonds on a purl
ground, no cables) · Wave cables on rib (3-over-3 cables that alternate their crossing, on 1×1 rib).

**Inspiration.**
- https://www.cs.cornell.edu/projects/stitchmeshes/ and https://news.cornell.edu/node/269321 (stitch meshes: knit fabric as a grid of stitch primitives; cables as the hard case)
- https://par.nsf.gov/biblio/10594138 ("What is a cable?": cables as a parametric space of loops per crossing, direction, frequency and lean)
- https://www.studioknitsf.com/honeycomb-cable/ (knit/purl textures combined with simple cables)
- https://www.crazypatterns.net/en/forum/topic/163035/crafting-relief-patterns-textured-3d-patterns-more-variety-is-great (relief made only from knit/purl arrangement)

---

## 2026-11-30 — `origami` · Origami

**Territory:** Paper folding and deployable structures: the crease patterns of origami tessellations, from Miura's
solar-panel fold and the Yoshimura / Kresling cylinder buckling patterns to the waterbomb base and the Bauhaus
hyperbolic paraboloid. This is a fold-assignment rule (mountain / valley crease graphs). It differs from Kirigami
(slits with rotating units, not folds), Kumiko and Ice Ray (wooden lattices) and Brick Bond (placed rectangles),
because the whole sheet stays one piece and every line is a fold of a certain kind.

**Idea.** An origami tessellation is a lattice of vertices joined by creases, each one a mountain (M) or a
valley (V) fold. Miura-ori runs straight vertical creases across zigzag rows, so every facet is the same
parallelogram. The zigzag rows alternate M / V and each vertical alternates along its column. Yoshimura is
rows of isosceles triangles, with valley horizontals and mountain diagonals. The waterbomb tessellation is rows of
2 : 1 rectangles. Each one holds a six-crease waterbomb base (two mountain diagonals and a valley midline), and
alternate rows shift by half a base. Kresling shears each row by a fixed step, so the triangles lean the way a
twisted cylinder buckles. The hypar (Albers' Bauhaus exercise) is concentric rectangles alternating M / V and cut
by both diagonals. The relief reads the crease pattern directly. Either the facets stand proud with each crease as
a groove, or the creases are the raised network. Mountains are wider than valleys, so the fold hierarchy shows in
the material.

**How the code realises it.** `pattern()` emits facets in lattice-local mm as polygons with a crease type on each
edge (M, V or none). The polygons cover a disc round the board centre. Waterbomb row lines are split every half
base, because the next row's corners land there. That way shared creases are identical and dedupe exactly. Each
vertex then passes through one warp: a seeded hash wobble keyed on the undistorted vertex (so shared vertices move
together and creases stay continuous), then a parabolic bend across the lattice, then the rotation. The hypar
instead fits its rings to the frame, and skew sets the ring spacing exponent. Each facet is clipped to the frame
rectangle with Sutherland–Hodgman. Facets left with less than `trim` of their area are dropped, along with their
own creases. In facet relief they are filled in as groove, so the edge never has slivers. The creases kept (deduped,
widened near field points) become capsules. `generateBoard` returns an implicit `evalFn`. G is the smooth union
(smin, k = corner round) of the crease capsules and any dropped facets. Facet relief is −G clipped to the frame,
and crease relief is G clipped to it. An optional rim is unioned on, with a valley-wide groove before the facets.
The smin rounds every facet corner. Narrowest features are the 0.6 mm minimum crease width. The default 200 mm
Miura sheet gives 96 closed paths and no islands under 2 mm².

**Params.** Crease pattern: `pattern` (Miura-ori / Yoshimura / Waterbomb / Kresling / Hypar), `cellW`, `cellH`
(also the hypar ring pitch), `skew` (0.5 = classic proportions; Miura zigzag depth, row shear, base-centre shift or
ring spacing), `angle` · Distort: `bend`, `wobble`, `seed` · Folds: `style` (raised facets / raised creases),
`mountain` and `valley` widths, `round` · Frame: `margin`, `rim`, `trim`.

**Presets.** Miura-ori sheet (the defaults: parallelogram facets) · Bent waterbomb (square cells, bent lattice) ·
Bauhaus hypar (raised creases, rings and diagonals, with a rim).

**Inspiration.**
- https://misseroni.dicam.unitn.it/wp-content/uploads/2024/09/NRMP_Origami_Engineering.pdf (Origami Engineering review: crease patterns as design plans, Miura / Yoshimura / waterbomb / Kresling families)
- https://par.nsf.gov/servlets/purl/10590946 (rigid vs. non-rigid tessellations: Miura-ori, eggbox, waterbomb, Yoshimura, square twist, hypar)
- https://cgg.cs.tsukuba.ac.jp/thesis/2017/thesis2017d_zhao.pdf (Yoshimura and waterbomb as six-crease bases, generalised)
- https://archive.bridgesmathart.org/2021/bridges2021-225.pdf (continuous deformations of the waterbomb tessellation, Bridges 2021)

## 2026-12-01 — `ridgelines` · Ridgelines

Stacked terrain profiles with real hidden-line removal: the "joy plot" of pulsar charts and the ridge renders of
early computer graphics, taken as a rule instead of a picture. A seeded height field is sampled along a stack of
rows. Each row is lifted by the height under it and set on a baseline that spreads toward the viewer, and
perspective also shrinks the relief of the far rows. Rows are drawn front to back against a running horizon (the
highest point drawn so far in each 0.5 mm column), so a row only appears where it rises above everything in front of
it. This is the plotter's running-maximum test, not painted fills, so the SVG holds only what you see. The test
keeps a clearance of both line radii plus "Min gap", stretched by √(1 + slope²) so steep flanks keep the same true
distance. Each visible run is then pulled back from every hidden break by its radius + half the gap, so round ends
never fuse with the ridge they slip behind or with the next run of the same row. Run ends taper, and runs shorter
than "Shortest run" are dropped.

Two automatic guards keep every setting usable:
- **Row cap.** The row count is limited so the tightest (rearmost) pitch still clears two flat lines and the gap.
  Without it, flat stretches or near-identical rows would all hide behind the front row.
- **Relief cap.** Relief is lowered until 95% of the terrain is gentler than 2.5 : 1, because on steeper slopes
  neighbouring rows crowd within a line width of each other. The freed headroom goes back to row spacing.

Terrains:
- **Pulsar**: a shared, centre-weighted pulse with fresh spikes and jitter on every row, flat at the sides.
- **Hills**: seeded Gaussian peaks plus fBm, coherent from row to row.
- **Dunes**: oblique, wind-warped crests with a gentle windward slope and a steep lee face.
- **Ridged noise**: ridged fractal noise.

Width can swell with height so peaks read heavier in relief. Field points add hills (+) or dips (−) at their board
position, mapped onto the matching depth.

Params:
- **Terrain**: terrain, peaks / ridges, roughness, detail scale, seed.
- **Rows**: rows, relief height (mm), perspective.
- **Line**: width (min 0.6 mm), swell on peaks, min gap (min 0.6 mm), end taper, shortest run, fillet.
- **Frame**: margin.

Presets: Pulsar joy plot (defaults) · Rolling hills (hills, 6 peaks, 36 rows, strong perspective, swollen peaks) ·
Wind dunes (dunes, 40 rows, 20 mm relief).

Inspiration:
- https://nb.paulbutler.org/surface-projection/ (Joy Division-style surface projection: a point is visible only if nothing nearer is higher — the running-maximum test)
- https://redblobgames.com/x/2219-hidden-line-removal (hidden-line removal for plotter terrain)
- https://casadebaig.netlify.app/posts/process/dispyr (ridge plots by painter's-order masking, and why that leaves hidden lines in vector output)
- https://engineered.at/articles/unknown-pleasures-with-javascript (the fill-under-each-line canvas trick this generator replaces with true clipping)
- https://lostpixels.io/writings/creating-busy (why plotters need occluded geometry actually removed)

---

## 2026-12-02 — `tpms` · Minimal Surface

**Territory:** Differential geometry and additive manufacturing: triply periodic minimal surfaces (Schwarz 1865,
Neovius 1883, Schoen 1970), the gyroid infill of FDM slicers and the graded TPMS lattices of metal and polymer AM.
This is a plane-section rule for 3D surfaces, not a tiling, flow, wave figure or growth process.

**Idea.** A TPMS is one smooth saddle-shaped wall that repeats in x, y and z and splits space into two
interwoven labyrinths. Most have a short trigonometric "nodal" approximation f(x, y, z) = 0, for example the
gyroid sin x·cos y + sin y·cos z + sin z·cos x. A plane cut through one gives a 2D pattern of wavy and closed
curves. Moving the plane through one period morphs the pattern (the gyroid runs from diagonal waves to rounded
checker cells and back), and tilting it gives oblique, less regular sections. Letting the cut depth drift across
the board gives the graded look of variable-density infill.

**How the code realises it.** `generateBoard` maps each board point to 3D as
P = Rz(rotate)·Rx(tilt)·(x, y, depth(x)), where depth moves "Morph" periods across the board width (field
points push it further). It evaluates the chosen nodal function minus an iso level scaled by that surface's
amplitude. Like Chladni, f/|∇f| (a central-difference 2D gradient of the composed function) serves as an
approximate signed distance in mm. The gradient is floored so saddle points of the section, where two branches
nearly touch, can't make a speck. The distance is capped at 0.22 × cell so the field stays close to 1-Lipschitz
for the contour extractor. Four draw modes come from that distance:
- **walls**: |d| − w/2, the sheet itself.
- **double**: two parallel walls, the skin of a thickened sheet.
- **cells**: g/2 − |d|, the pockets between walls.
- **channels**: g/2 − d, one labyrinth only, whose volume fraction is set by the iso level.

"Swell" grades wall width and gap from the bottom of the board to the top, never below 0.6 mm. A rounded outline
clips the result with a smooth max. The Lidinoid's double-frequency terms are scaled by 0.6 so its features match
the other surfaces at the same cell size.

**Surfaces:** Gyroid (Schoen G), Schwarz P, Schwarz D (diamond), Neovius, Schoen I-WP, Fischer–Koch S, Lidinoid.

**Params:**
- **Surface**: surface, cell size (mm), slice depth (periods), iso level.
- **Slice plane**: tilt °, rotate lattice °, morph (periods across).
- **Draw**: draw mode, wall width (min 0.6 mm), gap (min 0.6 mm), swell, fillet.
- **Board**: margin, outline corner, points → warp slice.

**Presets:**
- **Gyroid infill** (defaults): 40 mm cell, 20° tilt, 45° lattice, 0.35-period morph, walls.
- **Gyroid labyrinth**: flat slice, 0.6-period morph, channels.
- **Tilted diamond skin**: Schwarz D, 48 mm cell, 28° tilt, double walls.

All presets set `minIsland: 1`.

Inspiration:
- https://en.wikipedia.org/wiki/Triply_periodic_minimal_surface (TPMS overview: Schwarz, Neovius, Schoen)
- https://www.wikipedia.org/wiki/Schwarz_minimal_surface (Schwarz P and D)
- https://bu-smbl.github.io/mymesh/generated/submodules/mymesh.implicit.tpms.html (nodal implicit forms used in AM tooling)
- https://arxiv.org/pdf/2406.16215 (porosity and topology of TPMS: level-set offsets as volume fraction)
- https://arxiv.org/pdf/2309.15010 (Schoen's I-WP surface)
- https://pmc.ncbi.nlm.nih.gov/articles/PMC9740850 (functionally graded gyroid lattices by additive manufacturing)

## 2026-12-06 — `orbweb` · Orb Web

**Territory:** Arachnology / animal architecture: how an orb-weaving spider builds its web. This is a construction
sequence from behavioural biology, not a tiling, knot, flow field, growth simulation or radial fan.

**Idea.** An orb weaver builds in a fixed order. First it lays bridge (anchor) threads and a frame polygon between
them. Then it spins radii from the hub out to the frame, adds a hub of tight turns, and finally lays the sticky
capture spiral from the outside in, one short thread from one radius to the next. The capture spiral leaves a
*free zone* round the hub. Where the frame comes close it cannot finish a turn, so the thread ends there (the
"turn-backs" of real webs). Each capture thread sags a little between its two radii, which gives the familiar
scalloped rungs. *Zygiella* leaves an open sector crossed only by a signal thread.

**How the code realises it.** `generateBoard` chooses a hub, which by default sits a little above centre, as in
real webs. It places `anchors` points, one per sector around the hub, on the board margin (or on a free circle in
scattered mode), pulls each one inward by a random share to make the frame polygon, and adds a bridge thread from
each anchor out to the boundary. Radii are spread evenly with seeded jitter, and each one is cut where its ray
first hits the frame. The capture spiral runs as one continuous index `u = turn + j/N` over the radii sorted by
angle. Its radius on radius *i* is `rIn + u·pitch`, where the pitch blends an even (Archimedean) pitch with one
that follows that radius's distance to the frame (`follow`). The pitch never drops below about 0.6× the even
pitch or below the thread width plus 1.2 mm, so turns can't crowd together. A thread is drawn only when both of
its ends sit clear of the frame, so turn-backs come out naturally and every cell stays closed. Each thread is a
quadratic curve whose control point is pulled toward the hub by `sag`·length. The open sector skips radii and
threads inside the notch and adds one signal thread. Scattered mode places hubs by dart-throwing and keeps the
largest free circles, with each web capped by the board size and web count. Smaller webs get fewer radii and a
slightly finer spiral, but threads of the same width, so they don't fill in solid. Everything goes out as
strokes, so the shared field fillets every junction (`fillet`) and the gaps between threads become rounded,
closed holes. With field points, threads get thicker near them.

**Params.** Webs: layout (one / scattered), webs, hub above centre, margin, seed. Frame & radii: frame anchors,
frame pulled in, anchor threads, radii, radius jitter. Spiral: turn spacing, follow frame, reach toward frame,
thread sag, free zone, hub size, hub turns, open sector, sector width. Threads: frame / radius / spiral widths
(all ≥ 0.6 mm), fillet, points → thicker.

**Presets.** *Orb web* (defaults), *Notched web* (Zygiella-style open sector, 30 radii, spiral following the
frame), *Web cluster* (five scattered webs).

**Inspiration.**
- Zschokke & Vollrath, spatial and temporal patterns of web building across 14 orb-weaver genera — https://conservation.unibas.ch/team/zschokke/pdf/zschokke1995eje.pdf
- Spider web construction gallery (Zschokke) — https://conservation.unibas.ch/team/zschokke/spidergallerymain_en.php
- "The orb weaver's step-by-step guide to…" (J. Exp. Biol. 2022) — https://cob.silverchair.com/jeb/article/225/1/JEB243437/273778/The-orb-weaver-s-step-by-step-guide-to
- Web-building stages tracked in *Uloborus diversus* — https://pmc.ncbi.nlm.nih.gov/articles/PMC8612999
- Rule-based virtual spider + evolution of web geometry (NetSpinner line of work) — https://pmc.ncbi.nlm.nih.gov/articles/PMC7729045
- Polar grid / spider web sketch, OpenProcessing — https://openprocessing.org/sketch/28553/

## 2026-12-07 — `mashrabiya` · Mashrabiya

**Idea.** The turned-wood lattice of Cairene mashrabiya screens. A joiner turns short spindles on a lathe into a
bead-and-reel profile (fat beads with thin necks between them) and plugs them into turned balls at the joints. The
result reads as strings of beads rather than the flat strips of kumiko or ice-ray. Nothing in the library used the
per-point stroke radius like this before, as a lathe profile running along every member of a lattice.

**How the code does it.** A board generator. It builds a lattice around the panel centre: *square*; *diagonal*
(the 45° maymoun weave); *three-way* (spindles in three directions meeting at six-way joints); or *kanaysi*
(upright balusters at every pitch, tied by horizontal rails every `tieEvery` cells, with joints only where rails
cross). Every span between joints is clipped to the panel (Liang–Barsky) and sampled as one stroke, 10 samples per
bead. The radius at parameter t is `neck + amp·sin(π·f)^fullness`, where f is the position within the current
bead. `amp` is scaled by a middle-swell envelope (`1 − swell·(1 − sin πt)`), by `reel` on alternate beads (middle
bead(s) always big, so the rhythm is symmetric), and by the field at the span midpoint. A seeded share of spans
can be left as plain dowels. Joints inside the panel get a ball blob, and an optional frame bar runs through the
clipped spindle ends. Bead radius is capped at 0.36·pitch (0.22 on the three-way lattice) and balls at
0.42 / 0.30·pitch, so every opening stays open. The neck is held at 0.6 mm wide or more. The shared field
fillets every bead into its neighbours and every spindle into its ball.

**Params.** Lattice: lattice type, pitch, kanaysi rail every, margin, frame bar. Turning: neck width, bead width,
beads per span, bead fullness, alternate bead, middle swell. Joints: ball width, plain dowel share, seed,
field → bead size, fillet / fuse.

**Presets.** *Maymoun screen* (defaults: diagonal lattice, three beads per span, big/small rhythm), *Kanaysi
balusters* (upright beaded balusters with a rail every four cells), *Three-way beadwork* (26 mm triangular
lattice whose fused joints read as six-pointed stars).

**Inspiration.**
- Mashrabiya — pattern types (hexagonal, kanaysi, maymoni, cross, sahrigi) — https://en.wikipedia.org/wiki/Mashrabiya
- Met Museum, turned lattice screen in the maymoun technique — https://metmuseum.org/art/collection/search/456296
- Met Museum, mashrabiyya screens (salibi / cross technique) — https://metmuseum.org/art/collection/search/456286
- LACMA, Egyptian screen of interlocking turned spindles — https://collections.lacma.org/object/115614
- Aramco World, "The magic of the mashrabiyas" (turned balls and links, joinery) — https://archive.aramcoworld.com/issue/197404/the.magic.of.the.mashrabiyas.htm
- Museum for Art in Wood, mashrafiya / mashrabiya — https://museumforartinwood.org/mashrafiya-or-mashrabiya-المشرفية-أو-المشربية/

## 2026-12-08 — `tread` · Tread

**Territory:** Industrial design / rubber moulding: tyre tread layout and lug soles (a manufacturing design rule,
not a tiling tradition, textile, knot or growth process).

**Idea.** A tread is laid out as a band running in the rolling direction. Circumferential grooves split it into
ribs, lateral grooves cut the ribs into blocks, and sipes (narrow slits) break up each block. The tread
types are rules for the lateral grooves: *symmetric* (one slant everywhere), *directional* (an arrowhead V
meeting on the centre line, pushing water outwards), *asymmetric* (a steep inner half and a stiffer, near-straight
outer half with blocks twice as long), and *chevron lugs* (each rib slanted the other way and staggered, as on
off-road tyres and boot soles). The distinctive rule is **pitch sequencing**, which tyre makers use against
tonal road noise: blocks are not evenly spaced but use three pitch lengths (short, medium, long) in a sequence
that spreads the noise across frequencies. Here the sequence is a seeded walk that only steps one size at a
time, so a short pitch never sits next to a long one (the patents call for spreading out the smallest-to-largest
transitions).

**How the code realises it.** `generateBoard` returns a signed-distance `evalFn`, like Brick Bond. The rolling
direction follows the board's longer side, and `bands` puts several tyre widths side by side (each offset
along its length so they don't line up). For a point, the code finds its rib from the (optionally zig-zag)
circumferential groove centre lines, then moves into the rib's lateral frame, `q = v − stagger − h(u)`, where
`h(u)` is the groove centre line for the chosen tread type (`t·√(u²+4)` for the V, a smoothed kink for the
asymmetric type, alternating slopes per rib for lugs). A binary search over the cumulative pitch array finds
the nearest lateral grooves. The distance to it is corrected by the slope. Grooves are joined with a
polynomial smooth-min, which rounds every block corner by `round`. Sipes are capsules at even fractions of each
pitch cell, centred on the rib, so they are closed slots and never split a block. The sipe count is capped so
at least ~1.6 mm of rubber stays between slots. A block the band end cuts is kept only if its whole mid-line
is inside, so every remnant is at least half a block deep and there are no slivers or hairline wedges. Lateral
groove width is capped at 45% of the shortest pitch, and ribs merge when they would drop under 6 mm.

**Params.** Tread: pattern (directional / symmetric / asymmetric / chevron lugs), bands, ribs, groove angle,
rib stagger, solid centre rib. Pitch sequence: pitch, pitch variation, seed. Grooves: rib groove width,
lateral groove width, rib-groove zig-zag, block corner round. Sipes: per block, width, length. Frame: margin.

**Presets.** Directional tread (defaults: four ribs, V grooves, one sipe per block), Lug sole (three staggered
chevron-lug ribs, wide grooves, no sipes), Asymmetric pair (two bands, zig-zag rib grooves, long outer blocks).

**Inspiration.**
- Pitch sequencing patents: https://patents.google.com/patent/US3989780 (modulating noise of rotating bodies),
  https://patents.google.com/patent/CA2045760A1/en (prime-number pitch ratios),
  https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5314551 (three pitch lengths with spread
  small↔large transitions)
- Tread types (symmetric / directional / asymmetric, ribs, blocks, grooves, sipes):
  https://www.continental-tires.com/car/tire-knowledge/tire-basics/tire-tread ,
  https://continentaltire.com/learn/tire-tread-it-s-all-details
- Asymmetric V-groove with offset vertex: https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10214055

## 2026-12-09 — `isostatic` · Isostatic Ribs

**Territory:** Structural engineering / architecture. This is the isostatic ribbed floor of Pier Luigi Nervi and
Aldo Arcangeli, with the stress-trajectory diagrams of Culmann and Wolff behind it: a rule from mechanics, not
an ornamental tradition, textile or growth process.

**Idea.** At every point of a loaded plate the stress has two principal directions at right angles. Following
them traces two families of curves, the *isostatics*, which only ever cross at 90°. If ribs are cast along
them they carry the load in pure bending/axial action, and the spaces between become curved coffers (the
Gatti wool mill and Palazzo del Lavoro floors). The generator builds an analytic stress field for a load case
and lays ribs along both families, so you get a curvilinear coffered grid that says how the part is loaded.

**How the code realises it.** `generateBoard` picks one of four analytic tensor fields:
*Slab bays* is a simply supported plate per bay with Navier's first term w = sin πu · sin πv. The moments
M = −(H + ν·tr H·I) come from its Hessian. Bays are made oblong (about 1.5 : 1) because a square bay has an
isotropic point at its centre. *Beams* and *cantilevers* use Navier bending σx = 12·M·t/d³ plus Jourawski
parabolic shear, giving the classic crossing arcs. *Plate with holes* sums Kirsch's exact hole solution for
each seeded hole, under tension at any angle plus a cross load. The principal angle is θ = ½·atan2(σxy, (σxx − σyy)/2).
Each family is traced with RK2 and evenly spaced by Jobard–Lefer. Seeds come first along a spine through each
bay centre, then one spacing either side of every finished line, then from a grid scan. Eigenvector sign is
kept continuous, and a line stops if the direction jumps (|cos| < 0.8) or the deviatoric stress falls
below 3% of the bay median, which marks an isotropic point. A line also stops near another line of its own
family, or runs on with a bisection to the exact bay edge or hole rim so it joins the frame. Lines of the
other family are meant to cross. Lines shorter than 1.2 / 2.5 / 3.5 spacings are dropped, depending on whether
two, one or no ends reach a frame, so there are no stubs. Rib radius can follow the principal stress it carries
(√ of |σ| against the 90th percentile). It is capped so neighbours keep a 0.9 mm gap and never drops below
0.6 mm width. Frame, bay beams and hole rims are strokes, so the field fillets every junction.

**Params.** Load case: structure (slab bays / beams / cantilevers / plate with holes), bays or beams, holes,
hole radius, tension angle, cross load, seed. Ribs: families (both / major / minor), spacing, minor spacing ×,
rib width, follow stress. Frame: frame/beam width, margin, fillet. Field points add holes in the holes mode.

**Presets.** Nervi slab (defaults: two oblong bays), Culmann beams (three simply supported beams, denser
stress-weighted ribs), Perforated plate (seven holes, tension at 30° with −0.5 cross load, wider minor spacing).

**Inspiration.**
- https://collaborate.princeton.edu/en/publications/the-ribbed-floor-slab-systems-of-pier-luigi-nervi/ (Nervi's ribbed floor slab systems)
- https://sj.dk/artikler/design-and-construction-of-a-ribbed-concrete-slab-based-on-isostatic-lines (Arcangeli's thin-plate isostatics; a modern rebuild of the Gatti layout)
- https://dartlab.umich.edu/research-project/generating-parametric-ribbed-slab-from-principal-stress-lines (parametric ribbed slabs from principal stress lines)
- https://dspace.mit.edu/handle/1721.1/99630 (Tam, stress-line generation for structural design)
- https://en.wikipedia.org/wiki/Kirsch_equations (Kirsch's stress field round a circular hole)
- https://pdf.arxiv.org/pdf/1110.1286 (Culmann's crane, von Meyer and Wolff: trabeculae as stress trajectories)

---

## 2026-12-10 — `labyrinth` · Labyrinth

**Territory:** Labyrinth topology / sacred-path design: the single-path labyrinths of antiquity and of the
finger-labyrinth makers. This is a classification rule (level sequences and meanders), not a maze, knot,
fret or tiling.

**Idea.** Tony Phillips showed that a one-axis, "simple alternating transit" labyrinth is fully fixed by
its *level sequence*. Number the circuits 1 (outer) to n (inner), with 0 for the outside and n + 1 for the
goal. The path visits each circuit once in that order, going all the way round each one and turning back
at the axis, first on one side and then the other. The Cretan seven-circuit labyrinth is 0 3 2 1 4 7 6 5 8.
On each side of the axis the turns are arcs joining two levels. A sequence is a valid labyrinth exactly when
the arcs on each side never cross (a meander), and that forces odd and even levels to alternate. This
differs from the Maze generator: there are no branches or dead ends, just one path that fills the whole
disc. Turns nest. An arc that encloses others sits nearer the axis, and its corners share centres with
those of its first and last child, so the walls between nested turns keep one thickness. A finger
labyrinth is exactly this: a single groove carved in a plaque.

**How the code realises it.** `generateBoard` builds the sequence in one of three ways. *Classical* uses the
generalised Cretan family 0, m+1 … 1, m+2, n … m+3, n+1 (n = 3, 7, 11, 15, 19). *Serpentine* is 0 1 2 … n+1.
*Random meander* is a seeded depth-first search over level orders, with parity pruning and a crossing test
on each side; `reach` weights short jumps against long ones. For each side it then finds every arc's
enclosing count e and its corner radii (0.5 for a leaf, otherwise the first or last child's radius + 1, in
pitches). The circuits are exact offsets of a core rectangle: a point for *Round*, and a rectangle sized
by the board and `round` for *Fill board*. That makes them circles or rounded rectangles with arc-length
parameterisation. Each turn has a top corner (a true circle tangent to the outer circuit along its normal
and to the vertical apex line at x = ±(0.5 + e)·pitch), a straight run beside the axis, and a bottom
corner. The entry arc instead drops in from outside, and the goal arc drops into the centre. So the whole
path is one G1 polyline of circuit arcs and turn arcs. The pitch and the goal size are solved together so
the outer wall fits the board and every corner centre stays well inside its curve
(|x| − ax ≤ 0.75 d), which keeps the turns undistorted on small inner circuits. In *Walls* mode a solid
plate (the core offset to the outer wall) is emitted as strokes, and the corridor plus the goal region are
emitted as `cuts`. The shared field carves them with a smooth subtraction, so the plate comes out as one
closed outline with the path punched in from the edge. In *Path* mode the corridor and a goal pad are the
shape. Field points widen or narrow the corridor. Every radius is clamped to ≥ 0.3 mm (0.6 mm features).

**Params.** Labyrinth: `seq` (classical / serpentine / random), `circuits`, `reach`, `seed`, `mirror` ·
Shape: `shape` (round / fill board), `round` (corner fullness), `centre` (goal size × pitch), `axis`
(entrance edge), `margin` · Draw: `draw` (walls / path), `width` (path width × pitch), `fillet`,
`fieldWidth`.

**Presets.** Classical labyrinth (Cretan seven-circuit, round, carved walls, entrance at the bottom) ·
Meander plaque (random 11-circuit meander in a rounded-square plaque, deeply nested turns) ·
Labyrinth path (classical 11-circuit, drawn as the path with a goal pad).

**Inspiration.**
- https://math.stonybrook.edu/~tony/mazes/Labyrinths.pdf (Tony Phillips: level sequences, and the rules that a valid sequence must follow)
- https://www.ams.org/samplings/feature-column/fc-2015-10 (Phillips, Hidden Symmetries of Labyrinths from Antiquity and the Middle Ages)
- https://homepages.math.uic.edu/~kauffman/Meander.pdf (Kauffman: meanders and their combinatorics)
- https://sites.google.com/view/labyrinth-typology/topics/open-meanders (labyrinth typology: labyrinths as open meanders, classical series)
- https://www.instructables.com/Hand-held-Labyrinth (the classical seed-pattern construction, made as a hand-held labyrinth)
- https://thepatriotwoodworker.com/forums/topic/30827-finger-labyrinth (CNC-carved finger labyrinth: the relief/groove target)

## 2026-12-11 — `islands` · Fractal Islands

**Territory:** Fractals and L-systems, specifically edge-rewriting curves: Koch islands as in *The Algorithmic
Beauty of Plants*, ch. 1, and Gosper's flowsnake island. This is a recursion rule applied to a lattice. It
differs from Escher Tiles, which bends each edge once with a smooth harmonic curve, and from Space Fill,
which draws one curve that visits every cell, not cell boundaries.

**Idea.** Take a plain lattice (squares, 2:1 bricks or hexagons). Treat each edge as a chord from (0,0) to
(1,0) and rewrite it again and again with one small generator polyline. Each pass replaces every segment by
the generator, scaled and turned onto that segment, so depth n has (segments)ⁿ pieces. Each edge is drawn once
and shared by the two cells on either side, so the cells always partition the plane. The result is fractal
islands that fit together with no gaps and no overlaps. On the hex lattice, Gosper's three-segment rule
(1/√7 at arctan(√3/5)) turns every hexagon into a Gosper island, the rep-7 tile that the flowsnake fills.
The Koch/Cesàro bump on squares, with bumps sent into one colour of a checkerboard, gives snowflakes beside
anti-snowflakes.

**How the code realises it.** `generator()` returns the rule in chord coordinates: Koch/Cesàro with a free
bump angle, the Minkowski sausage F+F−F−FF+F+F−F, a square pulse whose tab width is free, or Gosper's rule.
`edgeCurve()` applies it `depth` times. `latticeCells()` builds the cells, each with a proper colouring
(checkerboard for squares; an odd-r → axial 3-colouring for hexes and bricks, whose adjacency is hex-like).
`latticeEdges()` dedupes the shared edges by their midpoints and orients each one lexicographically, which
is translation-invariant, so *Same way* gives congruent cells. It also records the cell on each side.
*Alternate* bumps into the lower colour, and *Random* flips per edge from the seed. Gosper is always placed on
the hex lattice with one chirality, because that is the configuration known to tile. Printability is checked
directly: every segment on the board is hashed, and any two segments that are not neighbours along one curve
must stay at least 2·r + 1 mm apart. Where two curves meet at a lattice vertex, they are compared only
outside a junction disc. If the check fails, the bump eases back to at most half, then the depth drops one
level, until the pattern fits. Walls therefore never fuse into hairline pinches, and fine depths only appear
when the cell is big enough. Three draw modes are available. *Walls in a frame* emits the walls plus a frame
stroke, clipped to the margin. *Walls of whole cells* keeps only the cells whose fractal boundary fits, so the
outline itself is fractal; it falls back to the frame if none fit. *Islands* is a solid plate with the edges
as `cuts`. *Merge* removes seeded interior edges, but only where both end vertices keep at least two walls,
so no stubs are left.

**Params.** Lattice: `lattice` (hex / square / brick), `size`, `rotate`, `seed` · Edge rule: `rule` (gosper /
koch / minkowski / pulse), `depth`, `angle` (Koch bump), `width` (pulse tab), `amp` (bump %), `flip` (same way /
alternate / random) · Draw: `draw` (walls / whole / islands), `wall` (wall or cut width), `merge`, `margin`,
`fillet`.

**Presets.** Gosper islands (hex, depth 3, walls in a frame) · Snowflakes & anti-snowflakes (Koch on squares,
alternate, depth 3, cut as islands) · Castellated bricks (square pulse on 2:1 bricks, random sides, depth 2).

**Verification.** A Node harness ran the defaults and 30 random param sets, on boards of 200×200, 260×200 and
200×140. All runs gave non-empty, finite output. The three presets were pushed through the full
field → contour → SVG pipeline, and every loop came out closed (M count = Z count). The page loaded in
headless Chrome with no JS errors.

**Inspiration.**
- https://algorithmicbotany.org/papers/abop/abop-ch1.pdf (Prusinkiewicz & Lindenmayer: edge rewriting and Koch islands)
- https://www.robertdickau.com/lsys2d.html (2-D L-systems: quadratic Koch island and Minkowski rules)
- https://mathworld.wolfram.com/GosperIsland.html (Gosper island as a modified Koch snowflake)
- https://en.wikipedia.org/wiki/Gosper_curve (flowsnake; seven Gosper islands make a larger one, so the islands tile)
- https://ifsdb.github.io/ifs/gosper-island (IFS Encyclopedia: Gosper island)
- https://mathworld.wolfram.com/KochSnowflake.html (Koch snowflake; two sizes tile the plane)

## 2026-12-12 — `stringart` · String Art

**Territory:** Curve stitching and string art. This is Mary Everest Boole's 19th-century teaching device,
plus the modular "times-table" circle. Straight lines make curves through their envelope. No existing
generator draws curves this way: Rays and Orb Web use straight members, but no curve emerges from them. In
Lissajous and Guilloché the pen itself follows the curve.

**Idea.** Prick evenly spaced holes along two lines that meet at a corner. Join hole i on the first line,
counted from its far end, to hole i on the second line, counted from the corner. Every thread is straight,
but together they are tangent to a parabola (the quadratic Bézier with the corner as control point). The
curve appears where nothing bends. On a circle, the same idea becomes the times table: N nails round a hoop,
and a thread from nail i to nail m·i (mod N). The envelope is an epicycloid with m − 1 cusps: the cardioid
(m = 2, the coffee-cup caustic), the nephroid (3) and the trefoiloid (4). Fractional m falls between them.

**How the code realises it.** `generateBoard` lays out one figure, or a grid of cells, inside the margin.
*Circle* draws a hoop and N nails, and threads nail k to angle (m·k mod N)/N. In a grid the multiplier steps
by `mStep` from cell to cell, like the Mathologer tables. *Corners* takes the board or cell rectangle, or a
regular 3/4/5/6/8-gon, and calls `stitchAngle(u, v, w, n)` at each vertex. `reach` < 1 stops each line short
of the next corner, so the parabolas stay apart. *Star* stitches every neighbouring pair of spokes, from the
tip of one spoke to the centre and out to the tip of the next, so parabolic petals appear. *Every other one*
skips alternate threads, corners or sectors. Each thread is a three-point stroke whose middle width can
pinch or swell (`taper`). Threads shorter than 3 mm are dropped, and coincident threads are de-duplicated, so
there are no lumps or double passes. The frame (hoop, polygon or spokes) is a wider stroke that every thread
ends on, so the piece is one connected plate. Nail heads are optional blobs, de-duplicated where two lines
share a hole. Thread half-width never drops below 0.3 mm (0.6 mm wide). Field points thicken threads and
frame (`fieldGain`).

**Params.** Figure: `figure` (circle / corners / star), `pins`, `mult`, `shape`, `spokes`, `stitches`,
`reach`, `alt` · Layout: `layout` (single / grid), `cols`, `rows`, `mStep`, `rot`, `margin` · Threads: `thread`,
`taper`, `frameW`, `nail`, `fillet`, `fieldGain`.

**Presets.** Cardioid hoop (72 nails, m = 2) · Stitched corners (board rectangle, 18 holes per line, no nails)
· Petal star (8 spokes, alternate sectors) · Times-table grid (3×3 circles, m = 2…10).

**Verification.** A Node harness ran the defaults and 30 random param sets on boards of 200×200, 260×180 and
150×220. All runs gave non-empty, finite output, stayed inside the board and kept radius ≥ 0.3 mm. All four
presets went through the full scene → field → contour → SVG pipeline, and every loop came out closed (M count
= Z count: 427, 446, 201 and 1575 loops). The page served 200 for `index.html` and `js/stringart.js`, and it
loaded in headless Chrome with no JS errors. Sample: `explorations/stringart.svg` (Cardioid hoop).

**Inspiration.**
- https://ams.org/publicoutreach/curve-stitching (AMS: "Pushing the Envelope", curve stitching and parabolic envelopes)
- https://en.wikipedia.org/wiki/String_art (string art from Boole's curve stitching; envelopes as Bézier curves)
- https://en.wikipedia.org/wiki/Mary_Everest_Boole (Boole's curve stitching as a teaching device)
- https://www.redblobgames.com/x/1847-mathologer-modulo-circle/ (interactive modular-multiplication circle)
- https://arxiv.org/abs/2311.15101 (Richeson, "How Much String to String a Cardioid?": times tables, epicycloid envelopes)

---

## 2026-12-13 — `bargello` · Bargello

**Territory:** Needlepoint embroidery: Bargello, also called Florentine or flame stitch. This is a counted-thread
textile rule. It is not a weave (`weave`), not a knit (`knit`) and not a running stitch (`hitomezashi`).

**Idea.** Every stitch in Bargello is a straight vertical bar over the same number of canvas threads (classically
4). Each column's stitch starts a fixed number of threads higher or lower than its neighbour's. One stepped
line, repeated straight down the canvas, makes the whole design. Each colour band is that line thickened to one
stitch length, so the bands nest exactly and their peaks stack into flames. Charts vary the line: sharp flame
peaks (often with alternate peaks shorter), smooth Florentine waves, scallops, and plateaus where stitches are
doubled at a crest. Dorothy Kaestner's *four-way* Bargello mirrors the line into the four triangles of the
canvas. The stitches turn to stand perpendicular to the nearest edge, the bands become concentric frames, and
the peaks meet on the diagonals as chevrons, which gives the kaleidoscope look. In relief, keeping one colour of
an N-colour repeat gives the two-tone read. Raising every band, separated by grooves, gives a stepped,
contour-like plate.

**How the code realises it.** `generateBoard` builds the line as an integer thread offset per column (flame /
wave / arch / seeded random walk, with optional crest plateaus). Every step is capped below one stitch length
minus the groove, so a band can never come apart. Linear layout centres a whole number of columns on the plate,
optionally mirrored about the centre, with stitches vertical or horizontal. Four-way layout counts columns from
each corner, snapping the column width per edge pair so the edge centre lands on a column boundary (the "+"
where four stitches meet), and mirrors the column past the centre. Each quadrant is evaluated in a local frame:
u runs along the edge from the corner, v runs in from the edge. The two candidate quadrants are clipped to their
side of the mitre diagonal and joined with a smooth union, or split by an optional mitre groove. Each stitch
cell is a core box inset by half the groove, with all corners rounded. In ribbon mode, a sharp *bridge* joins
neighbouring cores of the same band over the height they share, reaching into each core by the corner radius.
That covers the corners that would otherwise notch the join. Exposed step corners stay rounded, and the riser
of the groove (where a column meets the next band of its neighbour) keeps its full width. Bands are indexed
absolutely. Each band is filleted across columns with a smooth min, and bands are combined with a hard min, so
grooves never pinch shut. Cells the plate edge cuts too short are dropped. The groove is at least 0.6 mm and
never wider than the column or band allows. Field points widen the grooves. Output is a signed distance field
clipped to the rounded plate.

**Params.** Canvas: `layout` (straight / four-way), `orient`, `col` (column mm), `unit` (thread step mm), `len`
(stitch length in threads) · Line: `profile` (flame / wave / arch / random), `step`, `rise`, `alt`, `plateau`,
`amp`, `period`, `mirror`, `seed` · Relief: `draw` (ribbons / stitches), `every` (every Nth band), `gap`,
`round`, `phase`, `mitre` · Board: `margin`, `edgeRound`, `fillet`, `fieldGain`.

**Presets.** Flame stitch (alternate-height flame peaks, two-tone ribbons) · Four-way bargello (mirrored
frames with chevrons at the mitres) · Florentine waves (every band raised, separated by grooves) · Stitched
arches (scalloped line, every stitch its own bar).

**Verification.** A Node harness ran the defaults, four fixed cases and 2 × 40 random param sets (all select
options randomised) on boards of 200×200, 260×180 and 150×220. Every run gave a finite, non-empty field. The
first 12 random sets of each batch, plus the fixed cases and all four presets, went through the full scene →
field → contour → SVG pipeline. Every loop came out closed (M count = Z count) with no NaN. Smallest loop
areas were ≥ 0.66 mm² for random sets and ≥ 13 mm² for presets. During testing the harness caught two bugs,
both fixed: neighbouring bands merging across the groove, and the riser groove closing in ribbon mode. The page
served 200 for `index.html` and `js/bargello.js`, and it loaded in headless Chrome with no JS errors. Sample:
`explorations/bargello.svg` (Four-way bargello).

**Inspiration.**
- https://en.wikipedia.org/wiki/Bargello_(needlework) (flame stitch, upright stitches over a fixed thread count, Kaestner's four-way Bargello)
- https://annakesgarden.blogspot.com/2014/07/introduction-to-four-way-bargello-part-2.html (four-way construction: one quadrant line mirrored round the canvas)
- https://www.instructables.com/Flame-Stitch-Bargello/ (step sizes and the stepped flame line)
- https://edmontonneedlecraftguild.squarespace.com/info/bargello (four- and eight-way kaleidoscope patterns worked in triangles)
- https://www.dgp.toronto.edu/~mcoahran/BargelloSketcher/documents/mcoahran-sbm05.pdf (Coahran & Fiume, sketch-based Bargello design: rasterising curves to stepped columns)

---

## 2026-12-14 — `hat` · Hat Monotile

**Territory:** Aperiodic tiling, specifically the 2023 "einstein" problem. One shape tiles the whole plane but
only non-periodically. Multigrid (`multigrid`) makes Penrose-style rhomb tilings from several *different*
tiles. Rep-Tiles (`reptile`) makes self-similar subdivisions. Escher Tiles and Wallpaper are periodic. This
generator uses a single tile with no period.

**Idea.** The hat is a 13-sided polykite: eight kites of the hexagonal kite grid. Smith, Myers, Kaplan and
Goodman-Strauss proved that it tiles the plane only aperiodically. Roughly one hat in seven must be a mirror
image. Their proof builds the tiling by substitution. Hats gather into four clusters: H (three hats round one
mirrored hat), T (a lone hat), and P and F (pairs). The clusters are abstracted as a hexagon, a triangle, a
parallelogram and a pentagon. Twenty-nine metatiles are glued edge to edge into a patch, and that patch is cut
into the next level's H, T, P and F. Each level has about φ⁴ ≈ 6.85 times more hats. As a relief, the hats
read as a restless, never-repeating jigsaw. Raising only the mirrored hats gives an evenly spread but
irregular field of islands.

**How the code realises it.** The metatile substitution follows the paper's construction, as published in
Kaplan's open-source hatviz (BSD-3). The level-1 clusters hold half-scale hats. A fixed list of 29 gluing
rules matches an edge of a new metatile to an edge of one already placed. The new H/T/P/F outlines are then
read off the patch and recentred. Levels are built once and cached. A Node test sampled levels 1–4 and found
no overlaps or gaps; it also caught one mis-remembered rule, which is now fixed. On the board, the smallest H
supertile whose inscribed radius, less a hat's width of slack, covers the board is chosen. The supertile is
rotated, and the seed nudges the board off its centre, so the seed picks a different neighbourhood of the
tiling. The tree is walked down to the hats, culling metatiles whose outline bbox misses the board. Mirrored
hats are found by the sign of the transform's determinant. Every hat edge is split into kite-edge pieces. The
hat on the far side of each piece is looked up from a bin grid, and each shared piece is kept once. A piece is
dropped when both hats belong to the same merged group. The group is the hat alone, its level-1 cluster, or
its level-2 supertile. A piece is also dropped when both hats are hidden by the filter. The field is the
rep-tile rule. It is half the groove width minus the distance to the nearest piece, soft-min'd across the two
nearest edge *lines* so that only real corners round. Collinear pieces share a line id. The result is clipped
to the rounded-square or circle plate, as raised hats or as a rib lattice. Hidden hats return a positive value
that meets −e on the groove's centre line. Under the sparse filters, hats whose centre is off the plate are
dropped so that no clipped slivers remain. Field points widen the grooves.

**Params.** Tiling: `size` (hat span mm), `rotate`, `seed` (where in the tiling), `merge` (single hats /
H-T-P-F clusters / supertiles), `show` (every hat / mirrored only / mirrored cut out / H clusters only / T, P
and F only) · Plate: `shape`, `margin`, `frame` · Finish: `draw` (hats / lattice), `gap`, `round`,
`fieldGain`.

**Presets.** Einstein hats (every hat raised, 1.6 mm grooves) · Mirrored hats (only the mirrored hats, as
islands) · Hat clusters (lattice outlining the H, T, P and F clusters, with a frame bar).

**Verification.** A Node harness checked the defaults on 200×200, 260×180 and 150×220 boards and 30 random
param sets (select options randomised). Every run gave a finite field with both signs and a non-zero count,
and generation took at most 47 ms. A run with field points gave no NaN. All three presets and 10 random sets
went through the full scene → field → contour → SVG pipeline. Every loop came out closed (M = Z), with no NaN.
The smallest loops were 6.3 mm² (Einstein hats), 190 mm² (Mirrored hats) and 1.8 mm² (Hat clusters, lattice
pieces at the frame). The page served 200 for `index.html` and `js/hat.js`. It loaded in headless Chrome with
no JS errors, and the Explorations tab count went up by three. Sample: `explorations/hat.svg` (Einstein
hats).

**Inspiration.**
- https://arxiv.org/pdf/2303.10798 (Smith, Myers, Kaplan & Goodman-Strauss, An aperiodic monotile: the H, T, P, F metatile substitution)
- https://cs.uwaterloo.ca/~csk/hat/ (the authors' hat page and interactive patch builder)
- https://github.com/isohedral/hatviz (Kaplan's hatviz: metatile gluing rules; BSD-3)
- https://tilings.math.uni-bielefeld.de/substitution/hat-metatiles (Tilings Encyclopedia: hat metatile substitution)
- https://instructables.com/Einstein-Tile-Puzzle (the hat cut and printed as a physical puzzle: the cut-out angle)
- https://www.scientificamerican.com/article/maths-acclaimed-einstein-tile-finds-a-new-home-among-physicists/ (hat-shaped holes etched in a film: the tile as a physical pattern)

---

## 2026-12-16 — `diatom` · Diatoms

**Territory:** Microscopy: diatom shells, and the Victorian craft of arranging them on slides. Phyllotaxis
(`phyllotaxis`) places seeds by one golden-angle spiral. Circle Pack (`packing`) fills a board with plain
circles and rings. Spoke Ring (`spokes`) is loose wedges. Here each shape is a pierced plate with its own outline
and its own pore rule, and the plates are then arranged by symmetry or in rows.

**Idea.** A diatom valve is a flat glass plate pierced by rows of pores (areolae). Round (centric) valves are
organised about a point. Their pores run in radial groups of rows called fascicles. Long (pennate) valves are
organised about an axis. Cross rows (striae) sit on either side of a central slit (raphe) that is broken in the
middle. Some valves set a group of pores apart from the rest (an ocellus). Victorian mounters, and later Klaus
Kemp, arranged whole valves into kaleidoscopic patterns, and laid out "type slides" with one of each kind. In CAD
the result is a set of solid plates with clean through-holes.

**How the code realises it.** Nine forms. *Wheel*: radial ribs of constant width, whose number doubles once
half-width chambers fit. *Rings*: concentric pore rings with a whole number of pores per sector. *Fascicle*:
each sector gets a hex lattice parallel to its own middle ray. *Sectors*: the two rules alternate. *Triangle* and
*square*: sides are arcs (bulging or hollow), on a hex or diagonal lattice, with one large ocellus per corner that
claims a ring of plate. *Lens*, *linear*, *waisted*: raphe slits plus slanted striae marched from the axis to the
rim, as slots or pores. A valve too narrow for that gets single slots straight across. Outlines are intersections
of discs with smooth corners, and round rims can carry small knobs. A pore near the edge shrinks to keep the rim,
or is dropped. *Rosette*: a centre valve, then rings that alternate long and compact forms. Each ring takes the
largest multiple of the symmetry whose outline stays inside its own wedge, tested on the outline's distance
field. The roomiest leftover points in one mirror wedge then take discs, copied round by the symmetry, and the
corners of the board are filled the same way from one quadrant. *Type slide*: rows of random forms, justified to
the board width. The field is max(plate, −nearest pore), with pores in a bin grid. Field points open or close the
pores, but never past a 0.9 mm wall.

**Params.** Arrangement: `layout` (valve / rosette / slide), `form`, `sym`, `rings`, `fill`, `rows`, `gap`,
`seed` · Pores: `pitch`, `wall`, `core`, `striae` (slots / pores), `tilt` · Outline: `rim`, `bulge`, `aspect`,
`fringe`, `margin`, `fieldGain`.

**Presets.** Diatom rosette (wheel centre, slotted bars, fascicled discs) · Spider-web valve (one large ribbed
disc with a knobbed rim) · Diatom type slide (three rows of mixed forms).

**Verification.** A Node harness ran the defaults, all nine forms, 280×180 and 150×220 boards, field points and 30
random param sets through scene → field → contour → SVG. All were finite, inside the board and closed (M = Z),
with a field slope of at most 1.0. On 60 random sets the loop count equalled valves + pores, so no pore had merged
or broken out. It still did with every pore widened by 0.3 mm, so walls are at least 0.6 mm; the first try failed
this with field points, which is why the limit is now 0.9 mm (the 30 sets that could be affected were re-run). The
smallest loop in a preset was 5.1 mm². The page served 200 for `index.html` and `js/diatom.js` and loaded with no
JS errors. The app's own SVG check passed on the Diatom rosette preset (69 paths, 530 loops, none unclosed).
Sample: `explorations/diatom.svg` (Diatom rosette).

**Inspiration.**
- https://researcharchive.calacademy.org/research/diatoms/overview/glossary.html (areolae, fascicles, striae, raphe, ocelli)
- https://hyperallergic.com/150074/the-last-victorian-microscope-artist/ (Klaus Kemp and the Victorian arrangements)
- https://microscope-antiques.com/arrangements.html (antique arranged slides)
- https://microscope-antiques.com/typeslide.html (type slides)
- https://www.emergentmind.com/visualizations/haeckel-plates (generative plates: valves as areolae, sectors and striae)
- https://www.mrkism.com/diatomea/species.html (aDiatomea: procedural diatoms by radial and mirror symmetry)

## 2026-12-17 — `spiraltile` · Spiral Tiling

**Idea.** Wedges of one isosceles triangle meet at a centre and tile the plane in closed rings. With an even number
of wedges, a straight line through the centre follows tile edges all the way. Cut there, slide one half along the
cut by a whole number of tiles, and everything still fits edge to edge, but each ring now meets a different ring on
the other side. The rings turn into spiral arms, and no tile has changed shape or size.

**How the code realises it.** Each of the n wedges is a triangular lattice with legs at angles k·360/n and
(k+1)·360/n. The two halves are moved ±s/2 tiles, so ring r meets ring r − s on one side and r + s on the other: 2s
arms, with s = 0 giving plain rings. Edges are matched by midpoint, so each is stored once with its two tiles. Tiles
can stay triangles, pair across the base (rhombs) or along the row (slabs), or run on as unbroken arms. Edges bend
into a sine curve, which is its own half-turn, so the halves still match after sliding, and which joins smoothly to
the next edge. Both bends ease off before any base corner gets sharper than 30°. Filters raise every other arm,
wedge or tile, or a checker of arms and wedges. Sparse patterns drop tiles centred off the plate instead of leaving
slivers, and "whole tiles" outlines keep only tiles that fit. The field is half the groove minus the distance to the
nearest kept edge, with corners rounded over every pair of nearby lattice lines, weighted by the angle between them.

**Params.** Tiling: `wedges`, `shift`, `size`, `tile` (triangle / rhomb / slab / arm), `show`, `rotate` · Edges:
`bendSpoke`, `bendBase`, `waves` · Plate: `shape`, `margin`, `frame` · Finish: `draw` (tiles / hollow / lattice),
`gap`, `wall`, `round`, `fieldGain`.

**Presets.** Spiral vertebrae (one arm of S-bent slabs) · Four-arm fins (curved triangles, slid by two) · Slid rhomb
star (a rhomb star sheared into two centres).

**Verification.** A Node harness ran the defaults, the presets, 280×180 and 150×220 boards, field points, the
extremes of 4 and 36 wedges, and 30 random param sets through scene → field → contour → SVG. All were finite, inside
the board and closed (M = Z). The page and script served 200. In the browser, the app's own SVG check passed on all
three presets with none unclosed, and there were no JS errors. Minimum feature width was not measured: hollow tiles
and tiles clipped by the rim can taper to thin points. Sample: `explorations/spiraltile.svg` (Spiral vertebrae).

**Inspiration.**
- https://stevedutch.net/symmetry/rad-spir.htm (radial tilings cut in half and offset into spirals)
- https://www.mi.sanu.ac.rs/vismath/gal/index.html (Paul Gailiunas, "Spiral Tilings")
- https://tilingsearch.mit.edu/HTML/data129/F952C.html (spiral tiling with isosceles triangles; search result only)
- https://tilingsearch.mit.edu/HTML/data129/F951.html (the Voderberg spiral tiling; search result only)

## 2026-12-18 — `oxbow` · Oxbow

**Territory:** geomorphology (river meander migration); a simulation rule, not a tiling, knot, curve, maze or flow field.

**Idea.** Meandering rivers grown by the bend-migration rule of Howard & Knutson (1984), the kinematic model behind
Sylvester's meanderpy. A river centreline moves sideways at a rate set by its own curvature *and* by the curvature
upstream. The local term straightens the channel, while the weighted upstream memory pushes long bends outward, so
they grow, skew and drift downstream. When two stretches of channel meet across a narrow neck, the loop between them
is cut off and left behind as an oxbow lake, and the channel joins straight across. Lakes stay where they were born.
Any part of an old lake that the wandering channel later reaches is eroded, which breaks old loops into crescent
scroll scars.

**How the code realises it.** Each river is a chain of nodes spaced half a Bend scale apart, resampled every step.
Its signed curvature R0 = W·κ is lightly smoothed. The migration rate is R1 = −R0 + pull · Σ R0(upstream) · e^(−ξ/λ) /
Σ e^(−ξ/λ), truncated at 5λ, and each node moves along its normal by R1 · dt. dt = 0.3·ds²/W is fixed, which keeps
the stiffest node-scale wiggle stable. An earlier version normalised every step to the fastest node, but that
oscillated at grid scale. The instability is convective: bends grow only while they travel downstream. Two things
keep the board filled. The river is simulated from almost a board length upstream to 10 W past the board, then clipped
to the board span. Each step also adds a tiny seeded bank noise that keeps feeding new bends upstream. Valley walls
hold each river inside its band, and a very weak pull toward the valley axis stops the belt from settling against one
wall. Cut-offs are found with a hash grid: the first node with a partner more than 2.5 cut-off lengths downstream but
closer than the cut-off distance loses its widest loop. That loop is smoothed as a ring and stored as a lake. The
cut-off distance is never below channel width + Min gap, so channel stretches never fuse. After each step, lake nodes
within (channel radius + lake radius + gap) of the channel die. On output, live runs are clipped to the board edges,
and runs shorter than 2 W are dropped. A lake that is complete and inside the board is a closed band. The channel
can widen downstream. The newest `keep` lakes are drawn, and older ones can thin down to 30% (never below 0.6 mm
wide). Results are memoised.

**Params.** River: `rivers`, `flow` (left→right / top→bottom), `scale` (Bend scale W, mm), `pull` (upstream gain,
2.5 in the paper), `damping` (λ in W), `noise`, `age` (steps), `seed` · Channel: `width`, `taper`, `cut`, `margin` ·
Oxbow lakes: `lakes`, `lakeW`, `fade`, `keep` · Finish: `gap`, `fillet`.

**Presets.** Oxbow floodplain (one river, defaults) · Three valleys (three stacked rivers) · Scroll scars (one
narrow river running down the board through a dense field of fading oxbow arcs).

**Verification.** A Node harness ran the defaults and 25 random param sets from the `rand` ranges on 200×200, 300×120
and 120×260 boards, in both flow directions and with lakes on and off. Every run returned strokes with only finite
numbers, inside the board, with radius ≥ 0.3 mm. Each run took 0.2–1.3 s. The defaults went through scene → field →
contour → SVG and gave 19 shapes, all closed with absolute M/C/Z only. Both the page and the script served 200, and
headless Chrome loaded the page with no JS errors and Oxbow listed in Explorations. Sample: `explorations/oxbow.svg`
(Oxbow floodplain).

**Inspiration.**
- https://github.com/cmspeed/meanderpy (meanderpy: Howard–Knutson migration with cut-offs)
- https://csdms.colorado.edu/wiki/Model:Meanderpy (model summary; Sylvester et al. 2019, "High curvatures drive river meandering")
- https://roberthodgin.com/project/meander (Robert Hodgin, *Meander*: procedural river maps with oxbows)
- https://jameshovet.github.io/art (a sketch of Howard & Knutson's model with accumulated oxbows)
- https://research.adobe.com/publication/authoring-and-simulating-meandering-rivers (Paris et al., SIGGRAPH Asia 2023)

---

## 2026-12-19 — `suminagashi` · Suminagashi

**Territory:** Paper marbling: Japanese *suminagashi* ("floating ink") and Western combed marbling. This is a
fluid-transport rule (closed-form, area-preserving maps of the water surface), not a noise-warp like Marble, a
packing, or a flow field.

**Idea.** Lu, Jaffer et al.'s "Mathematical Marbling". Ink is dropped onto still water at a few sites, again and
again, so each site grows a nest of concentric rings. A new drop of radius r at C pushes every earlier line
outward: P' = C + (P − C)·√(1 + r²/|P − C|²). The map preserves area, so old rings spread thinner as they move
out, and drops landing at *other* sites dent and squeeze them into the familiar hearts and lobes. The surface is
then combed. A tine dragged along a line moves each point parallel to it by α·λ/(d + λ), where d is the distance
to the tine. The tine can be a rake, a zigzag of alternating passes, a wavy tine, or circular tines that swirl
round the centre. Every step is a smooth one-to-one map, so no two ink lines ever cross. Each drop boundary stays
one closed curve, which suits closed-path SVG export.

**How the code realises it.** `generateBoard` places the sites (scattered by Mitchell's best-candidate rule, one
centre, a diagonal row, or a staggered grid) and builds an op list. The drops go either round-robin (every site
drops once per round, so the nests push into each other) or site by site, and the tine strokes follow. With M
equal drops the rings end at Δ·√(M − j) and crowd toward the rim, where they fuse. *Even spacing* blends drop j's
radius toward Δ·√(2(M − j) − 1). That is a brush running dry: the drops shrink so the final rings sit evenly Δ
apart. Each drop boundary is sampled on its original circle and pushed through every later op. The polygon is
then refined in θ until no chord exceeds 1 mm, within a 120k-point budget. The band width follows the physics of
a thin ink line in incompressible flow, which thins as much as it is stretched: radius = ½·width ·
stretch^(−Thinning), where stretch is the current arc length over the arc length on the original circle. The
stretch is lightly smoothed and the radius floored at 0.3 mm. Rings wholly inside the board are closed bands.
Others are clipped to the margin rectangle, with runs under 3 mm dropped, and the scene clip cuts the edge flat.
Field points scale the ring spacing at the sites near them. Results are memoised.

**Params.** Drops: `layout` (scatter / single / row / grid), `sites`, `rings` (drops per site), `size` (ring
spacing Δ, mm), `even`, `order` (round-robin / site by site), `seed` · Combing: `comb` (none / rake / zigzag /
wave / swirl), `tines`, `angle`, `shift` (drag α, mm), `sharp` (λ, mm), `waveAmp` · Line: `width`, `thin`,
`margin`, `fillet` · Field points: `fieldSize`.

**Presets.** Suminagashi (six scattered nests pushed into one another, zigzag-combed) · Ink nest (one 18-drop
nest on still water, evenly spaced) · Swirled ink (a grid of nests dragged round by three circular tines).

**Known limits.** Where a tine squeezes many lines together, the 0.6 mm minimum width makes them merge into a
solid wedge. It stays solid rather than leaving hairline gaps. Raising Thinning or lowering Drag keeps them apart.

**Verification.** A Node harness ran the defaults and 25 random param sets from the `rand` ranges on 200×200,
300×120 and 120×260 boards. Every run returned strokes with only finite numbers, inside the board, with radius
≥ 0.3 mm, in at most 20 ms. All three presets went through scene → field → contour → SVG (shapes mode): 36–109
loops each, every path closed, with absolute M/C/Z only. Both the page and the script served 200, and headless
Chrome loaded the page with no JS console errors and the Suminagashi preset listed. Sample:
`explorations/suminagashi.svg` (Suminagashi preset).

**Inspiration.**
- https://people.csail.mit.edu/jaffer/Marbling/Mathematics (Jaffer: tine-line displacement and its inverse)
- https://people.csail.mit.edu/jaffer/Marbling/Dropping-Paint (Jaffer: the ink-drop map)
- https://ieeexplore.ieee.org/document/5887299/figures (Lu, Jaffer, Jin, Zhao, Mao, "Mathematical Marbling", IEEE CG&A 2012)
- https://blog.amandaghassaei.com/2022/10/25/digital-marbling/ (Amanda Ghassaei: suminagashi rings thinning as they move out)
- https://thecodingtrain.com/challenges/183-mathematical-marbling (Coding Train challenge 183: marbling in p5.js)
- https://phileasdg.github.io/creative-generative-design-with-mathematical-marbling (tine passes in alternating directions)

## 2026-12-20 — `ammonite` · Ammonite

**Territory:** Palaeontology and theoretical morphology: David Raup's coiling model of shells, plus the suture
lines of ammonoid septa. This is a growth rule (a geometric tube plus fractal walls), not a phyllotaxis, a spiral
tiling, a labyrinth or a space-filling curve.

**Idea.** Raup (1966) showed that most coiled shells come from a few numbers. A planispiral shell is a tube whose
outer edge sits at R(θ) = a·W^(θ/2π), where W is the whorl expansion per turn. The inner edge sits at D·R(θ). With
D = 1/W each whorl just touches the last. A smaller D wraps the new whorl over the old (involute). A larger D leaves
an open spiral gap (evolute). Ammonoids walled off the old tube behind them with septa, and each septum meets the
shell wall in a suture line. Sutures grew more folded over evolutionary time. *Goniatitic* sutures have a few
smooth lobes and saddles. *Ceratitic* sutures have smooth saddles with serrated lobes. *Ammonitic* sutures are
frilled at several scales and are fractal (Damiani's recursive simulations; Lutz & Boyajian's fractal dimension).
Every septum repeats the same suture at a constant angle behind the next. The last part of the outer whorl, the
body chamber, has none.

**How the code realises it.** `generateBoard` returns an `evalFn` (implicit field). The field works in log-polar
coordinates (ln r, θ), where a logarithmic spiral is a straight line. Each whorl n is a straight strip
v = ln r − ln a − k(φ − 2πn) ∈ [ln D, 0], with k = ln W/2π and D = W^−(1 + involution). The aperture (θ = 0) and
the apex are straight cuts across the strip. Each whorl's region is reduced by the region of the younger whorl that
wraps over it. The suture profile f(s) runs across the whorl (s = 0 umbilical edge, 1 venter):
- goniatitic: cos(πLs)
- ceratitic: the same, plus serration weighted onto the lobes
- ammonitic: four seeded octaves at ×1, 2.2, 4.7, 9.6
- ribs: a falcate quadratic
Its depth is capped so the suture's slope stays ≤ 2.5, which keeps chambers from pinching into hairline necks.
Each septum's suture is sampled as a 384-point polyline in log-polar space. The exact distance to it is searched
in a window of samples around the point's own height. Samples outside the window are at least a known distance away,
because v is Lipschitz, so the windowed minimum capped at that distance is a continuous lower bound. A cheap bound,
|g|/max|∇g|, skips far septa. Log-polar distances map back to mm with d = r·(1 − e^−|d|). That never overestimates,
so the whole field is 1-Lipschitz (checked numerically: maximum slope 1.0). Chambers are the whorl regions inset by
half the suture gap, and whorls by half the seam, with a small smooth-max fillet. *Lines* mode takes |φ| of the
un-inset field instead. Septa start only once a chamber's neck can hold the gap plus 1.2 mm of solid. The apex
stops where the visible band gets too thin, so the inner whorls stay smooth bands and never shrink to specks. *One
shell* fits the outer whorl's bounding box to the board, whatever its proportions. *Fossil slab* scatters seeded
shells of mixed size by best-candidate placement of their bounding circles, each with a random rotation and coiling
direction.

**Params.** Shell: `expansion` (W), `involution`, `whorls`, `body` (body-chamber turns) · Septa: `septa` (per
whorl), `suture` (goniatitic / ceratitic / ammonitic / ribs), `lobes`, `frill` (depth), `seed` · Draw: `draw`
(chambers / lines), `gap` (suture gap or line width), `seam` · Layout: `layout` (single / slab), `count`, `margin`.

**Presets.**
- Ammonite: frilled ammonitic chambers, W 1.9
- Goniatite lines: smooth three-lobe sutures as ridges on an involute shell
- Ribbed coil: 34 falcate ribs per whorl on an open, evolute coil
- Fossil slab: seven scattered shells

**Known limits.** Inner whorls carry no septa, because their chambers would be thinner than the gap. That reverses
the real shell's detail, where the inner chambers are as fine as the outer ones, only smaller. A full-resolution
export (0.08 mm step) of the ribbed preset takes several seconds, because every sample searches suture polylines.

**Verification.** The Node harness loaded the page's non-DOM scripts in order. It ran the defaults and 25 random
param sets from the `rand` ranges on 200×200, 300×120 and 120×260 boards, each through scene → field → contour → SVG
(shapes mode). Every run returned a finite field with solid area, 5–117 closed loops, and absolute M/C/Z paths only.
A finite-difference Lipschitz probe gave a maximum slope of 1.0 on every run. All four presets were rendered and
inspected. Both the page and the script served 200 from `serve.py`. Headless Chrome loaded the page with no JS
errors, and the Ammonite preset was listed. Sample: `explorations/ammonite.svg` (Ammonite preset).

**Inspiration.**
- https://en.wikipedia.org/wiki/Theoretical_morphology (Raup's coiling parameters W, D, T and the shell morphospace)
- https://geoffrowland.github.io/publications/damiani1990suture.pdf (Damiani 1990: recursive rules that generate ammonoid suture lines)
- https://www.cambridge.org/core/journals/paleobiology/article/fractal-geometry-of-ammonoid-sutures/611C88C783AA41219FD0EF5DE482486E (fractal geometry of ammonoid sutures)
- https://pmc.ncbi.nlm.nih.gov/articles/PMC10371019 (simulated sutures from Koch curves of rising fractal order)
- https://resolve.cambridge.org/core/journals/paleobiology/article/on-the-origin-of-ammonite-sutures/00B1FA3A4914E1AB0FCEFE3BA4A0FA07 (sutures and the Saffman–Taylor instability)
- https://makerworld.com/models/2762191 (an ammonite fossil slab in shallow relief: the target look for a print)

---

## 2026-12-21 — `contours` · Contours

**Territory:** Cartography: the topographic map's contour lines and how cartographers *generalise* them. This is a
drawing convention with fixed rules: an equal contour interval, heavier index contours, ticked depression contours,
spot heights, and dropping lines where the ground is too steep to hold them. It is not a flow field, marbling or
terrain profile. Ridgelines draws terrain side-on; this draws it in plan.

**Idea.** A seeded terrain is cut at equal height steps. Every Nth level is an index contour, drawn heavier. On
steep ground, real maps thin the lines in a fixed order so they never run together: intermediate contours go first,
then every other index contour, and so on. Closed rings that go down toward their centre are depressions and carry
short ticks pointing downhill. Summits get a spot-height dot, and contours are broken round it the way they are
broken round a map label.

**How the code realises it.** `generateBoard` samples one of four terrains on a grid of about 0.6 mm inside the
margin, and normalises it to [0, 1]. The terrains are rolling hills (Gaussian rises, some flipped into hollows, plus
fBm), ridged mountains (three-octave ridged noise over Gaussian massifs), an island (a broad dome stretched to the
board's aspect, plus hills, with an edge falloff and a flat sea below 0), and volcanic craters (cone flanks with a
bowl inside the rim). Field points add hills or hollows. Each level is traced by marching squares, with saddles
resolved by the cell's centre average. The edge crossings are chained into closed rings and edge-to-edge lines, then
given one Laplacian smoothing pass and decimated to about 0.9 mm per point.

Thinning is by rank. Level k has rank R when it is a multiple of the period P_R, where P = 1, N, 2N, 4N … (or 1, 2,
4 … with no index contours). At each point on a line the local spacing to the next contour is interval ÷ |∇h|, read
from a central-difference gradient grid. The point survives if spacing × P_R still clears both line radii plus the
gap. Broken lines are pulled back by radius + gap/2 from each break, taper over *Break taper*, and are dropped below
a minimum length. A whole ring must be big enough to keep an open eye. A closed ring is a depression when the
gradient dotted with its inward normal (from the shoelace sign) is negative on average. Ticks are spaced along it
pointing down the gradient, and their length is capped by the room to the next surviving contour and by the ring's
size. Spot heights are grid maxima over a window of about S/9, up to two per peak. The neatline is a stroke the
open contours run into.

**Params.** Terrain: `terrain` (hills / mountains / island / crater), `peaks`, `rough`, `detail`, `seed` ·
Contours: `levels`, `indexEvery`, `width`, `indexWidth`, `gap`, `taper` · Map marks: `ticks`, `spots` · Frame:
`margin`, `frame`.

**Presets.**
- Contour map: rolling hills, 24 levels, index every 5th
- Volcanic craters: four cones whose bowls carry ticked depression rings
- Island chart: an island in a flat sea inside a neatline, with the coast drawn as an index line
- Ridged range: 34 fine levels over ridged mountains, thinned heavily on the steep flanks

**Verification.** The Node harness loaded the page's non-DOM scripts in order. It ran the defaults, the three other
presets and 25 random param sets from the `rand` ranges on 200×200, 300×120 and 120×260 boards. Every run returned
strokes with only finite numbers, inside the board. The presets and the first six random sets went through scene →
field → contour → SVG (shapes mode): 27–103 loops each, all closed, absolute M/C/Z only, and no islands under 1 mm².
All four presets were rendered and inspected. Both the page and the script served 200 from `serve.py`, and headless
Chrome loaded the page with no JS errors. Sample: `explorations/contours.svg` (Contour map preset).

**Inspiration.**
- https://madegooddesigns.com/tools/topographic-map-generator/ (contour-art generator: interval and index spacing as parameters)
- https://pro.arcgis.com/en/pro-app/tool-reference/topographic-production/generate-topographic-contours.htm (production contour rules: index contours, smoothing)
- https://www.arxiv.org/pdf/1103.4914 (contour generation and interpolation from elevation data)

## 2026-12-22 — `quilling` · Quilling

**Territory:** Paper craft: quilling (paper filigree). Every quilled shape comes from one move. You wind a strip
into a coil, let it relax, glue the end, then pinch. Pinch once for a teardrop, twice on opposite sides for a
marquise ("eye"), three or four times for a triangle or square. Leave the core off-centre for an eccentric coil. This
is a craft construction rule. It is not a circle packing (Circle Pack), a single growth spiral (Ammonite), scrollwork
(Scrollwork) or a curve-drawing rule.

**Idea and code.** Each shape is a closed unit outline P(t) with its pinch tip on +x and a core point c. Teardrop and
marquise use sin·|sin(t/2)| and sin·|sin t| profiles, which give truly sharp pinches, normalised to the petal width.
Triangle and square are polar polygons with slightly bowed sides. *Curl* bends the tip side and *Eccentric* slides
the core toward the back wall. A coil is the outline scaled about c from `core` up to 1 over n turns. Homothetic
copies of a star-shaped outline nest, so the turns never cross. The coil finishes on a closed outer wall, like the
glued last turn. n is the largest count that keeps every turn at least *Turn spacing* apart on the tightest side
(the minimum core-to-wall reach), so walls stay printable at any size. A piece too small to wind drops to just its
wall, and one too small for a hole drops to a solid bead.

There are three layouts. *Flowers* puts a centre coil ringed by N pinched petals on a centred hex lattice. Petal
width is clamped so neighbours keep the gap at their widest point, and spacing grows with curl. *Medallion* builds
concentric rings of petals, each ring 15% longer, with a petal count that is a multiple of N. The rings alternate
teardrop/marquise and tips in/out, with a half-step offset. *Mosaic* is greedy largest-hole-first packing with one
coil per hole: random or chosen pinch, oriented toward the centre plus jitter, and scaled to the hole by the shape's
extent. Flowers and medallion can fill their leftovers with small packed coils, with the flowers or medallion disc as
obstacles. Field points grow the packed coils.

**Params.** Layout: `layout` (flowers / medallion / mosaic), `size`, `petals`, `shape` (teardrop / marquise / loose
coil / square / triangle / mixed), `width`, `curl`, `tipsIn`, `jitter`, `seed` · Coil: `strip`, `pitch`, `core`,
`ecc` · Board: `fill`, `gap`, `margin`, `fillet`, `fieldGain`.

**Presets.**
- Quilled flowers: seven-petal teardrop flowers on a hex lattice, gaps filled with loose coils
- Quilled medallion: eight-fold rings of alternating teardrops and eyes, with coil-filled corners
- Coil mosaic: mixed pinched coils packed across the board at random angles
- Curled eyes: curled marquise petals pointing outward, with eccentric cores

**Verification.** The Node harness loaded the page's non-DOM scripts in `index.html` order. It ran all three layouts
on 200×200 and 300×140 boards and 25 random param sets from the `rand` ranges on random 120–320 mm boards. Every run
was non-empty, all numbers finite, everything inside the board, with a minimum strip radius of 0.4 mm. The defaults,
medallion, mosaic and Curled eyes went through scene → field → contour → SVG (compound): 295–580 loops each, every
subpath closed (M count = Z count). All were rendered and inspected. The first mosaic render had about 145 tiny solid
beads, so its smallest coil was raised to 1.8 × pitch. The first Curled eyes render had curled tips fusing between
flowers, so flower spacing now grows with curl. Both the page and the script served 200 from `serve.py`, and headless
Chrome loaded the page with no JS errors. Sample: `explorations/quilling.svg` (Quilled flowers preset).

**Inspiration.**
- https://makezine.com/article/craft/quilling-101/ (the basic shapes: tight coil, loose coil, teardrop, marquise)
- https://lc.pandahall.com/articles/2948-basic-paper-quilling-shapes-instructions.html (pinch rules for square, triangle and eccentric coils)
- https://www.sidefx.com/tutorials/quilling-paper-spiral-mosaic (procedural quilled spiral mosaics)
- https://entagma.com/procedural-modeling-quilling/ (procedural quilling: spirals constrained to cells)

---

## 2026-12-23 — `geodome` · Geodesic Dome

**Territory:** Architecture and structural geometry: Buckminster Fuller's geodesic domes and their duals, Goldberg's
hexagon-and-pentagon polyhedra. This is a construction rule on the sphere, then a map projection to a plan. It is not
a flat tiling, a hyperbolic disc, a web, or a lattice.

**Idea.** Take an icosahedron and split each of its 20 faces into a triangular grid of frequency ν. This is the Class I
("alternate") breakdown. Push every grid point out to the unit sphere, cut the sphere at a chosen height, and draw what
is left as seen from above. Only the 12 original corners are 5-way hubs; every other hub is 6-way. The same net gives
three framings. *Geodesic* draws the triangle struts. *Goldberg* draws the dual, hexagonal cells with exactly 12
pentagons (GP(ν,0): the football at ν = 3 and virus capsids). *Trihex* runs struts between edge midpoints, so small
triangles surround hexagons and pentagons: a kagome on the sphere.

**How the code realises it.** `geodesic(f)` builds the subdivided icosahedron once per frequency and caches it:
deduplicated unit vertices, triangles, edges with the triangles on each side, the triangles round each vertex, and the
12 corner ids. `dome()` rotates the sphere so a vertex, a face centre or an edge midpoint faces the viewer (Rodrigues),
then applies spin and tilt. Every strut is a great-circle arc sampled by slerp about every 4°. Arcs are clipped to the
kept cap by bisection, so struts end exactly on the cut circle, where an optional rim ring ties them together. The plan
projection is azimuthal about the view axis and normalised so the cut lands on the dome radius. *Equidistant* and
*Equal-area* keep cells an even size. *Stereographic* swells them toward the rim. *Orthographic* is the true view from
above and is clamped to a hemisphere. Hubs are round bosses. Optional dots go into the holes, either the 12 pentagons
only or every hole, sized from the projected inradius less the strut and the clearance gap. Because board generators
take islands as `post` strokes and clearance as `cuts`, each dot is emitted as both. In geodesic mode the "pentagon"
option puts a larger boss on the 12 five-way hubs instead. *Grid of domes* tiles the board with smaller domes in square
cells, as many rows as fit the board height. Struts, hubs and gaps shrink with the dome, never below 0.6 mm.

**Params.** Layout: `layout` (one dome / grid), `cols`, `margin` · Sphere: `freq` (1–16), `mode` (geodesic / goldberg /
trihex), `top` (vertex / face / edge), `spin`, `tilt`, `cut` (share of the diameter kept), `proj` (equidistant /
equal-area / stereographic / orthographic) · Struts: `width`, `hub`, `rim`, `holeDots` (none / 12 pentagons / every
hole), `gap`, `fillet`.

**Presets.**
- Geodesic dome: 5-frequency triangle struts, vertex up, 62% dome, equidistant plan, rim ring
- Goldberg ball: hex cells round 12 pentagons in true orthographic view, with a dot in each visible pentagon
- Planetarium trihex: 4-frequency kagome, face up, three-quarter sphere in stereographic plan
- Dome sampler: a 3×3 grid of tilted, spun 3-frequency domes

**Verification.** The Node harness loaded the page's non-DOM scripts in `index.html` order. It ran the defaults, 40
random param sets from the `rand` ranges (selects and bools random too) on 200×200 and 300×140 boards, and the
extremes ν = 1 and ν = 16 in all three modes with a full sphere and every-hole dots. Every run was non-empty, all
numbers finite, everything inside the board. The defaults, Goldberg with pentagon dots, stereographic trihex with
every-hole dots, and the Dome sampler grid each went through scene → field → contour → SVG (shapes): 118–1035 loops,
every subpath closed (M count = Z count), absolute M/C/Z only. All four were rendered and inspected. Two fixes came
from that. First, pentagon dots didn't show, because board generators ignore `dots`, so they are now emitted as
`post` + `cuts`. Second, the first grid render clogged solid, because mm widths didn't shrink with the domes, so
grid mode now scales struts with the dome size. Both the page and the script served 200 from `serve.py`, and headless
Chrome loaded the page with no JS errors. Sample: `explorations/geodome.svg` (Geodesic dome preset).

**Inspiration.**
- https://en.wikipedia.org/wiki/Geodesic_polyhedron (Class I/II/III breakdowns, frequency notation ν = b + c)
- https://en.wikipedia.org/wiki/Goldberg_polyhedron (GP(m,n), the 12 pentagons, duality with geodesic polyhedra)
- https://groups.google.com/g/geodesichelp/c/960EgZfW7hw (dome builders on alternate vs triacon breakdowns and lesser-circle struts)
- https://archive.bridgesmathart.org/2015/bridges2015-151.pdf (Goldberg polyhedra in mathematical art)

---

## 2026-12-24 — `wool` · Wool Threads

**Territory:** Architecture and form finding: Frei Otto's wet wool-thread experiments for "optimised path systems"
(Institute for Lightweight Structures, Stuttgart). This is an analogue-computing rule, threads under surface
tension. It is not an agent model like Physarum, a growth rule like Venation or a dome geometry like Geodome.

**Idea.** Otto tied woollen threads between pins on a ring. Each thread was slightly longer than the straight span
between its pins. He then dipped the frame in water. Surface tension pulls neighbouring wet threads together, and
where they touch they zip into one thicker strand and stay joined. The spare length runs out, so the tangle settles
into a branching network of merged bundles round rounded open cells. Those cells are big, smooth-edged holes, which
suits a relief or a cut-out.

**How the code realises it.** `generateBoard` places anchors on a ring (an ellipse), round a rounded-rectangle
frame that follows the board's real width and height, or as an even scatter of nodes (Mitchell best-candidate
sampling, plus field points). In Ring and Frame modes each anchor is threaded to a partner about *Pairing* of the
way round, with a seeded jitter. Scattered nodes each link to their three nearest neighbours. Each thread is a chain
of points about 2 mm apart, with a small seeded bow. Its segments may shorten but never stretch past a rest length
of the straight span × (1 + Slack). Each step is a position-based update:
1. Every free point is drawn toward the points of other threads within the Capture radius, weighted by distance
   and scaled by Cohesion. A spatial hash finds the neighbours.
2. Points closer than about a thread width are zipped together for good. They join a union-find group whose members
   snap to their mean, or stay at a pin when the group holds one.
3. A light bending smoothing runs, then four passes of the inextensibility constraint, then a clamp to the frame.

Afterwards each point's bundle size is the number of distinct threads in its group. The stroke radius is
width/2 × size^Swell, capped at Max width. Positions and radii are smoothed, bunched points are dropped, and pins
and an optional rim are added. Results are memoised.

**Params.** Frame: Anchors (ring / frame edge / scattered), Anchor count, Pairing, Margin, Rim width, Pin size ·
Threads: Slack, Seed · Wetting: Capture radius, Cohesion, Steps · Body: Thread width, Bundle swell, Max width,
Fillet.

**Presets.** *Wet wool ring* (defaults), *Frame bundles* (frame edge, 48 anchors, near-opposite pairing),
*Thread web* (44 scattered nodes, no rim).

**Inspiration.**
- https://bsl.hku.hk/frei-ottos-edge-bundling/
- https://discourse.mcneel.com/t/python-algorithm-frei-otto-wool-thread-experiments/66223
- https://www.grasshopper3d.com/group/kangaroo/forum/topics/wooly-paths
- https://www.scribd.com/document/349734892/pvb-IASS07-pdf (thread models and pseudo-minimal paths, IASS 2007)

---

## 2026-12-25 — `caustics` · Caustics

**Territory:** Optics / catastrophe theory: the caustic network of light on the floor of a sunlit pool, built from
the ray map's fold singularities. This is a physics rule. It is not a flow field, a contour map or a Voronoi net.

**Idea.** A wavy water surface works as a field of weak lenses. A sunbeam hitting the surface at x is bent by the
local slope and lands on the floor at X(x) = x + D·∇h(x). Where neighbouring rays cross, the map folds over and
light piles up into a bright line. That is a fold caustic, and it lies where the ray map's Jacobian is singular,
det(I + D·Hess h) = 0. The zero set on the surface (the *critical curves*) is a set of smooth closed loops. Pushed
through the ray map, each loop becomes a caustic line on the floor. The lines fold over themselves and end in sharp
cusps where the light fades, and the overlapping images form the familiar pool-floor web. A single swell from one
direction gives braided, near-parallel lines with diamond crossings. An isotropic sea gives the cellular net.

**How the code realises it.** `generateBoard` sums N seeded sine waves (wavelength ± spread, directions fanned
around a heading, random phases) into a displacement field d = D·∇h. The amplitudes are scaled so `focus` is the
rms size of D·Hess h: near 1 folds just appear, and above 2 the web is dense. Field points multiply d locally,
acting as extra lenses. det J (central differences) is sampled on a grid over the board plus the maximum
displacement. Marching squares (saddles resolved by the cell centre) chain its zero set into polylines, open at the
grid border and closed elsewhere. In *Caustic* mode each curve is mapped through X(x). Each point's half-width is
tapered by the local stretch |dX|/|dx| of the map, so lines thin to MIN_R (0.6 mm wide) at every cusp. Optional
blobs mark the cusps (local stretch minima). *Critical* mode draws the surface loops themselves: smooth, wobbly,
lens-shaped cells. *Both* draws the two together. Strokes are cut where they leave the board, pieces shorter than
`minLen` are dropped, and the margin clip trims the edge flat. An optional frame ties the network into one piece for
cut-outs. Output is strokes and blobs only, so the shared field / contour / Bézier pipeline gives closed outlines.

**Params.** Water: `waves`, `wavelength`, `spread`, `direction`, `fan`, `seed` · Light: `focus`, `draw`
(caustic / critical / both) · Lines: `width`, `taper` (cusp taper), `minLen`, `cuspDots`, `dotR`, `fillet` ·
Board: `margin`, `frame`, `fieldFocus` (points → focus).

**Presets.** Pool caustics (7 isotropic waves, focus 2, the classic web) · Swell braid (4 waves fanned ±25° round
one heading: braided lines with diamond crossings and cusp dots) · Lens cells (critical loops on the surface,
framed).

**Inspiration.**
- https://people.math.harvard.edu/~knill/caustic/ (caustics from a wavy surface, swimming-pool case)
- https://www.atoptics.co.uk/blog/opod-trout-optical-catastrophes/ (paired fold caustics joined at cusps per wave crest)
- https://arxiv.org/pdf/2112.07399 (ray-based caustics: the caustic is where the ray-map Jacobian vanishes)
- https://medium.com/@martinRenou/real-time-rendering-of-water-caustics-59cda1d74aa (real-time pool caustics from converging rays)
- https://blenderartists.org/t/stylized-procedural-caustics/1353712 (the stylised look: the usual warped-Voronoi shortcut this generator replaces with the real fold rule)

## 2026-12-26 — `triskele` · Triskele

**Idea.** Celtic spiral carpets in the La Tène / Book of Kells manner, where every spiral is tied to its neighbours
so the whole field reads as one coiled strand. The rule is the old hand construction: take a spiral, copy it rotated
180° about the point where the two "stems" meet, and you get an S-curve joining two same-handed spirals. Mirror it
across that point instead and you get a C-curve joining spirals of opposite hand. Put a spiral with k interleaved arms
on every node of a lattice where each node has k neighbours, and send one arm to each neighbour: a honeycomb gives
triskeles (3 arms) and a square grid gives tetraskeles (4 arms).

**How the code does it.** Each arm is drawn once in the frame of its edge (u toward the edge midpoint, v sideways
times the node's hand). It is an Archimedean spiral from the hub out to radius R, then a connector to the midpoint.
The connector is a cubic in *polar* coordinates, so every control radius is ≥ R and it never dips back into the
node's own turns. It starts on the spiral's slope dr/dφ and reaches the midpoint at angle τ to the edge. Because the
arm is defined in edge coordinates, the neighbour's arm toward the same midpoint is automatically the point-reflected
copy (S-joins: same hand, smooth at any τ, so τ defaults to a natural ~55° diagonal) or the mirrored copy (C-joins:
the two sublattices of the bipartite lattice take opposite hands, and τ is forced to 0, the only angle at which a
mirror-symmetric curve crosses its mirror smoothly). Each edge is emitted as ONE stroke (node A's arm plus node B's
arm reversed): two strokes meeting end to end would be smooth-unioned into a bead at the midpoint. Arms interleave at
a fixed radial pitch, so the strand width is capped to leave 0.6 mm plus room for the fillet between turns. Arms
thin toward the hub (taper) and can swell toward the joins with a smoothstep profile (trumpet spirals). The hub is a
solid boss, an open whirl of free arm ends, or an eye (a free island, emitted as a hard-unioned post stroke so the
fillet cannot bridge its gap). The lattice can be rotated and fills any board aspect. The margin clip trims the edge
flat, an optional frame ties everything into one piece, and field points thicken or thin the strands.

**Params.** Lattice: `lattice` (honeycomb / square), `size`, `angle`, `join` (S / C), `flip` · Spiral: `turns`,
`reach`, `lead` (exit angle), `twist` (join angle offset), `hub` (boss / open / eye) · Strand: `width`, `taper`,
`flare`, `fillet` · Board: `margin`, `frame`, `fieldGain`.

**Presets.** Triskele carpet (honeycomb, S-joins, solid hubs) · Square whirls (square lattice at 45°, C-joins,
open whirls) · Trumpet spirals (large honeycomb, eye hubs, strong taper and flare, framed).

**Inspiration.**
- https://www.d.umn.edu/~ddunham/dunham.pdf (Dunham: an S-curve from a spiral and its copy rotated 180° with the stems matched; triskelion patterns on tiling symmetries)
- https://museum.wales/media/50435/How-to-draw-some-simple-celtic-designs-English.pdf (hand method: an S through a dotted circle, continued into spirals)
- https://design.tutsplus.com/tutorials/geometric-design-a-celtic-grid--cms-24560 (grid-based Celtic coils and running scrolls)
- https://en.wikipedia.org/wiki/Triskele (the triple spiral motif, Newgrange to La Tène)

## 2026-12-27 — `craters` · Craters

**Idea.** A cratered surface built the way planetary scientists simulate one: craters land one at a time at random
places, with radii from a power-law size–frequency distribution, and *superposition* does the rest. A new crater
wipes out whatever older relief lies inside it, so the youngest craters read as complete rings and old ones survive
only as broken arcs. With a cumulative slope near −2 and enough impacts the board reaches the saturated
"equilibrium" look of the lunar highlands. Steeper slopes give a younger plain dotted with small, fresh craters.

**How the code does it.** Radii come from a truncated Pareto draw, r = rMin·(1 − u(1 − (rMin/rMax)^s))^(−1/s), and
centres fall uniformly over the board plus a pad, so craters run off the edge naturally. Each rim is a ring whose
radius carries a few seeded low harmonics (lumpiness), with a band width that grows gently with size. Old rims can
be worn thinner by up to `age`. Craters above `complexR` become complex: a central peak, an inner terrace ring
(0.68 r), or both, each added only if it keeps 0.6 mm clear of the rim. A crater too small to keep a 0.6 mm hole
becomes a solid pit. Every point of every older feature is then tested against all younger craters (with a
bounding-box reject), and each closed ring is split into runs of surviving points; arcs shorter than ~6 half-widths
are dropped. There are three overprint rules. **Join** cuts at the new rim's centreline so the cut ends merge into
it, and also drops older rim that runs nearly parallel within one gap of the newer rim (|tangent·radial| < 0.6), so
tangent rims never leave a sliver. **Gap** stops everything 0.6 mm clear of the newer rim, so the pieces are
separate islands. **None** simply overlaps the rings. Output is strokes and blobs only, so the shared field /
contour / Bézier pipeline gives closed outlines. The usual margin clip, optional frame and field points (which make
craters bigger or smaller) apply.

**Params.** Impacts: `count`, `rMax`, `rMin`, `slope`, `seed` · Rims: `rimW`, `rough`, `age`, `erase`
(join / gap / none) · Complex craters: `complex` (none / peak / terrace / both), `complexR` · Board: `margin`,
`frame`, `fillet`, `fieldGain`.

**Presets.** Lunar highlands (defaults: 240 impacts, slope 1.7, join, peaks and terraces: saturated and fully
connected) · Fresh mare (90 impacts, slope 2.1, unworn, big terraced craters, framed) · Pitted islands (320 small
lumpy impacts, worn, gap overprint: separate islands, peaks only).

**Inspiration.**
- https://thesis.library.caltech.edu/8408/31/Rosenburg_Margaret_2014_Ch5.pdf (cratered-terrain model: craters emplaced on a plane from a cumulative SFD, with surviving rim fraction tracked under overlap)
- https://arxiv.org/abs/1701.00471 (analytical model of crater count equilibrium: erasure by overlap and ejecta)
- https://arxiv.org/pdf/2007.10506 (Monte Carlo crater populations with a simple overlap-erasure rule)
- https://www.gamedev.net/blogs/entry/2277568-planet-generation-impact-craters (procedural craters rasterised oldest to youngest so new ones overwrite old)

---

## 2026-12-28 — `doyle` · Doyle Spiral

**Territory:** Circle packing and discrete conformal geometry: the Doyle spiral (Coxeter 1968; Peter Doyle, late
1980s). This is an exact tangency rule, unlike greedy random packing (`packing`) or Vogel's seed placement
(`phyllotaxis`).

**Idea.** Every circle in a Doyle spiral touches exactly six others, and sizes grow geometrically outward along
interlocking logarithmic spirals. It is the discrete analogue of the complex exponential. Take two complex
multipliers a and b. The circle centred at 1 with radius r is copied to every a^m·b^n and scaled with its centre, so
its six neighbours sit at a, b, b/a and their inverses. Three tangencies fix the shape:
|a − 1| = r(1 + |a|), |b − 1| = r(1 + |b|) and |a − b| = r(|a| + |b|). Requiring a^p = b^q (p steps of a and q of b
wind once round the centre) leaves two unknowns. The integers p and q are therefore the whole genome: they count the
arms of the two spiral families and set the growth rate. Because Möbius maps send circles to circles and keep
tangency, pushing the packing through z = (P − Q·w)/(1 − w) gives an exact *double* spiral that streams out of a
source eye and into a sink eye.

**How the code realises it.** `solve(p, q)` runs a multistart 2D Newton on (|a|, arg a), with the residuals of the
three tangencies after eliminating r. It keeps the solution with the largest r that passes a numeric overlap check
over an 11-ring patch, and caches it. If a pair has no packing (e.g. 2, 3) it tries q ± 1, q ± 2 and so on. Circles
are enumerated as m ∈ [0, p) and n ∈ ℤ, since a^p = b^q identifies (m + p, n − q) with (m, n). The n range comes from
logs of the smallest allowed radius and the farthest board corner. In the double layout the n range is wide, circles
containing the pole are skipped, and each image circle comes from mapping three points and taking their circumcircle.
Zoom multiplies by |a|^zoom, which slides circles along the spirals (the packing is self-similar). Each circle is
shrunk by a gap of `gap × R` (never under 0.3 mm a side, so ≥ 0.6 mm between circles; field points widen it). It is
then drawn as a blob, as a closed ring stroke, or as a ring with an eye blob. Rings too small for a 0.6 mm hole fall
back to discs. Optional links join tangent neighbours along the p-family (m + 1), the q-family (n + 1), both, or all
six (also b/a), as short strokes between band centrelines, which turns the packing into one connected lace. An
optional hub disc fills the void at each eye, clear of the innermost circles. The margin rectangle clips the edge.

**Params.** Spiral: `p`, `q`, `layout` (single / double Möbius), `rotate`, `zoom`, `cx`, `cy` (single), `sep`,
`axis` (double) · Circles: `style` (discs / rings / eyes), `gap` (× radius), `ringW`, `links` (none / p / q / both /
all six), `linkW`, `minSize`, `hub` · Board: `margin`, `frame`, `fillet`, `fieldGain` (points → gap).

**Presets.** Doyle spiral (8, 21 discs) · Doyle double lace (7, 18 Möbius double spiral, rings linked to all six
neighbours) · Doyle chain eyes (5, 13 off-centre, eyed rings chained along the p-family, framed).

**Inspiration.**
- https://en.wikipedia.org/wiki/Doyle_spiral (definition, a^p = b^q construction, six-neighbour tangency)
- https://mathworld.wolfram.com/DoyleSpiral.html (Doyle spirals as hexagonal circle packings)
- https://demonstrations.wolfram.com/DoyleSpiralsAndMoebiusTransformations/ (Möbius maps give the double spiral)
- https://archive.bridgesmathart.org/2008/bridges2008-131.html (Sutcliffe, Doyle spiral circle packings animated, decorative uses)
- https://www.imaginary.org/node/375 (Doyle spiral variations gallery)

## 2026-12-29 — `paisley` · Paisley

**Territory:** Textile ornament: the boteh (buta) of Kashmir shawls, Persian textiles and the 19th-century Paisley
mills. Previous runs covered lattices, tilings, packings, simulations and line fields. This one is a single parametric
ornament form, multiplied in the way a repeat print uses it.

**Idea.** A boteh is a tapered stroke along a curling spine. The spine leaves the round head and its heading turns by
curl·π·t², so it runs nearly straight at first and then rolls into the hooked tip (a clothoid-like curl). The
half-width falls from the head radius to zero as (1 − t)^1.15. It is capped at 0.85 × the spine's radius of curvature,
so the inner side of the curl never folds over itself. Every outline is the same spine pushed sideways by w(t) − d,
with a round cap at the head (and at the tip while it still has width). So the echo lines of a printed paisley are
exact parallels of the body: d > 0 nests inward and d < 0 haloes outward.

**How the code realises it.** `makeBoteh(R, len, curl)` samples the spine (56 steps) and the width, and returns
`outline(d)`, a closed polygon of the body offset by −d. `buildMotif` draws one of two styles:
- *Nested outlines:* bands at d = band/2, then every (2·band + gap)·1.1 inward, with a solid eye blob in what is left
  of the head.
- *Solid with haloes:* the tapered body as one stroke, an eye dot carved out of the head through the board
  generator's `cuts`/`post` channels, and halo bands outward.

Each echo is resampled. Where it comes closer than the clearance to the line inside it (as happens in the tight inner
side of the curl), `clearRuns` cuts it into open runs. So no gap ever drops under the gap setting (minimum 0.6 mm), and
bands stay at least 0.6 mm wide. An optional bead border rings the outermost line one gap out, with beads spaced along
its length and checked against the line and against each other.

`unitAt` tilts the motif so the head-to-body axis points up, then applies the lean. For *nested pairs* it adds a copy
turned 180° about the head centre. It tries 24 slide directions on a coarse sample, keeps the one with the smallest
bounding circle (the most interlocked 6-and-9 pair), settles the distance on a finer sample, and turns the pair so it
lies across the cell. The size is fitted to the cell: the unit's size is close to affine in the head radius because
bands stay in mm, so two trial sizes solve for it and a shrink loop then guarantees the fit. Cells run in a grid or a
half-drop (alternate columns dropped half a cell). Motifs face one way, mirror alternately, turn alternately, or take
a seeded flip per cell (a hash, so it does not depend on loop order). The margin rectangle clips the edge.

**Params.** Layout: `cols`, `aspect`, `arrange` (grid / half-drop / nested pairs), `orient` (same / mirror / turn /
seeded), `seed` · Boteh: `length` (× head), `curl`, `lean` · Lines: `style` (nested outlines / solid with haloes),
`echoes`, `band`, `gap`, `eye`, `beads` · Board: `margin`.

**Presets.** Paisley echoes (defaults: half-drop of mirrored botehs with two inner echoes and an eye) · Paisley pairs
(solid 6-and-9 pairs with one halo and carved eyes) · Paisley shawl (5-across grid, seeded flips, four echoes, a deep
curl).

**Verification.** The Node harness loaded the page's non-DOM scripts in `index.html` order. It ran the defaults and 30
random parameter sets from the `rand` ranges (every third on a 300 × 140 board). All returned non-empty output with
finite numbers and in-board extents. Narrowest stroke radius was 0.3 mm, only at the solid body's tip. The full
pipeline turned the defaults into 76 closed loops with no open paths and no NaN (`explorations/paisley.svg`); the
pairs, shawl and beaded variants were also checked as rasterised SVGs. `serve.py` returned 200 for `index.html` and
`js/paisley.js`, and headless Chrome loaded the page with no JS errors.

**Inspiration.**
- https://en.wikipedia.org/wiki/Paisley_(design) (the boteh form, its names and its spread to the Paisley mills)
- https://risdmuseum.org/node/1626096 (RISD: the boteh's development into a teardrop with a sharply bent tip)
- https://moea.github.io/paisley (generative SVG paisley experiments: why arc-built teardrops taper badly)
- https://artlandia.com/wonderland/glossary/Boteh.html (boteh definition, Kashmir shawl origin)
- https://www.media.mit.edu/projects/non-overlapping-floral-patterns/overview/ (procedural ornament placement without overlap)

## 2026-12-30 — `lace` · Bobbin Lace

**Territory:** Bobbin lace (torchon grounds and fillings on a pricking), a textile tradition not used before.

**Idea.** Torchon lace is worked on a pricking: a 45° grid of pins. Pairs of threads travel diagonally from pin to
pin. At each pin two pairs meet, are worked (half stitch, pin, half stitch) and part again, so plain torchon ground
reads as a diagonal mesh with a small knot at every pin. Fillings are made by working blocks of the pricking
differently. A **spider** draws the pairs from its two upper sides together into a dense woven body and fans them
out on the far sides, each leg leaving in the same order it came in. A **cloth** block weaves the pairs so tightly
that it reads as a solid diamond. The generator takes this rule, a pricking split into S × S pin blocks each worked
as ground, spider or cloth, and draws it as a single relief.

**How the code realises it.** `generateBoard` returns a signed distance field (like Hitomezashi). The board point is
turned by the grid angle and divided by the pin spacing to give lattice coordinates. Threads sit at half-integers,
so block edges fall between pins and every pair runs continuously from block to block. Ground blocks are the
distance to the nearest line of each family, smooth-min joined, with a knot disc at each pin. A spider leg is the
curve u = c + (u₀ − c)·g(v) with g = 1 − (1 − squeeze)·sin²(πv/S). It leaves each block edge straight (g′ = 0, so it
is G1 with the ground next door) and pinches to `squeeze` at the body, measured with the first-order distance
|u − f(v)| / √(1 + f′²). A body disc fills the crossing. Cloth blocks are a rounded square over the outer threads'
centres, with an optional round eye cut through both the cloth and the threads. Each point checks its own block
plus any neighbour within reach of an edge. Blocks are typed by a layout function on the block index, centred so the
board centre is a block centre: cloth trails (diagonal every third block, with spiders and ground alternating
between), a spider/ground chequer, medallion rings (spider, ground, cloth by Chebyshev ring), a seeded hash mix, or
plain ground. An optional footside band runs round the edge, field points widen the threads, and the margin
rectangle clips the board (so rectangular boards work).

**Params.** Pricking: `pitch` (pin spacing, mm), `block` (pins per block), `angle` · Layout: `layout` (trails /
checker / medallion / random / ground), `spiders`, `cloth` (random only), `seed` · Threads: `width`, `knot`, `round`
· Spiders & cloth: `squeeze`, `body`, `eye` · Board: `margin`, `footside`, `edgeRound`, `fillet`, `fieldGain`.

**Presets.** Torchon trails (defaults: cloth diamonds in diagonal trails with spiders and knotted ground) · Lace
medallion (5-pin blocks in concentric rings round a central spider, cloth diamonds with eyes) · Spider ground
(3-pin chequer of spiders and knot-free ground).

**Verification.** The Node harness loaded the page's non-DOM scripts in `index.html` order. It sampled the field on
a 120 × 120 grid for the defaults and 25 random parameter sets from the `rand` ranges, every layout included and
every third on a 300 × 140 board. All values were finite, with material fill between 29 % and 52 %. The full
pipeline turned the defaults into 305 closed loops (only absolute M/C/Z commands, no NaN) saved as
`explorations/lace.svg`. The medallion, chequer and random variants were also run and rasterised to check by eye.
That check caught a stray cross left standing inside the cloth eye, which is now cut through the threads too. The
narrowest thread is 0.6 mm (default pair width 1.6 mm, ground holes about 5 mm). `serve.py` returned 200 for
`index.html` and `js/lace.js`, and headless Chrome loaded the page with no JS errors. That run also caught a
duplicate preset-helper name in `app.js`, now renamed `BLC`.

**Inspiration.**
- https://en.wikipedia.org/wiki/Torchon_lace (torchon lace and its 45° ground)
- https://en.wikipedia.org/wiki/Bobbin_lace_ground (grid angles and ground stitches)
- https://theedkins.co.uk/jo/lace/grspider.htm (spider ground: spiders side by side, legs as twisted pairs)
- https://theedkins.co.uk/jo/lace/grspiderline.htm (spiders framed by torchon ground lines)
- https://d-bl.github.io/gw-lace-to-gf (GroundForge diagrams: lace grounds as rule-generated pair diagrams)

## 2026-12-31 — `kawung` · Kawung

**Idea.** Kawung is one of the oldest Javanese batik motifs: four ovals set round a point like a kolang-kaling (aren
palm) fruit cut into quarters, repeated as a lattice. The rule underneath is a square grid where every cell holds one
oval laid along a cell diagonal. The diagonals alternate like a chequerboard, so the tips of four ovals meet at every
other grid point (the flower centres), while the other grid points are ringed by the broad sides of four ovals (the
four-pointed star gaps between flowers). Batik makers fill the ovals with seeds, dots (*picis*) or bands, and put a dot
at each flower centre and a small diamond in each star gap. This was new territory for the task: Indonesian batik.

**How the code realises it.** `generateBoard` puts a flower centre at the board centre and walks the cells of an
`s = width / cols` grid. Each cell gets a petal along its ↘ or ↙ diagonal by the parity of i + j. The petal profile
is y = b·(1 − x²/a²)^q, where q = ½ is an ellipse and q = 1 pinches the tips into a lens. The half-length a is the
half-diagonal less the tip gap. Every cell line is a mirror line of the pattern, so the single spacing rule is that
each petal stays inside its own cell, inset by half the clearance (plus a fillet allowance). The half-width b starts
at `fat × a` and is bisected down until the petal's sampled reach in x and y fits that inset square. That spaces every
petal from every neighbour, tip to tip and side to side, whatever the fatness, point or tip gap. Solid petals are a
tapered stroke along the axis (Chebyshev-spaced samples so the tips stay round). Outline petals are a closed band
traced on the same profile, which falls back to solid when the opening would be too narrow. Seeds are a smaller lens
bisected against the outline. Dot rows take the longest symmetric row that clears the outline, with each dot shrunk
to its own room toward the tips. Flower-centre dots or rings and star-gap dots or four-point stars (two tapered
crossing arms that end in a 1 mm round) are sized by measuring their disc clearance to the four petals around them.
Two styles can be mixed by petal direction, alternate rows or a seeded hash share. Fatness can sweep down the board
and follow field points. The margin rectangle clips the board, with an optional frame bar, so rectangular boards work.

**Params.** Lattice: `cols`, `margin`, `frame` · Petals: `fat`, `point`, `tip`, `sweep` · Style: `style`, `alt`
(solid / outline / outline + seed / outline + dots), `arrange` (never / ↙ petals / rows / seeded share), `share`,
`seed` · Bands & fill: `width`, `gap`, `inner`, `centre` (none / dot / ring), `star` (none / dot / four-point star),
`fillet` · Field points: `fieldFat`.

**Presets.** Kawung seeds (defaults: outlined ovals with seed lenses, centre dots and star gaps) · Kawung picis (7
cells, outlined ovals with dot rows, fatness sweeping down the board so the rows grow from 2 to 3 dots) · Kawung lens
mix (6 cells, pointed lenses, outline on ↘ petals and solid on ↙ petals, dots in the star gaps).

**Verification.** The Node harness loaded the page's non-DOM scripts in `index.html` order and ran `generateBoard`
with the defaults and 25 random parameter sets from the `rand` ranges (every third on a 300 × 140 board). Every run
returned output with only finite numbers, extents within one cell of the board and no radius below 0.3 mm (0.6 mm
features). The full pipeline turned the defaults into 215 closed loops (only absolute M/C/Z commands, no NaN), saved
as `explorations/kawung.svg`. The other two presets gave 219 and 61 closed loops and were rendered to check by eye.
That check caught two things, both fixed: dot rows that dropped out when an even-numbered row didn't fit, and star
arms that ended in 0.6 mm hairline spikes. `serve.py` returned 200 for `index.html` and `js/kawung.js`, and headless
Chrome loaded the page with no JS errors.

**Inspiration.**
- https://en.wikipedia.org/wiki/Indonesian_batik_patterns (kawung among the classic geometric batik motifs)
- https://wikiwand.com/EN/Batik_kawung (four ovals round a central point, from the kolang-kaling fruit)
- https://thebatiklibrary.com/blogs/batik-story-motif-directory/batik-kawung (layout, rhombus fillers and dot details)
- https://www.atlantis-press.com/article/125999132.pdf (kawung as four angled ellipses supporting each other)
- https://doaj.org/article/d4380b24544341a39e15839e792b6910 (JTAM 2022: rebuilding a kawung motif algorithmically)

## 2027-01-01 — `lamella` · Lamella Roof

**Idea.** Friedrich Zollinger's reciprocal timber roof (patented 1921) seen in plan. Short identical boards, each two
nodes long, lie along two families of diagonals. Each board rests with its middle on a node, and its two ends butt
into the middle of a crossing board at the next nodes. So at every node one board runs straight through and two
boards of the other family stop against it, making a rhombic net that spans with nothing longer than one board. This
is engineering and architecture territory, where recent runs leaned on textiles (lace, kawung, paisley). It is
distinct from weave, kagome and brick bond: nothing passes over or under, and every board is its own island, held
apart from the next by a measured butt gap.

**How the code does it.** A node lattice (i, j) carries family A boards from i to i + 2 on row j (starting where
i ≡ j mod 2) and family B boards from j to j + 2 on column i (starting where j ≡ i + 1). Those parities make every
node the midpoint of exactly one board and the meeting point of two boards of the other family. Zollinger's
staggered joint comes from sliding each board's ends ±stagger across the board: this turns the board about its own
midpoint, so it still passes through its centre node, and the two ends meeting at a node sit one either side, offset
by twice the stagger. Each end is found by intersecting the board's line with the (equally turned) through board,
then backing off by the two half-widths plus the clearance, divided by the sine of the crossing angle, so the butt
gap is exact. **Flat vault** lays the lattice straight, at any angle and rotation. **Lamella dome** lays the same
lattice in log-polar coordinates (ln r, φ): the two families become opposed log spirals, and the map is conformal,
so the butt construction carries over with lengths scaled by the local radius. Boards can thin toward the hub, as a
dome's lamellae get lighter toward the crown. The board count is capped so the hub ring stays within 45 % of the
radius. Boards are trimmed where they meet the wall plate or ring beams, as real lamellae butt into a wall plate.
Options: a fish-belly swell toward the middle of each board, a bolt hole carved at each board's centre node (only
where ≥ 0.6 mm of wall remains), seeded skylights (boards left out), and field points that change board width.
Rectangular boards work: the vault fills the margin box, and the dome sits in the largest circle that fits.

**Params.** Lattice: layout (vault / dome), node spacing (vault), boards round the dome, thin toward hub (dome),
board angle to axis, rotation · Boards: width, middle swell, butt clearance, joint stagger · Frame & detail: margin,
wall plate / ring beam, bolt holes, skylights, seed, fillet · Field points: points → board width.

**Presets.** Lamella vault (classic net in a wall plate) · Lamella dome (log-spiral dome with ring beam and hub) ·
Lamella fish-belly (swollen, strongly staggered boards with bolt holes, rotated 12°).

**Checks.** A headless harness ran defaults, dome, two rectangular boards and 26 random parameter sets: every run
gave output with finite values, stayed inside the board, and had a minimum half-width of 0.3 mm. The measured
board-to-board clearance tracked the set gap (lowest 0.86 mm). The full field → contour → SVG pipeline produced
159 closed loops (vault) and 312 (dome).

**Inspiration.**
- https://en.wikipedia.org/wiki/Lamella_(structure)
- https://www.designingbuildings.co.uk/wiki/Zollinger_roof
- https://discourse.mcneel.com/t/zollinger-roof-structure/113305
- https://app.iass2024.org/files/IASS_2024_Paper_541.pdf

---

## 2027-01-02 — `collatz` · Collatz

**Territory:** Number theory: the Collatz (3n+1) conjecture and Edmund Harriss's "Collatz seaweed" way of drawing
it. This is an arithmetic rule turned into a drawing rule. It is not a tiling, knot, curve, maze, growth simulation
or physics rule.

**Idea.** Every positive integer seems to fall back to 1 under the Collatz map: halve it if even, else 3n+1. All
of those paths merge into one tree rooted at 1. Harriss and Alex Bellos draw that tree with a turtle that walks
each number's path out from the root and turns by parity: clockwise on even numbers, anticlockwise on odd ones.
About two thirds of the steps are halvings, so the two turns pull against each other and the branches curl like
kelp. Shared tails become thick trunks, and the long orbits (27, 31, 41… all climb to 9232) loop out as big
fronds. For a relief, the useful part is that the whole drawing is one connected tree, with its width set by how
many numbers pass through each branch.

**How the code realises it.** `generateBoard` takes a run of numbers from `From`, or a seeded random sample from
From to From + 25 × count. It walks each orbit until it reaches a value already in the tree. Because the new
nodes are added in reverse, a parent always comes before its children. The map is either the standard one or the
(3n+1)/2 shortcut. Nodes are capped at 15 000. The turtle sets each node's heading from its parent's heading plus
−Even turn or +Odd turn, then takes a step of length (1 + depth)^−Shrink. Traffic through each node (chosen
numbers at or beyond it) is summed from the leaves to the root. Radius runs from Tip width to Max width on a
log(traffic) scale. The tree is rotated so the vector from the root to its centroid points along Rotate
(0 = up). It is then fitted to the board minus margin and max radius, so rectangular boards work. Mirror adds a
reflection across that axis through the root. Radial places k rotated copies around the board centre, fitted by
radius, with a bulb over the shared root. Chains follow the busiest child, so trunks stay one stroke. Side
branches start at their junction node. Three [¼ ½ ¼] smoothing passes with the ends pinned remove the zigzag that
the alternating turns leave. The output is strokes only, and the shared field fillets the forks. Results are
memoised.

**Params.** Numbers: `count`, `from`, `pick` (run / random), `seed`, `shortcut` · Turtle: `evenTurn`, `oddTurn`,
`shrink` · Layout: `layout` (single / mirror / radial), `copies`, `rotate`, `margin` · Branches: `tipW`, `maxW`,
`fillet`.

**Presets.** Collatz seaweed (1–360, 16°/30°) · Collatz moth (mirrored pair, 250 numbers) · Collatz rosette (five
radial copies).

**Inspiration.**
- https://edmund.mathematicians.org.uk/projects/collatz-seaweed/ (Harriss & Bellos, Collatz seaweed)
- https://gist.github.com/barrysmyth/4e5ca8318a367a5aa3a4e48e2f9206f9 (parity-turn turtle, orbits reversed so 1 is the root)
- https://aryamanreddi99.github.io/project/collatz-animation (angle choices and their effect on the structure)
- https://belliavesha.github.io/collatztree/help.html (per-rule angle offsets in a Collatz tree viewer)
