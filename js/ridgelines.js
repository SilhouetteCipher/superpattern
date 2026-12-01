// Ridgelines: a height field drawn as stacked horizontal profiles seen from a low angle, the "joy plot" of pulsar
// charts and the hidden-line terrain renders of early computer graphics. Each row samples the terrain at its own
// depth, is lifted by the height there and set on a baseline that spreads toward the viewer (perspective also
// shrinks the far rows' relief). Rows are drawn front to back against a running horizon — the highest point drawn
// so far in every column — so a row only shows where it rises above everything in front of it: the plotter's
// running-maximum hidden-line test instead of painted fills. The test keeps a clearance of both line radii plus
// "Gap", stretched by the local slope so steep flanks keep the same true distance, so a ridge that dives behind
// another stops short of it instead of fusing. Visible runs end in a taper (the line seems to slip behind the
// ridge) and runs too short to print are dropped. Terrains: Pulsar (a shared, centre-weighted pulse shape with
// fresh spikes on every row, flat at the sides), Hills (seeded Gaussian peaks plus noise, coherent from row to
// row), Dunes (sharp-crested, wind-warped ridges running across the rows) and Noise (ridged fractal noise).
// Width can swell with height so peaks read heavier in relief. Field points add hills (positive strength) or dips.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Seeded 2D gradient noise with quintic fade, roughly in [-1, 1].
  function makeNoise(seed) {
    const rand = rng(seed * 7919 + 13);
    const perm = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256);
    const idx = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = idx[i & 255];
    for (let i = 0; i < 256; i++) { const a = rand() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const g = (i, j, dx, dy) => { const h = perm[(perm[(xi + i) & 255] + yi + j) & 255]; return gx[h] * dx + gy[h] * dy; };
      const u = fade(xf), v = fade(yf);
      const a = g(0, 0, xf, yf) + u * (g(1, 0, xf - 1, yf) - g(0, 0, xf, yf));
      const b = g(0, 1, xf, yf - 1) + u * (g(1, 1, xf - 1, yf - 1) - g(0, 1, xf, yf - 1));
      return (a + v * (b - a)) * 1.4;
    };
  }

  // Terrain h(u, v, row) over u ∈ [0, 1] across, v ∈ [0, 1] back → front. Returns raw (un-normalised) height.
  function makeTerrain(p, aspect) {
    const rand = rng(p.seed * 2654435761 + 11);
    const noise = makeNoise(p.seed), noise2 = makeNoise(p.seed + 101);
    const f = Math.max(0.2, p.detail);
    const rough = clamp(p.rough, 0, 1);
    const fbm = (x, y) => noise(x, y) + 0.5 * noise(2.03 * x + 5.2, 2.03 * y + 1.3) + 0.25 * noise(4.1 * x + 9.7, 4.1 * y + 3.1);
    const n = Math.max(1, Math.round(p.peaks));
    const g = (x, c, s) => Math.exp(-((x - c) * (x - c)) / (2 * s * s));
    if (p.terrain === 'pulsar') {
      // Shared pulse profile under a centre window; each row adds its own spikes and jitter.
      const base = [];
      for (let k = 0; k < Math.min(4, n); k++) base.push({ c: 0.5 + (rand() - 0.5) * 0.16, s: 0.015 + rand() * 0.035, a: 0.5 + rand() * 0.5 });
      const rowCache = new Map();
      const spikes = (row) => {
        let s = rowCache.get(row);
        if (!s) {
          const r2 = rng(p.seed * 977 + row * 7349 + 5);
          s = [];
          for (let k = 0; k < n; k++) s.push({ c: 0.5 + (r2() - 0.5) * 0.28, s: 0.008 + r2() * 0.02, a: r2() * r2() * 0.7 });
          rowCache.set(row, s);
        }
        return s;
      };
      return (u, v, row) => {
        const w = g(u, 0.5, 0.13);
        let h = 0;
        for (const b of base) h += b.a * g(u, b.c, b.s * 2.2);
        for (const s of spikes(row)) h += s.a * g(u, s.c, s.s);
        h += rough * 0.6 * Math.abs(noise(u * 18 * f, row * 0.37));
        return w * h + 0.04 * rough * noise2(u * 40 * f, row * 0.9);
      };
    }
    if (p.terrain === 'dunes') {
      const ang = (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.45), k = 1.2 + n * 0.45;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      return (u, v) => {
        const x = u * aspect, y = v;
        const t = (x * ca + y * sa) * k + 0.6 * (0.5 + rough) * fbm(x * 1.3 * f, y * 1.3 * f);
        const ph = t - Math.floor(t);
        const crest = ph < 0.7 ? ph / 0.7 : (1 - ph) / 0.3; // gentle windward slope, steep lee face
        return crest * crest * (0.65 + 0.35 * noise2(x * 2 * f, y * 2 * f)) + rough * 0.15 * fbm(x * 6 * f, y * 6 * f);
      };
    }
    if (p.terrain === 'noise') {
      return (u, v) => {
        const x = u * aspect * 2.2 * f, y = v * 2.2 * f;
        let h = 0, a = 1, fr = 1;
        for (let o = 0; o < 4; o++) { const r = 1 - Math.abs(noise(x * fr + o * 7.1, y * fr + o * 3.7)); h += a * r * r; a *= 0.45 + 0.3 * rough; fr *= 2.02; }
        return h;
      };
    }
    // Hills: Gaussian peaks, coherent across rows.
    const hills = [];
    for (let k = 0; k < n; k++) hills.push({ u: 0.12 + rand() * 0.76, v: 0.08 + rand() * 0.8, s: 0.07 + rand() * 0.13, a: 0.45 + rand() * 0.55 });
    return (u, v) => {
      let h = 0;
      for (const q of hills) { const du = (u - q.u) * aspect, dv = v - q.v; h += q.a * Math.exp(-(du * du + dv * dv) / (2 * q.s * q.s)); }
      return h + rough * 0.35 * (0.5 + 0.5 * fbm(u * aspect * 3 * f, v * 3 * f));
    };
  }

  SP.generators.ridgelines = {
    id: 'ridgelines',
    name: 'Ridgelines',
    board: true,
    schema: [
      { group: 'Terrain' },
      { key: 'terrain', label: 'Terrain', type: 'select', def: 'pulsar', options: [['pulsar', 'Pulsar (joy plot)'], ['hills', 'Hills'], ['dunes', 'Dunes'], ['noise', 'Ridged noise']] },
      { key: 'peaks', label: 'Peaks / ridges', min: 1, max: 12, step: 1, def: 4, int: true, rand: [2, 8] },
      { key: 'rough', label: 'Roughness', min: 0, max: 1, step: 0.01, def: 0.4, rand: [0.1, 0.8] },
      { key: 'detail', label: 'Detail scale', min: 0.3, max: 3, step: 0.01, def: 1, rand: [0.6, 1.8] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 12, int: true, rand: [1, 9999] },
      { group: 'Rows' },
      { key: 'rows', label: 'Rows', min: 6, max: 120, step: 1, def: 42, int: true, rand: [24, 64] },
      { key: 'amp', label: 'Relief height (mm)', min: 2, max: 150, step: 0.5, def: 26, rand: [14, 45] },
      { key: 'persp', label: 'Perspective', min: 0, max: 2, step: 0.01, def: 0.3, rand: [0, 1] },
      { group: 'Line' },
      { key: 'width', label: 'Width (mm)', min: 0.6, max: 5, step: 0.05, def: 1.3, rand: [0.9, 2] },
      { key: 'swell', label: 'Swell on peaks', min: 0, max: 2, step: 0.01, def: 0.3, rand: [0, 1] },
      { key: 'gap', label: 'Min gap (mm)', min: 0.6, max: 5, step: 0.05, def: 0.9 },
      { key: 'taper', label: 'End taper (mm)', min: 0, max: 20, step: 0.5, def: 3, rand: [0, 8] },
      { key: 'minRun', label: 'Shortest run (mm)', min: 1, max: 30, step: 0.5, def: 5 },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.2, rand: [0.05, 0.5] },
      { group: 'Frame' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 10 },
    ],

    generateBoard(p, ctx) {
      const { board: B, points } = ctx;
      const out = { strokes: [], blobs: [], count: 0 };
      const mg = clamp(p.margin, 0, Math.min(B.w, B.h) / 2 - 5);
      const w0 = Math.max(0.6, p.width) / 2, swell = Math.max(0, p.swell);
      const rMax = w0 * (1 + swell);
      const gap = Math.max(0.6, p.gap);
      const x0 = mg + rMax, x1 = B.w - mg - rMax, yTop = mg + rMax, yBot = B.h - mg - rMax;
      if (x1 - x0 < 10 || yBot - yTop < 10) return out;
      const dx = 0.5;
      const nx = Math.floor((x1 - x0) / dx) + 1;
      const terrain = makeTerrain(p, (x1 - x0) / (yBot - yTop));

      // Baselines: rows spread toward the viewer, far relief shrinks with perspective.
      const kp = Math.max(0, p.persp) * 1.6;
      const spread = (v) => (kp < 1e-3 ? v : (Math.exp(kp * v) - 1) / (Math.exp(kp) - 1));
      const sc = (v) => (1 + Math.max(0, p.persp) * v) / (1 + Math.max(0, p.persp));
      const amp0 = Math.max(1, Math.min(p.amp, (0.85 * (yBot - yTop)) / sc(0)));
      let yBack = yTop + amp0 * sc(0);
      const yFront = yBot;
      // Rows are capped so even the tightest (rearmost) pitch clears two flat lines and the gap — otherwise a
      // flat stretch, or a terrain that barely changes from row to row, would be hidden behind the row in front.
      const slope0 = kp < 1e-3 ? 1 : kp / (Math.exp(kp) - 1);
      const clr = (2 * w0 + gap) * 1.1;
      const N = Math.max(2, Math.min(Math.round(p.rows), Math.floor(((yFront - yBack) * slope0) / clr) + 1));

      // Sample and normalise the terrain to [0, 1] over every row.
      const H = [];
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < N; i++) {
        const v = i / (N - 1), row = new Float64Array(nx);
        for (let k = 0; k < nx; k++) { const h = terrain(k / (nx - 1), v, i); row[k] = h; if (h < lo) lo = h; if (h > hi) hi = h; }
        H.push(row);
      }
      const span = hi - lo > 1e-9 ? hi - lo : 1;
      // Steepness cap: on slopes steeper than ~2.5 : 1 neighbouring rows crowd within a line width of each other
      // and vanish behind one another, so the relief is lowered until 95% of the terrain is gentler than that.
      const sl = [];
      for (let i = 0; i < N; i += Math.max(1, Math.floor(N / 24))) for (let k = 0; k + 4 < nx; k += 4) sl.push(Math.abs(H[i][k + 4] - H[i][k]) / span / (4 * dx));
      sl.sort((a, b) => a - b);
      const s95 = sl[Math.floor(sl.length * 0.95)] || 0;
      const amp = s95 > 1e-6 ? Math.min(amp0, 2.5 / s95) : amp0;
      yBack = yTop + amp * sc(0); // lower relief frees headroom: spread the rows into it (pitch only grows)

      // Field points: hills (+) or dips (−) at their board position, mapped onto the nearest depth.
      const bumps = points.map((q) => ({ k: (q.x - x0) / dx, v: clamp((q.y - yBack) / Math.max(1, yFront - yBack), 0, 1), s: Math.max(4, q.radius || 30), a: q.strength || 0 }));

      const horizon = new Float64Array(nx).fill(Infinity), hR = new Float64Array(nx);
      const lines = [];
      for (let i = N - 1; i >= 0; i--) {
        const v = i / (N - 1), base = yBack + (yFront - yBack) * spread(v), s = sc(v);
        const ys = new Float64Array(nx), rs = new Float64Array(nx);
        for (let k = 0; k < nx; k++) {
          let h = (H[i][k] - lo) / span;
          for (const b of bumps) {
            const ddx = (k - b.k) * dx, ddy = (v - b.v) * (yFront - yBack);
            h += 0.6 * b.a * Math.exp(-(ddx * ddx + ddy * ddy) / (b.s * b.s));
          }
          h = clamp(h, -0.3, 1.3);
          ys[k] = clamp(base - amp * s * h, yTop, yBot);
          rs[k] = w0 * (1 + swell * clamp(h, 0, 1));
        }
        const vis = new Uint8Array(nx);
        for (let k = 0; k < nx; k++) {
          if (horizon[k] === Infinity) { vis[k] = 1; continue; }
          const a = Math.max(0, k - 1), b = Math.min(nx - 1, k + 1);
          const sh = Number.isFinite(horizon[a]) && Number.isFinite(horizon[b]) ? (horizon[b] - horizon[a]) / ((b - a) * dx) : 0;
          const sr = (ys[b] - ys[a]) / ((b - a) * dx);
          const slope = Math.min(6, Math.max(Math.abs(sh), Math.abs(sr)));
          vis[k] = horizon[k] - ys[k] >= (rs[k] + hR[k] + gap) * Math.sqrt(1 + slope * slope) ? 1 : 0;
        }
        // Pull each run back from a hidden break by its radius + half the gap, so the round end of a run can't
        // fuse with the next run of the same row across a short hidden stretch, or with the ridge it dives behind.
        const cut = new Uint8Array(nx);
        for (let k = 0; k < nx; k++) {
          if (vis[k]) continue;
          const reach = Math.ceil((Math.max(rs[k], w0) + gap / 2) / dx);
          for (let j = Math.max(0, k - reach); j <= Math.min(nx - 1, k + reach); j++) cut[j] = 1;
        }
        for (let k = 0; k < nx; k++) if (cut[k]) vis[k] = 0;
        for (let k = 0; k < nx; k++) if (ys[k] < horizon[k]) { horizon[k] = ys[k]; hR[k] = rs[k]; }
        lines.push({ ys, rs, vis });
      }

      // Visible runs → tapered strokes; drop specks, decimate to ~1 mm.
      const minRun = Math.max(1, p.minRun, 2 * rMax);
      for (const L of lines) {
        let k = 0;
        while (k < nx) {
          if (!L.vis[k]) { k++; continue; }
          let e = k;
          while (e + 1 < nx && L.vis[e + 1]) e++;
          const len = (e - k) * dx;
          if (len >= minRun) {
            const pts = [], r = [];
            const leftOpen = k > 0, rightOpen = e < nx - 1; // ends at the frame stay full width
            for (let j = k; j <= e; j++) {
              if (j !== k && j !== e && (j - k) % 2) continue;
              let rr = L.rs[j];
              if (p.taper > 0) {
                const dl = leftOpen ? (j - k) * dx : Infinity, dr = rightOpen ? (e - j) * dx : Infinity;
                rr *= Math.sin((Math.PI / 2) * Math.min(1, (Math.min(dl, dr) + dx) / p.taper));
              }
              pts.push([x0 + j * dx, L.ys[j]]);
              r.push(Math.max(MIN_R, rr));
            }
            if (pts.length >= 2) { out.strokes.push({ pts, r }); out.count++; }
          }
          k = e + 1;
        }
      }
      out.k = Math.max(0.02, p.fillet);
      return out;
    },
  };
})();
