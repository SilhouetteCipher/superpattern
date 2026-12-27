// Craters: a cratered surface built the way planetary scientists model one. Craters land one at a time at random
// places, with radii drawn from a truncated power law (cumulative N(>r) ∝ r^−slope; slope ≈ 2 is the "equilibrium"
// distribution of old, saturated surfaces such as the lunar highlands). Each crater is a raised rim ring, slightly
// lumpy (a few seeded low harmonics on the radius). Superposition does the rest: every new crater erases whatever
// older rim, terrace or peak lies inside its floor, so the newest craters read as complete rings and old ones survive
// only as arcs. Older craters can also be worn down (thinner rims). Big craters become "complex": a central peak,
// an inner terrace ring, or both. Three overprint rules: "join" cuts older rims at the new rim's centreline so the
// cut ends merge into it (one connected piece), and also drops older rim that runs nearly parallel just outside a
// newer rim, so no sliver gap forms; "gap" stops older features 0.6 mm clear of the newer rim (separate islands);
// "none" just overlaps every ring. Arcs shorter than a few rim widths are dropped, and a crater too small to keep a
// 0.6 mm hole inside its rim becomes a solid pit. Output is strokes and blobs only; margin clip and frame as usual.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3; // narrowest half-width (mm) of any rim, and half the narrowest gap
  const MIN_GAP = 0.6; // narrowest gap (mm) left between features

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  SP.generators.craters = {
    id: 'craters',
    name: 'Craters',
    board: true,
    schema: [
      { group: 'Impacts' },
      { key: 'count', label: 'Impacts', min: 5, max: 600, step: 1, def: 240, int: true, rand: [60, 320] },
      { key: 'rMax', label: 'Largest radius (mm)', min: 5, max: 90, step: 0.5, def: 32, rand: [18, 48] },
      { key: 'rMin', label: 'Smallest radius (mm)', min: 1.5, max: 20, step: 0.1, def: 3, rand: [2.2, 5] },
      { key: 'slope', label: 'Size slope', min: 1, max: 3.5, step: 0.05, def: 1.7, rand: [1.5, 2.8] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 11, int: true, rand: [1, 9999] },
      { group: 'Rims' },
      { key: 'rimW', label: 'Rim width (mm)', min: 0.6, max: 6, step: 0.05, def: 1.6, rand: [1.1, 2.4] },
      { key: 'rough', label: 'Lumpiness', min: 0, max: 0.2, step: 0.005, def: 0.04, rand: [0, 0.09] },
      { key: 'age', label: 'Wear on old rims', min: 0, max: 0.7, step: 0.01, def: 0.35, rand: [0, 0.55] },
      { key: 'erase', label: 'Overprint', type: 'select', def: 'join', options: [['join', 'Join (cut at new rim)'], ['gap', 'Gap (stop clear of new rim)'], ['none', 'None (rings overlap)']] },
      { group: 'Complex craters' },
      { key: 'complex', label: 'Big craters get', type: 'select', def: 'both', options: [['none', 'Nothing'], ['peak', 'Central peak'], ['terrace', 'Terrace ring'], ['both', 'Peak and terrace']] },
      { key: 'complexR', label: 'From radius (mm)', min: 4, max: 60, step: 0.5, def: 15, rand: [10, 24], show: (o) => o.complex !== 'none' },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'frame', label: 'Frame', type: 'bool', def: false },
      { key: 'fillet', label: 'Fillet', min: 0.05, max: 4, step: 0.01, def: 0.5, rand: [0.25, 0.9] },
      { key: 'fieldGain', label: 'Points → size', min: -1, max: 1, step: 0.01, def: 0.6 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const rand = rng(p.seed * 2654435761 + 101);
      const out = { strokes: [], blobs: [], dots: [], k: Math.max(0.05, p.fillet), count: 0 };
      const mg = Math.max(0, p.margin);
      const x0 = mg, y0 = mg, x1 = Math.max(mg + 1, B.w - mg), y1 = Math.max(mg + 1, B.h - mg);
      const rMin = Math.max(1.5, p.rMin);
      const rMax = Math.max(rMin * 1.01, p.rMax);
      const slope = Math.max(0.5, p.slope);
      const N = Math.max(1, Math.round(p.count));
      const rough = Math.max(0, p.rough);
      const half0 = Math.max(MIN_R, p.rimW / 2);
      const wear = Math.min(0.9, Math.max(0, p.age));
      const grow = points.length && p.fieldGain ? (x, y) => Math.max(0.3, 1 + p.fieldGain * fieldAt(x, y)) : () => 1;
      const doPeak = p.complex === 'peak' || p.complex === 'both';
      const doTerr = p.complex === 'terrace' || p.complex === 'both';
      const cR = Math.max(4, p.complexR);

      // ---- Impacts, oldest first. Truncated Pareto radius: N(>r) ∝ r^−slope between rMin and rMax ----
      const q = Math.pow(rMin / rMax, slope);
      const craters = [];
      for (let i = 0; i < N; i++) {
        const u = rand();
        let r = rMin * Math.pow(1 - u * (1 - q), -1 / slope);
        const pad = Math.min(r * 0.6, 20);
        const x = x0 - pad + rand() * (x1 - x0 + 2 * pad), y = y0 - pad + rand() * (y1 - y0 + 2 * pad);
        r *= grow(x, y);
        // A few low harmonics make the rim slightly polygonal / lumpy (amplitudes sum to `rough`).
        const harm = [];
        let tot = 0;
        for (let k = 2; k <= 6; k++) { const a = rand() / k; harm.push([k, a, rand() * 2 * Math.PI]); tot += a; }
        for (const h of harm) h[1] *= tot > 0 ? rough / tot : 0;
        const age = N > 1 ? i / (N - 1) : 1; // 0 oldest → 1 newest
        const half = Math.max(MIN_R, half0 * (0.75 + 0.5 * Math.sqrt(Math.min(1, r / rMax))) * (1 - wear * (1 - age)));
        craters.push({ x, y, r, half, harm, feats: [] });
      }
      const radiusAt = (c, th, rr) => {
        let f = 1;
        for (const h of c.harm) f += h[1] * Math.cos(h[0] * th + h[2]);
        return rr * f;
      };

      // ---- Features of each crater: rim ring, optional terrace ring, optional peak, or a solid pit ----
      for (const c of craters) {
        if (c.x + c.r * 1.3 < x0 || c.x - c.r * 1.3 > x1 || c.y + c.r * 1.3 < y0 || c.y - c.r * 1.3 > y1) continue;
        const hole = c.r * (1 - rough) - c.half; // smallest inner radius of the rim band
        if (hole < MIN_GAP / 2 + 0.05) { c.feats.push({ type: 'blob', x: c.x, y: c.y, r: c.r * (1 - rough * 0.5) }); continue; }
        c.feats.push({ type: 'ring', rr: c.r, half: c.half });
        if (c.r >= cR) {
          let inner = hole; // free radius inside the rim band
          if (doTerr) {
            const th = Math.max(MIN_R, c.half * 0.75), tr = c.r * 0.68;
            if (c.r * (1 - rough) - c.half - (tr * (1 + rough) + th) >= MIN_GAP && tr * (1 - rough) - th >= MIN_GAP * 2) {
              c.feats.push({ type: 'ring', rr: tr, half: th });
              inner = tr * (1 - rough) - th;
            }
          }
          if (doPeak) {
            const pr = Math.max(MIN_R * 2, c.r * 0.13);
            if (inner - pr >= MIN_GAP) c.feats.push({ type: 'blob', x: c.x, y: c.y, r: pr });
          }
        }
      }

      // ---- Superposition: does a younger crater j erase point (x, y) of an older feature with half-width h? ----
      const mode = p.erase;
      const erased = (i, x, y, h, tx, ty, isBlob) => {
        if (mode === 'none') return false;
        for (let j = i + 1; j < N; j++) {
          const c = craters[j];
          if (!c.feats.length) continue;
          const dx = x - c.x, dy = y - c.y;
          const reach = c.r * (1 + rough) + c.half + h + MIN_GAP;
          if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
          const d = Math.hypot(dx, dy);
          if (d > reach) continue;
          const R = c.feats[0].type === 'blob' ? c.feats[0].r : radiusAt(c, Math.atan2(dy, dx), c.r);
          const hj = c.feats[0].type === 'blob' ? 0 : c.half;
          if (mode === 'gap' || isBlob || c.feats[0].type === 'blob') {
            if (d < R + hj + h + MIN_GAP) return true;
            continue;
          }
          // join: everything inside the new rim's centreline goes, and so does older rim that runs within one gap of
          // the new rim while nearly parallel to it (it would leave a sliver rather than a clean crossing).
          if (d < R) return true;
          if (d < R + hj + h + MIN_GAP && d > 0) {
            const radial = Math.abs((tx * dx + ty * dy) / d);
            if (radial < 0.6) return true;
          }
        }
        return false;
      };

      // ---- Emit surviving pieces ----
      const minLen = (h) => Math.max(3, 6 * h);
      for (let i = 0; i < N; i++) {
        const c = craters[i];
        let alive = false;
        for (const f of c.feats) {
          if (f.type === 'blob') {
            if (!erased(i, f.x, f.y, f.r, 0, 0, true)) { out.blobs.push({ x: f.x, y: f.y, r: f.r }); alive = true; }
            continue;
          }
          const n = Math.max(28, Math.min(260, Math.ceil((2 * Math.PI * f.rr) / 0.9)));
          const pts = [], keep = [];
          for (let s = 0; s < n; s++) {
            const th = (s / n) * 2 * Math.PI;
            const rr = radiusAt(c, th, f.rr);
            const x = c.x + rr * Math.cos(th), y = c.y + rr * Math.sin(th);
            pts.push([x, y]);
            keep.push(!erased(i, x, y, f.half, -Math.sin(th), Math.cos(th), false));
          }
          const first = keep.indexOf(false);
          if (first < 0) {
            out.strokes.push({ pts: [...pts, pts[0]], r: new Array(n + 1).fill(f.half) });
            alive = true;
            continue;
          }
          // Split the closed ring into runs of kept points, starting just after an erased one so runs never wrap.
          let run = [];
          const flush = () => {
            let len = 0;
            for (let k = 1; k < run.length; k++) len += Math.hypot(run[k][0] - run[k - 1][0], run[k][1] - run[k - 1][1]);
            if (run.length >= 2 && len >= minLen(f.half)) { out.strokes.push({ pts: run, r: new Array(run.length).fill(f.half) }); alive = true; }
            run = [];
          };
          for (let s = 1; s <= n; s++) {
            const k = (first + s) % n;
            if (keep[k]) run.push(pts[k]);
            else flush();
          }
          flush();
        }
        if (alive) out.count++;
      }

      if (p.frame) {
        const fw = Math.max(half0, MIN_R);
        const f0 = [mg + fw, mg + fw], f1 = [B.w - mg - fw, mg + fw], f2 = [B.w - mg - fw, B.h - mg - fw], f3 = [mg + fw, B.h - mg - fw];
        out.strokes.push({ pts: [f0, f1, f2, f3, f0], r: [fw, fw, fw, fw, fw] });
      }
      out.clip = { x0: mg, y0: mg, x1: B.w - mg, y1: B.h - mg, k: 0.2 };
      out.count = Math.max(1, out.count);
      return out;
    },
  };
})();
