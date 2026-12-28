// Doyle Spiral: the hexagonal circle packing of Coxeter (1968) and Peter Doyle, where every circle touches exactly six
// others and the sizes grow geometrically outward along interlocking logarithmic spirals. It is the discrete analogue
// of the complex exponential. Pick two complex multipliers a and b. The circle centred at 1 (radius r) is copied to
// every a^m·b^n, scaled with its centre, so its six neighbours sit at a, b, b/a and their inverses. Three tangencies
// fix everything: |a − 1| = r(1 + |a|), |b − 1| = r(1 + |b|), |a − b| = r(|a| + |b|). Requiring a^p = b^q (p steps of
// a and q steps of b wind once round the centre) leaves two unknowns, |a| and arg a, solved here by multistart Newton
// and checked for overlaps. Integers p and q are the whole genome: they count the spiral arms of the two families and
// set how fast the circles grow. Because the packing is self-similar the zoom only slides circles along the spirals.
// "Double" layout pushes the packing through a Möbius map z = (P − Q·w)/(1 − w). Möbius maps send circles to circles
// and keep tangency, so it stays an exact packing that spirals out of a source at Q and into a sink at P. Circles are
// drawn as discs, rings or rings with an eye, optionally linked to their tangent neighbours along one or more spiral
// families. Gaps never drop below 0.6 mm, circles below the minimum size are dropped (an optional hub fills the hole),
// and the board edge is clipped flat. Output is blobs and strokes only.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_R = 0.3; // narrowest half-width (mm) of any band, link or half-gap

  // ---- Solve the Doyle spiral (p, q): returns { z: |a|, t: arg a, w: |b|, s: arg b, r } or null ----
  function resid(z, t, p, q) {
    const w = Math.pow(z, p / q), s = (p * t + 2 * Math.PI) / q;
    const ax = z * Math.cos(t), ay = z * Math.sin(t), bx = w * Math.cos(s), by = w * Math.sin(s);
    const r = Math.hypot(ax - 1, ay) / (1 + z);
    return [r - Math.hypot(bx - 1, by) / (1 + w), r - Math.hypot(ax - bx, ay - by) / (z + w), r, w, s];
  }
  function overlaps(z, t, w, s, r, p) {
    const C = [];
    for (let m = 0; m < p; m++) for (let n = -5; n <= 5; n++) {
      const R = Math.pow(z, m) * Math.pow(w, n), A = m * t + n * s;
      C.push([R * Math.cos(A), R * Math.sin(A), R * r]);
    }
    for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      if (Math.hypot(C[i][0] - C[j][0], C[i][1] - C[j][1]) < (C[i][2] + C[j][2]) * (1 - 1e-6)) return true;
    }
    return false;
  }
  function solveOne(p, q) {
    let best = null;
    for (let z0 = 1.05; z0 < 8; z0 *= 1.18) for (let t0 = -3; t0 < 3.1; t0 += 0.3) {
      let z = z0, t = t0, ok = false;
      for (let it = 0; it < 50; it++) {
        const f = resid(z, t, p, q);
        if (!isFinite(f[0]) || !isFinite(f[1])) break;
        if (Math.abs(f[0]) + Math.abs(f[1]) < 1e-13) { ok = true; break; }
        const h = 1e-7, fz = resid(z + h, t, p, q), ft = resid(z, t + h, p, q);
        const j00 = (fz[0] - f[0]) / h, j01 = (ft[0] - f[0]) / h, j10 = (fz[1] - f[1]) / h, j11 = (ft[1] - f[1]) / h;
        const det = j00 * j11 - j01 * j10;
        if (Math.abs(det) < 1e-14) break;
        const dz = (j11 * f[0] - j01 * f[1]) / det, dt = (-j10 * f[0] + j00 * f[1]) / det;
        const m = Math.max(1, Math.abs(dz) / 0.3, Math.abs(dt) / 0.3);
        z -= dz / m; t -= dt / m;
        if (z <= 1.0001) z = 1.0001 + 0.002 * (it + 1);
      }
      if (!ok) continue;
      const f = resid(z, t, p, q);
      if (!(f[2] > 0.02 && f[2] < 0.95) || !(f[3] > 1.0005)) continue;
      if (best && f[2] <= best.r + 1e-9) continue;
      if (overlaps(z, t, f[3], f[4], f[2], p)) continue;
      best = { z, t, w: f[3], s: f[4], r: f[2], p, q };
    }
    return best;
  }
  const cache = new Map();
  // Nearest solvable pair: try q, then q ± 1, q ± 2, … (some small pairs have no packing).
  function solve(p, q) {
    const key = p + ',' + q;
    if (cache.has(key)) return cache.get(key);
    let sol = null;
    for (let k = 0; k <= 12 && !sol; k++) {
      for (const qq of k ? [q + k, q - k] : [q]) {
        if (qq < 2 || sol) continue;
        sol = solveOne(p, qq);
      }
    }
    cache.set(key, sol);
    return sol;
  }

  SP.generators.doyle = {
    id: 'doyle',
    name: 'Doyle Spiral',
    board: true,
    schema: [
      { group: 'Spiral' },
      { key: 'p', label: 'Arms p', min: 1, max: 16, step: 1, def: 8, int: true, rand: [3, 10] },
      { key: 'q', label: 'Arms q', min: 2, max: 40, step: 1, def: 21, int: true, rand: [7, 26] },
      { key: 'layout', label: 'Layout', type: 'select', def: 'single', options: [['single', 'Single centre'], ['double', 'Double spiral (Möbius)']] },
      { key: 'rotate', label: 'Rotate °', min: -180, max: 180, step: 1, def: 0, rand: [-180, 180] },
      { key: 'zoom', label: 'Zoom (slides circles)', min: 0, max: 1, step: 0.01, def: 0, rand: [0, 1] },
      { key: 'cx', label: 'Centre X (mm)', min: -150, max: 150, step: 0.5, def: 0, rand: [-30, 30], show: (o) => o.layout !== 'double' },
      { key: 'cy', label: 'Centre Y (mm)', min: -150, max: 150, step: 0.5, def: 0, rand: [-30, 30], show: (o) => o.layout !== 'double' },
      { key: 'sep', label: 'Eye separation (mm)', min: 10, max: 300, step: 0.5, def: 110, rand: [60, 150], show: (o) => o.layout === 'double' },
      { key: 'axis', label: 'Eye axis °', min: -180, max: 180, step: 1, def: 0, rand: [-60, 60], show: (o) => o.layout === 'double' },
      { group: 'Circles' },
      { key: 'style', label: 'Draw', type: 'select', def: 'discs', options: [['discs', 'Discs'], ['rings', 'Rings'], ['eyes', 'Rings with an eye']] },
      { key: 'gap', label: 'Gap (× radius)', min: 0, max: 0.4, step: 0.005, def: 0.08, rand: [0.03, 0.18] },
      { key: 'ringW', label: 'Ring width (× radius)', min: 0.1, max: 0.8, step: 0.01, def: 0.3, rand: [0.2, 0.45], show: (o) => o.style !== 'discs' },
      { key: 'links', label: 'Link neighbours', type: 'select', def: 'none', options: [['none', 'None'], ['a', 'Along p-family'], ['b', 'Along q-family'], ['ab', 'Both families'], ['all', 'All six']] },
      { key: 'linkW', label: 'Link width (× radius)', min: 0.05, max: 0.8, step: 0.01, def: 0.3, rand: [0.18, 0.45], show: (o) => o.links !== 'none' },
      { key: 'minSize', label: 'Smallest radius (mm)', min: 0.6, max: 15, step: 0.1, def: 1.6, rand: [1.2, 4] },
      { key: 'hub', label: 'Hub disc at the eye', type: 'bool', def: true },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'frame', label: 'Frame', type: 'bool', def: false },
      { key: 'fillet', label: 'Fillet', min: 0.05, max: 4, step: 0.01, def: 0.4, rand: [0.2, 0.8] },
      { key: 'fieldGain', label: 'Points → gap', min: -1, max: 1, step: 0.01, def: 0.6 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const out = { strokes: [], blobs: [], dots: [], k: Math.max(0.05, p.fillet), count: 0 };
      const mg = Math.max(0, p.margin);
      const x0 = mg, y0 = mg, x1 = Math.max(mg + 1, B.w - mg), y1 = Math.max(mg + 1, B.h - mg);
      const P = Math.max(1, Math.round(p.p)), Q = Math.max(2, Math.round(p.q));
      const sol = solve(P, Q);
      if (!sol) { out.blobs.push({ x: B.w / 2, y: B.h / 2, r: 5 }); out.count = 1; return out; }
      const { z, t, w, s, r } = sol;
      const p_ = sol.p, lz = Math.log(z), lw = Math.log(w);
      const rot = (p.rotate || 0) * D2R;
      const lam = Math.exp(lz * Math.max(0, Math.min(1, p.zoom || 0)));
      const minR = Math.max(0.6, p.minSize);
      const style = p.style;
      const gapK = Math.max(0, p.gap);
      const ringW = Math.max(0.05, p.ringW);
      const fgain = points.length && p.fieldGain ? (x, y) => Math.max(0, 1 + p.fieldGain * fieldAt(x, y)) : () => 1;
      const diag = Math.hypot(B.w, B.h);
      const inBoard = (x, y, R) => x + R > x0 && x - R < x1 && y + R > y0 && y - R < y1;

      // Packing coordinate of circle (m, n): polar (λ·z^m·w^n, rot + m·t + n·s), radius r·|centre|.
      const double = p.layout === 'double';
      const ax = Math.cos((p.axis || 0) * D2R), ay = Math.sin((p.axis || 0) * D2R);
      const sep = Math.max(10, p.sep) / 2;
      const Pz = [B.w / 2 - ax * sep, B.h / 2 - ay * sep]; // sink (w → 0)
      const Qz = [B.w / 2 + ax * sep, B.h / 2 + ay * sep]; // source (w → ∞)
      const CX = B.w / 2 + (p.cx || 0), CY = B.h / 2 + (p.cy || 0);
      // Möbius z = (P − Q·w)/(1 − w)
      const mob = (u, v) => {
        const dx = 1 - u, dy = -v, d2 = dx * dx + dy * dy;
        const nx = Pz[0] - (Qz[0] * u - Qz[1] * v), ny = Pz[1] - (Qz[0] * v + Qz[1] * u);
        return [(nx * dx + ny * dy) / d2, (ny * dx - nx * dy) / d2];
      };
      const circ = (A, Bp, C) => {
        const d = 2 * (A[0] * (Bp[1] - C[1]) + Bp[0] * (C[1] - A[1]) + C[0] * (A[1] - Bp[1]));
        if (Math.abs(d) < 1e-12) return null;
        const a2 = A[0] * A[0] + A[1] * A[1], b2 = Bp[0] * Bp[0] + Bp[1] * Bp[1], c2 = C[0] * C[0] + C[1] * C[1];
        const ux = (a2 * (Bp[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - Bp[1])) / d;
        const uy = (a2 * (C[0] - Bp[0]) + b2 * (A[0] - C[0]) + c2 * (Bp[0] - A[0])) / d;
        return [ux, uy, Math.hypot(A[0] - ux, A[1] - uy)];
      };
      const image = (m, n) => {
        const L = lam * Math.exp(m * lz + n * lw), A = rot + m * t + n * s;
        const u = L * Math.cos(A), v = L * Math.sin(A), rho = L * r;
        if (!double) return [CX + u, CY + v, rho];
        if (Math.hypot(u - 1, v) < rho * 1.0001 + 1e-9) return null; // contains the pole → maps to an exterior
        const pts = [0, 2.0944, 4.18879].map((a) => mob(u + rho * Math.cos(a), v + rho * Math.sin(a)));
        return circ(pts[0], pts[1], pts[2]);
      };

      // ---- Enumerate circles (m ∈ [0, p), n ∈ ℤ: a^p = b^q identifies (m + p, n − q) with (m, n)) ----
      let lo, hi; // range of log|w-plane centre|
      if (double) { lo = Math.log(1e-6); hi = Math.log(1e6); }
      else {
        const cornerD = Math.max(Math.hypot(CX - x0, CY - y0), Math.hypot(CX - x1, CY - y0), Math.hypot(CX - x0, CY - y1), Math.hypot(CX - x1, CY - y1));
        lo = Math.log(minR / r); hi = Math.log(cornerD / (1 - r) + 1);
      }
      const kept = new Map();
      const list = [];
      for (let m = 0; m < p_; m++) {
        const base = Math.log(lam) + m * lz;
        const n0 = Math.floor((lo - base) / lw) - 1, n1 = Math.ceil((hi - base) / lw) + 1;
        if (n1 - n0 > 4000) continue;
        for (let n = n0; n <= n1; n++) {
          const c = image(m, n);
          if (!c || !isFinite(c[0]) || !isFinite(c[2])) continue;
          const [x, y, R] = c;
          if (R < minR || R > diag * 0.45 || !inBoard(x, y, R)) continue;
          const g = Math.max(MIN_R, gapK * R * fgain(x, y));
          const C = { m, n, x, y, R, Ro: R - g, cl: 0, half: 0, solid: true };
          if (C.Ro < MIN_R * 2) continue;
          kept.set(m + ',' + n, C);
          list.push(C);
        }
      }

      // ---- Draw each circle ----
      for (const C of list) {
        const half = Math.max(MIN_R, ringW * C.Ro / 2);
        const canRing = style !== 'discs' && C.Ro - 2 * half >= MIN_R * 2;
        if (!canRing) { out.blobs.push({ x: C.x, y: C.y, r: C.Ro }); C.cl = C.Ro * 0.5; continue; }
        C.solid = false; C.cl = C.Ro - half; C.half = half;
        const n = Math.max(24, Math.min(240, Math.ceil((2 * Math.PI * C.cl) / 0.9)));
        const pts = [], rr = [];
        for (let k = 0; k <= n; k++) { const a = (k / n) * 2 * Math.PI; pts.push([C.x + C.cl * Math.cos(a), C.y + C.cl * Math.sin(a)]); rr.push(half); }
        out.strokes.push({ pts, r: rr });
        if (style === 'eyes') {
          const hole = C.cl - half; // free radius inside the band
          const er = hole * 0.45;
          if (er >= MIN_R * 2 && hole - er >= MIN_R * 2) out.blobs.push({ x: C.x, y: C.y, r: er });
        }
      }
      out.count = list.length;

      // ---- Links to tangent neighbours: a = (m + 1, n), b = (m, n + 1), b/a = (m − 1, n + 1) ----
      const norm = (m, n) => { while (m >= p_) { m -= p_; n += sol.q; } while (m < 0) { m += p_; n -= sol.q; } return m + ',' + n; };
      const dirs = { a: [[1, 0]], b: [[0, 1]], ab: [[1, 0], [0, 1]], all: [[1, 0], [0, 1], [-1, 1]] }[p.links] || [];
      for (const C of list) for (const [dm, dn] of dirs) {
        const D = kept.get(norm(C.m + dm, C.n + dn));
        if (!D) continue;
        const d = Math.hypot(D.x - C.x, D.y - C.y) || 1;
        const ux = (D.x - C.x) / d, uy = (D.y - C.y) / d;
        const hb = Math.max(MIN_R, (p.linkW * Math.min(C.Ro, D.Ro)) / 2);
        out.strokes.push({ pts: [[C.x + ux * C.cl, C.y + uy * C.cl], [D.x - ux * D.cl, D.y - uy * D.cl]], r: [hb, hb] });
      }

      // ---- Hub disc filling the void at each eye, clear of the innermost circles ----
      if (p.hub) {
        for (const E of double ? [Pz, Qz] : [[CX, CY]]) {
          let free = Infinity;
          for (const C of list) free = Math.min(free, Math.hypot(C.x - E[0], C.y - E[1]) - C.Ro);
          const hr = free - Math.max(0.6, gapK * minR * 2);
          if (isFinite(hr) && hr >= MIN_R * 2 && hr < diag && inBoard(E[0], E[1], hr)) out.blobs.push({ x: E[0], y: E[1], r: hr });
        }
      }

      if (p.frame) {
        const fw = 1.2;
        const f0 = [mg + fw, mg + fw], f1 = [B.w - mg - fw, mg + fw], f2 = [B.w - mg - fw, B.h - mg - fw], f3 = [mg + fw, B.h - mg - fw];
        out.strokes.push({ pts: [f0, f1, f2, f3, f0], r: [fw, fw, fw, fw, fw] });
      }
      out.clip = { x0: mg, y0: mg, x1: B.w - mg, y1: B.h - mg, k: 0.2 };
      out.count = Math.max(1, out.count);
      return out;
    },
  };
})();
