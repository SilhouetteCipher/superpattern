// Kawung: the Javanese batik motif of four ovals set round a point like the quartered kolang-kaling (aren palm)
// fruit, repeated as a lattice. The rule is a square grid of cells, each holding one petal laid along a cell
// diagonal. The diagonals alternate like a chequerboard (↘ in cells where i + j is even, ↙ where it is odd), so the
// tips of four petals meet at every other lattice point (the flower centres) while the other lattice points are
// ringed by the broad sides of four petals (the four-pointed star gaps between flowers). Each cell line is a mirror
// of the pattern, so the petal is kept inside its own cell, inset by half the clearance: that one rule spaces
// every petal from every neighbour, tip to tip and side to side.
//
// A petal is the curve y = b·(1 − x²/a²)^q: q = ½ is an ellipse, q = 1 pinches the tips into a lens. The half-length
// a is the cell's half-diagonal less the tip gap, and the half-width b is `fat` × a, shrunk by bisection until the
// petal's measured reach (sampled discs, across x and y) stays inside the inset cell. A petal is drawn solid (a
// tapered stroke along its axis), as an outline band, as an outline with a seed lens inside, or as an outline with
// a row of dots, the batik isen-isen fill. The inner pieces and the flower-centre and star-gap fillers are sized by
// measuring their clearance to the petals next to them, so the gap holds whatever the fat, tip or style. Two styles
// can be mixed by petal direction, by row or by a seeded share; the fat can sweep down the board and follow field
// points. The board is clipped at the margin, with an optional frame bar, so rectangular boards work.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3; // narrowest half-width (mm): 0.6 mm features
  const NAX = 24; // samples along a solid petal's axis
  const NRING = 56; // samples round a petal outline
  const STAR_TIP = 0.5; // star arms end in a 1 mm round, not a hairline
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const SQ2 = Math.SQRT2;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // Hash of a cell, so the random share doesn't depend on loop order or board size.
  function hash(a, b, seed) {
    let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(seed | 0, 2654435761);
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  // Every piece is kept as discs [x, y, r] for clearance tests: stroke samples and blobs alike.
  const discsOf = (piece) => (piece.blob ? [[piece.blob.x, piece.blob.y, piece.blob.r]] : piece.pts.map((q, k) => [q[0], q[1], piece.r[k]]));
  function clearance(A, B) {
    let c = Infinity;
    for (const a of A) for (const b of B) c = Math.min(c, Math.hypot(a[0] - b[0], a[1] - b[1]) - a[2] - b[2]);
    return c;
  }
  // Largest u in [lo, hi] for which ok(u) holds (ok assumed monotone); -1 if not even lo works.
  function bisect(ok, lo, hi, it = 14) {
    if (ok(hi)) return hi;
    if (!ok(lo)) return -1;
    for (let k = 0; k < it; k++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    return lo;
  }

  // Solid petal: a stroke along the axis whose radius follows the petal profile, Chebyshev-spaced toward the tips.
  function lens(C, d, a, b, q) {
    const pts = [], r = [];
    for (let k = 0; k <= NAX; k++) {
      const t = -Math.cos((Math.PI * k) / NAX);
      pts.push([C[0] + d[0] * a * t, C[1] + d[1] * a * t]);
      r.push(Math.max(MIN_R, b * Math.pow(Math.max(0, 1 - t * t), q)));
    }
    return { pts, r };
  }
  // Petal outline: x = A cos θ, y = B·sgn(sin θ)·|sin θ|^(2q), which is the same profile curve, closed.
  function ring(C, d, A, B, q, hw) {
    const nx = -d[1], ny = d[0], pts = [], r = [];
    for (let k = 0; k <= NRING; k++) {
      const th = (2 * Math.PI * k) / NRING, s = Math.sin(th);
      const x = A * Math.cos(th), y = B * Math.sign(s) * Math.pow(Math.abs(s), 2 * q);
      pts.push([C[0] + d[0] * x + nx * y, C[1] + d[1] * x + ny * y]);
      r.push(hw);
    }
    return { pts, r };
  }

  const STYLES = [['solid', 'Solid'], ['ring', 'Outline'], ['seed', 'Outline + seed'], ['dots', 'Outline + dots']];

  SP.generators.kawung = {
    id: 'kawung',
    name: 'Kawung',
    board: true,
    schema: [
      { group: 'Lattice' },
      { key: 'cols', label: 'Cells across', min: 2, max: 30, step: 1, def: 8, int: true, rand: [5, 11] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'frame', label: 'Frame bar (mm)', min: 0, max: 20, step: 0.1, def: 3, rand: [0, 4] },
      { group: 'Petals' },
      { key: 'fat', label: 'Fatness (width ÷ length)', min: 0.15, max: 1, step: 0.01, def: 0.62, rand: [0.42, 0.8] },
      { key: 'point', label: 'Tip point (½ oval → 1 lens)', min: 0.5, max: 1, step: 0.01, def: 0.55, rand: [0.5, 0.85] },
      { key: 'tip', label: 'Tip gap (mm)', min: 0.5, max: 20, step: 0.1, def: 3.2, rand: [2, 5] },
      { key: 'sweep', label: 'Fatness sweep (top → bottom)', min: -0.6, max: 0.6, step: 0.01, def: 0, rand: [-0.25, 0.25] },
      { group: 'Style' },
      { key: 'style', label: 'Petal style', type: 'select', def: 'seed', options: STYLES },
      { key: 'alt', label: 'Second style', type: 'select', def: 'solid', options: STYLES },
      { key: 'arrange', label: 'Use second style', type: 'select', def: 'none', options: [['none', 'Never'], ['orient', 'On ↙ petals'], ['rows', 'Alternate rows'], ['random', 'Seeded share']] },
      { key: 'share', label: 'Share of second style', min: 0, max: 1, step: 0.01, def: 0.4, rand: [0.2, 0.6], show: (o) => o.arrange === 'random' },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { group: 'Bands & fill' },
      { key: 'width', label: 'Outline width (mm)', min: 0.6, max: 8, step: 0.05, def: 1.6, rand: [1.2, 2.6] },
      { key: 'gap', label: 'Clearance (mm)', min: 0.6, max: 10, step: 0.05, def: 1.6, rand: [1.2, 2.6] },
      { key: 'inner', label: 'Seed / dot size', min: 0.2, max: 1, step: 0.01, def: 0.8, rand: [0.5, 1] },
      { key: 'centre', label: 'Flower centre', type: 'select', def: 'dot', options: [['none', 'None'], ['dot', 'Dot'], ['ring', 'Ring']] },
      { key: 'star', label: 'Star gap', type: 'select', def: 'diamond', options: [['none', 'None'], ['dot', 'Dot'], ['diamond', 'Four-point star']] },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.5, rand: [0.3, 1] },
      { group: 'Field points' },
      { key: 'fieldFat', label: 'Points → fatness', min: -1, max: 1, step: 0.01, def: 0.25 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const mg = clamp(p.margin, 0, Math.min(B.w, B.h) / 2 - 5);
      const W = B.w - 2 * mg, H = B.h - 2 * mg, cx = B.w / 2, cy = B.h / 2;
      const cols = Math.max(2, Math.round(p.cols));
      const s = W / cols; // cell side
      const hw = Math.max(MIN_R, p.width / 2);
      const gap = Math.max(0.6, p.gap), kf = Math.max(0, p.fillet) * 0.25, need = gap + kf;
      const lim = s / 2 - need / 2; // reach allowed from a cell centre, across x and y
      const q = clamp(p.point, 0.5, 1);
      const salt = Math.floor(rng(p.seed * 2654435761)() * 1e6);
      const out = { strokes: [], blobs: [], count: 0 };
      if (lim < MIN_R * 4) return out;
      // Lattice point (i, j) sits at (cx + i s, cy + j s), so the board centre is a flower centre (i + j even).
      const P = (i, j) => [cx + i * s, cy + j * s];
      const ni = Math.ceil(B.w / 2 / s) + 1, nj = Math.ceil(B.h / 2 / s) + 1;
      const c = s / SQ2; // cell centre to corner
      const aMax = Math.min(c - Math.max(0.5, p.tip), (lim - MIN_R) * SQ2);
      const fatAt = (x, y) => {
        let f = p.fat + p.sweep * ((y - cy) / (H || 1));
        if (points.length && p.fieldFat) f += p.fieldFat * fieldAt(x, y);
        return clamp(f, 0.08, 1);
      };
      const reach = (pieces, C) => {
        let m = 0;
        for (const pc of pieces) for (const [x, y, r] of discsOf(pc)) m = Math.max(m, Math.abs(x - C[0]) + r, Math.abs(y - C[1]) + r);
        return m;
      };
      const styleOf = (i, j) => {
        let alt = false;
        if (p.arrange === 'orient') alt = ((i + j) & 1) !== 0;
        else if (p.arrange === 'rows') alt = (j & 1) !== 0;
        else if (p.arrange === 'random') alt = hash(i, j, salt) < p.share;
        return alt ? p.alt : p.style;
      };
      // Outer shape of a petal of half-width b in a given style.
      const outer = (C, d, a, b, st) => {
        if (st !== 'solid') {
          const A = a - hw, Bh = b - hw;
          if (Bh - hw >= need / 2 && A > Bh) return { kind: st, pieces: [ring(C, d, A, Bh, q, hw)], A, Bh };
        }
        return { kind: 'solid', pieces: [lens(C, d, a, b, q)] };
      };

      const cells = new Map(); // "i,j" → discs of everything in the cell
      const pad = s;
      if (aMax > MIN_R * 4)
        for (let j = -nj; j < nj; j++)
          for (let i = -ni; i < ni; i++) {
            const C = [cx + (i + 0.5) * s, cy + (j + 0.5) * s];
            if (C[0] < -pad || C[0] > B.w + pad || C[1] < -pad || C[1] > B.h + pad) continue;
            const d = ((i + j) & 1) === 0 ? [1 / SQ2, 1 / SQ2] : [-1 / SQ2, 1 / SQ2];
            const a = aMax, st = styleOf(i, j);
            const bTry = Math.min(a * 0.98, fatAt(C[0], C[1]) * a);
            const b = bisect((bb) => reach(outer(C, d, a, bb, st).pieces, C) <= lim, MIN_R * 2, Math.max(MIN_R * 2, bTry));
            if (b < 0) continue;
            const shape = outer(C, d, a, b, st);
            const pieces = shape.pieces.slice();
            // Inner fill, sized against the outline it sits in.
            if (shape.kind === 'seed' || shape.kind === 'dots') {
              const ringD = discsOf(shape.pieces[0]);
              const ia = shape.A - hw - need, ib = shape.Bh - hw - need;
              if (shape.kind === 'seed' && ib > MIN_R) {
                const u = bisect((uu) => clearance(discsOf(lens(C, d, ia * uu, ib * uu, q)), ringD) >= need, 0.05, 1);
                const sz = u * clamp(p.inner, 0.2, 1);
                if (u > 0 && ib * sz >= MIN_R * 2) pieces.push(lens(C, d, ia * sz, ib * sz, q));
              } else if (shape.kind === 'dots') {
                const rho = ib * clamp(p.inner, 0.2, 1);
                if (rho >= MIN_R * 2) {
                  // The longest symmetric row that fits; each dot shrinks to its own room toward the tips.
                  const step = 2 * rho + need, nMax = Math.floor((2 * Math.max(0, ia - rho)) / step) + 1;
                  for (let n = nMax; n >= 1; n--) {
                    const row = [];
                    for (let k = 0; k < n; k++) {
                      const t = (k - (n - 1) / 2) * step, x = C[0] + d[0] * t, y = C[1] + d[1] * t;
                      const r = Math.min(rho, clearance([[x, y, 0]], ringD) - need);
                      if (r < Math.max(MIN_R * 2, rho * 0.5)) break;
                      row.push({ blob: { x, y, r } });
                    }
                    if (row.length === n) { pieces.push(...row); break; }
                  }
                }
              }
            }
            const discs = [];
            for (const pc of pieces) {
              if (pc.blob) out.blobs.push(pc.blob);
              else out.strokes.push(pc);
              discs.push(...discsOf(pc));
            }
            cells.set(i + ',' + j, discs);
            out.count++;
          }

      // Fillers at lattice points: flower centres where four tips meet, star gaps where four sides meet.
      const near = (i, j) => [].concat(cells.get((i - 1) + ',' + (j - 1)) || [], cells.get(i + ',' + (j - 1)) || [], cells.get((i - 1) + ',' + j) || [], cells.get(i + ',' + j) || []);
      for (let j = -nj; j <= nj; j++)
        for (let i = -ni; i <= ni; i++) {
          const V = P(i, j);
          if (V[0] < mg - s / 2 || V[0] > B.w - mg + s / 2 || V[1] < mg - s / 2 || V[1] > B.h - mg + s / 2) continue;
          const nb = near(i, j);
          const flower = ((i + j) & 1) === 0;
          const mode = flower ? p.centre : p.star;
          if (mode === 'none') continue;
          let room = s / 2;
          for (const [x, y, r] of nb) room = Math.min(room, Math.hypot(x - V[0], y - V[1]) - r);
          room -= need;
          if (mode === 'dot' || (mode === 'ring' && room - 2 * hw < need)) {
            const r = Math.min(room, s * 0.2);
            if (r >= MIN_R * 2) out.blobs.push({ x: V[0], y: V[1], r });
          } else if (mode === 'ring') {
            const R = Math.min(room, s * 0.22) - hw, pts = [], rr = [];
            for (let k = 0; k <= 32; k++) { const th = (2 * Math.PI * k) / 32; pts.push([V[0] + R * Math.cos(th), V[1] + R * Math.sin(th)]); rr.push(hw); }
            if (R - hw >= need / 2) out.strokes.push({ pts, r: rr });
          } else if (mode === 'diamond') {
            // Four arms along the cell lines, tapering into the narrowing gaps between petals.
            const R0 = s * 0.16, L0 = s / 2;
            const star = (u) => {
              const arms = [];
              for (const [dx, dy] of [[1, 0], [0, 1]]) {
                const pts = [], r = [];
                for (let k = -8; k <= 8; k++) {
                  const t = k / 8;
                  pts.push([V[0] + dx * L0 * u * t, V[1] + dy * L0 * u * t]);
                  r.push(Math.max(STAR_TIP, R0 * u * (1 - Math.abs(t))));
                }
                arms.push({ pts, r });
              }
              return arms;
            };
            const u = bisect((uu) => clearance([].concat(...star(uu).map(discsOf)), nb) >= need, 0.05, 1);
            if (u > 0 && R0 * u >= STAR_TIP * 2) out.strokes.push(...star(u));
          }
        }

      if (p.frame > 0) {
        const rf = Math.max(MIN_R, p.frame / 2), x0 = mg + rf, y0 = mg + rf, x1 = B.w - mg - rf, y1 = B.h - mg - rf;
        const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
        out.strokes.push({ pts, r: pts.map(() => rf) });
      }
      out.clip = { x0: mg, y0: mg, x1: B.w - mg, y1: B.h - mg, k: 0.2 };
      return out;
    },
  };
})();
