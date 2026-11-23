// Ogee: the ogival trellis of Ottoman velvets, Italian brocades and Victorian wallpapers, built by the Escher
// edge rule rather than drawn cell by cell. Start from a diamond lattice (a square grid stretched tall). Replace
// every lattice edge with the same point-symmetric S-curve, offset sideways by −sin 2πt along the edge normal.
// A point-symmetric edge matches itself under the half-turn that swaps the two cells it divides, so the curve
// fits both of its cells: each one bulges out near its side corners and is pinched into a pointed tip at top and
// bottom, which is the ogee (onion) arch. Both edge families use mirrored normals, so every cell is left/right
// symmetric. Bulge 0 is the plain diamond trellis, and sweeping the bulge down the board morphs diamonds into
// onions (a parquet deformation). A double S gives a wavy trellis and a triangle wave gives a faceted one.
// Each edge is drawn once as a band, so the lattice is one connected piece; cells can hold nested rings (scaled
// copies of the cell spaced by a clear gap) and a centre dot or lens, chosen for all cells, alternate rows,
// diagonals or a seeded share. The board is clipped at the margin, with an optional frame bar.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3; // narrowest half-width (mm): 0.6 mm bands
  const NSEG = 16; // samples per lattice edge
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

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
  // Distance from (x, y) to a closed polygon.
  function polyDist(x, y, poly) {
    let d = Infinity;
    for (let k = 0, n = poly.length; k < n; k++) {
      const a = poly[k], b = poly[(k + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      const t = L2 > 1e-12 ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L2, 0, 1) : 0;
      d = Math.min(d, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t));
    }
    return d;
  }
  // Edge profiles: sideways offset (× edge length) at t ∈ [0, 1], zero at both ends, odd about t = ½.
  const PROFILES = {
    ogee: (t) => -Math.sin(2 * Math.PI * t),
    wave: (t) => -Math.sin(4 * Math.PI * t) * 0.6,
    facet: (t) => { const u = (t + 0.25) % 1; return -(u < 0.5 ? 4 * u - 1 : 3 - 4 * u); },
  };

  SP.generators.ogee = {
    id: 'ogee',
    name: 'Ogee',
    board: true,
    schema: [
      { group: 'Lattice' },
      { key: 'cols', label: 'Cells across', min: 1, max: 24, step: 1, def: 5, int: true, rand: [3, 8] },
      { key: 'aspect', label: 'Cell height (× width)', min: 0.6, max: 3, step: 0.01, def: 1.5, rand: [1.1, 2.1] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 8 },
      { key: 'frame', label: 'Frame bar (mm)', min: 0, max: 20, step: 0.1, def: 3, rand: [0, 5] },
      { group: 'Curve' },
      { key: 'profile', label: 'Edge profile', type: 'select', def: 'ogee', options: [['ogee', 'Ogee (S-curve)'], ['wave', 'Double wave'], ['facet', 'Faceted']] },
      { key: 'bulge', label: 'Bulge (× edge)', min: -0.3, max: 0.3, step: 0.005, def: 0.13, rand: [0.06, 0.18] },
      { key: 'sweep', label: 'Bulge sweep (top → bottom)', min: -0.3, max: 0.3, step: 0.005, def: 0, rand: [-0.1, 0.1] },
      { group: 'Bands' },
      { key: 'width', label: 'Band width (mm)', min: 0.6, max: 10, step: 0.05, def: 2.4, rand: [1.4, 3.4] },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.6, rand: [0.3, 1.2] },
      { group: 'Cell fill' },
      { key: 'rings', label: 'Inner rings', min: 0, max: 5, step: 1, def: 1, int: true, rand: [0, 3] },
      { key: 'ringGap', label: 'Ring gap (mm)', min: 0.6, max: 15, step: 0.1, def: 2.6, rand: [1.6, 4] },
      { key: 'motif', label: 'Centre', type: 'select', def: 'lens', options: [['none', 'None'], ['dot', 'Dot'], ['lens', 'Lens']] },
      { key: 'pattern', label: 'Fill cells', type: 'select', def: 'all', options: [['all', 'All'], ['rows', 'Alternate rows'], ['diag', 'Diagonals'], ['random', 'Random half']] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { group: 'Field points' },
      { key: 'fieldBulge', label: 'Points → bulge', min: -0.3, max: 0.3, step: 0.005, def: 0.1 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const mg = clamp(p.margin, 0, Math.min(B.w, B.h) / 2 - 5);
      const W = B.w - 2 * mg, H = B.h - 2 * mg, cx = B.w / 2, cy = B.h / 2;
      const cols = Math.max(1, Math.round(p.cols));
      const pw = W / cols, ph = pw * Math.max(0.3, p.aspect);
      const r = Math.max(MIN_R, p.width / 2);
      const prof = PROFILES[p.profile] || PROFILES.ogee;
      // Lattice vertex (i, j): edges A run (i, j) → (i+1, j) down-right, edges B run (i, j) → (i, j+1) down-left.
      const V = (i, j) => [cx + ((i - j) * pw) / 2, cy + ((i + j) * ph) / 2];
      const L = Math.hypot(pw / 2, ph / 2);
      const nA = [ph / 2 / L, -pw / 2 / L], nB = [-nA[0], nA[1]]; // mirror images of each other
      const bulgeAt = (x, y) => {
        let b = p.bulge + p.sweep * ((y - cy) / (H || 1));
        if (points.length && p.fieldBulge) b += p.fieldBulge * fieldAt(x, y);
        return clamp(b, -0.32, 0.32);
      };
      const edge = (P, Q, n) => {
        const b = bulgeAt((P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2) * L, pts = [];
        for (let k = 0; k <= NSEG; k++) {
          const t = k / NSEG, o = b * prof(t);
          pts.push([P[0] + (Q[0] - P[0]) * t + n[0] * o, P[1] + (Q[1] - P[1]) * t + n[1] * o]);
        }
        return pts;
      };
      // Cover the board: i + j sets the row, i − j the column.
      const nr = Math.ceil((B.h / 2 + ph) / (ph / 2)) + 1, nc = Math.ceil((B.w / 2 + pw) / (pw / 2)) + 1;
      const inBoard = (P, pad) => P[0] > -pad && P[0] < B.w + pad && P[1] > -pad && P[1] < B.h + pad;
      const edges = new Map();
      const getEdge = (i, j, fam) => {
        const k = i + ',' + j + fam;
        if (!edges.has(k)) edges.set(k, edge(V(i, j), fam === 'A' ? V(i + 1, j) : V(i, j + 1), fam === 'A' ? nA : nB));
        return edges.get(k);
      };
      const out = { strokes: [], blobs: [], count: 0 };
      const rr = (pts) => pts.map(() => r);
      const pad = Math.max(pw, ph);
      const rand = rng(p.seed * 2654435761);
      const salt = Math.floor(rand() * 1e6);
      const rw = Math.max(MIN_R, r * 0.75); // ring half-width
      const gap = Math.max(0.6, p.ringGap), kf = Math.max(0, p.fillet) * 0.25;
      for (let s = -nr; s <= nr; s++)
        for (let d = -nc; d <= nc; d++) {
          if (((s + d) & 1) !== 0) continue;
          const i = (s + d) / 2, j = (s - d) / 2;
          const Vb = V(i, j);
          if (!inBoard(Vb, pad) && !inBoard(V(i + 1, j + 1), pad)) continue;
          // Every edge belongs to exactly one cell's bottom corner, so lay the two lower edges here.
          const eA = getEdge(i, j, 'A'), eB = getEdge(i, j, 'B');
          out.strokes.push({ pts: eA, r: rr(eA) }, { pts: eB, r: rr(eB) });
          const C = [Vb[0], Vb[1] + ph / 2];
          if (C[0] < mg - pw / 2 || C[0] > B.w - mg + pw / 2 || C[1] < mg - ph / 2 || C[1] > B.h - mg + ph / 2) continue;
          out.count++;
          let fill = true;
          if (p.pattern === 'rows') fill = (((s % 2) + 2) % 2) === 0;
          else if (p.pattern === 'diag') fill = (((i % 2) + 2) % 2) === 0;
          else if (p.pattern === 'random') fill = hash(i, j, salt) < 0.5;
          if (!fill || (p.rings < 1 && p.motif === 'none')) continue;
          // Cell outline, clockwise from the bottom tip.
          const ring = [...eA, ...getEdge(i + 1, j, 'B').slice(1), ...getEdge(i, j + 1, 'A').slice(0, -1).reverse(), ...eB.slice(1, -1).reverse()];
          // Scaling a pinched cell is not an offset, so every ring and the centre piece are sized by measuring:
          // bisect the largest scale whose band stays one clear gap (plus the fillet's reach) off the band outside.
          let prev = ring, prevR = r, scPrev = 1;
          const clearOf = (pts, rads) => {
            let c = Infinity;
            for (let k = 0; k < pts.length; k++) c = Math.min(c, polyDist(pts[k][0], pts[k][1], prev) - rads[k] - prevR);
            return c;
          };
          const scaled = (sc) => ring.map((q) => [C[0] + (q[0] - C[0]) * sc, C[1] + (q[1] - C[1]) * sc]);
          const fit = (make, lo, hi) => {
            if (clearOf(...make(lo)) < need) return -1;
            for (let it = 0; it < 14; it++) { const m = (lo + hi) / 2; if (clearOf(...make(m)) >= need) lo = m; else hi = m; }
            return lo;
          };
          const need = gap + kf;
          for (let k = 0; k < Math.round(p.rings); k++) {
            const sc = fit((sc) => { const pts = scaled(sc); return [pts, pts.map(() => rw)]; }, 0, scPrev);
            if (sc < 0) break;
            const pts = scaled(sc);
            // Too small to leave a clear opening inside it: stop.
            let dIn = Infinity;
            for (const q of pts) dIn = Math.min(dIn, Math.hypot(q[0] - C[0], q[1] - C[1]));
            if (dIn < rw * 2 + gap) break;
            out.strokes.push({ pts: [...pts, pts[0]], r: pts.map(() => rw).concat(rw) });
            prev = pts; prevR = rw; scPrev = sc;
          }
          const room = polyDist(C[0], C[1], prev) - prevR - need; // clear radius left at the centre
          if (p.motif === 'dot' && room > MIN_R * 2) out.blobs.push({ x: C[0], y: C[1], r: Math.min(room, (ph / 2) * scPrev * 0.4) });
          else if (p.motif === 'lens' && room > MIN_R * 2) {
            // A vertical lens reaching toward the cell's tips, swelling in the middle; shrunk until it clears.
            const H0 = (ph / 2) * scPrev * 0.9, W0 = Math.min(room, H0 * 0.45);
            const lens = (u) => {
              const pts = [], rs = [];
              for (let k = 0; k <= 12; k++) {
                const t = k / 12, sw = Math.sin(Math.PI * t);
                pts.push([C[0], C[1] + u * H0 * (2 * t - 1) * (1 - (MIN_R / Math.max(H0, 1e-6)) * (k === 0 || k === 12 ? 1 : 0))]);
                rs.push(Math.max(MIN_R, u * W0 * sw));
              }
              return [pts, rs];
            };
            const u = fit(lens, 0, 1);
            if (u > 0 && u * W0 >= MIN_R * 2) { const [pts, rs] = lens(u); out.strokes.push({ pts, r: rs }); }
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
