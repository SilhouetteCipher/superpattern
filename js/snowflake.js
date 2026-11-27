// Snow Crystal: Clifford Reiter's local cellular model of snow crystal growth (Chaos, Solitons & Fractals 2005).
// A hexagonal lattice holds a water amount s per cell; s ≥ 1 is ice. A cell is *receptive* if it is ice or touches
// ice. Each step the receptive cells keep their water and gain γ (vapour condensing from the third dimension),
// while the rest diffuse it:  u' = u + α/2·(mean of the 6 neighbours' u − u),  with u = 0 on receptive cells.
// The far boundary is held at the background vapour level β. Starting from one ice cell, the competition between
// the diffusion-limited tips and the γ-fed faces reproduces the Nakaya diagram's habits: low β gives fern-like
// stellar dendrites, higher β and γ give sectored plates and broad hexagons. The lattice gives exact 12-fold
// (D6) symmetry; a little seeded noise in β breaks it into natural, slightly uneven flakes.
// For relief work the ice set is closed (dilate then erode on the lattice) so the one-cell combs of side
// branches fuse into solid vanes, small trapped holes are filled, and the hexagonal cells are rasterised,
// Gaussian-blurred and thresholded into a smooth pseudo-distance (as in Turing). Flakes are laid out singly,
// scattered like snowfall, or as a grid that sweeps β across and γ up the board, after Nakaya's diagram.
(function () {
  const SP = (window.SP = window.SP || {});
  const TAU = Math.PI * 2;
  const S3 = Math.sqrt(3);

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Separable box blur along one axis (running sum, clamped edges).
  function boxAxis(src, dst, nx, ny, r, horiz) {
    if (r < 1) { dst.set(src); return; }
    const inv = 1 / (2 * r + 1);
    const n = horiz ? nx : ny, lines = horiz ? ny : nx;
    const stride = horiz ? 1 : nx, lstride = horiz ? nx : 1;
    const at = (i) => (i < 0 ? 0 : i >= n ? n - 1 : i);
    for (let l = 0; l < lines; l++) {
      const base = l * lstride;
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[base + at(k) * stride];
      for (let i = 0; i < n; i++) {
        dst[base + i * stride] = acc * inv;
        acc += src[base + at(i + r + 1) * stride] - src[base + at(i - r) * stride];
      }
    }
  }
  // Gaussian of radius σ (px) ≈ three box passes per axis.
  function blur(a, nx, ny, sigma) {
    const r = Math.max(0, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
    if (r < 1) return a;
    const t = new Float32Array(a.length);
    for (let k = 0; k < 3; k++) { boxAxis(a, t, nx, ny, r, true); boxAxis(t, a, nx, ny, r, false); }
    return a;
  }

  // ---- Reiter automaton on an axial hex grid of radius N (cells), padded by one ring ----
  function grow(N, alpha, beta, gamma, noise, seed) {
    const W = 2 * N + 3, C = N + 1, n = W * W;
    const s = new Float64Array(n), s2 = new Float64Array(n), u = new Float64Array(n);
    const hd = new Int32Array(n), rec = new Uint8Array(n);
    const rand = rng(seed);
    for (let r = -C; r <= C; r++)
      for (let q = -C; q <= C; q++) {
        const i = (r + C) * W + q + C;
        hd[i] = (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
        s[i] = beta * (1 + noise * (rand() * 2 - 1));
      }
    s[C * W + C] = 1;
    const nb = [1, -1, W, -W, 1 - W, W - 1];
    // Only cells within a window round the crystal are stepped; beyond it the vapour stays at β, which acts as
    // Reiter's fixed outer boundary moving out with the growth front.
    let front = 0;
    const cap = 6000;
    for (let it = 0; it < cap && front < N - 2; it++) {
      const lim = Math.min(N, front + 24);
      const lo = C - lim - 1, hi = C + lim + 1;
      for (let r = lo; r <= hi; r++)
        for (let q = lo; q <= hi; q++) {
          const i = r * W + q;
          if (hd[i] > lim) { u[i] = s[i]; rec[i] = 0; continue; }
          let R = s[i] >= 1;
          if (!R) for (let k = 0; k < 6; k++) if (s[i + nb[k]] >= 1) { R = true; break; }
          rec[i] = R ? 1 : 0;
          u[i] = R ? 0 : s[i];
        }
      for (let r = lo + 1; r < hi; r++)
        for (let q = lo + 1; q < hi; q++) {
          const i = r * W + q;
          if (hd[i] > lim) continue;
          let m = 0;
          for (let k = 0; k < 6; k++) m += u[i + nb[k]];
          const v = (u[i] + (alpha / 2) * (m / 6 - u[i])) + (rec[i] ? s[i] + gamma : 0);
          s2[i] = v;
          if (v >= 1 && hd[i] > front) front = hd[i];
        }
      for (let r = lo + 1; r < hi; r++)
        for (let q = lo + 1; q < hi; q++) { const i = r * W + q; if (hd[i] <= lim) s[i] = s2[i]; }
    }
    const ice = new Uint8Array(n);
    for (let i = 0; i < n; i++) ice[i] = s[i] >= 1 && hd[i] <= N ? 1 : 0;
    return { ice, W, C, N, nb, hd };
  }

  // Morphological closing (k rings) and small-hole fill on the lattice, so combs fuse and no slivers remain.
  function tidy(g, k, holeMax) {
    const { W, nb, hd, N } = g;
    let a = g.ice;
    const n = a.length;
    const step = (src, val) => {
      const d = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        if (hd[i] > N + 1) { d[i] = 0; continue; }
        let x = src[i];
        if (x !== val) for (let j = 0; j < 6; j++) { const t = i + nb[j]; if (t >= 0 && t < n && src[t] === val) { x = val; break; } }
        d[i] = x;
      }
      return d;
    };
    for (let j = 0; j < k; j++) a = step(a, 1);
    for (let j = 0; j < k; j++) a = step(a, 0);
    // Flood the open water from the rim; enclosed pockets under holeMax cells become ice.
    const lab = new Int32Array(n).fill(-1);
    let id = 0;
    const sizes = [], outer = [];
    const stack = [];
    for (let i0 = 0; i0 < n; i0++) {
      if (a[i0] || lab[i0] >= 0 || hd[i0] > N + 1) continue;
      let size = 0, open = false;
      stack.push(i0); lab[i0] = id;
      while (stack.length) {
        const i = stack.pop(); size++;
        if (hd[i] >= N) open = true;
        for (let j = 0; j < 6; j++) {
          const t = i + nb[j];
          if (t < 0 || t >= n || hd[t] > N + 1 || a[t] || lab[t] >= 0) continue;
          lab[t] = id; stack.push(t);
        }
      }
      sizes.push(size); outer.push(open); id++;
    }
    for (let i = 0; i < n; i++) if (!a[i] && lab[i] >= 0 && !outer[lab[i]] && sizes[lab[i]] <= holeMax) a[i] = 1;
    g.ice = a;
    return g;
  }

  // Neighbour directions in order round the hexagon, so consecutive pairs are themselves neighbours.
  const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  function segDist(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
    const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy || 1)));
    return Math.hypot(wx - vx * t, wy - vy * t);
  }

  // Rasterise the ice hexagons (pixel = cell/3), blur with σ, keep as a 0..1 coverage image in flake-local mm.
  // Alongside it, a distance image to the lattice *bonds* between neighbouring ice cells: the blur can thin a
  // one-cell neck below the threshold, so this skeleton (unioned in at a printable radius) keeps every flake in
  // one piece.
  function raster(g, cell, sigmaCells) {
    const { ice, W, C, N } = g;
    const h = cell / 3;
    const ext = (N + 1.5) * cell + 3 * sigmaCells * cell;
    const nx = Math.ceil((2 * ext) / h) + 1;
    const img = new Float32Array(nx * nx), bond = new Float32Array(nx * nx);
    const isIce = (q, r) => Math.abs(q) <= C && Math.abs(r) <= C && ice[(r + C) * W + q + C] === 1;
    const BIG = cell * 2;
    for (let py = 0; py < nx; py++) {
      const y = -ext + py * h;
      for (let px = 0; px < nx; px++) {
        const x = -ext + px * h;
        // pixel → fractional axial → cube rounding
        const fr = (2 * y) / (S3 * cell), fq = x / cell - fr / 2, fs = -fq - fr;
        let q = Math.round(fq), r = Math.round(fr);
        const ss = Math.round(fs);
        const dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(ss - fs);
        if (dq > dr && dq > ds) q = -r - ss; else if (dr > ds) r = -q - ss;
        const k = py * nx + px;
        let d = BIG;
        if (Math.abs(q) <= C + 1 && Math.abs(r) <= C + 1) {
          const c0 = isIce(q, r);
          if (c0) img[k] = 1;
          const ax = cell * (q + r / 2), ay = (cell * r * S3) / 2;
          if (c0) d = Math.hypot(x - ax, y - ay);
          for (let j = 0; j < 6; j++) {
            const [dq, dr] = DIRS[j], [eq, er] = DIRS[(j + 1) % 6];
            if (!isIce(q + dq, r + dr)) continue;
            const bx = ax + cell * (dq + dr / 2), by = ay + (cell * dr * S3) / 2;
            if (c0) d = Math.min(d, segDist(x, y, ax, ay, bx, by));
            if (isIce(q + eq, r + er)) d = Math.min(d, segDist(x, y, bx, by, ax + cell * (eq + er / 2), ay + (cell * er * S3) / 2));
          }
        }
        bond[k] = d;
      }
    }
    blur(img, nx, nx, (sigmaCells * cell) / h);
    return { img, bond, nx, h, ext };
  }

  const cache = new Map();
  function crystal(N, cell, alpha, beta, gamma, noise, seed, close, smooth) {
    const key = [N, cell, alpha, beta, gamma, noise, seed, close, smooth].join('|');
    let c = cache.get(key);
    if (c) return c;
    const g = grow(N, alpha, beta, gamma, noise, seed);
    tidy(g, close, Math.ceil(40 / (0.866 * cell * cell))); // pockets under ~40 mm²
    c = raster(g, cell, smooth);
    if (cache.size > 96) cache.delete(cache.keys().next().value);
    cache.set(key, c);
    return c;
  }
  function sample(c, a, x, y, out) {
    const fx = (x + c.ext) / c.h, fy = (y + c.ext) / c.h;
    if (fx < 0 || fy < 0 || fx >= c.nx - 1 || fy >= c.nx - 1) return out;
    const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i = iy * c.nx + ix;
    return (a[i] * (1 - tx) + a[i + 1] * tx) * (1 - ty) + (a[i + c.nx] * (1 - tx) + a[i + c.nx + 1] * tx) * ty;
  }

  SP.generators.snowflake = {
    id: 'snowflake',
    name: 'Snow Crystal',
    board: true,
    schema: [
      { group: 'Growth' },
      { key: 'beta', label: 'Vapour level β', min: 0.3, max: 0.95, step: 0.01, def: 0.4, rand: [0.35, 0.7] },
      { key: 'gamma', label: 'Vapour feed γ', min: 0, max: 0.01, step: 0.0001, def: 0.001, rand: [0, 0.004] },
      { key: 'alpha', label: 'Diffusion α', min: 0.5, max: 2.5, step: 0.01, def: 1, rand: [0.8, 2] },
      { key: 'noise', label: 'Asymmetry', min: 0, max: 0.05, step: 0.001, def: 0, rand: [0, 0.015] },
      { group: 'Layout' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'single', options: [['single', 'Single crystal'], ['scatter', 'Snowfall scatter'], ['diagram', 'Nakaya grid (β →, γ ↑)']] },
      { key: 'count', label: 'Flakes', min: 2, max: 40, step: 1, def: 12, int: true, rand: [5, 20] },
      { key: 'vary', label: 'Variation', min: 0, max: 1, step: 0.01, def: 0.5, rand: [0.2, 0.9] },
      { key: 'gap', label: 'Gap (mm)', min: 1, max: 30, step: 0.5, def: 4, rand: [2, 8] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 6 },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { group: 'Ice' },
      { key: 'cell', label: 'Ice cell (mm)', min: 0.6, max: 4, step: 0.05, def: 0.8, rand: [0.8, 1.6] },
      { key: 'close', label: 'Fuse branches (cells)', min: 1, max: 3, step: 1, def: 1, int: true, rand: [1, 2] },
      { key: 'smooth', label: 'Roundness (× cell)', min: 0.3, max: 2, step: 0.01, def: 0.6, rand: [0.45, 1] },
      { key: 'thick', label: 'Thickness', min: -0.6, max: 0.6, step: 0.01, def: 0.1, rand: [-0.05, 0.3] },
      { group: 'Field points' },
      { key: 'fieldThick', label: 'Points → thickness', min: -1, max: 1, step: 0.01, def: 0 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const rand = rng(p.seed * 7919 + 13);
      const mg = Math.max(0, p.margin);
      const x0 = mg, y0 = mg, x1 = Math.max(mg + 2, B.w - mg), y1 = Math.max(mg + 2, B.h - mg);
      const cell = Math.max(0.6, p.cell);
      const vary = Math.max(0, Math.min(1, p.vary));
      const clampB = (b) => Math.max(0.3, Math.min(0.95, b));
      const flakes = []; // { x, y, R, rot, beta, gamma }
      const add = (x, y, R, rot, beta, gamma) => { if (R >= 4 * cell) flakes.push({ x, y, R, rot, beta: clampB(beta), gamma: Math.max(0, gamma) }); };

      if (p.layout === 'scatter') {
        // Dart throwing, largest flakes first, each one fully inside the margin and `gap` clear of the others.
        const n = Math.max(2, Math.round(p.count));
        const Rmax = Math.max(6, Math.sqrt(((x1 - x0) * (y1 - y0)) / (n * Math.PI)) * 0.95 - p.gap / 2);
        const want = [];
        for (let k = 0; k < n; k++) want.push(Rmax * (1 - 0.55 * vary * rand()));
        want.sort((a, b) => b - a);
        for (let R of want) {
          for (let tries = 0; tries < 400; tries++) {
            const r = tries > 200 ? R * 0.75 : R;
            if (x1 - x0 < 2 * r || y1 - y0 < 2 * r) continue;
            const x = x0 + r + rand() * (x1 - x0 - 2 * r), y = y0 + r + rand() * (y1 - y0 - 2 * r);
            if (flakes.some((f) => Math.hypot(x - f.x, y - f.y) < f.R + r + p.gap)) continue;
            add(x, y, r, rand() * TAU, p.beta + vary * 0.15 * (rand() * 2 - 1), p.gamma * (1 + vary * (rand() * 2 - 1)));
            break;
          }
        }
      } else if (p.layout === 'diagram') {
        // Nakaya-style chart: vapour level rises left → right, vapour feed rises bottom → top.
        const n = Math.max(2, Math.round(p.count));
        const cols = Math.max(1, Math.round(Math.sqrt((n * (x1 - x0)) / (y1 - y0))));
        const rows = Math.max(1, Math.ceil(n / cols));
        const pw = (x1 - x0) / cols, ph = (y1 - y0) / rows;
        const R = Math.min(pw, ph) / 2 - p.gap / 2;
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < cols; i++) {
            const u = cols > 1 ? i / (cols - 1) : 0.5, v = rows > 1 ? j / (rows - 1) : 0.5;
            const beta = p.beta + vary * 0.4 * (u - 0.5);
            const gamma = p.gamma * (1 + vary * 2 * (v - 0.5)) + vary * 0.002 * v;
            add(x0 + (i + 0.5) * pw, y1 - (j + 0.5) * ph, R, 0, beta, gamma);
          }
      } else {
        add((x0 + x1) / 2, (y0 + y1) / 2, Math.min(x1 - x0, y1 - y0) / 2, Math.PI / 2, p.beta, p.gamma);
      }
      if (!flakes.length) add(B.w / 2, B.h / 2, Math.max(4 * cell, Math.min(B.w, B.h) / 2 - mg), 0, p.beta, p.gamma);

      // Simulate each flake at a lattice radius that fits it, cell size fixed in mm.
      const sig = Math.max(0.3, p.smooth);
      for (const [k, f] of flakes.entries()) {
        const N = Math.max(4, Math.min(140, Math.floor(f.R / cell - 0.5 - sig)));
        f.c = crystal(N, cell, Math.max(0.5, p.alpha), +f.beta.toFixed(4), +f.gamma.toFixed(6), p.noise, p.seed + k * 101, Math.round(p.close), sig);
        f.ca = Math.cos(f.rot); f.sa = Math.sin(f.rot);
      }

      // Coverage b ∈ [0,1] → pseudo-distance: the steepest slope of a blurred step is 1/(σ√2π).
      const G = 1 / (sig * cell * Math.sqrt(TAU));
      const thr = Math.max(0.1, Math.min(0.9, 0.5 - p.thick * 0.6));
      const ft = p.fieldThick && points.length;
      const DMAX = Math.max(4, cell * 6);
      const rb = Math.max(0.33, 0.3 * cell), kb = 0.4 * cell; // bond radius (≥ 0.66 mm wide) and its blend
      const smin = (a, b, k) => { const hh = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - hh * hh * k * 0.25; };
      const evalFn = (x, y) => {
        let best = DMAX;
        const t = ft ? Math.max(0.08, Math.min(0.92, thr - p.fieldThick * 0.35 * fieldAt(x, y))) : thr;
        for (const f of flakes) {
          const dx = x - f.x, dy = y - f.y, d = Math.hypot(dx, dy);
          if (d > f.R + 1) { best = Math.min(best, d - f.R); continue; }
          const lx = dx * f.ca + dy * f.sa, ly = -dx * f.sa + dy * f.ca;
          const body = (t - sample(f.c, f.c.img, lx, ly, 0)) / G, bond = sample(f.c, f.c.bond, lx, ly, DMAX) - rb;
          best = Math.min(best, smin(body, bond, kb));
        }
        return Math.max(-DMAX, Math.min(DMAX, best));
      };
      return { evalFn, domain: { x0: x0 - 3, y0: y0 - 3, x1: x1 + 3, y1: y1 + 3 }, count: flakes.length };
    },
  };
})();
