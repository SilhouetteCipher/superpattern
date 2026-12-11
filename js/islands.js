// Fractal Islands: a lattice whose every edge is rewritten again and again by one generator, as in the edge-
// rewriting L-systems of Prusinkiewicz & Lindenmayer (Koch islands) and Gosper's flowsnake island. Each lattice
// edge is a chord from (0,0) to (1,0); one rewriting pass replaces every segment of the current polyline by the
// generator, scaled and turned onto that segment, so depth n gives (generator segments)ⁿ pieces. Because each
// edge is drawn once and shared by the two cells either side, the cells always partition the board — fractal
// islands that fit together with no gaps or overlaps.
//   koch       Koch / Cesàro bump: flat, up, down, flat — the bump angle runs from shallow to near-square
//   minkowski  Minkowski sausage F+F−F−FF+F+F−F (point-symmetric, so neighbouring cells interlock)
//   pulse      a square-wave tab whose width is free; recursion grows tabs on tabs (castellated islands)
//   gosper     Gosper's three-segment rule at 1/√7 and arctan(√3/5); on the hex lattice the cells are Gosper
//              islands, the rep-7 tiles bounded by the flowsnake (this rule always uses the hex lattice)
// Mirror-symmetric rules can bump either way across each edge: *translate* sends every edge the same way (all
// cells congruent), *alternate* bumps into the lower colour of a proper colouring (square: checkerboard, so
// snowflakes sit beside anti-snowflakes; hex and brick: three colours), *random* flips per edge from the seed.
// Printability is checked, not hoped for: the whole board's segments are hashed and every pair that is not
// neighbouring along a curve (or meeting at a lattice vertex) must stay 2·r + 1 mm apart. If not, the bump is
// eased back (to half), then the depth drops a level, until it fits — so walls never fuse into hairline pinches.
// Draw as walls inside a frame, as walls of whole cells only (the border is itself fractal), or as islands cut
// apart by the edges.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const CLR = 1.0; // min clear space (mm) between two walls, or min solid between two cuts
  const MAX_SEGS = 16000;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Generator polyline in chord coordinates (x along, y to the left), from (0,0) to (1,0); `amp` scales y.
  function generator(p, amp) {
    if (p.rule === 'gosper') {
      const a = Math.atan2(Math.sqrt(3) / 2, 2.5), u = 1 / Math.sqrt(7), px = u * Math.cos(a), py = u * Math.sin(a);
      return [[0, 0], [px, py], [1 - px, -py], [1, 0]];
    }
    if (p.rule === 'minkowski') {
      const g = [[0, 0]], dirs = [0, 1, 0, -1, -1, 0, 1, 0];
      let x = 0, y = 0;
      for (const d of dirs) { if (d) y += d * 0.25 * amp; else x += 0.25; g.push([x, y]); }
      return g;
    }
    if (p.rule === 'pulse') {
      const w = Math.min(0.8, Math.max(0.15, p.width)), a = (1 - w) / 2, h = 0.32 * amp;
      return [[0, 0], [a, 0], [a, h], [1 - a, h], [1 - a, 0], [1, 0]];
    }
    const th = Math.min(84, Math.max(10, p.angle)) * D2R, s = 1 / (2 + 2 * Math.cos(th));
    return [[0, 0], [s, 0], [0.5, s * Math.sin(th) * amp], [1 - s, 0], [1, 0]];
  }

  // Rewrite the chord `depth` times.
  function edgeCurve(gen, depth) {
    let pts = [[0, 0], [1, 0]];
    for (let d = 0; d < depth; d++) {
      const out = [pts[0]];
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1];
        for (let k = 1; k < gen.length; k++) out.push([a[0] + gen[k][0] * dx - gen[k][1] * dy, a[1] + gen[k][0] * dy + gen[k][1] * dx]);
      }
      pts = out;
    }
    return pts;
  }

  // Cells of the lattice in its own frame: { c: centre, poly: corners, col: colour for 'alternate' }.
  function latticeCells(kind, S, R) {
    const cells = [];
    const col3 = (i, j) => { const q = i - (j - (j & 1)) / 2; return (((q - j) % 3) + 3) % 3; }; // odd-r offset → axial
    if (kind === 'square') {
      const n = Math.ceil(R / S) + 1;
      for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
        const x = i * S, y = j * S;
        cells.push({ c: [x + S / 2, y + S / 2], poly: [[x, y], [x + S, y], [x + S, y + S], [x, y + S]], col: (i + j) & 1 });
      }
    } else if (kind === 'brick') {
      // 2:1 bricks of height S, alternate rows offset half a brick; every edge (vertical or horizontal piece) is S long.
      const nj = Math.ceil(R / S) + 1, ni = Math.ceil(R / (2 * S)) + 1;
      for (let j = -nj; j < nj; j++) for (let i = -ni; i < ni; i++) {
        const x = i * 2 * S + (j & 1) * S, y = j * S;
        cells.push({ c: [x + S, y + S / 2], poly: [[x, y], [x + S, y], [x + 2 * S, y], [x + 2 * S, y + S], [x + S, y + S], [x, y + S]], col: col3(i, j) });
      }
    } else {
      // Pointy-top hexagons, S across the flats.
      const Lh = S / Math.sqrt(3), nj = Math.ceil(R / (1.5 * Lh)) + 1, ni = Math.ceil(R / S) + 1;
      for (let j = -nj; j < nj; j++) for (let i = -ni; i < ni; i++) {
        const c = [i * S + (j & 1) * S / 2, j * 1.5 * Lh];
        const poly = [];
        for (let k = 0; k < 6; k++) poly.push([c[0] + Lh * Math.cos((30 + 60 * k) * D2R), c[1] + Lh * Math.sin((30 + 60 * k) * D2R)]);
        cells.push({ c, poly, col: col3(i, j) });
      }
    }
    return cells;
  }

  // Unique edges, each oriented the same way under translation (lexicographic), with the cells to its left/right.
  function latticeEdges(cells) {
    const key = (q) => Math.round(q[0] * 1000) + ',' + Math.round(q[1] * 1000);
    const map = new Map();
    cells.forEach((cell, ci) => {
      const P = cell.poly;
      for (let k = 0; k < P.length; k++) {
        let a = P[k], b = P[(k + 1) % P.length];
        if (a[0] > b[0] + 1e-9 || (Math.abs(a[0] - b[0]) < 1e-9 && a[1] > b[1])) [a, b] = [b, a];
        const mk = key([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        let e = map.get(mk);
        if (!e) map.set(mk, (e = { a, b, ka: key(a), kb: key(b), L: -1, R: -1 }));
        const cr = (b[0] - a[0]) * (cell.c[1] - a[1]) - (b[1] - a[1]) * (cell.c[0] - a[0]);
        if (cr > 0) e.L = ci; else e.R = ci;
      }
    });
    return [...map.values()];
  }

  // Smallest distance between two segments that are not neighbours along one curve; where two curves meet at a
  // lattice vertex, only their parts outside the junction radius `rho` count (the corner itself is one blob).
  // Spatial hash with cell `need`; stops at the first failure.
  function clearanceOk(curves, need, rho) {
    const segs = [];
    curves.forEach((c, ci) => { for (let i = 0; i + 1 < c.pts.length; i++) segs.push([c.pts[i], c.pts[i + 1], ci, i]); });
    const bins = new Map(), bs = need;
    const kk = (i, j) => i + ',' + j;
    const h = need / 2; // boxes grown by need/2: two segments closer than `need` always share a bin
    segs.forEach((s, si) => {
      const i0 = Math.floor((Math.min(s[0][0], s[1][0]) - h) / bs), i1 = Math.floor((Math.max(s[0][0], s[1][0]) + h) / bs);
      const j0 = Math.floor((Math.min(s[0][1], s[1][1]) - h) / bs), j1 = Math.floor((Math.max(s[0][1], s[1][1]) + h) / bs);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = kk(i, j); (bins.get(k) || bins.set(k, []).get(k)).push(si); }
    });
    const segDist = (p1, p2, q1, q2) => {
      const ps = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
      return Math.min(ps(p1, q1, q2), ps(p2, q1, q2), ps(q1, p1, p2), ps(q2, p1, p2));
    };
    const same = (u, v) => Math.abs(u[0] - v[0]) < 1e-6 && Math.abs(u[1] - v[1]) < 1e-6;
    // The part of a segment outside the junction disc round v (two pieces at most).
    const outside = (s, v) => {
      const a = s[0], b = s[1], dx = b[0] - a[0], dy = b[1] - a[1], fx = a[0] - v[0], fy = a[1] - v[1];
      const A = dx * dx + dy * dy, Bq = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - rho * rho, disc = Bq * Bq - 4 * A * C;
      if (A < 1e-12 || disc <= 0) return [s];
      const t0 = (-Bq - Math.sqrt(disc)) / (2 * A), t1 = (-Bq + Math.sqrt(disc)) / (2 * A), at = (t) => [a[0] + dx * t, a[1] + dy * t];
      const out = [];
      if (t0 > 0) out.push([a, at(Math.min(1, t0))]);
      if (t1 < 1) out.push([at(Math.max(0, t1)), b]);
      return out;
    };
    for (const list of bins.values()) {
      for (let x = 0; x < list.length; x++)
        for (let y = x + 1; y < list.length; y++) {
          const A = segs[list[x]], B = segs[list[y]];
          if (A[2] === B[2] && Math.abs(A[3] - B[3]) <= 2) continue;
          let PA = [[A[0], A[1]]], PB = [[B[0], B[1]]];
          if (A[2] !== B[2]) {
            // Curves that meet at a lattice vertex are only compared outside its junction disc.
            const ca = curves[A[2]], cb = curves[B[2]];
            for (const v of [ca.va, ca.vb]) {
              if (!(same(v, cb.va) || same(v, cb.vb))) continue;
              PA = PA.flatMap((q) => outside(q, v)); PB = PB.flatMap((q) => outside(q, v));
            }
          }
          for (const qa of PA) for (const qb of PB) if (segDist(qa[0], qa[1], qb[0], qb[1]) < need) return false;
        }
    }
    return true;
  }

  let cache = { key: null };

  SP.generators.islands = {
    id: 'islands',
    name: 'Fractal Islands',
    board: true,
    schema: [
      { group: 'Lattice' },
      { key: 'lattice', label: 'Lattice', type: 'select', def: 'hex', options: [['hex', 'Hexagons'], ['square', 'Squares'], ['brick', 'Bricks (2:1)']] },
      { key: 'size', label: 'Cell size (mm)', min: 16, max: 100, step: 0.5, def: 60, rand: [36, 80] },
      { key: 'rotate', label: 'Rotate °', min: -90, max: 90, step: 1, def: 0, rand: [-30, 30] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { group: 'Edge rule' },
      { key: 'rule', label: 'Rule', type: 'select', def: 'gosper', options: [['gosper', 'Gosper island (hex)'], ['koch', 'Koch / Cesàro bump'], ['minkowski', 'Minkowski sausage'], ['pulse', 'Square pulse']] },
      { key: 'depth', label: 'Depth', min: 0, max: 4, step: 1, def: 3, int: true, rand: [1, 3] },
      { key: 'angle', label: 'Bump angle ° (Koch)', min: 20, max: 80, step: 1, def: 60, rand: [35, 75] },
      { key: 'width', label: 'Tab width (pulse)', min: 0.15, max: 0.8, step: 0.01, def: 0.4, rand: [0.25, 0.6] },
      { key: 'amp', label: 'Bump %', min: 20, max: 100, step: 1, def: 100, rand: [55, 100] },
      { key: 'flip', label: 'Bump side', type: 'select', def: 'translate', options: [['translate', 'Same way (congruent)'], ['alternate', 'Alternate by colour'], ['random', 'Random']] },
      { group: 'Draw' },
      { key: 'draw', label: 'Draw', type: 'select', def: 'walls', options: [['walls', 'Walls in a frame'], ['whole', 'Walls of whole cells'], ['islands', 'Islands (edges cut)']] },
      { key: 'wall', label: 'Wall / cut width (mm)', min: 0.6, max: 5, step: 0.05, def: 1.4, rand: [1, 2.4] },
      { key: 'merge', label: 'Merge cells', min: 0, max: 0.6, step: 0.01, def: 0, rand: [0, 0.3] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 8 },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.3, rand: [0.1, 0.8] },
    ],

    generateBoard(p, ctx) {
      const B = ctx.board;
      const m = Math.min(Math.max(0, p.margin), Math.min(B.w, B.h) / 2 - 10);
      const cx = B.w / 2, cy = B.h / 2, W = B.w - 2 * m, H = B.h - 2 * m;
      const r = Math.max(0.3, p.wall / 2);
      let draw = p.draw;
      const lattice = p.rule === 'gosper' ? 'hex' : p.lattice;
      const key = JSON.stringify([lattice, p.size, p.rotate, p.seed, p.rule, p.depth, p.angle, p.width, p.amp, p.flip, draw, r, p.merge, m, B.w, B.h]);

      if (cache.key !== key) {
        const S = Math.max(8, p.size);
        const th = p.rotate * D2R, ct = Math.cos(th), st = Math.sin(th);
        const toB = (q) => [cx + q[0] * ct - q[1] * st, cy + q[0] * st + q[1] * ct];
        const inFrame = (q, pad) => q[0] >= m + pad && q[0] <= B.w - m - pad && q[1] >= m + pad && q[1] <= B.h - m - pad;
        const R = Math.hypot(W, H) / 2 + S;
        const cells = latticeCells(lattice, S, R);
        // Keep only edges that can reach the frame.
        const reach = (q) => Math.abs(q[0] - cx) < W / 2 + S && Math.abs(q[1] - cy) < H / 2 + S;
        let edges = latticeEdges(cells).filter((e) => reach(toB(e.a)) || reach(toB(e.b)));
        const rand = rng(p.seed * 2654435761 + 5);
        for (const e of edges) {
          const cl = e.L >= 0 ? cells[e.L].col : 0, cr = e.R >= 0 ? cells[e.R].col : 0;
          // Gosper's tiling needs one chirality everywhere; the rest may bump to either side.
          e.side = p.rule === 'gosper' || p.flip === 'translate' ? 1
            : p.flip === 'random' ? (rand() < 0.5 ? 1 : -1)
            : cl === cr ? (rand() < 0.5 ? 1 : -1) : cl < cr ? 1 : -1;
          e.rnd = rand();
        }

        // Whole-cell mode: a cell is kept when its fractal boundary (polygon grown by the bump height) is inside.
        let keep = null;
        const minEdge = Math.min(...cells[0].poly.map((q, k, P) => Math.hypot(P[(k + 1) % P.length][0] - q[0], P[(k + 1) % P.length][1] - q[1])));
        if (draw === 'whole') {
          const g = generator(p, Math.min(1, p.amp / 100));
          const hmax = edgeCurve(g, Math.min(3, Math.max(0, Math.round(p.depth)))).reduce((h, q) => Math.max(h, Math.abs(q[1])), 0);
          const pad = hmax * minEdge + r;
          keep = cells.map((c) => c.poly.every((q) => inFrame(toB(q), pad)));
          if (keep.some(Boolean)) edges = edges.filter((e) => (e.L >= 0 && keep[e.L]) || (e.R >= 0 && keep[e.R]));
          else keep = null; // no cell fits whole: fall back to walls in a frame
        }

        // Merge: drop seeded interior edges while every vertex keeps at least two walls (no dangling stubs).
        if (p.merge > 0) {
          const deg = new Map();
          for (const e of edges) { deg.set(e.ka, (deg.get(e.ka) || 0) + 1); deg.set(e.kb, (deg.get(e.kb) || 0) + 1); }
          edges = edges.filter((e) => {
            const inner = !keep || (e.L >= 0 && keep[e.L] && e.R >= 0 && keep[e.R]);
            if (!inner || e.rnd >= p.merge || deg.get(e.ka) < 3 || deg.get(e.kb) < 3) return true;
            deg.set(e.ka, deg.get(e.ka) - 1); deg.set(e.kb, deg.get(e.kb) - 1);
            return false;
          });
        }

        // Fit: the deepest depth, and the fullest bump, at which every wall clears every other.
        const need = 2 * r + CLR, rho = 2.5 * need;
        const build = (depth, amp) => {
          const base = edgeCurve(generator(p, amp), depth);
          return edges.map((e) => {
            const a = toB(e.a), b = toB(e.b), dx = b[0] - a[0], dy = b[1] - a[1];
            const pts = base.map((q) => [a[0] + q[0] * dx - e.side * q[1] * dy, a[1] + q[0] * dy + e.side * q[1] * dx]);
            pts[0] = a; pts[pts.length - 1] = b;
            return { pts, va: a, vb: b };
          });
        };
        const genLen = generator(p, 1).length - 1;
        let depth = Math.max(0, Math.min(4, Math.round(p.depth)));
        while (depth > 0 && edges.length * genLen ** depth > MAX_SEGS) depth--;
        let amp = Math.min(1, Math.max(0.2, p.amp / 100)), curves = null;
        const amp0 = amp;
        for (;;) {
          curves = build(depth, amp);
          if (depth === 0 || clearanceOk(curves, need, rho)) break;
          if (p.rule !== 'gosper' && amp > amp0 * 0.5 + 1e-6) { amp = Math.max(amp0 * 0.5, amp * 0.85); continue; }
          depth--; amp = amp0;
        }

        cache = { key, curves, depth, amp, draw: draw === 'whole' && !keep ? 'walls' : draw, count: keep ? keep.filter(Boolean).length : cells.filter((c) => inFrame(toB(c.c), 0)).length };
      }

      const { curves, count } = cache;
      draw = cache.draw;
      const k = Math.max(0.02, p.fillet);
      const walls = curves.map((c) => ({ pts: c.pts, r: c.pts.map(() => r) }));
      // Frame as strokes: outline loop plus parallel fills (solid plate for islands mode).
      const x0 = m, y0 = m, x1 = B.w - m, y1 = B.h - m;
      const loop = (ins) => { const q = [[x0 + ins, y0 + ins], [x1 - ins, y0 + ins], [x1 - ins, y1 - ins], [x0 + ins, y1 - ins], [x0 + ins, y0 + ins]]; return q; };
      if (draw === 'islands') {
        const rad = 3, plate = [{ pts: loop(rad), r: loop(rad).map(() => rad) }];
        const rows = Math.max(1, Math.ceil((y1 - y0 - 2 * rad) / (1.6 * rad)));
        for (let i = 1; i < rows; i++) { const y = y0 + rad + ((y1 - y0 - 2 * rad) * i) / rows; plate.push({ pts: [[x0 + rad, y], [x1 - rad, y]], r: [rad, rad] }); }
        return { strokes: plate, blobs: [], cuts: walls, count, k, ks: Math.min(k, r) };
      }
      if (draw === 'whole') return { strokes: walls, blobs: [], count, k };
      const fr = loop(r);
      walls.push({ pts: fr, r: fr.map(() => r) });
      return { strokes: walls, blobs: [], count, k, clip: { x0, y0, x1, y1, k: 0.4 } };
    },
  };
})();
