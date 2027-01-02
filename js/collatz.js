// Collatz: the "Collatz seaweed" (Edmund Harriss & Alex Bellos) — every chosen number's path back to 1 under the
// Collatz map (n even → n/2, n odd → 3n+1, or the (3n+1)/2 shortcut), drawn as one tree. Orbits share their tails,
// so the paths merge into a single trunk rooted at 1. Each path is walked outward from the root by a turtle that
// steps once per number and turns by parity: clockwise by the Even turn when the number is even, anticlockwise by
// the Odd turn when it is odd. Because about two thirds of the steps are halvings, the two turns fight and the
// branches curl like kelp; the balance between them sets how tightly they roll. Shrink shortens each step with
// depth (length ∝ (1 + depth)^−shrink) so the far tips tighten instead of sprawling. The tree is turned so its mass
// points along Rotate (0 = up), then fitted to the board minus the margin; Mirror adds a reflected twin on the same
// root, Radial repeats the tree around the centre like a rosette. Branch width follows how many chosen numbers pass
// through a node: the tips are Tip width, the trunk Max width, on a log scale in between. Chains follow the
// busiest child so trunks stay continuous; side branches start at their junction and the shared field fillets the
// forks. Numbers are a run starting at From, or a seeded random sample from From to From + 25 × count.
// Results are memoised so the tree only rebuilds when a parameter or the board changes.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_R = 0.3;
  const MAX_NODES = 15000;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  let memoKey = '', memoOut = null;

  SP.generators.collatz = {
    id: 'collatz',
    name: 'Collatz',
    board: true,
    schema: [
      { group: 'Numbers' },
      { key: 'count', label: 'Numbers', min: 10, max: 1500, step: 1, def: 360, int: true, rand: [120, 700] },
      { key: 'from', label: 'From', min: 1, max: 50000, step: 1, def: 1, int: true, rand: [1, 3000] },
      { key: 'pick', label: 'Pick', type: 'select', def: 'run', options: [['run', 'Consecutive run'], ['random', 'Random sample']] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 11, int: true, rand: [1, 9999] },
      { key: 'shortcut', label: 'Shortcut (3n+1)/2', type: 'bool', def: false },
      { group: 'Turtle' },
      { key: 'evenTurn', label: 'Even turn °', min: 0, max: 30, step: 0.1, def: 16, rand: [9, 20] },
      { key: 'oddTurn', label: 'Odd turn °', min: 0, max: 45, step: 0.1, def: 30, rand: [18, 38] },
      { key: 'shrink', label: 'Shrink', min: 0, max: 0.8, step: 0.01, def: 0.3, rand: [0.15, 0.45] },
      { group: 'Layout' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'single', options: [['single', 'Single tree'], ['mirror', 'Mirrored pair'], ['radial', 'Radial rosette']] },
      { key: 'copies', label: 'Radial copies', min: 2, max: 12, step: 1, def: 5, int: true, rand: [3, 8] },
      { key: 'rotate', label: 'Rotate °', min: -180, max: 180, step: 1, def: 0, rand: [-30, 30] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 8 },
      { group: 'Branches' },
      { key: 'tipW', label: 'Tip width (mm)', min: 0.6, max: 4, step: 0.05, def: 1.1, rand: [0.8, 1.6] },
      { key: 'maxW', label: 'Max width (mm)', min: 1, max: 16, step: 0.1, def: 6, rand: [3, 9] },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.7, rand: [0.3, 1.4] },
    ],

    generateBoard(p, ctx) {
      const B = ctx.board;
      const key = JSON.stringify([p, B.w, B.h]);
      if (key === memoKey && memoOut) return memoOut;
      const out = build(p, B);
      memoKey = key;
      memoOut = out;
      return out;
    },
  };

  function build(p, B) {
    const out = { strokes: [], blobs: [], count: 0, k: p.fillet || 0.3 };
    const next = p.shortcut ? (v) => (v % 2 === 0 ? v / 2 : (3 * v + 1) / 2) : (v) => (v % 2 === 0 ? v / 2 : 3 * v + 1);

    // ---- Chosen numbers ----
    const N = Math.max(1, Math.round(p.count)), from = Math.max(1, Math.round(p.from));
    const starts = [];
    if (p.pick === 'random') {
      const rand = rng(p.seed * 2654435761 + 7), span = 25 * N, seen = new Set();
      for (let t = 0; starts.length < N && t < N * 20; t++) {
        const v = from + Math.floor(rand() * span);
        if (!seen.has(v)) { seen.add(v); starts.push(v); }
      }
    } else for (let i = 0; i < N; i++) starts.push(from + i);

    // ---- Tree: node 0 is 1; every node's parent is its Collatz successor (parents always come first) ----
    const idx = new Map([[1, 0]]), val = [1], par = [-1], depth = [0], hits = [0];
    for (const s of starts) {
      if (val.length >= MAX_NODES) break;
      const path = [];
      let v = s;
      while (!idx.has(v) && path.length < 2000) { path.push(v); v = next(v); }
      if (!idx.has(v)) continue; // runaway guard (never hit for numbers this size)
      let pa = idx.get(v);
      for (let i = path.length - 1; i >= 0 && val.length < MAX_NODES; i--) {
        const n = val.length;
        idx.set(path[i], n); val.push(path[i]); par.push(pa); depth.push(depth[pa] + 1); hits.push(0);
        pa = n;
      }
      if (idx.has(s)) { hits[idx.get(s)]++; out.count++; }
    }
    const M = val.length;
    if (M < 2) return out;

    // ---- Turtle walk from the root: turn by parity, step length shrinks with depth ----
    const et = -Math.abs(p.evenTurn) * D2R, ot = Math.abs(p.oddTurn) * D2R, sh = Math.max(0, p.shrink);
    const th = new Float64Array(M), X = new Float64Array(M), Y = new Float64Array(M);
    for (let n = 1; n < M; n++) {
      const a = par[n];
      th[n] = th[a] + (val[n] % 2 === 0 ? et : ot);
      const L = Math.pow(1 + depth[n], -sh);
      X[n] = X[a] + L * Math.cos(th[n]);
      Y[n] = Y[a] + L * Math.sin(th[n]);
    }

    // Traffic through each node (chosen numbers at or beyond it), accumulated leaf-to-root.
    const cnt = Float64Array.from(hits);
    for (let n = M - 1; n > 0; n--) cnt[par[n]] += cnt[n];
    const cmax = Math.max(2, cnt[0]);
    const tipR = Math.max(MIN_R, p.tipW / 2), maxR = Math.max(tipR, p.maxW / 2);
    const rad = (n) => tipR + (maxR - tipR) * Math.min(1, Math.log(Math.max(1, cnt[n])) / Math.log(cmax));

    // ---- Orient: the tree's mass points along Rotate (screen up = −y) ----
    let mx = 0, my = 0;
    for (let n = 0; n < M; n++) { mx += X[n]; my += Y[n]; }
    const aim = (-90 + (p.rotate || 0)) * D2R, rot = aim - Math.atan2(my, mx);
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let n = 0; n < M; n++) { const x = X[n], y = Y[n]; X[n] = c * x - s * y; Y[n] = s * x + c * y; }

    // ---- Copies in local units: [flip, angle] (flip mirrors across the Rotate axis through the root) ----
    const copies = [];
    if (p.layout === 'mirror') copies.push([false, 0], [true, 0]);
    else if (p.layout === 'radial') { const k = Math.max(2, Math.min(12, Math.round(p.copies))); for (let i = 0; i < k; i++) copies.push([false, (2 * Math.PI * i) / k]); }
    else copies.push([false, 0]);
    const ax = Math.cos(aim), ay = Math.sin(aim);
    const place = (n, cp) => {
      let x = X[n], y = Y[n];
      if (cp[0]) { const d = x * ax + y * ay; x = 2 * d * ax - x; y = 2 * d * ay - y; }
      if (cp[1]) { const cc = Math.cos(cp[1]), ss = Math.sin(cp[1]); [x, y] = [cc * x - ss * y, ss * x + cc * y]; }
      return [x, y];
    };

    // ---- Fit to the board minus margin (radial: centred on the root) ----
    const mg = Math.max(0, p.margin) + maxR;
    const W = B.w - 2 * mg, H = B.h - 2 * mg;
    if (W < 4 || H < 4) return out;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const cp of copies) for (let n = 0; n < M; n++) { const [x, y] = place(n, cp); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    let S, ox, oy;
    if (p.layout === 'radial') {
      const R = Math.max(1e-6, Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1));
      S = Math.min(W, H) / (2 * R); ox = B.w / 2; oy = B.h / 2;
    } else {
      S = Math.min(W / Math.max(1e-6, x1 - x0), H / Math.max(1e-6, y1 - y0));
      ox = B.w / 2 - S * (x0 + x1) / 2; oy = B.h / 2 - S * (y0 + y1) / 2;
    }
    if (!isFinite(S) || S <= 0) return out;

    // ---- Chains: follow the busiest child; side branches start at their junction ----
    // Alternating parity turns zigzag the raw turtle path; a few [¼ ½ ¼] passes (ends pinned, so forks stay
    // attached) leave the curl and remove the ripple.
    const smooth = (pts) => {
      for (let pass = 0; pass < 3; pass++)
        for (let i = 1, prev = pts[0].slice(); i + 1 < pts.length; i++) {
          const cur = pts[i].slice();
          pts[i] = [0.25 * prev[0] + 0.5 * cur[0] + 0.25 * pts[i + 1][0], 0.25 * prev[1] + 0.5 * cur[1] + 0.25 * pts[i + 1][1]];
          prev = cur;
        }
      return pts;
    };
    const kids = Array.from({ length: M }, () => []);
    for (let n = 1; n < M; n++) kids[par[n]].push(n);
    for (const cp of copies) {
      const P = (n) => { const [x, y] = place(n, cp); return [ox + S * x, oy + S * y]; };
      const stack = kids[0].map((k) => [k, 0]);
      while (stack.length) {
        const [start, from0] = stack.pop();
        const pts = [P(from0)], r = [rad(start)];
        let n = start;
        for (;;) {
          pts.push(P(n)); r.push(rad(n));
          const ks = kids[n];
          if (!ks.length) break;
          let main = ks[0];
          for (const k of ks) if (cnt[k] > cnt[main]) main = k;
          for (const k of ks) if (k !== main) stack.push([k, n]);
          n = main;
        }
        out.strokes.push({ pts: smooth(pts), r });
      }
    }
    if (p.layout !== 'single') { const q = P0(); out.blobs.push({ x: q[0], y: q[1], r: maxR * 1.15 }); }
    function P0() { return [ox + S * X[0], oy + S * Y[0]]; }
    return out;
  }
})();
