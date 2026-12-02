// Minimal Surface: plane sections of triply periodic minimal surfaces (TPMS), the gyroid infill of a slicer and
// the graded lattices of additive manufacturing, drawn as a relief. A TPMS splits space into two interwoven
// labyrinths with a single smooth, saddle-shaped wall that repeats in x, y and z. Most have a short trigonometric
// "nodal" approximation f(x, y, z) = 0 with period 2π, e.g. the gyroid  sin x·cos y + sin y·cos z + sin z·cos x.
// Cutting that surface with a plane gives a 2D pattern of closed and wavy curves. Sliding the plane through one
// period morphs the pattern: the gyroid goes from diagonal waves to rounded checker cells and back. Tilting the
// plane, or letting the slice depth drift across the board ("Morph"), gives the graded patterns of variable-density
// infill. Each board point (x, y) maps to a point in 3D, P = Rz(rotate)·Rx(tilt)·(x, y, depth(x)), where the depth
// moves "Morph" periods across the width. f is evaluated there, and like Chladni, f/|∇f| (a 2D finite-difference
// gradient of the composed function) acts as an approximate signed distance in mm. It is capped to keep the field
// close to 1-Lipschitz. The section can then be drawn as walls (the sheet itself), double walls (the skin of a
// thickened sheet), cells (the pockets between walls) or channels (one labyrinth only, set by the iso level).
// "Swell" grades wall width and gap from the bottom of the board to the top, the way graded lattices vary density.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_W = 0.6; // narrowest wall / gap (mm)
  const H = 0.04; // finite-difference step for the gradient (mm)

  function smax(a, b, k) { if (k <= 0) return Math.max(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }

  // Nodal approximations on a 2π cube, with a rough amplitude used to scale the iso level.
  const { sin, cos } = Math;
  const SURF = {
    gyroid: { amp: 1.5, f: (x, y, z) => sin(x) * cos(y) + sin(y) * cos(z) + sin(z) * cos(x) },
    schwarzP: { amp: 3, f: (x, y, z) => cos(x) + cos(y) + cos(z) },
    diamond: { amp: 1.4, f: (x, y, z) => sin(x) * sin(y) * sin(z) + sin(x) * cos(y) * cos(z) + cos(x) * sin(y) * cos(z) + cos(x) * cos(y) * sin(z) },
    neovius: { amp: 8, f: (x, y, z) => 3 * (cos(x) + cos(y) + cos(z)) + 4 * cos(x) * cos(y) * cos(z) },
    iwp: { amp: 4, f: (x, y, z) => 2 * (cos(x) * cos(y) + cos(y) * cos(z) + cos(z) * cos(x)) - (cos(2 * x) + cos(2 * y) + cos(2 * z)) },
    fks: { amp: 1.5, f: (x, y, z) => cos(2 * x) * sin(y) * cos(z) + cos(x) * cos(2 * y) * sin(z) + sin(x) * cos(y) * cos(2 * z) },
    lidinoid: { amp: 1, s: 0.6, f: (x, y, z) => 0.5 * (sin(2 * x) * cos(y) * sin(z) + sin(2 * y) * cos(z) * sin(x) + sin(2 * z) * cos(x) * sin(y)) - 0.5 * (cos(2 * x) * cos(2 * y) + cos(2 * y) * cos(2 * z) + cos(2 * z) * cos(2 * x)) + 0.15 },
  };

  SP.generators.tpms = {
    id: 'tpms',
    name: 'Minimal Surface',
    board: true,
    schema: [
      { group: 'Surface' },
      { key: 'surface', label: 'Surface', type: 'select', def: 'gyroid', options: [['gyroid', 'Gyroid (Schoen G)'], ['schwarzP', 'Schwarz P'], ['diamond', 'Schwarz D (diamond)'], ['neovius', 'Neovius'], ['iwp', 'Schoen I-WP'], ['fks', 'Fischer–Koch S'], ['lidinoid', 'Lidinoid']] },
      { key: 'cell', label: 'Cell size (mm)', min: 8, max: 120, step: 0.5, def: 40, rand: [22, 60] },
      { key: 'slice', label: 'Slice depth (periods)', min: 0, max: 1, step: 0.005, def: 0.125, rand: [0, 1] },
      { key: 'level', label: 'Iso level', min: -0.7, max: 0.7, step: 0.01, def: 0, rand: [-0.25, 0.25] },
      { group: 'Slice plane' },
      { key: 'tilt', label: 'Tilt °', min: -60, max: 60, step: 0.5, def: 20, rand: [-35, 35] },
      { key: 'rotate', label: 'Rotate lattice °', min: 0, max: 90, step: 0.5, def: 45, rand: [0, 90] },
      { key: 'morph', label: 'Morph (periods across)', min: -3, max: 3, step: 0.01, def: 0.35, rand: [-1.2, 1.2] },
      { group: 'Draw' },
      { key: 'draw', label: 'Draw', type: 'select', def: 'walls', options: [['walls', 'Walls (the sheet)'], ['double', 'Double walls (thick sheet skin)'], ['cells', 'Cells between walls'], ['channels', 'Channels (one labyrinth)']] },
      { key: 'width', label: 'Wall width (mm)', min: 0.6, max: 10, step: 0.05, def: 2.6, rand: [1.4, 4] },
      { key: 'gap', label: 'Gap (mm)', min: 0.6, max: 12, step: 0.05, def: 2.4, rand: [1.5, 4.5] },
      { key: 'swell', label: 'Swell (grade ↕)', min: -0.8, max: 0.8, step: 0.01, def: 0, rand: [-0.5, 0.5] },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.4, rand: [0.15, 0.8] },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'edgeRound', label: 'Outline corner (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'fieldWarp', label: 'Points → warp slice', min: -2, max: 2, step: 0.01, def: 1 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const S = SURF[p.surface] || SURF.gyroid;
      const mg = Math.max(0, p.margin);
      const cx = B.w / 2, cy = B.h / 2, hw = Math.max(1, B.w / 2 - mg), hh = Math.max(1, B.h / 2 - mg);
      const cell = Math.max(4, p.cell), k = ((2 * Math.PI) / cell) * (S.s || 1);
      const c = p.level * S.amp;

      // Slice frame: board axes tilted about board x, then the lattice turned about its z axis.
      const ta = p.tilt * D2R, ra = p.rotate * D2R;
      const ct = Math.cos(ta), st = Math.sin(ta), cr = Math.cos(ra), sr = Math.sin(ra);
      // Rx(tilt): u = (1,0,0), v = (0, ct, st), n = (0, −st, ct); then Rz(rotate).
      const rz = (a, b, z) => [cr * a - sr * b, sr * a + cr * b, z];
      const U = rz(1, 0, 0), V = rz(0, ct, st), N = rz(0, -st, ct);
      const warp = points.length && p.fieldWarp ? (x, y) => p.fieldWarp * 0.25 * fieldAt(x, y) : null;
      const depth = (x, y) => (p.slice + (p.morph * (x - cx)) / (2 * hw) + (warp ? warp(x, y) : 0)) * cell;

      const F = (x, y) => {
        const X = x - cx, Y = y - cy, Z = depth(x, y);
        const px = X * U[0] + Y * V[0] + Z * N[0], py = X * U[1] + Y * V[1] + Z * N[1], pz = X * U[2] + Y * V[2] + Z * N[2];
        return S.f(k * px, k * py, k * pz) - c;
      };
      // Pseudo signed distance f/|∇f|, capped so flat spots near extrema can't overstate the distance much.
      const DMAX = Math.max(2, 0.22 * cell);
      const GMIN = 0.2 * S.amp * k;
      const dist = (x, y) => {
        const v = F(x, y);
        const gx = (F(x + H, y) - F(x - H, y)) / (2 * H), gy = (F(x, y + H) - F(x, y - H)) / (2 * H);
        const d = v / Math.max(Math.hypot(gx, gy), GMIN); // floor: saddle points of the slice don't blow up
        return Math.max(-DMAX, Math.min(DMAX, d));
      };

      const grade = (y) => Math.max(0.1, 1 + p.swell * ((y - cy) / hh));
      const k2 = Math.max(0.02, p.fillet);
      const shape = (x, y) => {
        const g = grade(y);
        const w2 = Math.max(MIN_W, p.width * g) / 2, g2 = Math.max(MIN_W, p.gap * g) / 2;
        const d = dist(x, y);
        if (p.draw === 'double') return Math.abs(Math.abs(d) - (g2 + w2)) - w2;
        if (p.draw === 'cells') return g2 - Math.abs(d);
        if (p.draw === 'channels') return g2 - d;
        return Math.abs(d) - w2;
      };

      const rr = Math.min(p.edgeRound, hw, hh);
      const outline = (x, y) => { const qx = Math.abs(x - cx) - hw + rr, qy = Math.abs(y - cy) - hh + rr; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr; };
      const evalFn = (x, y) => {
        const o = outline(x, y);
        if (o > 2) return o;
        return smax(shape(x, y), o, k2);
      };
      return { evalFn, domain: { x0: mg - 3, y0: mg - 3, x1: B.w - mg + 3, y1: B.h - mg + 3 }, count: 1 };
    },
  };
})();
