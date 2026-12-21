// Contours: a topographic map in plan view, drawn the way a cartographer draws relief. A seeded terrain (rolling
// hills with the odd hollow, ridged mountains, an island rising out of a flat sea, or volcanic cones with craters)
// is sampled on a grid and cut at equal height steps — the contour interval. Each level is traced by marching
// squares, the segments chained into closed rings and edge-to-edge lines, then smoothed. Every Nth level is an index
// contour, drawn heavier. Where the ground is steep the lines would crowd into each other, so they are generalised
// like on a printed map: the local spacing between neighbouring contours (interval ÷ slope) is measured along every
// line, and where it can't hold two line widths plus the gap the intermediate lines drop out first, then every other
// index contour, and so on — the hierarchy of a real map. Broken lines are pulled back from the break and taper
// out. Closed rings that go *down* toward their centre are depression contours and carry short ticks pointing
// downhill. Summits get a spot-height dot, with the nearest contours broken round it like round a map label.
// Field points add hills (positive strength) or hollows (negative).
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

  // Terrain h(u, v) with u ∈ [0, A] across and v ∈ [0, 1] down (A = aspect). Raw, un-normalised height; the island
  // is the only terrain with a sea (h < 0).
  function makeTerrain(p, A) {
    const rand = rng(p.seed * 2654435761 + 7);
    const noise = makeNoise(p.seed), noise2 = makeNoise(p.seed + 57);
    const f = Math.max(0.2, p.detail), rough = clamp(p.rough, 0, 1);
    const fbm = (x, y) => noise(x, y) + 0.5 * noise(2.03 * x + 5.2, 2.03 * y + 1.3) + 0.25 * noise(4.1 * x + 9.7, 4.1 * y + 3.1);
    const n = Math.max(1, Math.round(p.peaks));
    const sites = (sMin, sMax, pad) => {
      const out = [];
      for (let k = 0; k < n; k++) out.push({ u: pad * A + rand() * A * (1 - 2 * pad), v: pad + rand() * (1 - 2 * pad), s: (sMin + rand() * (sMax - sMin)) / f, a: 0.45 + rand() * 0.55 });
      return out;
    };
    const gauss = (q, u, v) => { const du = u - q.u, dv = v - q.v; return Math.exp(-(du * du + dv * dv) / (2 * q.s * q.s)); };

    if (p.terrain === 'mountains') {
      const mass = sites(0.14, 0.3, 0.1);
      return (u, v) => {
        const x = u * 1.3 * f, y = v * 1.3 * f;
        let h = 0, a = 1, fr = 1;
        for (let o = 0; o < 3; o++) { const r = 1 - Math.abs(noise(x * fr + o * 7.1, y * fr + o * 3.7)); h += a * r * r; a *= 0.4 + 0.3 * rough; fr *= 2.02; }
        let m = 0;
        for (const q of mass) m += q.a * gauss(q, u, v);
        return h * (0.35 + 0.65 * Math.min(1.2, m)) + 0.6 * m;
      };
    }
    if (p.terrain === 'island') {
      const hills = sites(0.07, 0.16, 0.22);
      // A broad dome stretched to the board's proportions carries the land mass; the hills ride on it.
      const du0 = 0.5 + (rand() - 0.5) * 0.15, dv0 = 0.5 + (rand() - 0.5) * 0.15;
      return (u, v) => {
        const du = u / A - du0, dv = v - dv0;
        let h = 0.55 * Math.exp(-(du * du + dv * dv) / (2 * 0.2 * 0.2));
        for (const q of hills) h += q.a * gauss(q, u, v);
        h += rough * 0.25 * fbm(u * 3 * f, v * 3 * f);
        // Falloff toward the board edge so the coast closes inside the frame.
        const e = Math.min(u, A - u, v, 1 - v) / 0.5;
        const fall = clamp(e * 2.2, 0, 1);
        return h * fall * fall * (3 - 2 * fall) - 0.18 + 0.05 * noise2(u * 6 * f, v * 6 * f);
      };
    }
    if (p.terrain === 'crater') {
      const cones = sites(0.09, 0.17, 0.18);
      return (u, v) => {
        let h = 0;
        for (const q of cones) {
          const d = Math.hypot(u - q.u, v - q.v), rim = q.s * 0.7;
          // Cone flank outside the rim, a bowl inside it whose floor sits well below the rim.
          const prof = d > rim ? Math.exp(-((d - rim) * (d - rim)) / (2 * q.s * q.s * 0.8)) : 1 - 0.55 * (1 - (d / rim) * (d / rim));
          h += q.a * prof;
        }
        return h + rough * 0.3 * (0.5 + 0.5 * fbm(u * 3 * f, v * 3 * f));
      };
    }
    // Hills: Gaussian rises with the odd hollow, over gentle noise.
    const hills = sites(0.08, 0.2, 0.08);
    for (const q of hills) if (rand() < 0.22) q.a = -0.5 * q.a;
    return (u, v) => {
      let h = 0;
      for (const q of hills) h += q.a * gauss(q, u, v);
      return h + rough * 0.4 * (0.5 + 0.5 * fbm(u * 3 * f, v * 3 * f));
    };
  }

  // Marching squares for one level over grid G (nx × ny, origin X0, Y0, step dx), chained into polylines.
  // Returns [{ pts, closed }]. Saddles are resolved with the cell's centre average.
  function traceLevel(G, nx, ny, X0, Y0, dx, dy, c) {
    const adj = new Map(), pos = new Map();
    const pt = (id) => {
      let q = pos.get(id);
      if (q) return q;
      const cell = id >> 1, i = cell % nx, j = (cell - i) / nx;
      const va = G[cell] - c;
      if (id & 1) { const vb = G[cell + nx] - c; const t = va / (va - vb); q = [X0 + i * dx, Y0 + (j + t) * dy]; }
      else { const vb = G[cell + 1] - c; const t = va / (va - vb); q = [X0 + (i + t) * dx, Y0 + j * dy]; }
      pos.set(id, q);
      return q;
    };
    const link = (a, b) => {
      let la = adj.get(a); if (!la) adj.set(a, (la = [])); la.push(b);
      let lb = adj.get(b); if (!lb) adj.set(b, (lb = [])); lb.push(a);
    };
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const k = j * nx + i;
        const a = G[k] - c, b = G[k + 1] - c, d = G[k + nx + 1] - c, e = G[k + nx] - c;
        const code = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (d > 0 ? 2 : 0) | (e > 0 ? 1 : 0);
        if (code === 0 || code === 15) continue;
        const T = 2 * k, R = 2 * (k + 1) + 1, Bm = 2 * (k + nx), L = 2 * k + 1;
        switch (code) {
          case 1: case 14: link(L, Bm); break;
          case 2: case 13: link(Bm, R); break;
          case 3: case 12: link(L, R); break;
          case 4: case 11: link(T, R); break;
          case 6: case 9: link(T, Bm); break;
          case 7: case 8: link(T, L); break;
          case 5: if ((a + b + d + e) / 4 > 0) { link(T, L); link(R, Bm); } else { link(T, R); link(L, Bm); } break;
          case 10: if ((a + b + d + e) / 4 > 0) { link(T, R); link(L, Bm); } else { link(T, L); link(R, Bm); } break;
        }
      }
    const seen = new Set(), lines = [];
    const walk = (start) => {
      const ids = [start];
      seen.add(start);
      let prev = -1, cur = start;
      for (;;) {
        const nb = adj.get(cur);
        let next = -1;
        for (const q of nb) if (q !== prev && !seen.has(q)) { next = q; break; }
        if (next < 0) {
          const closed = nb.length === 2 && ids.length > 2 && nb.includes(start);
          return { pts: ids.map(pt), closed };
        }
        seen.add(next); ids.push(next); prev = cur; cur = next;
      }
    };
    for (const [id, nb] of adj) if (nb.length === 1 && !seen.has(id)) lines.push(walk(id));
    for (const id of adj.keys()) if (!seen.has(id)) lines.push(walk(id));
    return lines;
  }

  // One Laplacian smoothing pass (ends of open lines stay put), then decimate to ≥ `step` mm between points.
  function tidy(pts, closed, step) {
    const n = pts.length;
    let q = pts.map((p, i) => {
      if (!closed && (i === 0 || i === n - 1)) return p;
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      return [0.25 * a[0] + 0.5 * p[0] + 0.25 * b[0], 0.25 * a[1] + 0.5 * p[1] + 0.25 * b[1]];
    });
    const out = [q[0]];
    for (let i = 1; i < n; i++) {
      const l = out[out.length - 1];
      if (Math.hypot(q[i][0] - l[0], q[i][1] - l[1]) >= step || (!closed && i === n - 1)) out.push(q[i]);
    }
    return out;
  }

  SP.generators.contours = {
    id: 'contours',
    name: 'Contours',
    board: true,
    schema: [
      { group: 'Terrain' },
      { key: 'terrain', label: 'Terrain', type: 'select', def: 'hills', options: [['hills', 'Rolling hills'], ['mountains', 'Ridged mountains'], ['island', 'Island in a flat sea'], ['crater', 'Volcanic craters']] },
      { key: 'peaks', label: 'Peaks', min: 1, max: 14, step: 1, def: 6, int: true, rand: [3, 9] },
      { key: 'rough', label: 'Roughness', min: 0, max: 1, step: 0.01, def: 0.35, rand: [0.1, 0.7] },
      { key: 'detail', label: 'Feature scale', min: 0.4, max: 3, step: 0.01, def: 1, rand: [0.7, 1.6] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 21, int: true, rand: [1, 9999] },
      { group: 'Contours' },
      { key: 'levels', label: 'Contour levels', min: 4, max: 70, step: 1, def: 24, int: true, rand: [14, 36] },
      { key: 'indexEvery', label: 'Index contour every', min: 0, max: 10, step: 1, def: 5, int: true, rand: [4, 5], tip: 'Every Nth contour is drawn heavier, as on a printed map. 0 or 1 = all the same weight.' },
      { key: 'width', label: 'Line width (mm)', min: 0.6, max: 4, step: 0.05, def: 0.9, rand: [0.7, 1.4] },
      { key: 'indexWidth', label: 'Index line weight ×', min: 1, max: 3, step: 0.05, def: 1.9, rand: [1.4, 2.4] },
      { key: 'gap', label: 'Min gap (mm)', min: 0.6, max: 5, step: 0.05, def: 0.9, tip: 'Where the slope crowds lines closer than this, intermediate contours drop out first, then every other index contour.' },
      { key: 'taper', label: 'Break taper (mm)', min: 0, max: 12, step: 0.5, def: 3, rand: [0, 6] },
      { group: 'Map marks' },
      { key: 'ticks', label: 'Depression ticks', type: 'bool', def: true },
      { key: 'spots', label: 'Spot heights on summits', type: 'bool', def: true },
      { group: 'Frame' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 10 },
      { key: 'frame', label: 'Neatline frame', type: 'bool', def: false },
    ],

    generateBoard(p, ctx) {
      const { board: B, points } = ctx;
      const out = { strokes: [], blobs: [], count: 0 };
      const rI = Math.max(0.6, p.width) / 2;
      const N = Math.max(0, Math.round(p.indexEvery));
      const hasIdx = N > 1;
      const rX = hasIdx ? rI * Math.max(1, p.indexWidth) : rI;
      const gap = Math.max(0.6, p.gap);
      const mg = clamp(p.margin, 0, Math.min(B.w, B.h) / 2 - 10);
      const edge = mg + rX; // grid edge: lines end here (on the frame's centreline when the frame is on)
      const X0 = edge, Y0 = edge, W = B.w - 2 * edge, H = B.h - 2 * edge;
      if (W < 10 || H < 10) return out;

      // Sample the terrain on a grid of ~0.6 mm (coarser on big boards).
      const S = Math.min(W, H);
      const nx = Math.max(8, Math.round(W / clamp(S / 300, 0.5, 1.2)) + 1);
      const dx = W / (nx - 1);
      const ny = Math.max(8, Math.round(H / dx) + 1);
      const dy = H / (ny - 1);
      const terrain = makeTerrain(p, W / S);
      const G = new Float64Array(nx * ny);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) G[j * nx + i] = terrain((i * dx) / S, (j * dy) / S);
      // Normalise to [0, 1] (the island keeps its sea below 0).
      let lo = Infinity, hi = -Infinity;
      for (const v of G) { if (v < lo) lo = v; if (v > hi) hi = v; }
      const island = p.terrain === 'island';
      if (island) { const top = Math.max(1e-6, hi); for (let k = 0; k < G.length; k++) G[k] /= top; }
      else { const span = hi - lo > 1e-9 ? hi - lo : 1; for (let k = 0; k < G.length; k++) G[k] = (G[k] - lo) / span; }
      // Field points: hills (+) or hollows (−).
      for (const q of points) {
        const s = Math.max(4, q.radius || 30), a = 0.6 * (q.strength || 0);
        if (!a) continue;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const ddx = X0 + i * dx - q.x, ddy = Y0 + j * dy - q.y;
          G[j * nx + i] += a * Math.exp(-(ddx * ddx + ddy * ddy) / (s * s));
        }
      }
      const sampleAt = (x, y, arr) => {
        const fx = clamp((x - X0) / dx, 0, nx - 1.001), fy = clamp((y - Y0) / dy, 0, ny - 1.001);
        const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, k = j * nx + i;
        return (arr[k] * (1 - tx) + arr[k + 1] * tx) * (1 - ty) + (arr[k + nx] * (1 - tx) + arr[k + nx + 1] * tx) * ty;
      };
      // Slope (height units per mm) by central differences.
      const GX = new Float64Array(nx * ny), GY = new Float64Array(nx * ny);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = Math.max(0, i - 1), b = Math.min(nx - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(ny - 1, j + 1);
        GX[j * nx + i] = (G[j * nx + b] - G[j * nx + a]) / ((b - a) * dx);
        GY[j * nx + i] = (G[d * nx + i] - G[c * nx + i]) / ((d - c) * dy);
      }

      // Levels and their rank in the thinning hierarchy: rank R survives where the contours of rank ≥ R, spaced
      // periods[R] intervals apart, still clear each other.
      const nL = Math.max(2, Math.round(p.levels));
      const step = 1 / (nL + 1);
      const periods = [1];
      if (hasIdx) periods.push(N);
      while (periods.length < 9) periods.push(periods[periods.length - 1] * 2);
      const rankOf = (k) => { let R = 0; for (let q = 1; q < periods.length; q++) if (k % periods[q] === 0) R = q; return R; };
      const need = periods.map((_, R) => 1.15 * (R === 0 ? rI + rX + gap : hasIdx ? 2 * rX + gap : 2 * rI + gap));
      const minRank = (s) => { for (let R = 0; R < periods.length; R++) if (s * periods[R] >= need[R]) return R; return 99; };
      const levels = [];
      if (island) {
        levels.push({ c: 0.004, k: 0, rank: periods.length - 1, idx: true });
        for (let k = 1; k < nL; k++) levels.push({ c: k * step * 1.08, k, rank: rankOf(k), idx: hasIdx && k % N === 0 });
      } else for (let k = 1; k <= nL; k++) levels.push({ c: k * step, k, rank: rankOf(k), idx: hasIdx && k % N === 0 });

      // Spot heights: grid maxima that rise above the lowest contour and sit clear of the edge.
      const spots = [];
      const spotR = Math.max(0.8, rX * 1.5 + 0.3);
      if (p.spots) {
        const win = Math.max(2, Math.round(Math.max(10, S / 9) / dx)), clear = spotR + gap + 2;
        for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
          const v = G[j * nx + i];
          if (v < levels[0].c + step) continue;
          const x = X0 + i * dx, y = Y0 + j * dy;
          if (x - X0 < clear || X0 + W - x < clear || y - Y0 < clear || Y0 + H - y < clear) continue;
          let top = true;
          for (let jj = Math.max(0, j - win); jj <= Math.min(ny - 1, j + win) && top; jj++)
            for (let ii = Math.max(0, i - win); ii <= Math.min(nx - 1, i + win); ii++)
              if (G[jj * nx + ii] > v || (G[jj * nx + ii] === v && jj * nx + ii < j * nx + i)) { top = false; break; }
          if (top && spots.every((q) => Math.hypot(q.x - x, q.y - y) > 4 * clear)) spots.push({ x, y, h: v });
        }
        spots.sort((a, b) => b.h - a.h);
        spots.length = Math.min(spots.length, Math.max(2, 2 * Math.round(p.peaks)));
        for (const q of spots) out.blobs.push({ x: q.x, y: q.y, r: spotR });
      }

      const minLen = Math.max(8, 10 * rX);
      const rTick = Math.max(MIN_R, rI * 0.85);
      for (const L of levels) {
        const r0 = L.idx ? rX : rI;
        for (const line of traceLevel(G, nx, ny, X0, Y0, dx, dy, L.c)) {
          let pts = tidy(line.pts, line.closed, 0.9);
          const closed = line.closed;
          if (pts.length < (closed ? 4 : 2)) continue;
          // Per-point spacing to the next contour, whether this level survives there, and clearance round spots.
          const n = pts.length;
          const sp = new Float64Array(n), keep = new Uint8Array(n);
          for (let i = 0; i < n; i++) {
            const [x, y] = pts[i];
            const g = Math.hypot(sampleAt(x, y, GX), sampleAt(x, y, GY));
            sp[i] = g > 1e-9 ? step / g : 1e9;
            keep[i] = L.rank >= minRank(sp[i]) ? 1 : 0;
            for (const q of spots) if (Math.hypot(q.x - x, q.y - y) < spotR + gap + r0) { keep[i] = 0; break; }
          }
          // Depression ring? Walking inward goes downhill.
          let depress = false;
          if (closed && p.ticks) {
            let A = 0, dot = 0;
            for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; }
            for (let i = 0; i < n; i++) {
              const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1];
              const sg = Math.sign(A), ix = -ty * sg, iy = tx * sg;
              dot += ix * sampleAt(pts[i][0], pts[i][1], GX) + iy * sampleAt(pts[i][0], pts[i][1], GY);
            }
            depress = dot < 0;
          }
          // Unroll closed rings with a break so they can be split into runs like open lines.
          let P = pts, K = keep, SPc = sp, ring = false;
          if (closed) {
            let b = -1;
            for (let i = 0; i < n; i++) if (!keep[i]) { b = i; break; }
            if (b < 0) ring = true;
            const o = b < 0 ? 0 : b;
            P = []; K = []; SPc = [];
            for (let i = 0; i <= n; i++) { const m = (o + i) % n; P.push(pts[m]); K.push(keep[m]); SPc.push(sp[m]); }
          }
          const m = P.length;
          // Arc length, and distance along the line to the nearest dropped point (for pull-back and taper).
          const s = new Float64Array(m);
          for (let i = 1; i < m; i++) s[i] = s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
          const dBreak = new Float64Array(m).fill(Infinity);
          let last = -Infinity;
          for (let i = 0; i < m; i++) { if (!K[i]) last = s[i]; dBreak[i] = s[i] - last; }
          last = Infinity;
          for (let i = m - 1; i >= 0; i--) { if (!K[i]) last = s[i]; dBreak[i] = Math.min(dBreak[i], last - s[i]); }
          const ok = (i) => K[i] && dBreak[i] >= r0 + gap / 2;
          let i = 0;
          while (i < m) {
            if (!ok(i)) { i++; continue; }
            let e = i;
            while (e + 1 < m && ok(e + 1)) e++;
            const len = s[e] - s[i];
            // A whole ring must be big enough to keep an open eye (no rings that close up into dots).
            if (len >= (ring ? Math.max(minLen, 2 * Math.PI * 2.2 * (r0 + gap)) : minLen)) {
              const run = [], rr = [];
              for (let j = i; j <= e; j++) {
                let r = r0;
                if (p.taper > 0 && Number.isFinite(dBreak[j])) r *= Math.sin((Math.PI / 2) * Math.min(1, (dBreak[j] - r0 - gap / 2 + 0.4) / p.taper));
                run.push(P[j]); rr.push(Math.max(MIN_R, r));
              }
              if (ring) { run[run.length - 1] = run[0]; rr[rr.length - 1] = rr[0]; }
              out.strokes.push({ pts: run, r: rr });
              out.count++;
              // Downhill ticks on depression rings, where the next contour inside leaves room.
              if (depress) {
                const tickStep = Math.max(4, 5 * rI + 2.5);
                let nextAt = s[i] + tickStep / 2;
                for (let j = i; j <= e; j++) {
                  if (s[j] < nextAt || rr[j] < r0 * 0.95) continue;
                  const [x, y] = P[j];
                  const gx = sampleAt(x, y, GX), gy = sampleAt(x, y, GY), g = Math.hypot(gx, gy);
                  if (g < 1e-9) continue;
                  const room = SPc[j] * periods[Math.min(periods.length - 1, minRank(SPc[j]))] - r0 - gap - rTick;
                  const tl = Math.min(1.6 + 2.5 * rI, room, ring ? (0.3 * s[m - 1]) / (2 * Math.PI) : Infinity);
                  if (tl < 1) continue;
                  out.strokes.push({ pts: [[x, y], [x - (gx / g) * tl, y - (gy / g) * tl]], r: [rTick, rTick] });
                  nextAt = s[j] + tickStep;
                }
              }
            }
            i = e + 1;
          }
        }
      }

      if (p.frame) {
        const a = mg + rX, b = B.w - mg - rX, c = mg + rX, d = B.h - mg - rX;
        out.strokes.push({ pts: [[a, c], [b, c], [b, d], [a, d], [a, c]], r: [rX, rX, rX, rX, rX] });
      }
      out.k = 0.2;
      return out;
    },
  };
})();
