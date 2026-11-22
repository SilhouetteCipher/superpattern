// TSP Art: a single closed line that never crosses itself, after Bosch & Herman's continuous-line drawings and
// Kaplan & Bosch's "TSP Art" (Bridges 2005). A tone map is stippled with a variable-radius Poisson-disc sampler
// (Bridson): dots sit "Dense spacing" apart where the tone is dark and "Sparse spacing" apart where it is light.
// The dots are the cities of a travelling-salesman tour: they are first ordered along a Hilbert curve, then the
// tour is shortened by 2-opt over each city's nearest neighbours, and a final pass finds any two edges that still
// cross and uncrosses them (each 2-opt swap shortens the tour, so it terminates with a simple closed curve).
// A few relaxation steps push vertices off edges that pass too close, the loop is rounded by Chaikin corner
// cutting, and it is drawn as one closed band whose radius shrinks wherever the line folds back near itself,
// so the gap between neighbouring runs never drops below "Min gap". Tone comes from a radial vignette, ripples,
// soft blobs, value noise, a linear ramp or stripes, plus any field points on the board. Results are memoised.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3;
  const MAX_PTS = 6000;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Seeded 2D value noise, two octaves, roughly 0..1.
  function valueNoise(seed) {
    const h = (i, j) => {
      let t = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 2246822519);
      t = Math.imul(t ^ (t >>> 13), 1274126177);
      return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
    };
    const s = (t) => t * t * (3 - 2 * t);
    const one = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y), fx = s(x - i), fy = s(y - j);
      const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    return (x, y) => (one(x, y) * 2 + one(x * 2.03 + 17.1, y * 2.03 - 9.4)) / 3;
  }

  // Hilbert index of (x, y) on an n×n grid (n a power of two).
  function hilbert(n, x, y) {
    let d = 0;
    for (let s = n >> 1; s > 0; s >>= 1) {
      const rx = (x & s) > 0 ? 1 : 0, ry = (y & s) > 0 ? 1 : 0;
      d += s * s * ((3 * rx) ^ ry);
      if (ry === 0) { if (rx === 1) { x = s - 1 - x; y = s - 1 - y; } const t = x; x = y; y = t; }
    }
    return d;
  }

  let memoKey = '', memoOut = null;

  SP.generators.tsp = {
    id: 'tsp',
    name: 'TSP Art',
    board: true,
    schema: [
      { group: 'Tone' },
      { key: 'tone', label: 'Tone map', type: 'select', def: 'radial', options: [['radial', 'Radial vignette'], ['ripples', 'Ripples'], ['blobs', 'Soft blobs'], ['noise', 'Value noise'], ['ramp', 'Linear ramp'], ['stripes', 'Stripes'], ['flat', 'Flat (field points only)']] },
      { key: 'scale', label: 'Feature size (mm)', min: 10, max: 160, step: 1, def: 50, rand: [28, 90] },
      { key: 'angle', label: 'Angle °', min: -180, max: 180, step: 1, def: 30, rand: [-90, 90] },
      { key: 'contrast', label: 'Contrast', min: 0.3, max: 3, step: 0.01, def: 0.9, rand: [0.6, 1.6] },
      { key: 'invert', label: 'Invert tone', type: 'bool', def: false },
      { group: 'Stipple' },
      { key: 'dense', label: 'Dense spacing (mm)', min: 2, max: 10, step: 0.1, def: 2.6, rand: [2.4, 3.6] },
      { key: 'sparse', label: 'Sparse spacing (mm)', min: 3, max: 30, step: 0.1, def: 8, rand: [6, 12] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { group: 'Bounds' },
      { key: 'bound', label: 'Shape', type: 'select', def: 'rect', options: [['rect', 'Rounded rectangle'], ['ellipse', 'Ellipse']] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 8 },
      { group: 'Line' },
      { key: 'width', label: 'Width (mm)', min: 0.6, max: 4, step: 0.05, def: 1.1, rand: [0.8, 1.6] },
      { key: 'smooth', label: 'Rounding passes', min: 0, max: 3, step: 1, def: 2, int: true, rand: [1, 3] },
      { key: 'gap', label: 'Min gap (mm)', min: 0.6, max: 4, step: 0.05, def: 0.9 },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 2, step: 0.01, def: 0.25, rand: [0.1, 0.5] },
    ],

    generateBoard(p, ctx) {
      const { board: B, points, fieldAt } = ctx;
      const key = JSON.stringify([p, B.w, B.h, points.map((q) => [q.x, q.y, q.radius, q.strength, q.falloff])]);
      if (key === memoKey && memoOut) return memoOut;
      const out = tour(p, B, points.length ? fieldAt : null);
      memoKey = key;
      memoOut = out;
      return out;
    },
  };

  function tour(p, B, fieldAt) {
    const rand = rng(p.seed * 2654435761 + 3);
    const gap = Math.max(0.6, p.gap);
    const rMax = Math.max(MIN_R, p.width / 2);
    const s0 = Math.max(2, p.dense, 2 * rMax + gap + 0.4), s1 = Math.max(s0, p.sparse);
    const mg = Math.max(0, p.margin) + rMax;
    const out = { strokes: [], blobs: [], count: 0, k: p.fillet || 0.25 };
    const cx = B.w / 2, cy = B.h / 2, hx = B.w / 2 - mg, hy = B.h / 2 - mg;
    if (hx < 2 * s1 || hy < 2 * s1) return out;

    // ---- Bounds as a signed distance (negative inside) ----
    const ell = p.bound === 'ellipse';
    const cr = Math.min(hx, hy, 3 * s0);
    const sd = ell
      ? (x, y) => { const u = (x - cx) / hx, v = (y - cy) / hy; return (Math.hypot(u, v) - 1) * Math.min(hx, hy); }
      : (x, y) => {
        const qx = Math.abs(x - cx) - (hx - cr), qy = Math.abs(y - cy) - (hy - cr);
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cr;
      };

    // ---- Tone: 1 = dark (dense dots), 0 = light ----
    const S = Math.max(5, p.scale), th = (p.angle * Math.PI) / 180, ca = Math.cos(th), sa = Math.sin(th);
    const R = Math.min(hx, hy);
    const noise = valueNoise(p.seed);
    const blobs = [];
    if (p.tone === 'blobs') {
      const n = Math.max(2, Math.min(40, Math.round(((4 * hx * hy) / (S * S)) * 0.5)));
      for (let i = 0; i < n; i++) blobs.push([cx + (rand() * 2 - 1) * hx, cy + (rand() * 2 - 1) * hy, S * (0.35 + rand() * 0.4)]);
    }
    const base = (x, y) => {
      const u = x - cx, v = cy - y;
      switch (p.tone) {
        case 'radial': return 1 - Math.min(1, Math.hypot(u, v) / (R * 1.15));
        case 'ripples': return 0.5 + 0.5 * Math.cos((2 * Math.PI * Math.hypot(u, v)) / S);
        case 'blobs': { let t = 0; for (const b of blobs) t += Math.exp(-((x - b[0]) ** 2 + (y - b[1]) ** 2) / (2 * b[2] * b[2])); return Math.min(1, t); }
        case 'noise': return Math.min(1, Math.max(0, (noise(x / S, y / S) - 0.2) / 0.6));
        case 'ramp': { const w = Math.abs(hx * ca) + Math.abs(hy * sa); return 0.5 + (u * ca + v * sa) / (2 * Math.max(1, w)); }
        case 'stripes': return 0.5 + 0.5 * Math.cos((2 * Math.PI * (u * ca + v * sa)) / S);
        default: return 0;
      }
    };
    const gam = Math.max(0.3, p.contrast);
    const tone = (x, y) => {
      let t = base(x, y);
      if (fieldAt) t += fieldAt(x, y);
      t = Math.min(1, Math.max(0, t));
      if (p.invert) t = 1 - t;
      return Math.pow(t, gam);
    };
    const spacing = (x, y) => s1 + (s0 - s1) * tone(x, y);

    // ---- Variable-radius Poisson-disc stipple (Bridson) ----
    const cs = s0 / Math.SQRT2, gw = Math.ceil(B.w / cs) + 1, gh = Math.ceil(B.h / cs) + 1;
    const grid = new Int32Array(gw * gh).fill(-1);
    const X = [], Y = [], Rr = [];
    const reach = Math.ceil(s1 / cs);
    const fits = (x, y, r) => {
      if (sd(x, y) > -s0 * 0.35) return false;
      const ci = Math.floor(x / cs), cj = Math.floor(y / cs);
      if (ci < 0 || cj < 0 || ci >= gw || cj >= gh) return false;
      for (let j = Math.max(0, cj - reach); j <= Math.min(gh - 1, cj + reach); j++)
        for (let i = Math.max(0, ci - reach); i <= Math.min(gw - 1, ci + reach); i++) {
          const k = grid[j * gw + i];
          if (k >= 0 && Math.hypot(X[k] - x, Y[k] - y) < (r + Rr[k]) / 2) return false;
        }
      return true;
    };
    const add = (x, y, r) => {
      const k = X.length;
      X.push(x); Y.push(y); Rr.push(r);
      grid[Math.floor(y / cs) * gw + Math.floor(x / cs)] = k;
      return k;
    };
    const active = [];
    for (let tries = 0; tries < 60 && !active.length; tries++) {
      const x = cx + (rand() - 0.5) * hx, y = cy + (rand() - 0.5) * hy, r = spacing(x, y);
      if (fits(x, y, r)) active.push(add(x, y, r));
    }
    while (active.length && X.length < MAX_PTS) {
      const ai = Math.floor(rand() * active.length), a = active[ai];
      let placed = false;
      for (let t = 0; t < 24; t++) {
        const ang = rand() * Math.PI * 2, d = Rr[a] * (1 + rand());
        const x = X[a] + Math.cos(ang) * d, y = Y[a] + Math.sin(ang) * d, r = spacing(x, y);
        if (fits(x, y, r)) { active.push(add(x, y, r)); placed = true; break; }
      }
      if (!placed) { active[ai] = active[active.length - 1]; active.pop(); }
    }
    const n = X.length;
    if (n < 8) return out;

    // ---- Initial tour: Hilbert order ----
    const HN = 1024, span = Math.max(B.w, B.h);
    const hk = new Float64Array(n);
    for (let i = 0; i < n; i++) hk[i] = hilbert(HN, Math.min(HN - 1, Math.floor((X[i] / span) * HN)), Math.min(HN - 1, Math.floor((Y[i] / span) * HN)));
    const T = Array.from({ length: n }, (_, i) => i).sort((a, b) => hk[a] - hk[b]);
    const pos = new Int32Array(n);
    T.forEach((c, i) => (pos[c] = i));
    const dist = (a, b) => Math.hypot(X[a] - X[b], Y[a] - Y[b]);
    const next = (c) => T[(pos[c] + 1) % n];
    // Reverse the tour between positions i..j (inclusive, going forward), flipping the shorter side.
    const reverse = (i, j) => {
      let len = ((j - i + n) % n) + 1;
      if (len * 2 > n) { const t = i; i = (j + 1) % n; j = (t - 1 + n) % n; len = n - len; }
      for (let s = 0; s < len >> 1; s++) {
        const a = (i + s) % n, b = (j - s + n) % n, ca = T[a], cb = T[b];
        T[a] = cb; T[b] = ca; pos[cb] = a; pos[ca] = b;
      }
    };

    // ---- 2-opt over K nearest neighbours, with don't-look bits ----
    const K = 8, nb = new Int32Array(n * K).fill(-1);
    {
      const gc = s1 * 1.6, nx = Math.ceil(B.w / gc) + 1, ny = Math.ceil(B.h / gc) + 1, cells = Array.from({ length: nx * ny }, () => []);
      for (let i = 0; i < n; i++) cells[Math.floor(Y[i] / gc) * nx + Math.floor(X[i] / gc)].push(i);
      for (let i = 0; i < n; i++) {
        const ci = Math.floor(X[i] / gc), cj = Math.floor(Y[i] / gc), cand = [];
        for (let j = Math.max(0, cj - 1); j <= Math.min(ny - 1, cj + 1); j++)
          for (let k = Math.max(0, ci - 1); k <= Math.min(nx - 1, ci + 1); k++) for (const q of cells[j * nx + k]) if (q !== i) cand.push([dist(i, q), q]);
        cand.sort((a, b) => a[0] - b[0]);
        for (let k = 0; k < Math.min(K, cand.length); k++) nb[i * K + k] = cand[k][1];
      }
    }
    const queue = T.slice(), inQ = new Uint8Array(n).fill(1);
    let guard = n * 60;
    while (queue.length && guard-- > 0) {
      const a = queue.pop();
      inQ[a] = 0;
      for (let dir = 0; dir < 2; dir++) {
        let improved = false;
        const b = dir ? T[(pos[a] - 1 + n) % n] : next(a), dab = dist(a, b);
        for (let k = 0; k < K; k++) {
          const c = nb[a * K + k];
          if (c < 0) break;
          const dac = dist(a, c);
          if (dac >= dab) break;
          const d = dir ? T[(pos[c] - 1 + n) % n] : next(c);
          if (c === b || d === a) continue;
          if (dac + dist(b, d) - dab - dist(c, d) < -1e-9) {
            if (dir) reverse(pos[c], pos[b]); else reverse(pos[b], pos[c]);
            for (const q of [a, b, c, d]) if (!inQ[q]) { inQ[q] = 1; queue.push(q); }
            improved = true;
            break;
          }
        }
        if (improved) break;
      }
    }

    // ---- Uncross: any two tour edges that still intersect are swapped (always shortens) ----
    const cross = (ax, ay, bx, by, cx2, cy2, dx, dy) => {
      const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
      const d1 = o(ax, ay, bx, by, cx2, cy2), d2 = o(ax, ay, bx, by, dx, dy), d3 = o(cx2, cy2, dx, dy, ax, ay), d4 = o(cx2, cy2, dx, dy, bx, by);
      return d1 * d2 < 0 && d3 * d4 < 0;
    };
    const uncross = () => {
      for (let round = 0; round < 60; round++) {
        const gc = s1 * 2, nx = Math.ceil(B.w / gc) + 2, ny = Math.ceil(B.h / gc) + 2, cells = Array.from({ length: nx * ny }, () => []);
        for (let i = 0; i < n; i++) {
          const a = T[i], b = T[(i + 1) % n];
          const i0 = Math.max(0, Math.floor(Math.min(X[a], X[b]) / gc)), i1 = Math.min(nx - 1, Math.floor(Math.max(X[a], X[b]) / gc));
          const j0 = Math.max(0, Math.floor(Math.min(Y[a], Y[b]) / gc)), j1 = Math.min(ny - 1, Math.floor(Math.max(Y[a], Y[b]) / gc));
          for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) cells[j * nx + k].push(a);
        }
        let swaps = 0;
        for (const cell of cells)
          for (let u = 0; u < cell.length; u++)
            for (let v = u + 1; v < cell.length; v++) {
              const a = cell[u], c = cell[v], b = next(a), d = next(c);
              if (a === c || b === c || d === a || b === d) continue;
              if (!cross(X[a], Y[a], X[b], Y[b], X[c], Y[c], X[d], Y[d])) continue;
              if (pos[a] < pos[c]) reverse(pos[b], pos[c]); else reverse(pos[d], pos[a]);
              swaps++;
            }
        if (!swaps) return;
      }
    };
    uncross();

    // ---- Relax: push vertices off non-adjacent edges that pass closer than half the local spacing ----
    for (let it = 0; it < 6; it++) {
      const gc = s1, nx = Math.ceil(B.w / gc) + 2, ny = Math.ceil(B.h / gc) + 2, cells = Array.from({ length: nx * ny }, () => []);
      for (let i = 0; i < n; i++) {
        const a = T[i], b = T[(i + 1) % n];
        cells[Math.floor((Y[a] + Y[b]) / 2 / gc) * nx + Math.floor((X[a] + X[b]) / 2 / gc)].push(a);
      }
      const mx = new Float64Array(n), my = new Float64Array(n);
      for (let c = 0; c < n; c++) {
        const want = Math.max(2 * rMax + gap, Rr[c] * 0.5), ci = Math.floor(X[c] / gc), cj = Math.floor(Y[c] / gc);
        const pc = T[(pos[c] - 1 + n) % n];
        for (let j = Math.max(0, cj - 1); j <= Math.min(ny - 1, cj + 1); j++)
          for (let k = Math.max(0, ci - 1); k <= Math.min(nx - 1, ci + 1); k++)
            for (const a of cells[j * nx + k]) {
              if (a === c || a === pc) continue;
              const b = next(a), ex = X[b] - X[a], ey = Y[b] - Y[a], L2 = ex * ex + ey * ey || 1e-9;
              const t = Math.min(1, Math.max(0, ((X[c] - X[a]) * ex + (Y[c] - Y[a]) * ey) / L2));
              const qx = X[a] + ex * t, qy = Y[a] + ey * t, dx = X[c] - qx, dy = Y[c] - qy, d = Math.hypot(dx, dy);
              if (d >= want || d < 1e-9) continue;
              const f = (want - d) * 0.25 / d;
              mx[c] += dx * f; my[c] += dy * f;
              mx[a] -= dx * f * (1 - t); my[a] -= dy * f * (1 - t);
              mx[b] -= dx * f * t; my[b] -= dy * f * t;
            }
      }
      for (let c = 0; c < n; c++) {
        const m = Math.hypot(mx[c], my[c]), lim = s0 * 0.2, k = m > lim ? lim / m : 1;
        const x = X[c] + mx[c] * k, y = Y[c] + my[c] * k;
        if (sd(x, y) < 0) { X[c] = x; Y[c] = y; }
      }
    }
    uncross();

    // ---- Chaikin rounding ----
    let P = T.map((c) => [X[c], Y[c]]);
    for (let it = 0; it < Math.max(0, Math.min(3, Math.round(p.smooth))); it++) {
      const Q = [];
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      P = Q;
    }

    // ---- Band radius: shrink where the line comes back near itself (a "real" neighbour is one much closer in
    //      space than along the curve) so neighbouring runs keep at least Min gap ----
    const m = P.length, cum = new Float64Array(m + 1);
    for (let i = 0; i < m; i++) cum[i + 1] = cum[i] + Math.hypot(P[(i + 1) % m][0] - P[i][0], P[(i + 1) % m][1] - P[i][1]);
    const total = cum[m], qR = 2 * rMax + gap, gc = qR, nx = Math.ceil(B.w / gc) + 2, ny = Math.ceil(B.h / gc) + 2;
    const cells = Array.from({ length: nx * ny }, () => []);
    const cellOf = (x, y) => Math.min(ny - 1, Math.max(0, Math.floor(y / gc))) * nx + Math.min(nx - 1, Math.max(0, Math.floor(x / gc)));
    for (let i = 0; i < m; i++) cells[cellOf(P[i][0], P[i][1])].push(i);
    let r = new Array(m);
    for (let i = 0; i < m; i++) {
      let near = Infinity;
      const ci = Math.floor(P[i][0] / gc), cj = Math.floor(P[i][1] / gc);
      for (let j = Math.max(0, cj - 1); j <= Math.min(ny - 1, cj + 1); j++)
        for (let k = Math.max(0, ci - 1); k <= Math.min(nx - 1, ci + 1); k++)
          for (const q of cells[j * nx + k]) {
            if (q === i) continue;
            const d = Math.hypot(P[q][0] - P[i][0], P[q][1] - P[i][1]);
            let arc = Math.abs(cum[q] - cum[i]);
            arc = Math.min(arc, total - arc);
            if (d < arc / 2.5 && d < near) near = d;
          }
      r[i] = Math.max(MIN_R, Math.min(rMax, (near - gap) / 2));
    }
    const bound = r.slice();
    for (let pass = 0; pass < 3; pass++) {
      const s = r.slice();
      for (let i = 0; i < m; i++) s[i] = Math.max(MIN_R, Math.min(bound[i], (r[(i - 1 + m) % m] + 2 * r[i] + r[(i + 1) % m]) / 4));
      r = s;
    }
    out.strokes.push({ pts: [...P, P[0]], r: [...r, r[0]] });
    out.count = n;
    return out;
  }
})();
