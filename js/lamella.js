// Lamella Roof: Friedrich Zollinger's reciprocal timber roof (1921) in plan. Short identical boards, each two
// nodes long, are laid along two families of diagonals. Every board rests with its middle on a node and its two
// ends butt into the middle of a crossing board at the next nodes, so at each node one board runs straight through
// and two boards of the other family stop against it: a rhombic net that spans with nothing longer than one board.
//
// The rule is a lattice of nodes (i, j), with family A boards running i → i + 2 on row j (starting where i ≡ j,
// mod 2) and family B boards running j → j + 2 on column i (starting where j ≡ i + 1). Those parities make every
// node the midpoint of exactly one board and the meeting point of two boards of the other family. Zollinger's
// joint staggers the two butting ends along the through board; here each board's two ends are slid by ±stagger
// across it, which turns the board about its own midpoint, so it still passes through its centre node and the two
// ends meeting at a node sit one either side, offset by twice the stagger.
//
// Each board end is found by intersecting its line with the (equally turned) through board, then backed off by the
// two half-widths plus the clearance, divided by the sine of the crossing angle, so the butt gap is exact. The
// lattice is either a flat vault (straight rhombic net, any rotation) or a lamella dome: the same lattice laid in
// log-polar coordinates, where the two families become opposed log spirals that shrink toward a hub ring; boards can thin toward the hub, as a dome's lamellae get lighter toward the
// crown, which lets the spiral run further in (the board count is capped so the hub stays
// within 45 % of the radius). The map
// is conformal, so angles and the butt construction carry over, and lengths scale by the local radius. Boards are
// trimmed where they meet the frame bar or ring beams, as real lamellae butt into a wall plate. Boards can swell
// toward their middle (fish-belly), take a bolt hole at their centre node, follow field points in width, or be
// dropped at random to open skylights.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3; // narrowest half-width (mm): 0.6 mm features
  const D2R = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // Hash of a board, so dropped boards don't depend on loop order or board size.
  function hash(a, b, c, seed) {
    let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791) ^ Math.imul(seed | 0, 2654435761);
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  const norm = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  // Point where line P + s·d meets line Q + t·e (s returned); null when parallel.
  function meet(P, d, Q, e) {
    const den = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(den) < 1e-9) return null;
    return ((Q[0] - P[0]) * e[1] - (Q[1] - P[1]) * e[0]) / den;
  }
  // Keep the runs of a sampled polyline where f ≥ 0, cutting at the crossings (linear in f).
  function trim(samples) {
    const runs = [];
    let cur = null;
    for (let k = 0; k < samples.length; k++) {
      const s = samples[k];
      if (s.f >= 0) {
        if (!cur) {
          cur = [];
          if (k > 0) { const q = samples[k - 1], u = q.f / (q.f - s.f); cur.push(lerpS(q, s, u)); }
        }
        cur.push(s);
      } else if (cur) {
        const q = samples[k - 1], u = q.f / (q.f - s.f);
        cur.push(lerpS(q, s, u));
        runs.push(cur); cur = null;
      }
    }
    if (cur) runs.push(cur);
    return runs;
  }
  const lerpS = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, r: a.r + (b.r - a.r) * u, f: 0 });
  const circle = (c, R, rf) => {
    const pts = [], r = [], n = Math.max(48, Math.ceil(R * 0.8));
    for (let k = 0; k <= n; k++) { const t = (2 * Math.PI * k) / n; pts.push([c[0] + R * Math.cos(t), c[1] + R * Math.sin(t)]); r.push(rf); }
    return { pts, r };
  };

  SP.generators.lamella = {
    id: 'lamella',
    name: 'Lamella Roof',
    board: true,
    schema: [
      { group: 'Lattice' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'vault', options: [['vault', 'Flat vault (rhombic net)'], ['dome', 'Lamella dome (log spirals)']] },
      { key: 'cell', label: 'Node spacing (mm)', min: 6, max: 40, step: 0.5, def: 15, rand: [11, 21], show: (o) => o.layout !== 'dome' },
      { key: 'ribs', label: 'Boards round the dome (capped by width)', min: 8, max: 72, step: 1, def: 28, int: true, rand: [14, 34], show: (o) => o.layout === 'dome' },
      { key: 'taper', label: 'Thin boards toward hub', min: 0, max: 1.5, step: 0.01, def: 0.6, rand: [0.2, 1], show: (o) => o.layout === 'dome' },
      { key: 'angle', label: 'Board angle to axis °', min: 22, max: 68, step: 0.5, def: 38, rand: [30, 56] },
      { key: 'rot', label: 'Rotation °', min: -90, max: 90, step: 1, def: 0, rand: [-20, 20] },
      { group: 'Boards' },
      { key: 'width', label: 'Board width (mm)', min: 0.6, max: 8, step: 0.05, def: 2.4, rand: [1.6, 3.4] },
      { key: 'swell', label: 'Middle swell (fish-belly)', min: 0.6, max: 2, step: 0.01, def: 1, rand: [0.85, 1.6] },
      { key: 'gap', label: 'Butt clearance (mm)', min: 0.6, max: 8, step: 0.05, def: 1.3, rand: [0.9, 2.2] },
      { key: 'stagger', label: 'Joint stagger (× spacing)', min: 0, max: 0.3, step: 0.005, def: 0.06, rand: [0, 0.16] },
      { group: 'Frame & detail' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'frame', label: 'Wall plate / ring beam (mm)', min: 0, max: 14, step: 0.1, def: 3.2, rand: [0, 4.5] },
      { key: 'bolts', label: 'Bolt hole at each centre node', type: 'bool', def: false },
      { key: 'drop', label: 'Skylights (share of boards left out)', min: 0, max: 0.6, step: 0.01, def: 0, rand: [0, 0.1] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 11, int: true, rand: [1, 9999] },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.4, rand: [0.25, 0.8] },
      { group: 'Field points' },
      { key: 'fieldW', label: 'Points → board width', min: -1, max: 1, step: 0.01, def: 0.4 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const mg = clamp(p.margin, 0, Math.min(B.w, B.h) / 2 - 10);
      const cx = B.w / 2, cy = B.h / 2, C = [cx, cy];
      const alpha = clamp(p.angle, 15, 75) * D2R, rot = (p.rot || 0) * D2R;
      const sin2a = Math.sin(2 * alpha);
      const hw0 = Math.max(MIN_R, p.width / 2);
      const swell = clamp(p.swell, 0.5, 2.5);
      const gap = Math.max(0.6, p.gap), kf = clamp(p.fillet, 0.02, 3), need = gap + kf * 0.25;
      const rf = p.frame > 0 ? Math.max(MIN_R, p.frame / 2) : 0;
      const salt = Math.floor(rng(p.seed * 2654435761)() * 1e6);
      const out = { strokes: [], blobs: [], cuts: [], count: 0, k: Math.min(kf, gap / 3), ks: 0.2 };
      let thin = () => 1; // dome: width factor that thins boards toward the hub
      const hwAt = (x, y) => clamp(hw0 * thin(x, y) * (points.length && p.fieldW ? 1 + p.fieldW * fieldAt(x, y) : 1), MIN_R, hw0 * 3);
      const prof = (t) => Math.max(0.35, 1 + (swell - 1) * (1 - t * t)); // radius factor along a board, t ∈ [−1, 1]

      // Lattice plane q → world. Vault: q is a world offset. Dome: q = (ln r, φ).
      const dome = p.layout === 'dome';
      let map, scale, node, L, region, iRange;
      if (dome) {
        const Rb = Math.min(B.w, B.h) / 2 - mg;
        const k = 1 / Math.tan(alpha);
        const tp = clamp(p.taper || 0, 0, 1.5);
        const wf = (r) => Math.max(MIN_R / hw0, Math.min(1, Math.pow(Math.max(1e-6, r / Rb), tp)));
        thin = (x, y) => wf(Math.hypot(x - cx, y - cy));
        const hwB = hw0 * Math.max(1, swell);
        // Shortest node spacing (mm) at radius r that still leaves a board between its two butts.
        const lMin = (r) => (2 * hwB * wf(r) + need) / Math.max(0.2, sin2a) + 1.5 * hwB * wf(r);
        // Cap the boards round the dome so the hub ring stays inside 45 % of the radius.
        const nCap = Math.floor((Math.PI * 0.45 * Rb * Math.hypot(k, 1)) / lMin(0.45 * Rb));
        const n = Math.max(4, Math.min(Math.round(p.ribs), nCap));
        const D = Math.PI / n;
        L = D * Math.hypot(k, 1); // node spacing in q (both families)
        map = (q) => { const r = Math.exp(q[0]); return [cx + r * Math.cos(q[1] + rot), cy + r * Math.sin(q[1] + rot)]; };
        scale = (q) => Math.exp(q[0]);
        const rho0 = Math.log(Math.max(1, Rb));
        node = (i, j) => [rho0 + (i + j) * k * D, (i - j) * D];
        // Outer ring beam at the rim; hub ring where boards would get too short to butt.
        const Rr = Rb - rf, rOut = rf ? Rr - rf - need : Rb;
        const rfh = Math.max(rf, hw0, 1);
        let rh = Rb * 0.45;
        for (let it = 0; it < 30; it++) rh = lMin(rh) / L; // node spacing r·L meets the shortest workable spacing
        const rHub = Math.max(rh, Rb * 0.08, rfh * 2);
        if (rHub + rfh * 2 + need > rOut) return out;
        const rIn = rHub + rfh + need;
        region = (x, y, r) => { const d = Math.hypot(x - cx, y - cy); return Math.min(rOut - r - d, d - rIn - r); };
        if (rf) out.strokes.push(circle(C, Rr, rf));
        out.strokes.push(circle(C, rHub, rfh));
        const bMin = Math.floor(Math.log(rHub / Rb) / (k * D)) - 3;
        iRange = { kind: 'dome', n, bMin, bMax: 2 };
      } else {
        const s = Math.max(4, p.cell);
        L = s;
        const cr = Math.cos(rot), sr = Math.sin(rot);
        const R = (v) => [v[0] * cr - v[1] * sr, v[0] * sr + v[1] * cr];
        const u = R([s * Math.cos(alpha), s * Math.sin(alpha)]), v = R([s * Math.cos(alpha), -s * Math.sin(alpha)]);
        map = (q) => [cx + q[0], cy + q[1]];
        scale = () => 1;
        node = (i, j) => [i * u[0] + j * v[0], i * u[1] + j * v[1]];
        const x0 = mg + 2 * rf + (rf ? need : 0), y0 = x0, x1 = B.w - x0, y1 = B.h - y0;
        if (x1 - x0 < 4 * hw0 || y1 - y0 < 4 * hw0) return out;
        region = (x, y, r) => Math.min(x - x0, x1 - x, y - y0, y1 - y) - r;
        if (rf) {
          const a = mg + rf, b = B.w - mg - rf, c = B.h - mg - rf;
          const pts = [[a, a], [b, a], [b, c], [a, c], [a, a]];
          out.strokes.push({ pts, r: pts.map(() => rf) });
        }
        const diag = Math.hypot(B.w, B.h) / 2;
        const N = Math.min(400, Math.ceil(diag / (s * Math.min(Math.sin(alpha), Math.cos(alpha)))) + 3);
        iRange = { kind: 'vault', N };
      }

      // Unit family directions in q, and the node spacing; the stagger in q units.
      const dA = norm(node(1, 0).map((c, t) => c - node(0, 0)[t]));
      const dB = norm(node(0, 1).map((c, t) => c - node(0, 0)[t]));
      const sig = clamp(p.stagger, 0, 0.3) * L;
      // A board of family F (dir d, crossing family dir e) from node Ns through Nm to Ne.
      // Its ends slide +σe at the start and −σe at the end; the through boards are turned the same way.
      const SAMPLES = dome ? 18 : 10;
      function board(Ns, Ne, d, e) {
        const Nm = [(Ns[0] + Ne[0]) / 2, (Ns[1] + Ne[1]) / 2];
        const S = [Ns[0] + sig * e[0], Ns[1] + sig * e[1]], E = [Ne[0] - sig * e[0], Ne[1] - sig * e[1]];
        const dl = norm([E[0] - S[0], E[1] - S[1]]);
        const half = Math.hypot(E[0] - S[0], E[1] - S[1]) / 2;
        const thr = norm([2 * L * e[0] - 2 * sig * d[0], 2 * L * e[1] - 2 * sig * d[1]]); // through-board direction
        const sinT = Math.abs(dl[0] * thr[1] - dl[1] * thr[0]);
        if (sinT < 0.15) return null;
        // End parameter s (distance from Nm along dl, in q) at one end: butt line, then back off.
        const endAt = (Nn, sgn) => {
          const sx = meet(Nm, dl, Nn, thr);
          if (sx === null) return null;
          const X = [Nm[0] + dl[0] * sx, Nm[1] + dl[1] * sx];
          const w = map(X), hN = hwAt(w[0], w[1]);
          const rC = hN * prof(0); // the through board is at its own middle here
          // Back off by the world clearance; in the dome the q → mm scale is read at the backed-off end.
          let sEnd = sx;
          for (let it = 0; it < 3; it++) {
            const rE = hN * prof(sEnd / half);
            const sc = Math.min(scale(X), scale([Nm[0] + dl[0] * sEnd, Nm[1] + dl[1] * sEnd]));
            sEnd = sx - sgn * (rC + rE + need) / (sinT * sc);
          }
          return sEnd;
        };
        const s0 = endAt(Ns, -1), s1 = endAt(Ne, 1);
        if (s0 === null || s1 === null || s1 - s0 <= 0) return null;
        const samples = [];
        for (let k = 0; k <= SAMPLES; k++) {
          const sv = s0 + ((s1 - s0) * k) / SAMPLES;
          const w = map([Nm[0] + dl[0] * sv, Nm[1] + dl[1] * sv]);
          const r = Math.max(MIN_R, hwAt(w[0], w[1]) * prof(sv / half));
          samples.push({ x: w[0], y: w[1], r, f: region(w[0], w[1], r) });
        }
        return { samples, mid: map(Nm), rMid: hwAt(...map(Nm)) * prof(0) };
      }

      const emit = (bd) => {
        if (!bd) return;
        let kept = false;
        for (const run of trim(bd.samples)) {
          let len = 0;
          for (let k = 1; k < run.length; k++) len += Math.hypot(run[k].x - run[k - 1].x, run[k].y - run[k - 1].y);
          const rr = Math.max(...run.map((q) => q.r));
          if (len < Math.max(3 * rr, 2)) continue;
          out.strokes.push({ pts: run.map((q) => [q.x, q.y]), r: run.map((q) => q.r) });
          kept = true;
        }
        if (!kept) return;
        out.count++;
        if (p.bolts && region(bd.mid[0], bd.mid[1], bd.rMid) >= 0) {
          const rb = Math.min(0.55 * bd.rMid, bd.rMid - 0.6);
          if (rb >= 0.35) out.cuts.push({ pts: [bd.mid, bd.mid], r: [rb, rb] });
        }
      };
      const dropped = (i, j, f) => p.drop > 0 && hash(i, j, f, salt) < p.drop;
      const inView = (q) => { const w = map(q); return w[0] > -L * 3 * scale(q) && w[0] < B.w + L * 3 * scale(q) && w[1] > -L * 3 * scale(q) && w[1] < B.h + L * 3 * scale(q); };
      const each = (fn) => {
        if (iRange.kind === 'vault') {
          const N = iRange.N;
          for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) fn(i, j);
        } else {
          // a = i − j round the circle once, b = i + j from the hub outward, same parity.
          for (let b = iRange.bMin; b <= iRange.bMax; b++)
            for (let a = 0; a < 2 * iRange.n; a++) if (((a + b) & 1) === 0) fn((a + b) / 2, (b - a) / 2);
        }
      };
      each((i, j) => {
        const N0 = node(i, j);
        if (!inView(N0)) return;
        const par = ((i - j) % 2 + 2) % 2;
        if (par === 0 && !dropped(i, j, 0)) emit(board(N0, node(i + 2, j), dA, dB)); // family A on row j
        if (par === 1 && !dropped(i, j, 1)) emit(board(N0, node(i, j + 2), dB, dA)); // family B on column i
      });
      return out;
    },
  };
})();
