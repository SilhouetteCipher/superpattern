// Suminagashi: Japanese "floating ink" marbling, built with the closed-form marbling maps of Lu, Jaffer et al.
// ("Mathematical Marbling", IEEE CG&A 2012) and Jaffer's virtual-marbling notes. Ink is dropped on still water at a
// few sites, again and again, so each site grows a nest of concentric rings. A new drop of radius r at C pushes every
// earlier line radially outward: P' = C + (P − C) · √(1 + r² / |P − C|²). The map is area-preserving, so old rings
// spread wider and thinner as they move out, and drops landing at other sites dent and squeeze them. The rings never
// cross, because every step is a smooth one-to-one map of the water surface. After the drops, the surface can be
// combed with tines: a tine dragged along a line moves each point parallel to it by α · λ / (d + λ), where d is the
// distance from the tine line (rake, zigzag passes in alternating directions, wavy tines), or swirled round the board
// centre by circular tines (the same falloff, applied along concentric circles).
// Every drop boundary is one closed curve. It is sampled from its original circle, through every later map, and
// refined until no chord is longer than a millimetre. Each line is drawn as a band. A thin ink line in an
// incompressible flow gets thinner exactly as much as it is stretched along its length, so the band width can follow
// stretch^(−Thinning); it never goes below 0.6 mm. Lines are clipped to the board margin.
// Results are memoised so the maps only rerun when a parameter or the board changes.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_R = 0.3;
  const MAX_SEG = 1.0;      // mm, longest chord after refinement
  const MAX_PTS = 120000;   // total point budget over all rings

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  let memoKey = '', memoOut = null;

  SP.generators.suminagashi = {
    id: 'suminagashi',
    name: 'Suminagashi',
    board: true,
    schema: [
      { group: 'Drops' },
      { key: 'layout', label: 'Drop sites', type: 'select', def: 'scatter', options: [['scatter', 'Scattered'], ['single', 'One centre'], ['row', 'Diagonal row'], ['grid', 'Grid']] },
      { key: 'sites', label: 'Sites', min: 1, max: 16, step: 1, def: 6, int: true, rand: [2, 8] },
      { key: 'rings', label: 'Drops per site', min: 2, max: 30, step: 1, def: 13, int: true, rand: [6, 14] },
      { key: 'size', label: 'Ring spacing (mm)', min: 1.5, max: 20, step: 0.1, def: 3.6, rand: [3, 6] },
      { key: 'even', label: 'Even spacing', min: 0, max: 1, step: 0.01, def: 0.85, rand: [0.5, 1] },
      { key: 'order', label: 'Drop order', type: 'select', def: 'rounds', options: [['rounds', 'Round-robin (sites push each other)'], ['sites', 'Site by site']] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 11, int: true, rand: [1, 9999] },
      { group: 'Combing' },
      { key: 'comb', label: 'Comb', type: 'select', def: 'zigzag', options: [['none', 'None (still water)'], ['rake', 'Rake (one way)'], ['zigzag', 'Zigzag (alternating)'], ['wave', 'Wavy tines'], ['swirl', 'Swirl (circular tines)']] },
      { key: 'tines', label: 'Tines', min: 1, max: 12, step: 1, def: 4, int: true, rand: [1, 6] },
      { key: 'angle', label: 'Tine angle °', min: -180, max: 180, step: 1, def: 0, rand: [-90, 90] },
      { key: 'shift', label: 'Drag (mm)', min: 0, max: 60, step: 0.5, def: 18, rand: [6, 26] },
      { key: 'sharp', label: 'Sharpness (mm)', min: 1, max: 40, step: 0.5, def: 8, rand: [4, 16] },
      { key: 'waveAmp', label: 'Wave amplitude (× spacing)', min: 0, max: 0.5, step: 0.01, def: 0.25 },
      { group: 'Line' },
      { key: 'width', label: 'Width (mm)', min: 0.6, max: 6, step: 0.05, def: 1.4, rand: [0.9, 2] },
      { key: 'thin', label: 'Thinning', min: 0, max: 1, step: 0.01, def: 0.7, rand: [0.3, 1] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 6 },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.3, rand: [0.15, 0.6] },
      { group: 'Field points' },
      { key: 'fieldSize', label: 'Field → drop size', min: -1, max: 1, step: 0.01, def: 0.5 },
    ],

    generateBoard(p, ctx) {
      const B = ctx.board;
      const pts = ctx.points || [];
      const key = JSON.stringify([p, B.w, B.h, pts]);
      if (key === memoKey && memoOut) return memoOut;
      const out = marble(p, B, ctx.fieldAt || (() => 0));
      memoKey = key;
      memoOut = out;
      return out;
    },
  };

  // Drop sites inside the margin rectangle.
  function placeSites(p, B, m, rand) {
    const n = Math.max(1, Math.min(16, Math.round(p.sites)));
    const x0 = m, y0 = m, w = Math.max(1, B.w - 2 * m), h = Math.max(1, B.h - 2 * m);
    const S = [];
    if (p.layout === 'single') S.push([B.w / 2, B.h / 2]);
    else if (p.layout === 'row') {
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? (i + 0.5) / n : 0.5;
        S.push([x0 + w * t, y0 + h * t]);
      }
    } else if (p.layout === 'grid') {
      const cols = Math.max(1, Math.round(Math.sqrt((n * w) / h)));
      const rows = Math.max(1, Math.ceil(n / cols));
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          if (S.length >= n) break;
          const off = j % 2 ? 0.25 : -0.25; // stagger rows a little so pushes are not perfectly symmetric
          S.push([x0 + (w * (i + 0.5 + (cols > 1 ? off * 0.5 : 0))) / cols, y0 + (h * (j + 0.5)) / rows]);
        }
    } else {
      // Scatter: best-of-k candidates (Mitchell's algorithm) gives an even but irregular spread.
      for (let i = 0; i < n; i++) {
        let best = null, bestD = -1;
        for (let k = 0; k < 12; k++) {
          const c = [x0 + w * (0.08 + 0.84 * rand()), y0 + h * (0.08 + 0.84 * rand())];
          let d = Infinity;
          for (const s of S) d = Math.min(d, Math.hypot(c[0] - s[0], c[1] - s[1]));
          if (!S.length) d = rand();
          if (d > bestD) { bestD = d; best = c; }
        }
        S.push(best);
      }
    }
    return S;
  }

  function marble(p, B, fieldAt) {
    const out = { strokes: [], blobs: [], count: 0, k: p.fillet || 0.3 };
    const m = Math.max(0, p.margin);
    if (B.w - 2 * m < 10 || B.h - 2 * m < 10) return out;
    const rand = rng(p.seed * 2654435761 + 7);
    const sites = placeSites(p, B, m, rand);
    const M = Math.max(2, Math.min(30, Math.round(p.rings)));
    const fs = Math.max(-1, Math.min(1, p.fieldSize || 0));
    const radii = sites.map((s) => Math.max(1, p.size * Math.max(0.2, 1 + fs * fieldAt(s[0], s[1]))));
    // Drop j of M at a site. Equal drops (Even spacing 0) leave rings at Δ·√(M − j), crowding toward the rim. Drops of
    // radius Δ·√(2(M − j) − 1), shrinking as the artist's brush runs dry (Even spacing 1), leave the rings evenly Δ apart.
    const ev = Math.max(0, Math.min(1, p.even ?? 0));
    const dropR = (i, j) => radii[i] * Math.pow(2 * (M - j) - 1, ev / 2);

    // ---- The operation list: drops, then tine strokes ----
    const ops = [];
    if (p.order === 'sites') {
      sites.forEach((s, i) => { for (let j = 0; j < M; j++) ops.push({ t: 'drop', x: s[0], y: s[1], r: dropR(i, j) }); });
    } else {
      for (let j = 0; j < M; j++) sites.forEach((s, i) => ops.push({ t: 'drop', x: s[0], y: s[1], r: dropR(i, j) }));
    }
    const nDrops = ops.length;
    const cx = B.w / 2, cy = B.h / 2;
    const nT = Math.max(1, Math.min(12, Math.round(p.tines)));
    const alpha = Math.max(0, p.shift), lam = Math.max(1, p.sharp);
    if (p.comb !== 'none' && alpha > 0) {
      if (p.comb === 'swirl') {
        const Rmax = Math.hypot(B.w, B.h) / 2;
        for (let i = 0; i < nT; i++) ops.push({ t: 'circ', x: cx, y: cy, R: (Rmax * (i + 0.5)) / nT * 0.8, a: alpha, l: lam });
      } else {
        const a = p.angle * D2R, Mx = Math.cos(a), My = Math.sin(a), Nx = -My, Ny = Mx;
        const across = Math.abs(B.w * Nx) + Math.abs(B.h * Ny);
        const sp = across / nT;
        const amp = Math.max(0, p.waveAmp) * sp;
        for (let i = 0; i < nT; i++) {
          const o = (i - (nT - 1) / 2) * sp;
          const dir = p.comb === 'rake' ? 1 : i % 2 ? -1 : 1;
          ops.push({ t: 'line', bx: cx + Nx * o, by: cy + Ny * o, mx: Mx * dir, my: My * dir, nx: Nx, ny: Ny, a: alpha, l: lam,
            amp: p.comb === 'wave' ? amp : 0, wl: 2 * sp });
        }
      }
    }

    // Apply ops[k..] to a point.
    const apply = (x, y, k) => {
      for (let i = k; i < ops.length; i++) {
        const o = ops[i];
        if (o.t === 'drop') {
          const dx = x - o.x, dy = y - o.y, d2 = dx * dx + dy * dy;
          if (d2 < 1e-12) { x = o.x + o.r; continue; }
          const f = Math.sqrt(1 + (o.r * o.r) / d2);
          x = o.x + dx * f; y = o.y + dy * f;
        } else if (o.t === 'line') {
          const px = x - o.bx, py = y - o.by;
          const along = px * o.mx + py * o.my;
          let d = px * o.nx + py * o.ny;
          if (o.amp) d -= o.amp * Math.sin((2 * Math.PI * along) / o.wl);
          const s = (o.a * o.l) / (Math.abs(d) + o.l);
          x += s * o.mx; y += s * o.my;
        } else {
          const dx = x - o.x, dy = y - o.y, r = Math.hypot(dx, dy);
          if (r < 1e-9) continue;
          const th = ((o.a * o.l) / (Math.abs(r - o.R) + o.l)) / r; // arc displacement → angle
          const c = Math.cos(th), s = Math.sin(th);
          x = o.x + dx * c - dy * s; y = o.y + dx * s + dy * c;
        }
      }
      return [x, y];
    };

    // ---- Sample each drop boundary through every later op, refining long chords ----
    const rings = [];
    let budget = MAX_PTS;
    for (let k = 0; k < nDrops && budget > 0; k++) {
      const o = ops[k];
      const at = (th) => apply(o.x + o.r * Math.cos(th), o.y + o.r * Math.sin(th), k + 1);
      const n0 = Math.max(24, Math.ceil((2 * Math.PI * o.r) / 2));
      let T = [], P = [];
      for (let i = 0; i < n0; i++) { const th = (2 * Math.PI * i) / n0; T.push(th); P.push(at(th)); }
      for (let pass = 0; pass < 14; pass++) {
        const nT2 = [], nP = [];
        let added = 0;
        for (let i = 0; i < T.length; i++) {
          const j = (i + 1) % T.length;
          nT2.push(T[i]); nP.push(P[i]);
          if (Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]) > MAX_SEG && T.length + added < budget) {
            const t1 = j ? T[j] : T[j] + 2 * Math.PI;
            const tm = (T[i] + t1) / 2;
            nT2.push(tm); nP.push(at(tm)); added++;
          }
        }
        T = nT2; P = nP;
        if (!added) break;
      }
      budget -= T.length;
      // Stretch of the ink line at each sample: arc length now ÷ arc length on the original circle.
      const N = T.length, st = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        const a = (i - 1 + N) % N, b = (i + 1) % N;
        let dT = (b ? T[b] : T[b] + 2 * Math.PI) - (i ? T[a] : T[a] - 2 * Math.PI);
        if (N === 1) dT = 2 * Math.PI;
        const len = Math.hypot(P[i][0] - P[a][0], P[i][1] - P[a][1]) + Math.hypot(P[b][0] - P[i][0], P[b][1] - P[i][1]);
        st[i] = len / Math.max(1e-9, o.r * dT);
      }
      rings.push({ P, st });
    }

    // ---- Bands, clipped to the margin rectangle (grown a little; the scene clip cuts the edge flat) ----
    const w2 = Math.max(0.6, p.width) / 2, thin = Math.max(0, Math.min(1, p.thin));
    const g = Math.max(2, w2 * 2);
    const X0 = m - g, Y0 = m - g, X1 = B.w - m + g, Y1 = B.h - m + g;
    const inside = (q) => q[0] >= X0 && q[0] <= X1 && q[1] >= Y0 && q[1] <= Y1;
    const radius = (s) => Math.max(MIN_R, w2 * Math.pow(Math.max(1, s), -thin));
    const edgePoint = (a, b) => { // where segment a→b (a inside, b outside) leaves the rectangle
      let t = 1;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      if (b[0] < X0) t = Math.min(t, (X0 - a[0]) / dx);
      if (b[0] > X1) t = Math.min(t, (X1 - a[0]) / dx);
      if (b[1] < Y0) t = Math.min(t, (Y0 - a[1]) / dy);
      if (b[1] > Y1) t = Math.min(t, (Y1 - a[1]) / dy);
      return [a[0] + dx * t, a[1] + dy * t];
    };
    for (const R of rings) {
      const N = R.P.length;
      // Light smoothing of the stretch so widths change gently.
      const sm = R.st.map((v, i) => (R.st[(i - 1 + N) % N] + 2 * v + R.st[(i + 1) % N]) / 4);
      if (R.P.every(inside)) {
        const pts = R.P.slice(), r = Array.from(sm, radius);
        pts.push(pts[0]); r.push(r[0]);
        out.strokes.push({ pts, r });
        out.count++;
        continue;
      }
      const start = R.P.findIndex((q) => !inside(q));
      let run = [], rr = [];
      const flush = () => {
        let len = 0;
        for (let i = 1; i < run.length; i++) len += Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]);
        if (run.length >= 2 && len > 3) { out.strokes.push({ pts: run, r: rr }); out.count++; }
        run = []; rr = [];
      };
      for (let t = 1; t <= N; t++) {
        const i = (start + t) % N, h = (i - 1 + N) % N;
        const q = R.P[i], prev = R.P[h];
        if (inside(q)) {
          if (!run.length) { run.push(edgePoint(q, prev)); rr.push(radius(sm[i])); }
          run.push(q); rr.push(radius(sm[i]));
        } else if (run.length) {
          run.push(edgePoint(prev, q)); rr.push(radius(sm[h]));
          flush();
        }
      }
      flush();
    }
    out.clip = { x0: m, y0: m, x1: B.w - m, y1: B.h - m, k: 0.4 };
    return out;
  }
})();
