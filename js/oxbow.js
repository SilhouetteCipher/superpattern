// Oxbow: meandering rivers grown by the bend-migration rule of Howard & Knutson ("Sufficient conditions for river
// meandering: a simulation approach", Water Resources Research 20, 1984), the kinematic model behind Sylvester's
// meanderpy. Each river is a centreline of evenly spaced nodes that starts almost straight across its valley, with a
// faint seeded wobble. Every step each node moves sideways (along its normal) by a migration rate R1 built from the
// local curvature R0 and the curvature of the channel upstream: R1 = −R0 + 2.5 · Σ R0(upstream) · e^(−ξ / Damping)
// / Σ e^(−ξ / Damping). The upstream memory makes bends grow, skew and travel downstream; the Damping length sets how
// far that memory reaches and so how long the bends are. When two non-neighbouring stretches of the channel come
// within the Cut-off distance, the neck is breached: the loop between them is cut out of the river and left behind as
// an oxbow lake, and the channel joins straight across. Oxbows stay where they were born, so a long run leaves a trail
// of abandoned loops; any part of an old lake that the wandering channel later comes too close to is eroded away,
// which breaks old loops into crescent scars. The valley walls (one band per river) hold the meander belt in, so bends
// flatten against them. The instability is convective (bends grow only as they travel downstream), so each river is
// simulated from well upstream of the board and clipped to it, and a faint seeded Bank noise keeps seeding new bends.
// The time step is fixed at the explicit-Euler stability limit of the node spacing. The channel is drawn as one band
// that can widen downstream; lakes are thinner bands that can fade with age. Cut-off distance is never less than the channel width plus the Min gap, so channel stretches never fuse.
// Results are memoised so the simulation only reruns when a parameter or the board changes.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3;
  const MAX_NODES = 6000;
  
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  let memoKey = '', memoOut = null;

  SP.generators.oxbow = {
    id: 'oxbow',
    name: 'Oxbow',
    board: true,
    schema: [
      { group: 'River' },
      { key: 'rivers', label: 'Rivers', min: 1, max: 5, step: 1, def: 1, int: true, rand: [1, 3] },
      { key: 'flow', label: 'Flow', type: 'select', def: 'across', options: [['across', 'Left to right'], ['down', 'Top to bottom']] },
      { key: 'scale', label: 'Bend scale (mm)', min: 1.5, max: 10, step: 0.1, def: 3, rand: [2.4, 4.5] },
      { key: 'pull', label: 'Upstream pull', min: 1.5, max: 8, step: 0.05, def: 4, rand: [3.5, 5.5] },
      { key: 'damping', label: 'Damping (× scale)', min: 1, max: 6, step: 0.1, def: 2, rand: [1.5, 3] },
      { key: 'noise', label: 'Bank noise', min: 0, max: 0.08, step: 0.001, def: 0.02, rand: [0.01, 0.04] },
      { key: 'age', label: 'Age (steps)', min: 100, max: 4000, step: 10, def: 2000, int: true, rand: [1500, 3000] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { group: 'Channel' },
      { key: 'width', label: 'Width (mm)', min: 1.2, max: 10, step: 0.05, def: 3, rand: [2, 4.5] },
      { key: 'taper', label: 'Widen downstream', min: 0, max: 1, step: 0.01, def: 0.3, rand: [0, 0.7] },
      { key: 'cut', label: 'Cut-off distance (× scale)', min: 0.6, max: 3, step: 0.05, def: 1.3, rand: [1, 1.8] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 8 },
      { group: 'Oxbow lakes' },
      { key: 'lakes', label: 'Show oxbows', type: 'bool', def: true },
      { key: 'lakeW', label: 'Lake width (× channel)', min: 0.3, max: 1.2, step: 0.01, def: 0.7, rand: [0.45, 1] },
      { key: 'fade', label: 'Fade with age', min: 0, max: 1, step: 0.01, def: 0.4, rand: [0, 0.8] },
      { key: 'keep', label: 'Keep newest', min: 1, max: 80, step: 1, def: 40, int: true, rand: [8, 60] },
      { group: 'Finish' },
      { key: 'gap', label: 'Min gap (mm)', min: 0.6, max: 6, step: 0.05, def: 1.6 },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.4, rand: [0.2, 0.8] },
    ],

    generateBoard(p, ctx) {
      const B = ctx.board;
      const key = JSON.stringify([p, B.w, B.h]);
      if (key === memoKey && memoOut) return memoOut;
      const out = rivers(p, B);
      memoKey = key;
      memoOut = out;
      return out;
    },
  };

  function rivers(p, B) {
    const out = { strokes: [], blobs: [], count: 0, k: p.fillet || 0.3 };
    const down = p.flow === 'down';
    const LW = down ? B.h : B.w, LH = down ? B.w : B.h; // simulate "across"; swap axes on output
    const n = Math.max(1, Math.min(5, Math.round(p.rivers)));
    const m = Math.max(0, p.margin);
    const gap = Math.max(0.6, p.gap);
    const taper = Math.max(0, Math.min(1, p.taper));
    const chW = Math.max(1.2, p.width), rMaxCh = (chW / 2) * (1 + taper / 2);
    const bandH = (LH - 2 * m) / n;
    if (LW - 2 * m < 20 || bandH < 2 * rMaxCh + gap + 2) return out;
    const map = down ? (x, y) => [y, x] : (x, y) => [x, y];
    const rand = rng(p.seed * 2654435761 + 13);
    for (let k = 0; k < n; k++) {
      const yc = m + bandH * (k + 0.5);
      const H = Math.max(0.5, bandH / 2 - rMaxCh - gap / 2);
      const res = simulate(p, rand, m, LW - m, yc, H, chW, rMaxCh, gap, taper);
      for (const st of res) out.strokes.push({ pts: st.pts.map((q) => map(q[0], q[1])), r: st.r });
      out.count += res.length;
    }
    return out;
  }

  // One river in its valley band [yc − H, yc + H], from x0 to x1.
  function simulate(p, rand, x0, x1, yc, H, chW, rMaxCh, gap, taper) {
    const W = Math.max(2, p.scale);
    const ds = W * 0.5;
    const dt = (0.3 * ds * ds) / W; // stable for the stiffest (node-scale) wiggle
    const thr = Math.max(Math.max(0.6, p.cut) * W, 2 * rMaxCh + gap); // neck cut-off distance (mm)
    const lam = Math.max(1, p.damping) * W;
    const gamma = Math.max(1.5, p.pull);
    const noise = Math.max(0, p.noise) * W;
    const K = Math.ceil((5 * lam) / ds); // upstream memory, truncated at 5 damping lengths
    const G = new Float64Array(K + 1);
    let gSum = 0;
    for (let k = 1; k <= K; k++) { G[k] = Math.exp((-k * ds) / lam); gSum += G[k]; }
    const lakeR = Math.max(MIN_R, (chW / 2) * Math.max(0.3, p.lakeW));
    const erodeD = rMaxCh + lakeR + gap; // channel this close to a lake point erodes it
    const stepMax = W * 0.1;
    const endEase = 3 * W;

    // ---- Initial centreline: straight, with a faint seeded wobble of a few long waves ----
    // The river is simulated from well upstream of the board to a little past it: bends are born small upstream
    // and grow as they travel down (the instability is convective), so the board sees developed meanders.
    let X = [], Y = [];
    const lead = (x1 - x0) * 0.9 + 20 * W, tail = 10 * W;
    const s0 = x0 - lead, s1 = x1 + tail;
    const L0 = s1 - s0, n0 = Math.max(8, Math.ceil(L0 / ds));
    const waves = [];
    for (let i = 0; i < 4; i++) waves.push([(Math.PI * 2) / (W * (6 + rand() * 16)), rand() * Math.PI * 2, W * 0.1 * (0.5 + rand())]);
    for (let i = 0; i <= n0; i++) {
      const x = s0 + (L0 * i) / n0;
      const ease = Math.min(1, (x - s0) / endEase, (s1 - x) / endEase);
      let y = 0;
      for (const w of waves) y += Math.sin(x * w[0] + w[1]) * w[2];
            X.push(x); Y.push(yc + y * Math.max(0, ease));
    }

    // Resample to an even spacing along the arc.
    const resample = () => {
      const nx = [X[0]], ny = [Y[0]];
      let carry = 0;
      for (let i = 0; i + 1 < X.length; i++) {
        const dx = X[i + 1] - X[i], dy = Y[i + 1] - Y[i], d = Math.hypot(dx, dy);
        let t = ds - carry;
        while (t < d) { nx.push(X[i] + (dx * t) / d); ny.push(Y[i] + (dy * t) / d); t += ds; }
        carry = d - (t - ds);
      }
      const last = X.length - 1;
      if (Math.hypot(X[last] - nx[nx.length - 1], Y[last] - ny[ny.length - 1]) < ds * 0.4) { nx.pop(); ny.pop(); }
      nx.push(X[last]); ny.push(Y[last]);
      X = nx; Y = ny;
    };

    // Uniform hash grid over a point set.
    const grid = (PX, PY, cell) => {
      const map = new Map();
      for (let i = 0; i < PX.length; i++) {
        const key = Math.floor(PX[i] / cell) * 73856093 ^ Math.floor(PY[i] / cell) * 19349663;
        let a = map.get(key);
        if (!a) map.set(key, (a = []));
        a.push(i);
      }
      return (x, y, fn) => {
        const ci = Math.floor(x / cell), cj = Math.floor(y / cell);
        for (let j = cj - 1; j <= cj + 1; j++)
          for (let i = ci - 1; i <= ci + 1; i++) {
            const a = map.get(i * 73856093 ^ j * 19349663);
            if (a) for (const t of a) fn(t);
          }
      };
    };

    const lakes = []; // { x, y, alive, born }
    const smoothAround = (c, reach, passes) => {
      for (let pass = 0; pass < passes; pass++)
        for (let i = Math.max(1, c - reach); i <= Math.min(X.length - 2, c + reach); i++) {
          X[i] = (X[i - 1] + 2 * X[i] + X[i + 1]) / 4; Y[i] = (Y[i - 1] + 2 * Y[i] + Y[i + 1]) / 4;
        }
    };

    // Neck cut-offs: the first close pair (i, j) far apart along the channel; the widest loop at i goes.
    const minSep = Math.ceil((2.5 * thr) / ds) + 2;
    const cutoffs = (step) => {
      for (let guard = 0; guard < 50; guard++) {
        const near = grid(X, Y, thr);
        let ci = -1, cj = -1;
        for (let i = 0; i < X.length && ci < 0; i++) {
          near(X[i], Y[i], (j) => {
            if (j - i > minSep && Math.hypot(X[j] - X[i], Y[j] - Y[i]) < thr && j > cj) cj = j;
          });
          if (cj > 0) ci = i;
        }
        if (ci < 0) return;
        const lx = X.slice(ci, cj + 1), ly = Y.slice(ci, cj + 1);
        for (let pass = 0; pass < 3; pass++) { // smooth the loop as a closed ring
          const N = lx.length, sx = lx.slice(), sy = ly.slice();
          for (let i = 0; i < N; i++) {
            const a = (i - 1 + N) % N, b = (i + 1) % N;
            sx[i] = (lx[a] + 2 * lx[i] + lx[b]) / 4; sy[i] = (ly[a] + 2 * ly[i] + ly[b]) / 4;
          }
          lx.splice(0, N, ...sx); ly.splice(0, N, ...sy);
        }
        lakes.push({ x: lx, y: ly, alive: lx.map(() => true), born: step });
        X = X.slice(0, ci + 1).concat(X.slice(cj));
        Y = Y.slice(0, ci + 1).concat(Y.slice(cj));
        resample();
        const c = Math.min(X.length - 2, ci + 1);
        smoothAround(c, 6, 6);
      }
    };

    // ---- Migration ----
    const steps = Math.max(1, Math.round(p.age));
    let step = 0;
    for (; step < steps && X.length < MAX_NODES; step++) {
      resample();
      const N = X.length;
      const R0 = new Float64Array(N), ux = new Float64Array(N), uy = new Float64Array(N);
      for (let i = 1; i < N - 1; i++) {
        const ax = X[i] - X[i - 1], ay = Y[i] - Y[i - 1], bx = X[i + 1] - X[i], by = Y[i + 1] - Y[i];
        const la = Math.hypot(ax, ay) || 1e-9, lb = Math.hypot(bx, by) || 1e-9;
        const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
        const kappa = turn / ((la + lb) / 2); // signed curvature (1/mm)
        R0[i] = Math.max(-2, Math.min(2, W * kappa));
        const tx = X[i + 1] - X[i - 1], ty = Y[i + 1] - Y[i - 1], tl = Math.hypot(tx, ty) || 1e-9;
        ux[i] = tx / tl; uy[i] = ty / tl;
      }
      const S = R0.slice(); // light 1-2-1 smoothing of curvature
      for (let i = 1; i < N - 1; i++) S[i] = (R0[i - 1] + 2 * R0[i] + R0[i + 1]) / 4;
      const R1 = new Float64Array(N);
      let big = 1e-9;
      for (let i = 1; i < N - 1; i++) {
        let acc = 0, wsum = 0;
        for (let k = 1; k <= K && i - k >= 0; k++) { acc += S[i - k] * G[k]; wsum += G[k]; }
        // Missing upstream (near the source) is padded as straight channel.
        R1[i] = -S[i] + (gamma * acc) / gSum;
        const ease = Math.min(1, (i * ds) / endEase, ((N - 1 - i) * ds) / endEase);
        R1[i] *= ease;
        if (Math.abs(R1[i]) > big) big = Math.abs(R1[i]);
      }
      const h = Math.min(dt, stepMax / big); // fixed explicit step, capped for safety
      for (let i = 1; i < N - 1; i++) {
        // Bends migrate toward the outside: normal = left of flow, moving with −R1.
        const jit = (rand() - 0.5) * noise; // bank irregularities keep feeding new bends upstream
        let x = X[i] + (R1[i] * h + jit) * uy[i], y = Y[i] - (R1[i] * h + jit) * ux[i];
        y -= (y - yc) * 3e-4; // a gentle valley slope keeps the belt from settling against one wall
        y = Math.max(yc - H, Math.min(yc + H, y)); // valley walls
        X[i] = x; Y[i] = y;
      }
      resample();
      cutoffs(step);
      // The wandering channel erodes any lake it comes too close to.
      if (lakes.length) {
        const near = grid(X, Y, erodeD);
        for (const L of lakes)
          for (let i = 0; i < L.x.length; i++) {
            if (!L.alive[i]) continue;
            near(L.x[i], L.y[i], (j) => { if (Math.hypot(X[j] - L.x[i], Y[j] - L.y[i]) < erodeD) L.alive[i] = false; });
          }
      }
    }

    // ---- Output: the channel, then the newest lakes, clipped to the board span x0..x1 ----
    const strokes = [];
    const inside = (x) => x >= x0 && x <= x1;
    // Split a polyline into the runs that lie inside, cutting exactly at the edges; runs shorter than minPts go.
    const clip = (P, rOf, minPts) => {
      let run = [];
      const flush = () => { if (run.length >= minPts) strokes.push({ pts: run, r: run.map((q) => rOf(q[0])) }); run = []; };
      for (let i = 0; i < P.length; i++) {
        const q = P[i];
        if (i > 0 && inside(q[0]) !== inside(P[i - 1][0])) {
          const a = P[i - 1], e = q[0] < x0 || a[0] < x0 ? x0 : x1, t = (e - a[0]) / (q[0] - a[0]);
          const c = [e, a[1] + (q[1] - a[1]) * t];
          if (inside(q[0])) run.push(c); else { run.push(c); flush(); }
        }
        if (inside(q[0])) run.push(q);
      }
      flush();
    };
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < X.length - 1; i++) { X[i] = (X[i - 1] + 2 * X[i] + X[i + 1]) / 4; Y[i] = (Y[i - 1] + 2 * Y[i] + Y[i + 1]) / 4; }
    const chR = (x) => Math.max(MIN_R, (chW / 2) * (1 - taper / 2 + (taper * Math.max(0, Math.min(1, (x - x0) / (x1 - x0))))));
    clip(X.map((x, i) => [x, Y[i]]), chR, 2);

    if (p.lakes) {
      const minPts = Math.ceil((2 * W) / ds);
      const seen = lakes.filter((L) => L.x.some((x, i) => L.alive[i] && inside(x)));
      const kept = seen.slice(-Math.max(1, Math.round(p.keep)));
      const first = kept.length ? kept[0].born : 0, span = Math.max(1, step - first);
      for (const L of kept) {
        const rr = Math.max(MIN_R, lakeR * (1 - Math.max(0, Math.min(1, p.fade)) * 0.7 * (1 - (L.born - first) / span)));
        const M = L.x.length;
        const P = L.x.map((x, i) => [x, L.y[i]]);
        if (L.alive.every(Boolean) && L.x.every(inside)) { strokes.push({ pts: [...P, P[0]], r: new Array(M + 1).fill(rr) }); continue; }
        // Walk the ring from a dead or outside point; each live stretch is clipped like the channel.
        let start = L.alive.indexOf(false);
        if (start < 0) start = L.x.findIndex((x) => !inside(x));
        let run = [];
        const flush = () => { if (run.length) clip(run, () => rr, minPts); run = []; };
        for (let t = 1; t <= M; t++) {
          const i = (start + t) % M;
          if (L.alive[i]) run.push(P[i]); else flush();
        }
        flush();
      }
    }
    return strokes;
  }
})();
