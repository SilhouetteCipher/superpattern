// Hat Monotile: the aperiodic "einstein" of Smith, Myers, Kaplan & Goodman-Strauss (2023). One 13-sided
// polykite (eight kites of the hexagonal kite grid) tiles the plane, but never periodically. The tiling is
// grown by the paper's metatile substitution: hats gather into four clusters, H (three hats round one
// mirrored hat), T (a lone hat), P and F (pairs), abstracted as a hexagon, triangle, parallelogram and
// pentagon. Twenty-nine metatiles are glued edge to edge into a patch by a fixed list of matching rules,
// and that patch is cut into the next level's H (10), T (1), P (5) and F (6) — each level about φ⁴ ≈ 6.85
// times more hats. Supertiles are built once, the board is laid over the middle of an H supertile big enough
// to cover it (rotated, and nudged by the seed to show a different neighbourhood), and the tree is walked
// down to the hats with culling. Every hat edge is split into kite-edge pieces; a piece whose neighbour
// across it belongs to the same merged cluster (level-1 metatile or higher supertile) is dropped, so
// grooves can outline single hats or whole clusters. A filter can raise only the mirrored hats (about one
// in seven, sparse islands), cut them out as holes, or keep only H or only T/P/F clusters. The field is
// the rep-tile rule: half the groove width minus the distance to the nearest edge, soft-min across the two
// nearest edge lines to round every corner, clipped by the plate — as raised hats or as a lattice of ribs.
//
// The metatile outlines, gluing rules and patch cutting follow hatviz, Copyright (c) 2023, Craig S. Kaplan,
// BSD 3-Clause License (https://github.com/isohedral/hatviz/blob/main/LICENSE): redistribution with or
// without modification is permitted provided this notice is retained; the software is provided "as is",
// without warranty of any kind.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180, hr3 = Math.sqrt(3) / 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function smin(a, b, k) { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function smax(a, b, k) { if (k <= 0) return Math.max(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
  function inPoly(P, x, y) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }
    return c;
  }

  // Affine maps [a, b, c, d, e, f]: x' = a·x + b·y + c, y' = d·x + e·y + f.
  const mul = (A, B) => [A[0] * B[0] + A[1] * B[3], A[0] * B[1] + A[1] * B[4], A[0] * B[2] + A[1] * B[5] + A[2],
    A[3] * B[0] + A[4] * B[3], A[3] * B[1] + A[4] * B[4], A[3] * B[2] + A[4] * B[5] + A[5]];
  const inv = (T) => { const det = T[0] * T[4] - T[1] * T[3]; return [T[4] / det, -T[1] / det, (T[1] * T[5] - T[2] * T[4]) / det, -T[3] / det, T[0] / det, (T[2] * T[3] - T[0] * T[5]) / det]; };
  const trans = (x, y) => [1, 0, x, 0, 1, y];
  const rot = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0];
  const rotAbout = (p, a) => mul(trans(p[0], p[1]), mul(rot(a), trans(-p[0], -p[1])));
  const tp = (T, p) => [T[0] * p[0] + T[1] * p[1] + T[2], T[3] * p[0] + T[4] * p[1] + T[5]];
  const add = (p, q) => [p[0] + q[0], p[1] + q[1]], sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
  // Rotation + scale taking segment p1→q1 onto p2→q2.
  const seg = (p, q) => [q[0] - p[0], p[1] - q[1], p[0], q[1] - p[1], q[0] - p[0], p[1]];
  const matchTwo = (p1, q1, p2, q2) => mul(seg(p2, q2), inv(seg(p1, q1)));
  function intersect(p1, q1, p2, q2) {
    const d = (q2[1] - p2[1]) * (q1[0] - p1[0]) - (q2[0] - p2[0]) * (q1[1] - p1[1]);
    const u = ((q2[0] - p2[0]) * (p1[1] - p2[1]) - (q2[1] - p2[1]) * (p1[0] - p2[0])) / d;
    return [p1[0] + u * (q1[0] - p1[0]), p1[1] + u * (q1[1] - p1[1])];
  }

  // The hat on the triangular lattice (hexagon centres at integer hex coordinates).
  const hexPt = (x, y) => [x + 0.5 * y, hr3 * y];
  const HAT = [hexPt(0, 0), hexPt(-1, -1), hexPt(0, -2), hexPt(2, -2), hexPt(2, -1), hexPt(4, -2), hexPt(5, -1),
    hexPt(4, 0), hexPt(3, 0), hexPt(2, 2), hexPt(0, 3), hexPt(0, 2), hexPt(-1, 2)];
  let HAT_SPAN = 0;
  for (const a of HAT) for (const b of HAT) HAT_SPAN = Math.max(HAT_SPAN, Math.hypot(a[0] - b[0], a[1] - b[1]));
  const HATG = { hat: true };

  const meta = (kind, shape) => ({ kind, shape, kids: [] });
  const at = (m, i, v) => tp(m.kids[i].T, m.kids[i].g.shape[v]);
  function recentre(m) {
    let cx = 0, cy = 0;
    for (const p of m.shape) { cx += p[0]; cy += p[1]; }
    cx /= m.shape.length; cy /= m.shape.length;
    m.shape = m.shape.map((p) => [p[0] - cx, p[1] - cy]);
    const M = trans(-cx, -cy);
    for (const k of m.kids) k.T = mul(M, k.T);
  }
  // Level-1 metatiles: the hat clusters, hats at half scale.
  function initial() {
    const H = meta('H', [[0, 0], [4, 0], [4.5, hr3], [2.5, 5 * hr3], [1.5, 5 * hr3], [-0.5, hr3]]);
    H.kids.push({ T: matchTwo(HAT[5], HAT[7], H.shape[5], H.shape[0]), g: HATG });
    H.kids.push({ T: matchTwo(HAT[9], HAT[11], H.shape[1], H.shape[2]), g: HATG });
    H.kids.push({ T: matchTwo(HAT[5], HAT[7], H.shape[3], H.shape[4]), g: HATG });
    H.kids.push({ T: mul(trans(2.5, hr3), mul([-0.5, -hr3, 0, hr3, -0.5, 0], [0.5, 0, 0, 0, -0.5, 0])), g: HATG }); // the mirrored hat
    const T = meta('T', [[0, 0], [3, 0], [1.5, 3 * hr3]]);
    T.kids.push({ T: [0.5, 0, 0.5, 0, 0.5, hr3], g: HATG });
    const pair = () => [{ T: [0.5, 0, 1.5, 0, 0.5, hr3], g: HATG }, { T: mul(trans(0, 2 * hr3), mul([0.5, hr3, 0, -hr3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])), g: HATG }];
    const P = meta('P', [[0, 0], [4, 0], [3, 2 * hr3], [-1, 2 * hr3]]);
    P.kids.push(...pair());
    const F = meta('F', [[0, 0], [3, 0], [3.5, hr3], [3, 2 * hr3], [-1, 2 * hr3]]);
    F.kids.push(...pair());
    return { H, T, P, F };
  }
  // The 29-metatile patch: each rule glues a new metatile to an edge of one already placed.
  const RULES = [['H'], [0, 0, 'P', 2], [1, 0, 'H', 2], [2, 0, 'P', 2], [3, 0, 'H', 2], [4, 4, 'P', 2], [0, 4, 'F', 3],
    [2, 4, 'F', 3], [4, 1, 3, 2, 'F', 0], [8, 3, 'H', 0], [9, 2, 'P', 0], [10, 2, 'H', 0], [11, 4, 'P', 2],
    [12, 0, 'H', 2], [13, 0, 'F', 3], [14, 2, 'F', 1], [15, 3, 'H', 4], [8, 2, 'F', 1], [17, 3, 'H', 0],
    [18, 2, 'P', 0], [19, 2, 'H', 2], [20, 4, 'F', 3], [20, 0, 'P', 2], [22, 0, 'H', 2], [23, 4, 'F', 3],
    [23, 0, 'F', 3], [16, 0, 'P', 2], [9, 4, 0, 2, 'T', 2], [4, 0, 'F', 3]];
  function patchOf(S) {
    const pt = meta('patch', []);
    for (const r of RULES) {
      if (r.length === 1) { pt.kids.push({ T: [1, 0, 0, 0, 1, 0], g: S[r[0]] }); continue; }
      let P, Q, g, v;
      if (r.length === 4) {
        const ch = pt.kids[r[0]], poly = ch.g.shape;
        P = tp(ch.T, poly[(r[1] + 1) % poly.length]); Q = tp(ch.T, poly[r[1]]); g = S[r[2]]; v = r[3];
      } else {
        P = at(pt, r[2], r[3]); Q = at(pt, r[0], r[1]); g = S[r[4]]; v = r[5];
      }
      pt.kids.push({ T: matchTwo(g.shape[v], g.shape[(v + 1) % g.shape.length], P, Q), g });
    }
    return pt;
  }
  // Cut the patch into the next level's four metatiles.
  function nextLevel(S) {
    const pt = patchOf(S);
    const bps1 = at(pt, 8, 2), bps2 = at(pt, 21, 2);
    const rbps = tp(rotAbout(bps1, (-2 * Math.PI) / 3), bps2);
    const p72 = at(pt, 7, 2), p252 = at(pt, 25, 2);
    const llc = intersect(bps1, rbps, at(pt, 6, 2), p72);
    let w = sub(at(pt, 6, 2), llc);
    const hO = [llc, bps1];
    w = tp(rot(-Math.PI / 3), w);
    hO.push(add(hO[1], w));
    hO.push(at(pt, 14, 2));
    w = tp(rot(-Math.PI / 3), w);
    hO.push(sub(hO[3], w));
    hO.push(at(pt, 6, 2));
    const take = (kind, shape, idx) => { const m = meta(kind, shape); for (const i of idx) m.kids.push({ T: pt.kids[i].T, g: pt.kids[i].g }); return m; };
    const H = take('H', hO, [0, 9, 16, 27, 26, 6, 1, 8, 10, 15]);
    const P = take('P', [p72, add(p72, sub(bps1, llc)), bps1, llc], [7, 2, 3, 4, 28]);
    const F = take('F', [bps2, at(pt, 24, 2), at(pt, 25, 0), p252, add(p252, sub(llc, bps1))], [21, 20, 22, 23, 24, 25]);
    const A = hO[2], B = add(hO[1], sub(hO[4], hO[5]));
    const T = take('T', [B, tp(rotAbout(B, -Math.PI / 3), A), A], [11]);
    for (const m of [H, T, P, F]) recentre(m);
    return { H, T, P, F };
  }
  const LEVELS = [];
  function level(n) {
    if (!LEVELS.length) { const S = initial(); for (const m of Object.values(S)) recentre(m); LEVELS.push(S); }
    while (LEVELS.length < n) LEVELS.push(nextLevel(LEVELS[LEVELS.length - 1]));
    return LEVELS[n - 1];
  }
  // Inscribed radius of a metatile outline about its centre (origin after recentring).
  function inradius(shape) {
    let d = Infinity;
    for (let i = 0; i < shape.length; i++) {
      const a = shape[i], b = shape[(i + 1) % shape.length], dx = b[0] - a[0], dy = b[1] - a[1];
      const t = clamp((-a[0] * dx - a[1] * dy) / (dx * dx + dy * dy), 0, 1);
      d = Math.min(d, Math.hypot(a[0] + dx * t, a[1] + dy * t));
    }
    return d;
  }

  let cache = { key: null };

  SP.generators.hat = {
    id: 'hat',
    name: 'Hat Monotile',
    board: true,
    schema: [
      { group: 'Tiling' },
      { key: 'size', label: 'Hat size (mm)', min: 8, max: 80, step: 0.5, def: 24, rand: [15, 36] },
      { key: 'rotate', label: 'Rotate °', min: -180, max: 180, step: 0.5, def: 0, rand: [-180, 180] },
      { key: 'seed', label: 'Seed (where in the tiling)', min: 1, max: 9999, step: 1, def: 1, int: true, rand: [1, 9999] },
      { key: 'merge', label: 'Merge clusters', type: 'select', def: '0', options: [['0', 'Single hats'], ['1', 'Hat clusters (H, T, P, F)'], ['2', 'Supertiles']] },
      { key: 'show', label: 'Raise', type: 'select', def: 'all', options: [['all', 'Every hat'], ['mirror', 'Mirrored hats only'], ['holes', 'Mirrored hats cut out'], ['h', 'H clusters only'], ['tpf', 'T, P and F clusters only']] },
      { group: 'Plate' },
      { key: 'shape', label: 'Outline', type: 'select', def: 'square', options: [['square', 'Rounded square'], ['circle', 'Circle']] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 8 },
      { key: 'frame', label: 'Frame bar (mm)', min: 0, max: 20, step: 0.1, def: 0, rand: [0, 4] },
      { group: 'Finish' },
      { key: 'draw', label: 'Draw', type: 'select', def: 'cells', options: [['cells', 'Hats'], ['lines', 'Lattice']] },
      { key: 'gap', label: 'Groove width (mm)', min: 0.6, max: 10, step: 0.05, def: 1.6, rand: [1.1, 2.8] },
      { key: 'round', label: 'Corner round (mm)', min: 0, max: 12, step: 0.1, def: 1.2, rand: [0.4, 2.6] },
      { key: 'fieldGain', label: 'Points → widen grooves', min: -1, max: 2, step: 0.01, def: 0.8 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const m = Math.min(p.margin, Math.min(B.w, B.h) / 2 - 5);
      const x0 = m, y0 = m, W = B.w - 2 * m, Hh = B.h - 2 * m, cx = B.w / 2, cy = B.h / 2;
      const R = Math.min(W, Hh) / 2;
      const outline = p.shape === 'circle'
        ? (x, y) => Math.hypot(x - cx, y - cy) - R
        : (x, y) => { const r = Math.min(6, W / 2, Hh / 2), qx = Math.abs(x - cx) - W / 2 + r, qy = Math.abs(y - cy) - Hh / 2 + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
      const g = Math.max(0.3, p.gap / 2), kr = p.round, F = p.frame;
      const size = Math.max(4, p.size), mergeLv = clamp(Math.round(+p.merge || 0), 0, 2), show = p.show || 'all';
      const key = JSON.stringify([size, p.rotate, p.seed, mergeLv, show, p.shape, p.margin, B.w, B.h]);
      if (cache.key !== key) {
        const rand = rng(p.seed * 2654435761);
        // Hats sit at half scale in level-1 units; scale so a hat's longest span is `size` mm.
        const k = size / (0.5 * HAT_SPAN);
        const half = Math.hypot(W, Hh) / 2 + 2;
        const offR = 0.6 * half;
        // Smallest H supertile whose (inscribed radius − a hat of slack) covers the board plus the seed nudge.
        let L = 1;
        while (L < 9 && inradius(level(L).H.shape) * k - size * 1.5 < half + offR) L++;
        const top = level(L).H;
        const a = p.rotate * D2R, oa = rand() * 2 * Math.PI, or = Math.sqrt(rand()) * offR;
        // Board centre maps to a point `or` away from the supertile's centre.
        const T0 = mul(trans(cx, cy), mul([k * Math.cos(a), -k * Math.sin(a), 0, k * Math.sin(a), k * Math.cos(a), 0], trans(-(or / k) * Math.cos(oa), -(or / k) * Math.sin(oa))));
        const bx0 = x0 - size, by0 = y0 - size, bx1 = x0 + W + size, by1 = y0 + Hh + size;
        const hats = [];
        let nodeId = 0;
        // Walk down the supertile tree. `anc` collects node ids from the hat's own cluster upward.
        const walk = (node, M, anc) => {
          let X0 = Infinity, X1 = -Infinity, Y0 = Infinity, Y1 = -Infinity;
          for (const v of node.shape) { const q = tp(M, v); X0 = Math.min(X0, q[0]); X1 = Math.max(X1, q[0]); Y0 = Math.min(Y0, q[1]); Y1 = Math.max(Y1, q[1]); }
          const pad = size * 1.2;
          if (X1 + pad < bx0 || X0 - pad > bx1 || Y1 + pad < by0 || Y0 - pad > by1) return;
          const id = nodeId++, a2 = [id].concat(anc);
          for (const ch of node.kids) {
            const M2 = mul(M, ch.T);
            if (!ch.g.hat) { walk(ch.g, M2, a2); continue; }
            const P = HAT.map((v) => tp(M2, v));
            let hx0 = Infinity, hx1 = -Infinity, hy0 = Infinity, hy1 = -Infinity, sx = 0, sy = 0;
            for (const q of P) { hx0 = Math.min(hx0, q[0]); hx1 = Math.max(hx1, q[0]); hy0 = Math.min(hy0, q[1]); hy1 = Math.max(hy1, q[1]); sx += q[0]; sy += q[1]; }
            if (hx1 < bx0 || hx0 > bx1 || hy1 < by0 || hy0 > by1) continue;
            const mirror = M2[0] * M2[4] - M2[1] * M2[3] < 0;
            const kind = node.kind;
            let on = show === 'all' ? true : show === 'mirror' ? mirror : show === 'holes' ? !mirror : show === 'h' ? kind === 'H' : kind !== 'H';
            // Sparse filters: a raised hat whose centre is off the plate would only leave a clipped sliver.
            if (on && show !== 'all' && show !== 'holes' && outline(sx / 13, sy / 13) > -p.frame - size * 0.1) on = false;
            hats.push({ P, bb: [hx0, hy0, hx1, hy1], c: [sx / 13, sy / 13], group: mergeLv === 0 ? -1 - hats.length : a2[mergeLv - 1], on });
          }
        };
        walk(top, T0, []);
        // Hats binned by bounding box, for "which hat is here?".
        const hs = size, hb = new Map();
        hats.forEach((h, hi) => {
          for (let bj = Math.floor(h.bb[1] / hs); bj <= Math.floor(h.bb[3] / hs); bj++)
            for (let bi = Math.floor(h.bb[0] / hs); bi <= Math.floor(h.bb[2] / hs); bi++) { const kk = bi + ',' + bj; (hb.get(kk) || hb.set(kk, []).get(kk)).push(hi); }
        });
        const hatAt = (x, y) => {
          const L2 = hb.get(Math.floor(x / hs) + ',' + Math.floor(y / hs));
          if (L2) for (const hi of L2) { const h = hats[hi]; if (x >= h.bb[0] && x <= h.bb[2] && y >= h.bb[1] && y <= h.bb[3] && inPoly(h.P, x, y)) return hi; }
          return -1;
        };
        // Edge pieces (one kite edge or less). A piece is kept once, and only where it parts two hats that
        // aren't merged; edges between two hidden hats are dropped too. Collinear pieces share a line id so
        // the soft-min rounds real corners only.
        const unit = 0.5 * k; // lattice spacing in mm
        const lineIds = new Map(), segs = [];
        hats.forEach((h, hi) => {
          for (let i = 0; i < 13; i++) {
            const A = h.P[i], Bv = h.P[(i + 1) % 13], len = Math.hypot(Bv[0] - A[0], Bv[1] - A[1]);
            const n = Math.max(1, Math.round(len / unit));
            const nx = (Bv[1] - A[1]) / len, ny = -(Bv[0] - A[0]) / len;
            let ang = Math.atan2(Bv[1] - A[1], Bv[0] - A[0]);
            if (ang < 0) ang += Math.PI;
            if (ang >= Math.PI - 1e-5) ang = 0;
            const off = -Math.sin(ang) * A[0] + Math.cos(ang) * A[1];
            const lk = Math.round(ang * 2e4) + ':' + Math.round(off * 200);
            if (!lineIds.has(lk)) lineIds.set(lk, lineIds.size);
            for (let s = 0; s < n; s++) {
              const t0 = s / n, t1 = (s + 1) / n, tm = (t0 + t1) / 2;
              const mx = A[0] + (Bv[0] - A[0]) * tm, my = A[1] + (Bv[1] - A[1]) * tm, e = unit * 0.12;
              // The neighbour is whichever hat is on the far side (try both normals: winding varies with mirroring).
              let j = hatAt(mx + nx * e, my + ny * e);
              if (j === hi) j = hatAt(mx - nx * e, my - ny * e);
              if (j !== -1 && j < hi) continue;
              const o = hats[j] || null;
              if (o && o.on === h.on && (!h.on || o.group === h.group)) continue;
              if (!o && !h.on) continue;
              segs.push([A[0] + (Bv[0] - A[0]) * t0, A[1] + (Bv[1] - A[1]) * t0, A[0] + (Bv[0] - A[0]) * t1, A[1] + (Bv[1] - A[1]) * t1, lineIds.get(lk)]);
            }
          }
        });
        const seen = new Set();
        let count = 0;
        for (const h of hats) if (h.on && !seen.has(h.group) && outline(h.c[0], h.c[1]) < -F) { seen.add(h.group); count++; }
        const bs = Math.max(5, 2 * (g * 3 + kr) + 2), bins = new Map();
        segs.forEach((s, si) => {
          const bi0 = Math.floor(Math.min(s[0], s[2]) / bs), bi1 = Math.floor(Math.max(s[0], s[2]) / bs);
          const bj0 = Math.floor(Math.min(s[1], s[3]) / bs), bj1 = Math.floor(Math.max(s[1], s[3]) / bs);
          for (let bj = bj0; bj <= bj1; bj++) for (let bi = bi0; bi <= bi1; bi++) { const kk = bi + ',' + bj; (bins.get(kk) || bins.set(kk, []).get(kk)).push(si); }
        });
        cache = { key, segs, bins, bs, count, hats, hatAt, level: L };
      }
      const { segs, bins, bs, count, hats, hatAt } = cache;
      const reach = bs;
      // Two smallest distances to edge pieces on two different lines.
      const nearestTwo = (x, y) => {
        const bi = Math.floor(x / bs), bj = Math.floor(y / bs);
        let e1 = Infinity, id1 = -1, e2 = Infinity;
        for (let jj = bj - 1; jj <= bj + 1; jj++)
          for (let ii = bi - 1; ii <= bi + 1; ii++) {
            const L = bins.get(ii + ',' + jj);
            if (!L) continue;
            for (const si of L) {
              const s = segs[si];
              const dx = s[2] - s[0], dy = s[3] - s[1], L2 = dx * dx + dy * dy;
              const t = L2 > 1e-12 ? clamp(((x - s[0]) * dx + (y - s[1]) * dy) / L2, 0, 1) : 0;
              const e = Math.hypot(x - (s[0] + dx * t), y - (s[1] + dy * t));
              if (s[4] === id1) { if (e < e1) e1 = e; }
              else if (e < e1) { e2 = e1; e1 = e; id1 = s[4]; }
              else if (e < e2) e2 = e;
            }
          }
        return [e1, e2];
      };
      const lattice = p.draw === 'lines';
      const filtered = (p.show || 'all') !== 'all';
      const warp = points.length && p.fieldGain ? (x, y) => clamp(1 + p.fieldGain * fieldAt(x, y), 0.3, 4) : null;
      const evalFn = (x, y) => {
        const o = outline(x, y);
        if (o > 2) return o;
        const inner = o + F;
        const gl = warp ? g * warp(x, y) : g;
        const [d1, d2] = nearestTwo(x, y);
        const e1 = d1 - gl, e2 = d2 - gl;
        const e = e1 > reach ? reach : e2 < Infinity ? smin(e1, e2, kr) : e1;
        if (lattice) {
          const band = F > 0 ? Math.max(o, -inner) : 1e9;
          return Math.max(smin(e, band, Math.min(kr, g) * 0.5 + 0.2), o);
        }
        let v = -e;
        // Hidden hats: positive everywhere, meeting −e at the groove's centre line.
        if (filtered) { const hi = hatAt(x, y); if (hi >= 0 && !hats[hi].on) v = Math.max(e, -gl) + 2 * gl; }
        return smax(v, inner + (F > 0 ? g : 0), Math.min(kr, g) * 0.5 + 0.2);
      };
      const pad = 3;
      return { evalFn, domain: { x0: x0 - pad, y0: y0 - pad, x1: x0 + W + pad, y1: y0 + Hh + pad }, count };
    },
  };
  SP.hatTiling = { level, HAT }; // exposed for testing
})();
