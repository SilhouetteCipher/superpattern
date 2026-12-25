// Caustics: the web of bright lines on the floor of a sunlit pool. A wavy water surface works as a field of weak
// lenses: each ray of sunlight is bent by the local surface slope, so a point x on the surface lands on the floor
// at X(x) = x + D·∇h(x). Where neighbouring rays cross, the map folds over and light piles up into a line. That is
// the fold caustic, and it sits where the Jacobian of the ray map is singular:
//   det J(x) = det(I + D·Hess h) = 0.
// The zero set of det J on the surface (the critical curves) is a set of smooth closed loops. Pushed through the ray
// map, each loop becomes a caustic line on the floor. Those lines are folded where the curve meets itself, and they
// end in sharp cusps where the image of the critical curve stops and turns back. Overlapping images from different
// loops give the familiar network.
// The surface is a sum of seeded sine waves (wavelength, spread and direction fan set the look: a single swell gives
// parallel braided lines, an isotropic sea gives the cellular pool net). `focus` is D·|Hess h| relative to the
// threshold where folds appear, so below ~0.8 the floor is nearly clean and above 2 the web gets dense. The code
// samples det J on a grid, runs marching squares to chain the critical curves, maps them to the floor and draws them
// as strokes. Each stroke tapers by the local stretch |dX/ds| of the map, so the line thins to a point at every
// cusp just as the light fades there. Field points act as extra lenses (more or less focus near them).
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_R = 0.3; // narrowest half-width anywhere (0.6 mm line)

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Marching-squares segment table: cell edges 0 bottom (a–b), 1 right (b–c), 2 top (d–c), 3 left (a–d);
  // case bits a=1, b=2, c=4, d=8 (corner inside when the value is positive). Saddles 5 and 10 are resolved below.
  const CASES = [[], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], null, [[0, 2]], [[3, 2]], [[2, 3]], [[0, 2]], null, [[1, 2]], [[1, 3]], [[0, 1]], [[3, 0]], []];

  // Zero contour of a sampled grid as polylines: [{ pts: [[x,y]...], closed }].
  function zeroCurves(val, NX, NY, x0, y0, h) {
    const W = NX + 1;
    const V = (i, j) => val[j * W + i];
    const edgeId = (i, j, e) => (e === 0 ? (j * W + i) * 2 : e === 2 ? ((j + 1) * W + i) * 2 : e === 3 ? (j * W + i) * 2 + 1 : (j * W + i + 1) * 2 + 1);
    const pos = new Map(), adj = new Map();
    const point = (i, j, e) => {
      const id = edgeId(i, j, e);
      if (!pos.has(id)) {
        let ax, ay, bx, by, va, vb;
        if (e === 0) { ax = i; ay = j; bx = i + 1; by = j; }
        else if (e === 1) { ax = i + 1; ay = j; bx = i + 1; by = j + 1; }
        else if (e === 2) { ax = i; ay = j + 1; bx = i + 1; by = j + 1; }
        else { ax = i; ay = j; bx = i; by = j + 1; }
        va = V(ax, ay); vb = V(bx, by);
        const t = Math.abs(va - vb) < 1e-12 ? 0.5 : Math.min(1, Math.max(0, va / (va - vb)));
        pos.set(id, [x0 + (ax + (bx - ax) * t) * h, y0 + (ay + (by - ay) * t) * h]);
      }
      return id;
    };
    const link = (a, b) => {
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push(b); adj.get(b).push(a);
    };
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1);
        const idx = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0);
        let segs = CASES[idx];
        if (!segs) {
          const ctr = (a + b + c + d) / 4 > 0;
          if (idx === 5) segs = ctr ? [[0, 1], [2, 3]] : [[3, 0], [1, 2]];
          else segs = ctr ? [[3, 0], [1, 2]] : [[0, 1], [2, 3]];
        }
        for (const [e1, e2] of segs) link(point(i, j, e1), point(i, j, e2));
      }
    // Chain: open curves (ends of degree 1, at the grid border) first, then the closed loops.
    const used = new Set(), curves = [];
    const walk = (start) => {
      const ids = [start];
      used.add(start);
      let prev = -1, cur = start;
      for (;;) {
        const nb = adj.get(cur).find((n) => n !== prev && !used.has(n));
        if (nb === undefined) break;
        used.add(nb); ids.push(nb); prev = cur; cur = nb;
      }
      const closed = ids.length > 2 && adj.get(cur).includes(start);
      const pts = ids.map((id) => pos.get(id));
      if (closed) pts.push(pts[0]);
      return { pts, closed };
    };
    for (const [id, nb] of adj) if (nb.length === 1 && !used.has(id)) curves.push(walk(id));
    for (const id of adj.keys()) if (!used.has(id)) curves.push(walk(id));
    return curves;
  }

  SP.generators.caustics = {
    id: 'caustics',
    name: 'Caustics',
    board: true,
    schema: [
      { group: 'Water' },
      { key: 'waves', label: 'Waves', min: 1, max: 12, step: 1, def: 7, int: true, rand: [4, 9] },
      { key: 'wavelength', label: 'Wavelength (mm)', min: 12, max: 160, step: 0.5, def: 40, rand: [30, 60] },
      { key: 'spread', label: 'Wavelength spread', min: 0, max: 0.8, step: 0.01, def: 0.35, rand: [0.1, 0.55] },
      { key: 'direction', label: 'Direction °', min: -180, max: 180, step: 1, def: 20, rand: [-180, 180] },
      { key: 'fan', label: 'Direction fan °', min: 0, max: 360, step: 1, def: 360, rand: [90, 360] },
      { key: 'seed', label: 'Seed', min: 1, max: 999, step: 1, def: 7, int: true, rand: [1, 999] },
      { group: 'Light' },
      { key: 'focus', label: 'Focus', min: 0.3, max: 4, step: 0.01, def: 2, rand: [1.4, 2.4] },
      { key: 'draw', label: 'Draw', type: 'select', def: 'caustic', options: [['caustic', 'Caustic lines (floor)'], ['critical', 'Critical loops (surface)'], ['both', 'Both']] },
      { group: 'Lines' },
      { key: 'width', label: 'Line width (mm)', min: 0.6, max: 8, step: 0.05, def: 1.6, rand: [1.2, 2.6] },
      { key: 'taper', label: 'Cusp taper', min: 0, max: 1, step: 0.01, def: 0.75, rand: [0.4, 0.95] },
      { key: 'minLen', label: 'Drop shorter than (mm)', min: 0, max: 40, step: 0.5, def: 6 },
      { key: 'cuspDots', label: 'Dots at cusps', type: 'bool', def: false },
      { key: 'dotR', label: 'Cusp dot radius (mm)', min: 0.5, max: 5, step: 0.05, def: 1.6, rand: [1, 2.4] },
      { key: 'fillet', label: 'Fillet', min: 0.05, max: 4, step: 0.01, def: 0.8, rand: [0.4, 1.5] },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'frame', label: 'Frame', type: 'bool', def: false },
      { key: 'fieldFocus', label: 'Points → focus', min: -2, max: 2, step: 0.01, def: 0.8 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const out = { strokes: [], blobs: [], dots: [], k: Math.max(0.05, p.fillet) };
      const rnd = rng(Math.round(p.seed) * 7919 + 13);
      const N = Math.max(1, Math.round(p.waves));
      const lam0 = Math.max(4, p.wavelength);

      // ---- Water surface: displacement field d(x) = D·∇h(x) as a sum of sine waves ----
      // Each wave contributes A·K̂·cos(K·x + φ) with A = focus·λ/(2π)·√(2/N), so the summed Hessian has rms size ≈ focus.
      const waves = [];
      let ampSum = 0, lamMin = Infinity;
      for (let k = 0; k < N; k++) {
        const lam = lam0 * Math.max(0.25, 1 + p.spread * (2 * rnd() - 1));
        const th = (p.direction + p.fan * (rnd() - 0.5)) * D2R;
        const K = (2 * Math.PI) / lam;
        const A = ((p.focus * lam) / (2 * Math.PI)) * Math.sqrt(2 / N);
        waves.push({ kx: K * Math.cos(th), ky: K * Math.sin(th), ux: Math.cos(th), uy: Math.sin(th), A, ph: rnd() * 2 * Math.PI });
        ampSum += A; lamMin = Math.min(lamMin, lam);
      }
      const lens = points.length && p.fieldFocus ? (x, y) => Math.max(0, 1 + p.fieldFocus * fieldAt(x, y)) : null;
      const disp = (x, y) => {
        let dx = 0, dy = 0;
        for (const w of waves) { const c = w.A * Math.cos(w.kx * x + w.ky * y + w.ph); dx += c * w.ux; dy += c * w.uy; }
        if (lens) { const s = lens(x, y); dx *= s; dy *= s; }
        return [dx, dy];
      };
      const map = (x, y) => { const d = disp(x, y); return [x + d[0], y + d[1]]; };
      const fd = Math.max(0.02, lamMin * 0.004);
      const detJ = (x, y) => {
        const a = disp(x + fd, y), b = disp(x - fd, y), c = disp(x, y + fd), e = disp(x, y - fd);
        const j11 = 1 + (a[0] - b[0]) / (2 * fd), j21 = (a[1] - b[1]) / (2 * fd);
        const j12 = (c[0] - e[0]) / (2 * fd), j22 = 1 + (c[1] - e[1]) / (2 * fd);
        return j11 * j22 - j12 * j21;
      };

      // ---- Critical curves: zero set of det J on the surface ----
      const mg = Math.max(0, p.margin);
      const lensMax = lens ? 1 + Math.abs(p.fieldFocus) : 1;
      const pad = Math.min(80, ampSum * lensMax + 4);
      const sx0 = mg - pad, sy0 = mg - pad, sx1 = B.w - mg + pad, sy1 = B.h - mg + pad;
      let h = Math.min(2, Math.max(0.35, lamMin / 28));
      const MAXN = 600;
      h = Math.max(h, (sx1 - sx0) / MAXN, (sy1 - sy0) / MAXN);
      const NX = Math.max(2, Math.ceil((sx1 - sx0) / h)), NY = Math.max(2, Math.ceil((sy1 - sy0) / h));
      const val = new Float64Array((NX + 1) * (NY + 1));
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) val[j * (NX + 1) + i] = detJ(sx0 + i * h, sy0 + j * h);
      const curves = zeroCurves(val, NX, NY, sx0, sy0, h);

      // ---- Strokes: keep the parts inside the board (a little past the margin, so the clip cuts them flat) ----
      const w2 = Math.max(0.6, p.width) / 2;
      const ox0 = mg - w2 - 1, oy0 = mg - w2 - 1, ox1 = B.w - mg + w2 + 1, oy1 = B.h - mg + w2 + 1;
      const inside = (q) => q[0] >= ox0 && q[0] <= ox1 && q[1] >= oy0 && q[1] <= oy1;
      const minLen = Math.max(0, p.minLen);
      const lenOf = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
      const emit = (pts, rads, closed) => {
        // Split at points outside the board; a closed loop wholly inside stays one closed stroke.
        if (closed && pts.every(inside)) {
          if (lenOf(pts) >= minLen) out.strokes.push({ pts, r: rads });
          return;
        }
        let run = [], rr = [];
        const flush = () => {
          if (run.length > 1 && lenOf(run) >= minLen) out.strokes.push({ pts: run, r: rr });
          run = []; rr = [];
        };
        for (let i = 0; i < pts.length; i++) {
          if (inside(pts[i])) { run.push(pts[i]); rr.push(rads[i]); } else flush();
        }
        flush();
      };

      const SREF = 0.6; // stretch |dX/ds| at which a caustic line reaches full width
      const taper = Math.min(1, Math.max(0, p.taper));
      const drawCaustic = p.draw !== 'critical', drawCritical = p.draw !== 'caustic';
      for (const cv of curves) {
        const src = cv.pts;
        if (src.length < 3) continue;
        if (drawCritical) {
          const rc = p.draw === 'both' ? Math.max(MIN_R, w2 * 0.6) : w2;
          emit(src, src.map(() => rc), cv.closed);
        }
        if (drawCaustic) {
          const dst = src.map((q) => map(q[0], q[1]));
          const n = dst.length;
          const rel = dst.map((_, i) => {
            let a = i - 1, b = i + 1;
            if (cv.closed) { a = (i - 1 + n - 1) % (n - 1); b = (i + 1) % (n - 1); }
            else { a = Math.max(0, a); b = Math.min(n - 1, b); }
            const ds = Math.hypot(src[b][0] - src[a][0], src[b][1] - src[a][1]) || 1e-9;
            const dX = Math.hypot(dst[b][0] - dst[a][0], dst[b][1] - dst[a][1]);
            return Math.min(1, dX / ds / SREF);
          });
          emit(dst, rel.map((s) => Math.max(MIN_R, w2 * (1 - taper * (1 - s)))), cv.closed);
          if (p.cuspDots) {
            for (let i = 1; i + 1 < n; i++) {
              if (rel[i] < 0.12 && rel[i] <= rel[i - 1] && rel[i] <= rel[i + 1] && inside(dst[i])) {
                const q = dst[i];
                if (q[0] > mg && q[0] < B.w - mg && q[1] > mg && q[1] < B.h - mg) out.blobs.push({ x: q[0], y: q[1], r: Math.max(0.5, p.dotR) });
              }
            }
          }
        }
      }

      if (p.frame) {
        const f0 = [mg + w2, mg + w2], f1 = [B.w - mg - w2, mg + w2], f2 = [B.w - mg - w2, B.h - mg - w2], f3 = [mg + w2, B.h - mg - w2];
        out.strokes.push({ pts: [f0, f1, f2, f3, f0], r: [w2, w2, w2, w2, w2] });
      }
      out.clip = { x0: mg, y0: mg, x1: B.w - mg, y1: B.h - mg, k: 0.2 };
      out.count = Math.max(1, curves.length);
      return out;
    },
  };
})();
