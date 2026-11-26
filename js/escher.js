// Escher Tiles: the "Escher trick" behind Heesch's tiling types. Start from a lattice of squares or hexagons and
// replace every edge by one curve; as long as each edge is shared by the two tiles either side of it, the plane is
// still tiled — and if the curves are handed out by a symmetry rule, every tile is congruent to its neighbours.
// Each edge is drawn in its own frame (u along, v across) as v(u) = Σ cₖ sin(kπu) · sin²(πu): the envelope pins
// both ends to the lattice vertex and leaves it tangent to the straight edge, so neighbouring curves never cross
// at a corner. The edge rule picks the harmonics: *free* edges use every k (Heesch's T edge, translated whole),
// *S* edges only even k so v(1−u) = −v(u) (a C edge, 2-fold turn about its midpoint), *mirror* edges only odd k.
// The lattice rule picks which curve goes on which edge and which way round:
//   square · translation  horizontal and vertical edges carry two curves, always run left→right / bottom→top
//   square · glide        as above, but every other column of vertical edges is mirrored (TGTG)
//   square · 4-fold       one curve, every edge run from an even vertex (i+j even) to an odd one, so a quarter
//                         turn about any corner maps the tiling to itself
//   hex · translation     three curves, one per edge direction, run from the up-Y vertex to the down-Y vertex
//   hex · 3-fold          one curve on every edge, same orientation: a third of a turn about any vertex
// The tiles are the field: gap/2 minus the distance to the nearest edge, soft-min'd across the two nearest edges to
// round each corner. The border either snaps an unturned square grid to the frame (border edges left straight),
// keeps only the tiles that lie wholly inside it (so the edge of the piece is the tessellation itself — the side
// of the nearest edge tells which tile a point is in), or simply clips at the frame. Optional eye holes and an
// inner groove follow every tile.
(function () {
  const SP = (window.SP = window.SP || {});
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const D2R = Math.PI / 180;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function smin(a, b, k) { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function smax(a, b, k) { if (k <= 0) return Math.max(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }

  // One edge profile as a function of u in 0..1, peak |v| scaled to 1. `kind` picks the harmonic set.
  function makeProfile(kind, harmonics, rand) {
    const n = Math.max(1, Math.round(harmonics));
    const ks = [];
    for (let i = 1; i <= n; i++) ks.push(kind === 'S' ? 2 * i : kind === 'mirror' ? 2 * i - 1 : i);
    const cs = ks.map((k, i) => (rand() * 2 - 1) / Math.sqrt(k) + (i === 0 ? (rand() < 0.5 ? -0.6 : 0.6) : 0));
    const raw = (u) => { const e = Math.sin(Math.PI * u) ** 2; let v = 0; ks.forEach((k, i) => (v += cs[i] * Math.sin(k * Math.PI * u))); return v * e; };
    let m = 0;
    for (let i = 0; i <= 64; i++) m = Math.max(m, Math.abs(raw(i / 64)));
    return m > 1e-9 ? (u) => raw(u) / m : (u) => 0;
  }

  let cache = { key: null };

  SP.generators.escher = {
    id: 'escher',
    name: 'Escher Tiles',
    board: true,
    schema: [
      { group: 'Lattice' },
      { key: 'lattice', label: 'Symmetry', type: 'select', def: 'sq4', options: [['sqT', 'Square · translation'], ['sqG', 'Square · glide'], ['sq4', 'Square · 4-fold'], ['hexT', 'Hex · translation'], ['hex3', 'Hex · 3-fold']] },
      { key: 'size', label: 'Tile size (mm)', min: 10, max: 80, step: 0.5, def: 34, rand: [22, 48] },
      { key: 'rotate', label: 'Rotate °', min: -90, max: 90, step: 1, def: 0, rand: [-30, 30] },
      { key: 'border', label: 'Border', type: 'select', def: 'fit', options: [['fit', 'Fit squares to frame'], ['whole', 'Whole tiles only'], ['clip', 'Clip to frame']], randomize: false },
      { group: 'Edges' },
      { key: 'edge', label: 'Edge rule', type: 'select', def: 'S', options: [['free', 'Free (T)'], ['S', 'S-curve (C)'], ['mirror', 'Mirror']] },
      { key: 'harmonics', label: 'Wiggles', min: 1, max: 4, step: 1, def: 2, int: true, rand: [1, 3] },
      { key: 'amp', label: 'Bend %', min: 0, max: 34, step: 0.5, def: 24, rand: [14, 30] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 12, int: true, rand: [1, 9999] },
      { group: 'Details' },
      { key: 'eye', label: 'Eye hole (mm)', min: 0, max: 8, step: 0.1, def: 0, rand: [0, 3.5] },
      { key: 'groove', label: 'Groove inset (mm)', min: 0, max: 10, step: 0.1, def: 0, rand: [0, 4] },
      { key: 'grooveW', label: 'Groove width (mm)', min: 0.6, max: 4, step: 0.05, def: 1, rand: [0.8, 1.6] },
      { group: 'Finish' },
      { key: 'gap', label: 'Gap (mm)', min: 0.6, max: 8, step: 0.05, def: 2, rand: [1.2, 3.2] },
      { key: 'round', label: 'Corner round (mm)', min: 0, max: 6, step: 0.1, def: 1.5, rand: [0.5, 3] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 8 },
      { key: 'outerRound', label: 'Frame corner (mm)', min: 0, max: 40, step: 0.5, def: 6 },
    ],

    generateBoard(p, ctx) {
      const B = ctx.board;
      const m = Math.min(p.margin, Math.min(B.w, B.h) / 2 - 5);
      const x0 = m, y0 = m, W = B.w - 2 * m, H = B.h - 2 * m, cx = B.w / 2, cy = B.h / 2;
      const outline = (x, y) => { const r = Math.min(p.outerRound, W / 2, H / 2), qx = Math.abs(x - cx) - W / 2 + r, qy = Math.abs(y - cy) - H / 2 + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
      const hex = p.lattice === 'hexT' || p.lattice === 'hex3';
      // Fit only works for an unturned square grid; otherwise it falls back to whole tiles.
      const border = p.border === 'fit' && (hex || Math.abs(p.rotate) >= 0.5) ? 'whole' : p.border;

      const key = JSON.stringify([p.lattice, p.size, p.rotate, border, p.edge, p.harmonics, p.amp, p.seed, p.gap, p.round, p.eye, p.groove, p.grooveW, p.outerRound, B.w, B.h, m]);
      if (cache.key !== key) {
        const rand = rng(p.seed * 2654435761);
        const S = Math.max(4, p.size);
        const L = hex ? S / Math.sqrt(3) : S; // edge length: hex size is measured across the flats
        // The bend may not eat more than the tile can spare between two opposite bulges plus the gap; below
        // it is eased back further until no two edges pinch a tile narrower than gap + 1.2 mm.
        let A = clamp(p.amp / 100, 0, 0.34) * L;
        const nCurves = p.lattice === 'sqT' || p.lattice === 'sqG' ? 2 : p.lattice === 'hexT' ? 3 : 1;
        const curves = [];
        for (let c = 0; c < nCurves; c++) curves.push(makeProfile(p.edge, p.harmonics, rand));

        // Lattice built in its own frame about the board centre, then turned by `rotate`. A tile is whole when
        // every corner of its undeformed polygon lies inside the frame.
        const th = p.rotate * D2R, ct = Math.cos(th), st = Math.sin(th);
        let toBoard = (q) => [cx + q[0] * ct - q[1] * st, cy + q[0] * st + q[1] * ct];
        const corners = hex ? [0, 1, 2, 3, 4, 5].map((k) => [L * Math.cos((30 + 60 * k) * D2R), L * Math.sin((30 + 60 * k) * D2R)]) : [[-S / 2, -S / 2], [S / 2, -S / 2], [S / 2, S / 2], [-S / 2, S / 2]];
        const whole = (c) => corners.every((k) => { const q = toBoard([c[0] + k[0], c[1] + k[1]]); return outline(q[0], q[1]) <= 0.5; });
        const R = Math.hypot(W, H) / 2 + 2 * S;
        const edges = [], centres = [];
        const N = 28;
        // Each edge also records whether the tile on its left and on its right is kept (whole-tile border).
        const addEdge = (a, b, f, flip) => {
          const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
          const pts = [];
          for (let i = 0; i <= N; i++) {
            const u = i / N, v = A * f(u) * (flip ? -1 : 1);
            pts.push(toBoard([a[0] + dx * u + nx * v, a[1] + dy * u + ny * v]));
          }
          const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, h = S / 2; // apothem: S/2 for both lattices
          edges.push({ pts, kl: whole([mx + nx * h, my + ny * h]), kr: whole([mx - nx * h, my - ny * h]) });
        };

        for (let tries = 0; ; tries++) {
        edges.length = 0; centres.length = 0;
        if (border === 'fit') {
          // Fitted: whole columns and rows snapped to the frame (cells may stretch a little), and the edges that
          // lie on the frame are left out, so border tiles end on the straight frame instead of shedding slivers.
          const cols = Math.max(1, Math.round(W / S)), rows = Math.max(1, Math.round(H / S));
          const cw = W / cols, ch = H / rows;
          toBoard = (q) => q;
          const at = (q) => [x0 + q[0] * cw, y0 + q[1] * ch];
          for (let j = 0; j <= rows; j++)
            for (let i = 0; i <= cols; i++) {
              if (i < cols && j < rows) centres.push(at([i + 0.5, j + 0.5]));
              const even = ((i + j) & 1) === 0;
              if (i < cols && j > 0 && j < rows) {
                if (p.lattice === 'sq4' && !even) addEdge(at([i + 1, j]), at([i, j]), curves[0]);
                else addEdge(at([i, j]), at([i + 1, j]), curves[0]);
              }
              if (j < rows && i > 0 && i < cols) {
                if (p.lattice === 'sq4') { if (even) addEdge(at([i, j]), at([i, j + 1]), curves[0]); else addEdge(at([i, j + 1]), at([i, j]), curves[0]); }
                else addEdge(at([i, j]), at([i, j + 1]), curves[1], p.lattice === 'sqG' && (i & 1) === 1);
              }
            }
        } else if (!hex) {
          const n = Math.ceil(R / S) + 1;
          for (let j = -n; j <= n; j++)
            for (let i = -n; i <= n; i++) {
              const P = [i * S, j * S], PR = [(i + 1) * S, j * S], PU = [i * S, (j + 1) * S], c = [(i + 0.5) * S, (j + 0.5) * S];
              centres.push({ c, b: toBoard(c) });
              if (p.lattice === 'sq4') {
                // Run every edge from its even vertex to its odd one.
                const even = ((i + j) & 1) === 0;
                if (even) { addEdge(P, PR, curves[0]); addEdge(P, PU, curves[0]); }
                else { addEdge(PR, P, curves[0]); addEdge(PU, P, curves[0]); }
              } else {
                addEdge(P, PR, curves[0]);
                addEdge(P, PU, curves[1], p.lattice === 'sqG' && (i & 1) === 1);
              }
            }
        } else {
          // Pointy-top honeycomb: centres on rows 1.5 L apart, odd rows shifted half a tile. Each hexagon adds
          // the three edges that leave its up-Y vertices (k = 1, 3, 5 at 90°, 210°, 330°) toward k = 0 and 2;
          // the other three come from its neighbours, so every edge is drawn once, always up-Y → down-Y.
          const nj = Math.ceil(R / (1.5 * L)) + 1, ni = Math.ceil(R / S) + 1;
          const vert = (c, k) => [c[0] + corners[k][0], c[1] + corners[k][1]];
          const cv = (cls) => curves[p.lattice === 'hexT' ? cls : 0];
          for (let j = -nj; j <= nj; j++)
            for (let i = -ni; i <= ni; i++) {
              const c = [(i + ((j & 1) ? 0.5 : 0)) * S, j * 1.5 * L];
              centres.push({ c, b: toBoard(c) });
              const v0 = vert(c, 0), v1 = vert(c, 1), v2 = vert(c, 2), v5 = vert(c, 5);
              addEdge(v1, v0, cv(2));
              addEdge(v1, v2, cv(1));
              addEdge(v5, v0, cv(0));
            }
        }
        // Clearance check on the edges round the board centre (the lattice repeats every two cells, so these
        // hold every edge class). Points of two edges may only come closer than `need` when both sit within
        // r0 of a vertex the edges share — that is just the tile's corner, which the rounding takes care of.
        const need = p.gap + 1.2, r0 = p.gap + 2;
        const pick = edges.filter((e) => { const q = e.pts[N >> 1]; return Math.hypot(q[0] - cx, q[1] - cy) < 1.6 * S; });
        const box = (P) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const q of P) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; };
        const boxes = pick.map((e) => box(e.pts));
        let ok = true;
        for (let a = 0; a < pick.length && ok; a++)
          for (let b = a + 1; b < pick.length && ok; b++) {
            const ba = boxes[a], bb = boxes[b];
            if (ba[0] - bb[2] > need || bb[0] - ba[2] > need || ba[1] - bb[3] > need || bb[1] - ba[3] > need) continue;
            const P = pick[a].pts, Q = pick[b].pts;
            const shared = [P[0], P[N]].filter((v) => Math.hypot(v[0] - Q[0][0], v[1] - Q[0][1]) < 1e-6 || Math.hypot(v[0] - Q[N][0], v[1] - Q[N][1]) < 1e-6);
            for (let i = 0; i <= N && ok; i++)
              for (let j = 0; j <= N; j++) {
                if (Math.hypot(P[i][0] - Q[j][0], P[i][1] - Q[j][1]) >= need) continue;
                if (shared.some((v) => Math.hypot(P[i][0] - v[0], P[i][1] - v[1]) < r0 && Math.hypot(Q[j][0] - v[0], Q[j][1] - v[1]) < r0)) continue;
                ok = false;
                break;
              }
          }
        if (ok || tries >= 12 || A < 0.5) break;
        A *= 0.85;
        }

        // Bin segments by `bs` mm; segments far outside the frame are never needed.
        const reach = Math.max(p.gap / 2 + p.round + 1.5, p.groove > 0 ? p.gap / 2 + p.groove + p.grooveW + 1 : 0);
        const bs = Math.max(reach, S / 6), bins = new Map(), segs = [];
        const lim = Math.max(reach, S) + A + 4; // whole-tile mode needs the true nearest edge just outside the frame
        const near = (q) => Math.abs(q[0] - cx) < W / 2 + lim && Math.abs(q[1] - cy) < H / 2 + lim;
        edges.forEach((e, id) => {
          for (let i = 0; i + 1 < e.pts.length; i++) {
            const a = e.pts[i], b = e.pts[i + 1];
            if (!near(a) && !near(b)) continue;
            const si = segs.length;
            segs.push([a[0], a[1], b[0], b[1], id, e.kl, e.kr]);
            const bi0 = Math.floor(Math.min(a[0], b[0]) / bs), bi1 = Math.floor(Math.max(a[0], b[0]) / bs);
            const bj0 = Math.floor(Math.min(a[1], b[1]) / bs), bj1 = Math.floor(Math.max(a[1], b[1]) / bs);
            for (let bj = bj0; bj <= bj1; bj++) for (let bi = bi0; bi <= bi1; bi++) { const k = bi + ',' + bj; (bins.get(k) || bins.set(k, []).get(k)).push(si); }
          }
        });
        // Eyes only in whole tiles, and never wider than the tile can hold.
        const eyeR = Math.min(p.eye, Math.max(0, L * (hex ? 0.5 : 0.32) - A * 0.5 - p.gap));
        const es = Math.max(S, 4), ebins = new Map();
        let count = 0;
        for (const t of centres) {
          const c = t.b || t, ok = t.b ? whole(t.c) : true;
          if (border === 'whole' ? ok : outline(c[0], c[1]) < 0) count++;
          if (eyeR > 0.3 && ok) {
            const k = Math.floor(c[0] / es) + ',' + Math.floor(c[1] / es);
            (ebins.get(k) || ebins.set(k, []).get(k)).push(c);
          }
        }
        cache = { key, segs, bins, bs, reach, count, eyeR, ebins, es, A };
      }
      const { segs, bins, bs, reach, count, eyeR, ebins, es, A } = cache;
      const g = p.gap / 2, kr = p.round;
      const gw = Math.max(0.6, p.grooveW) / 2, gc = p.groove > 0 ? g + p.groove + gw : 0;
      const W2 = border === 'whole';

      const evalFn = (x, y) => {
        const o = outline(x, y);
        if (o > (W2 ? A + 3 : 2)) return o;
        // Nearest two distinct edges. Whole-tile mode must also know which side of the nearest edge the point
        // is on, even deep inside a tile, so it widens the search ring until the nearest edge is certain.
        const bi = Math.floor(x / bs), bj = Math.floor(y / bs);
        let d1 = Infinity, id1 = -1, d2 = Infinity, s1 = null, side = 0;
        const maxRing = W2 ? 8 : 1;
        for (let ring = 1; ring <= maxRing; ring++) {
          for (let jj = bj - ring; jj <= bj + ring; jj++)
            for (let ii = bi - ring; ii <= bi + ring; ii++) {
              if (ring > 1 && Math.abs(jj - bj) < ring && Math.abs(ii - bi) < ring) continue;
              const Lb = bins.get(ii + ',' + jj);
              if (!Lb) continue;
              for (const si of Lb) {
                const s = segs[si];
                const dx = s[2] - s[0], dy = s[3] - s[1], L2 = dx * dx + dy * dy;
                const t = L2 > 1e-12 ? clamp(((x - s[0]) * dx + (y - s[1]) * dy) / L2, 0, 1) : 0;
                const d = Math.hypot(x - (s[0] + dx * t), y - (s[1] + dy * t));
                if (s[4] === id1) { if (d < d1) { d1 = d; s1 = s; } }
                else if (d < d1) { d2 = d1; d1 = d; id1 = s[4]; s1 = s; }
                else if (d < d2) d2 = d;
              }
            }
          if (d1 <= ring * bs) break;
        }
        let f;
        if (W2) {
          if (!s1) return Math.max(o, 1);
          side = (s1[2] - s1[0]) * (y - s1[1]) - (s1[3] - s1[1]) * (x - s1[0]) > 0 ? s1[5] : s1[6];
          const d = d2 < Infinity ? smin(d1, d2, kr) : d1;
          if (!side) return g + d1;
          f = g - Math.min(d, reach);
          if (gc > 0) f = Math.max(f, gw - Math.abs(d - gc));
        } else {
          const d = d1 > reach ? reach : d2 < Infinity ? smin(d1, d2, kr) : d1;
          f = smax(g - d, o, Math.min(kr, g) * 0.5 + 0.2);
          // Groove: a ring cut at a fixed inset from the tile edge (or the frame, where the frame is nearer).
          if (gc > 0) { const dd = Math.min(d, -o); f = Math.max(f, gw - Math.abs(dd - gc)); }
        }
        if (eyeR > 0) {
          const ei = Math.floor(x / es), ej = Math.floor(y / es);
          for (let jj = ej - 1; jj <= ej + 1; jj++)
            for (let ii = ei - 1; ii <= ei + 1; ii++) {
              const E = ebins.get(ii + ',' + jj);
              if (E) for (const c of E) f = Math.max(f, eyeR - Math.hypot(x - c[0], y - c[1]));
            }
        }
        return f;
      };
      const pad = 3 + (W2 ? A : 0);
      return { evalFn, domain: { x0: x0 - pad, y0: y0 - pad, x1: x0 + W + pad, y1: y0 + H + pad }, count };
    },
  };
})();
