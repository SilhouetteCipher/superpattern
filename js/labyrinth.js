// Labyrinth: unicursal (single-path) labyrinths of the classical, one-axis kind, built from a level
// sequence as in Tony Phillips' topology of labyrinths. Circuits are numbered 1 (outermost) to n
// (innermost); 0 is the outside and n + 1 the goal. The path visits every circuit once, in the order of
// the sequence (the Cretan seven-circuit labyrinth is 0 3 2 1 4 7 6 5 8), running all the way round
// each circuit and turning back at the axis, alternately on its right and left. On each side of the axis
// the turns are arcs joining two levels; a sequence is a valid labyrinth exactly when the arcs on each
// side never cross (a meander), so odd and even levels alternate. Turns nest: an arc that encloses
// others sits nearer the axis, and its corners are concentric with those of its first and last child,
// so every wall keeps the same thickness. Corners are true circles tangent to the circuits and to the
// straight apex runs beside the axis, so the path is G1 throughout. The labyrinth can be round or fill
// the board as a rounded rectangle (circuits are exact offsets of a core rectangle). Drawn as walls, a
// solid plate has the path and the goal carved out of it (a finger labyrinth); drawn as a path, the
// corridor itself is the shape.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3; // narrowest half-width (mm): 0.6 mm wide

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Do arcs (a, b) and (c, d) on one side cross? Exactly one of c, d strictly inside (a, b).
  const crosses = (lo, hi, c, d) => ((c > lo && c < hi) !== (d > lo && d < hi));
  const okOn = (arcs, a, b) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    for (const [c, d] of arcs) if (crosses(lo, hi, c, d)) return false;
    return true;
  };

  // Generalised classical sequence (n = 3, 7, 11 …): 0, m+1 … 1, m+2, n … m+3, n+1 with n = 2m + 3.
  function classical(n) {
    const m = (n - 3) / 2, s = [0];
    for (let k = m + 1; k >= 1; k--) s.push(k);
    s.push(m + 2);
    for (let k = n; k >= m + 3; k--) s.push(k);
    s.push(n + 1);
    return s;
  }

  // Random meander: depth-first search over level orders whose arcs never cross on either side.
  // `reach` < 1 prefers short jumps between circuits; 1 makes every jump equally likely.
  function randomSeq(n, rand, reach) {
    const seq = [0], used = new Uint8Array(n + 2), arcs = [[], []];
    used[0] = 1;
    let budget = 40000;
    const order = (u) => {
      const c = [];
      const left = seq.length - 1 < n;
      for (let v = 1; v <= n + 1; v++) {
        if (used[v] || ((v - u) & 1) === 0) continue;
        if (v === n + 1 && left) continue;
        const w = Math.pow(Math.abs(v - u), -3 * (1 - reach));
        c.push([Math.pow(rand(), 1 / w), v]);
      }
      return c.sort((x, y) => y[0] - x[0]).map((x) => x[1]);
    };
    const stack = [order(0)];
    while (stack.length && budget-- > 0) {
      const top = stack[stack.length - 1];
      const u = seq[seq.length - 1], side = (seq.length - 1) & 1;
      if (seq[seq.length - 1] === n + 1) return seq;
      let moved = false;
      while (top.length) {
        const v = top.shift();
        if (!okOn(arcs[side], u, v)) continue;
        seq.push(v); used[v] = 1; arcs[side].push([u, v]);
        stack.push(v === n + 1 ? [] : order(v));
        moved = true;
        break;
      }
      if (seq[seq.length - 1] === n + 1) return seq;
      if (!moved) {
        stack.pop();
        if (seq.length > 1) {
          const v = seq.pop(); used[v] = 0;
          arcs[(seq.length - 1) & 1].pop();
        }
      }
    }
    const s = [];
    for (let k = 0; k <= n + 1; k++) s.push(k);
    return s; // fall back to the serpentine
  }

  // Arc trees per side: enclosing count e, and corner radii (in pitches) concentric with the first /
  // last child's corners.
  function arcTrees(seq) {
    const sides = [[], []];
    for (let t = 0; t + 1 < seq.length; t++) {
      const a = seq[t], b = seq[t + 1];
      sides[t & 1].push({ lo: Math.min(a, b), hi: Math.max(a, b), t });
    }
    for (const arcs of sides) {
      for (const A of arcs) A.e = arcs.filter((B) => B !== A && B.lo < A.lo && B.hi > A.hi).length;
      const byLo = new Map(arcs.map((A) => [A.lo, A])), byHi = new Map(arcs.map((A) => [A.hi, A]));
      const rTop = (A) => (A.hi - A.lo > 1 && byLo.get(A.lo + 1) ? rTop(byLo.get(A.lo + 1)) + 1 : 0.5);
      const rBot = (A) => (A.hi - A.lo > 1 && byHi.get(A.hi - 1) ? rBot(byHi.get(A.hi - 1)) + 1 : 0.5);
      for (const A of arcs) { A.rTop = rTop(A); A.rBot = rBot(A); }
    }
    const byT = [];
    sides.forEach((arcs, s) => arcs.forEach((A) => { A.side = s; byT[A.t] = A; }));
    return byT;
  }

  SP.generators.labyrinth = {
    id: 'labyrinth',
    name: 'Labyrinth',
    board: true,
    schema: [
      { group: 'Labyrinth' },
      { key: 'seq', label: 'Sequence', type: 'select', def: 'classical', options: [['classical', 'Classical (3, 7, 11, 15 … circuits)'], ['serpentine', 'Serpentine'], ['random', 'Random meander']] },
      { key: 'circuits', label: 'Circuits', min: 3, max: 21, step: 1, def: 7, int: true, rand: [5, 15] },
      { key: 'reach', label: 'Jump reach (random)', min: 0, max: 1, step: 0.01, def: 0.5, rand: [0.2, 1] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { key: 'mirror', label: 'Mirror', type: 'bool', def: false },
      { group: 'Shape' },
      { key: 'shape', label: 'Shape', type: 'select', def: 'circle', options: [['circle', 'Round'], ['board', 'Fill board (rounded)']] },
      { key: 'round', label: 'Corner fullness', min: 0.2, max: 1, step: 0.01, def: 0.6, rand: [0.3, 1] },
      { key: 'centre', label: 'Goal size (× pitch)', min: 0.5, max: 8, step: 0.1, def: 1.6, rand: [1, 3.5] },
      { key: 'axis', label: 'Entrance', type: 'select', def: 'bottom', options: [['bottom', 'Bottom'], ['top', 'Top'], ['left', 'Left'], ['right', 'Right']] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 8 },
      { group: 'Draw' },
      { key: 'draw', label: 'Draw', type: 'select', def: 'walls', options: [['walls', 'Walls (path carved)'], ['path', 'Path']] },
      { key: 'width', label: 'Path width (× pitch)', min: 0.25, max: 0.85, step: 0.01, def: 0.55, rand: [0.4, 0.7] },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.4, rand: [0.1, 1] },
      { key: 'fieldWidth', label: 'Points → width', min: -1, max: 1, step: 0.01, def: 0.4 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const rand = rng(p.seed * 2654435761 + 11);
      let n = Math.max(3, Math.min(21, Math.round(p.circuits)));
      let seq;
      if (p.seq === 'classical') {
        n = Math.max(3, Math.min(19, 4 * Math.round((n - 3) / 4) + 3));
        seq = classical(n);
      } else if (p.seq === 'random') seq = randomSeq(n, rand, Math.min(1, Math.max(0, p.reach)));
      else { seq = []; for (let k = 0; k <= n + 1; k++) seq.push(k); }
      const arcs = arcTrees(seq);

      // Frame: axis points up (−y), entrance at the top; rotated into place at the end.
      const mg = Math.max(0, p.margin);
      const Wb = Math.max(2, B.w - 2 * mg), Hb = Math.max(2, B.h - 2 * mg);
      const turned = p.axis === 'left' || p.axis === 'right';
      const Wf = turned ? Hb : Wb, Hf = turned ? Wb : Hb;
      const h = Math.min(Wf, Hf) / 2;
      let ax = 0, ay = 0, Dout = h;
      if (p.shape === 'board') {
        Dout = h * Math.min(1, Math.max(0.2, p.round));
        ax = Wf / 2 - Dout; ay = Hf / 2 - Dout;
      }
      const wFrac = Math.min(0.85, Math.max(0.25, p.width));
      const sig = (s) => ((s === 0) !== !!p.mirror ? 1 : -1);

      // Pitch P and goal size c (pitches): the outer wall fits in Dout, and every corner centre stays
      // well inside its curve's reach of the core (|x| − ax ≤ 0.75 d), which keeps round turns undistorted.
      const checks = [[0.5, n + 1]];
      for (const A of arcs) {
        if (A.lo >= 1) checks.push([0.5 + A.e + A.rTop, A.lo + A.rTop]);
        if (A.hi <= n) checks.push([0.5 + A.e + A.rBot, A.hi - A.rBot]);
      }
      let c = Math.max(0.5, p.centre), P = 1;
      for (let it = 0; it < 12; it++) {
        P = Dout / (c + n + 0.5 + (1 - wFrac) / 2);
        let need = Math.max(0.5, p.centre);
        for (const [xh, L] of checks) need = Math.max(need, (xh - ax / P) / 0.75 - (n + 1 - L));
        if (Math.abs(need - c) < 1e-4) break;
        c = need;
      }
      P = Dout / (c + n + 0.5 + (1 - wFrac) / 2);
      const d0 = c * P;
      const dL = (L) => d0 + (n + 1 - L) * P;
      const pr = Math.max(MIN_R, (wFrac * P) / 2), wr = Math.max(MIN_R, ((1 - wFrac) * P) / 2);
      const Dsolid = dL(0.5) + wr;

      // Curves: offsets d of the core rectangle (±ax, ±ay), arc length s clockwise from top centre.
      const per = (d) => 4 * ax + 4 * ay + 2 * Math.PI * d;
      const curvePoint = (d, s) => {
        const Q = Math.PI / 2 * d, L = [ax, Q, 2 * ay, Q, 2 * ax, Q, 2 * ay, Q, ax];
        s = ((s % per(d)) + per(d)) % per(d);
        let k = 0;
        while (k < 8 && s > L[k]) { s -= L[k]; k++; }
        const arc = (cx, cy, a0) => { const a = a0 + s / Math.max(d, 1e-9); return [cx + d * Math.cos(a), cy + d * Math.sin(a)]; };
        switch (k) {
          case 0: return [s, -ay - d];
          case 1: return arc(ax, -ay, -Math.PI / 2);
          case 2: return [ax + d, -ay + s];
          case 3: return arc(ax, ay, 0);
          case 4: return [ax - s, ay + d];
          case 5: return arc(-ax, ay, Math.PI / 2);
          case 6: return [-ax - d, ay - s];
          case 7: return arc(-ax, -ay, Math.PI);
          default: return [-ax + s, -ay - d];
        }
      };
      // Point at horizontal position x on curve d (top side), and its outward normal.
      const M = (x, d) => {
        const u = Math.abs(x) - ax;
        if (u <= 0) return [x, -ay - d];
        return [x, -ay - Math.sqrt(Math.max(0, d * d - u * u))];
      };
      const N = (x, d) => {
        const u = Math.abs(x) - ax;
        if (u <= 0) return [0, -1];
        return [Math.sign(x) * u / d, -Math.sqrt(Math.max(0, d * d - u * u)) / d];
      };
      // Arc length on curve d of the normal line through the point at |x| on curve dc.
      const sAt = (xa, dc, d, s) => {
        const u = xa - ax;
        const v = u <= 0 ? xa : ax + d * Math.asin(Math.min(1, u / dc));
        return s > 0 ? v : per(d) - v;
      };

      const arcPts = (C, R, a0, a1) => {
        let da = a1 - a0;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        const m = Math.max(4, Math.ceil((Math.abs(da) * R) / 0.8));
        const pts = [];
        for (let i = 0; i <= m; i++) { const a = a0 + (da * i) / m; pts.push([C[0] + R * Math.cos(a), C[1] + R * Math.sin(a)]); }
        return pts;
      };

      // One turn (lo → hi on a side): top corner (or entrance), straight run beside the axis, bottom
      // corner (or the drop into the goal). Returns points plus the arc-length positions of its ends.
      const walls = p.draw !== 'path';
      const dEntry = walls ? Dsolid + pr + 0.5 : Dsolid;
      const turn = (A) => {
        const s = sig(A.side), xap = s * (0.5 + A.e) * P, pts = [];
        const toAxis = Math.atan2(0, -s);
        let sLo = null, sHi = null;
        if (A.lo >= 1) {
          const R = A.rTop * P, xc = xap + s * R, dc = dL(A.lo + A.rTop), C = M(xc, dc), nn = N(xc, dc);
          pts.push(...arcPts(C, R, Math.atan2(nn[1], nn[0]), toAxis));
          sLo = sAt(Math.abs(xc), dc, dc + R, s);
        } else pts.push(M(xap, dEntry));
        if (A.hi <= n) {
          const R = A.rBot * P, xc = xap + s * R, dc = dL(A.hi - A.rBot), C = M(xc, dc), nn = N(xc, dc);
          pts.push(...arcPts(C, R, toAxis, Math.atan2(-nn[1], -nn[0])));
          sHi = sAt(Math.abs(xc), dc, dc - R, s);
        } else pts.push(M(xap, d0));
        return { pts, sLo, sHi };
      };

      // Walk the sequence: turn, circuit, turn, circuit …
      const path = [];
      const add = (q) => {
        const l = path[path.length - 1];
        if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.05) path.push(q);
      };
      let sPrev = 0;
      for (let t = 0; t + 1 < seq.length; t++) {
        const A = arcs[t], u = seq[t], v = seq[t + 1];
        const T = turn(A);
        const fwd = u < v;
        const sIn = fwd ? T.sLo : T.sHi, sOut = fwd ? T.sHi : T.sLo;
        if (t > 0) {
          // Circuit u, from the previous turn's side round the far side to this turn's side.
          const d = dL(u), Pd = per(d);
          let s0 = sPrev, s1 = sIn;
          if (sig(arcs[t - 1].side) > 0) { while (s1 <= s0) s1 += Pd; } else { while (s1 >= s0) s1 -= Pd; }
          const m = Math.max(8, Math.ceil(Math.abs(s1 - s0) / 1.5));
          for (let i = 0; i <= m; i++) add(curvePoint(d, s0 + ((s1 - s0) * i) / m));
        }
        (fwd ? T.pts : T.pts.slice().reverse()).forEach(add);
        sPrev = sOut;
      }

      // Into board coordinates: rotate the frame so the entrance faces the chosen edge.
      const cx = B.w / 2, cy = B.h / 2;
      const rot = { top: (x, y) => [x, y], bottom: (x, y) => [-x, -y], right: (x, y) => [-y, x], left: (x, y) => [y, -x] }[p.axis] || ((x, y) => [-x, -y]);
      const toB = (q) => { const r = rot(q[0], q[1]); return [cx + r[0], cy + r[1]]; };
      const prAt = (q) => {
        let k = 1;
        if (points.length && p.fieldWidth) k += p.fieldWidth * fieldAt(q[0], q[1]);
        return Math.min(P / 2 - MIN_R, Math.max(MIN_R, pr * k));
      };
      const corridor = [];
      const bp = path.map(toB);
      corridor.push({ pts: bp, r: bp.map(prAt) });

      // Filled rounded rectangle (core offset by rad) as strokes: the core outline plus parallel fills.
      const fillRegion = (rad) => {
        const out = [];
        if (rad < MIN_R) return out;
        if (ax < 1e-6 && ay < 1e-6) { const q = toB([0, 0]); out.push({ pts: [q, q], r: [rad, rad] }); return out; }
        const loop = [[-ax, -ay], [ax, -ay], [ax, ay], [-ax, ay], [-ax, -ay]].map(toB);
        out.push({ pts: loop, r: loop.map(() => rad) });
        const rows = Math.max(1, Math.ceil((2 * ay) / (1.6 * rad)));
        for (let i = 1; i < rows; i++) {
          const y = -ay + (2 * ay * i) / rows, a = toB([-ax, y]), b = toB([ax, y]);
          out.push({ pts: [a, b], r: [rad, rad] });
        }
        return out;
      };
      corridor.push(...fillRegion(d0 + pr));

      const k = Math.max(0.02, p.fillet);
      if (!walls) return { strokes: corridor, blobs: [], count: n, k };
      return { strokes: fillRegion(Dsolid), blobs: [], cuts: corridor, count: n, k, ks: k };
    },
  };
})();
