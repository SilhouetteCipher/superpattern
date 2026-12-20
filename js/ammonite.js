// Ammonite: the coiled, chambered shells of ammonoids, drawn by David Raup's coiling rule and cut into chambers
// by suture lines. Raup (1966) showed that a planispiral shell is a tube whose size grows geometrically as it
// turns: the outer edge of the whorl sits at R(θ) = a·W^(θ/2π), W being the whorl expansion rate per turn, and the
// inner edge at D·R(θ). With D = 1/W each whorl just touches the last; smaller D wraps the new whorl over the old
// (involute, as in Nautilus), larger D leaves an open spiral gap (evolute). Here D = W^−(1 + involution).
// The animal walled off the old tube behind it with septa, and where a septum meets the shell wall it leaves a
// suture line. Sutures run across the whorl from umbilicus to venter and fold more as ammonoids evolve:
//   goniatitic – a few smooth lobes and saddles (Palaeozoic)
//   ceratitic  – smooth saddles, lobes serrated at the tips (Triassic)
//   ammonitic  – lobes and saddles frilled again and again, the fractal sutures of Jurassic ammonites
//   ribs       – no sutures: the falcate (sickle-shaped) ribs of the outside of the shell instead
// Every septum repeats the same suture, set at a constant angle Δ = 2π/septa behind the next, and the last part of
// the outer whorl (the body chamber, where the animal lived) has none.
// The field: in log-polar coordinates (ln r, θ) a logarithmic spiral is a straight line, so each whorl is a
// straight strip and each suture a wiggle across it. Distances are taken there (sutures by g/|∇g|) and mapped back
// with d_plane = r·(1 − e^−|d|), which never overestimates and keeps the field 1-Lipschitz. Each whorl is its own
// region, minus the younger whorl that covers it; chambers are those regions inset by half the suture gap, so the
// shell becomes closed, rounded plates. One shell is fitted to the board, or several are scattered as a fossil slab.
(function () {
  const SP = (window.SP = window.SP || {});
  const TAU = Math.PI * 2;
  const MIN_W = 0.6; // narrowest gap or line (mm)
  const MIN_SOLID = 1.2; // thinnest whorl band or chamber neck allowed to carry solid (mm)
  const SLOPE = 2.5; // cap on suture steepness (keeps chambers from pinching into hairline necks)
  const DMAX = 60;
  const NS = 384; // samples per suture polyline

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
  // Log-polar distance d at radius r → a plane distance that never exceeds the true one.
  const plane = (d, r) => (d >= 0 ? 1 : -1) * r * (1 - Math.exp(-Math.abs(d)));

  // Suture profile f(s) across the whorl, s = 0 at the umbilical edge, 1 at the venter. Returns { f, df }, |f| ≤ 1.
  function profile(style, lobes, rand) {
    const L = Math.PI * Math.max(1, lobes);
    if (style === 'ribs') {
      // Falcate rib: sweeps back over the flank, then forward to the venter.
      return (s) => ({ f: (2 * (s - 0.3) * (s - 0.3)) / 0.49 - 1, df: (4 * (s - 0.3)) / 0.49 });
    }
    if (style === 'ceratitic') {
      // Serration only where the lobe points back (b → −1).
      return (s) => {
        const b = Math.cos(L * s), db = -L * Math.sin(L * s);
        const w = ((1 - b) / 2) ** 2, dw = -(1 - b) / 2 * db;
        const z = Math.sin(5 * L * s), dz = 5 * L * Math.cos(5 * L * s);
        return { f: (b + 0.32 * z * w) / 1.32, df: (db + 0.32 * (dz * w + z * dw)) / 1.32 };
      };
    }
    if (style === 'ammonitic') {
      const mul = [1, 2.2, 4.7, 9.6], amp = [1, 0.45, 0.2, 0.08];
      const ph = mul.map((_, i) => (i ? rand() * TAU : 0));
      const tot = amp.reduce((a, b) => a + b, 0);
      return (s) => {
        let f = 0, df = 0;
        for (let i = 0; i < 4; i++) { const w = L * mul[i]; f += amp[i] * Math.cos(w * s + ph[i]); df -= amp[i] * w * Math.sin(w * s + ph[i]); }
        return { f: f / tot, df: df / tot };
      };
    }
    return (s) => ({ f: Math.cos(L * s), df: -L * Math.sin(L * s) }); // goniatitic
  }

  // One shell's geometry for outer radius a (mm at the aperture). Returns phi(lx, ly) in shell-local mm.
  function makeShell(p, a, prof, lines) {
    const W = Math.max(1.3, p.expansion), lnW = Math.log(W), k = lnW / TAU, kn = Math.sqrt(1 + k * k);
    const lnD = -lnW * (1 + p.involution); // inner edge, log units below the outer edge
    const Lh = -lnD; // whorl height in log units
    const visW = Math.min(Lh, lnW); // visible band height
    const seamH = lines ? 0 : Math.max(MIN_W, p.seam) / 2, gapH = lines ? 0 : Math.max(MIN_W, p.gap) / 2;
    const ln0 = Math.log(a);
    const R = (th) => a * Math.exp(k * th);
    // Apex: where the visible band gets too thin to carry solid, or after the requested number of whorls.
    // In line mode the lines need room too: a whorl or chamber must hold its two lines and a clear gap between.
    const lineW = Math.max(MIN_W, p.gap), seamT = lines ? 1.5 * lineW : 2 * seamH, gapT = lines ? 1.5 * lineW : 2 * gapH;
    const hmin = seamT + MIN_SOLID + 0.3, hFrac = 1 - Math.exp(-visW);
    const thMin = Math.max(-TAU * Math.max(0.5, p.whorls), Math.log(hmin / (a * hFrac)) / k);
    // Sutures.
    const nS = Math.max(0, Math.round(p.septa));
    const Dl = nS ? TAU / nS : 0, thB = -TAU * Math.max(0, p.body);
    let A = 0, fmax = 0;
    if (nS) {
      for (let i = 0; i <= 400; i++) fmax = Math.max(fmax, Math.abs(prof(i / 400).df));
      A = Math.min(Math.max(0, p.frill) * 0.45 * Dl, fmax > 0 ? (SLOPE * Lh) / fmax : Infinity);
    }
    // |∇g| ≤ sf everywhere, so |g|/sf is a safe lower bound on the distance to a suture.
    const sf = Math.sqrt((1 + (A * fmax * k) / Lh) ** 2 + ((A * fmax) / Lh) ** 2);
    const fT = new Float64Array(NS + 1);
    for (let i = 0; i <= NS; i++) fT[i] = nS ? prof(i / NS).f : 0;
    // Septa only where a chamber is wide enough: r_mid·Δ/sf ≥ gap + solid.
    const thS = nS ? Math.log(((gapT + MIN_SOLID) * sf) / (Dl * a * Math.exp(-visW / 2))) / k : 0;
    const jMax = nS ? Math.floor((thB - Math.max(thMin, thS)) / Dl) : -1;
    const fil = Math.max(0.15, 0.4 * Math.min(2 * gapH || 1, 2 * seamH || 1));
    const nMax = Math.ceil(-thMin / TAU) + 1;

    // Signed log-polar distance to whorl n's full region (inside positive); v = height in the strip.
    const region = (v, th) => Math.min((v - lnD) / kn, -v / kn, -th, th - thMin);

    return (lx, ly) => {
      const r = Math.hypot(lx, ly);
      if (r < 1e-6) return 1;
      const rho = Math.log(r), phi = Math.atan2(ly, lx);
      const c = rho - ln0 - k * phi; // v for n = 0
      // Whorls whose strip could be near: v_n = c + n·lnW.
      const n1 = Math.min(nMax, Math.ceil(-c / lnW) + 1), n0 = Math.min(n1, Math.max(0, Math.floor((lnD - c) / lnW) - 1));
      let best = DMAX;
      for (let n = n0; n <= n1; n++) {
        const th = phi - TAU * n, v = c + n * lnW;
        // Full region terms, each inset by the seam.
        let f = Math.max(seamH - plane((v - lnD) / kn, r), seamH - plane(-v / kn, r));
        f = smax(f, seamH - plane(-th, r), fil);
        f = smax(f, seamH - plane(th - thMin, r), fil);
        // Minus the younger whorl n − 1, which covers the outer part of this one.
        if (lnW + lnD < 0) {
          const dy = region(v - lnW, th + TAU);
          f = smax(f, seamH + plane(dy, r), fil);
        }
        // Sutures: exact distance to each septum's sampled suture (a polyline in log-polar space), searched within
        // a window of samples round the point's own height. Every sample outside the window is at least `cap` away
        // (the height v is kn-Lipschitz), so min(window, cap) is a continuous lower bound; cap reaches past the
        // groove and fillet, so the shape itself sees exact distances.
        if (jMax >= 0) {
          const s0 = Math.min(1, Math.max(0, (v - lnD) / Lh));
          const fi = s0 * NS, i0 = Math.min(NS - 1, Math.floor(fi)), fs0 = fT[i0] + (fT[i0 + 1] - fT[i0]) * (fi - i0);
          const capMM = gapH + 2 * fil + 3;
          const capLp = capMM < r * 0.95 ? -Math.log(1 - capMM / r) : 3;
          const wi = Math.min(NS, Math.ceil(((capLp * kn) / Lh) * NS) + 1);
          let ds = Math.min(capLp, ((wi - 1) / NS) * (Lh / kn)); // continuous in r (wi steps, capLp does not)
          const u = (thB - th) / Dl;
          for (let j = Math.max(0, Math.floor(u) - 2); j <= Math.min(jMax, Math.floor(u) + 3); j++) {
            const tj = thB - j * Dl;
            if (Math.abs(th - tj - A * fs0) / sf >= ds) continue; // lower bound: cannot beat the current best
            const ia = Math.max(0, i0 - wi), ib = Math.min(NS, i0 + 1 + wi);
            let px = tj + A * fT[ia], py = ln0 + k * px + lnD + (ia / NS) * Lh;
            for (let i = ia + 1; i <= ib; i++) {
              const qx = tj + A * fT[i], qy = ln0 + k * qx + lnD + (i / NS) * Lh;
              const ex = qx - px, ey = qy - py, wx = th - px, wy = rho - py;
              const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
              const d = Math.hypot(wx - ex * t, wy - ey * t);
              if (d < ds) ds = d;
              px = qx; py = qy;
            }
          }
          f = smax(f, gapH - plane(ds, r), fil);
        }
        if (f < best) best = f;
      }
      return Math.max(-DMAX, Math.min(DMAX, best));
    };
  }

  // Bounding circle of a unit shell (a = 1): centre of the outer whorl's box, and the radius from it.
  function unitBounds(p) {
    const k = Math.log(Math.max(1.3, p.expansion)) / TAU;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const pts = [];
    for (let i = 0; i <= 360; i++) {
      const th = -TAU + (i / 360) * TAU, r = Math.exp(k * th);
      const x = r * Math.cos(th), y = r * Math.sin(th);
      pts.push([x, y]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let rad = 0;
    for (const [x, y] of pts) rad = Math.max(rad, Math.hypot(x - cx, y - cy));
    return { cx, cy, w: x1 - x0, h: y1 - y0, rad };
  }

  SP.generators.ammonite = {
    id: 'ammonite',
    name: 'Ammonite',
    board: true,
    schema: [
      { group: 'Shell' },
      { key: 'expansion', label: 'Whorl expansion W', min: 1.4, max: 5, step: 0.01, def: 1.9, rand: [1.7, 2.8] },
      { key: 'involution', label: 'Involution (− open, + wrapped)', min: -0.5, max: 0.8, step: 0.01, def: 0.1, rand: [-0.25, 0.5] },
      { key: 'whorls', label: 'Whorls', min: 0.5, max: 8, step: 0.1, def: 5, rand: [2.5, 6] },
      { key: 'body', label: 'Body chamber (turns)', min: 0, max: 1, step: 0.01, def: 0.4, rand: [0, 0.6] },
      { group: 'Septa' },
      { key: 'septa', label: 'Septa per whorl', min: 0, max: 48, step: 1, def: 16, int: true, rand: [10, 30] },
      { key: 'suture', label: 'Suture', type: 'select', def: 'ammonitic', options: [['goniatitic', 'Goniatitic (smooth lobes)'], ['ceratitic', 'Ceratitic (serrated lobes)'], ['ammonitic', 'Ammonitic (frilled)'], ['ribs', 'Falcate ribs']] },
      { key: 'lobes', label: 'Lobes', min: 1, max: 9, step: 1, def: 4, int: true, rand: [2, 6] },
      { key: 'frill', label: 'Suture depth', min: 0, max: 1, step: 0.01, def: 0.8, rand: [0.4, 1] },
      { key: 'seed', label: 'Seed', min: 1, max: 999, step: 1, def: 7, int: true, rand: [1, 999] },
      { group: 'Draw' },
      { key: 'draw', label: 'Draw', type: 'select', def: 'chambers', options: [['chambers', 'Chambers (plates)'], ['lines', 'Suture lines (ridges)']] },
      { key: 'gap', label: 'Suture gap / line (mm)', min: 0.6, max: 5, step: 0.05, def: 1.1, rand: [0.8, 1.8] },
      { key: 'seam', label: 'Whorl seam (mm)', min: 0.6, max: 8, step: 0.05, def: 1.8, rand: [1.2, 3] },
      { group: 'Layout' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'single', options: [['single', 'One shell'], ['slab', 'Fossil slab']] },
      { key: 'count', label: 'Shells (slab)', min: 2, max: 16, step: 1, def: 7, int: true, rand: [4, 10] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
    ],

    generateBoard(p, ctx) {
      const B = ctx.board, mg = Math.max(0, p.margin);
      const rand = rng(p.seed);
      const lines = p.draw === 'lines';
      const prof = profile(p.suture, p.lobes, rand);
      const ub = unitBounds(p);
      const bw = Math.max(4, B.w - 2 * mg), bh = Math.max(4, B.h - 2 * mg);
      const shells = []; // { x, y (coil axis), cos, sin, mir, a, bx, by, br (bounding circle) }
      const add = (bx, by, a, rot, mir) => {
        const cs = Math.cos(rot), sn = Math.sin(rot);
        // Coil axis = bounding centre − rotated, mirrored (cx, cy)·a.
        const ox = ub.cx * a, oy = ub.cy * a * mir;
        shells.push({ x: bx - (ox * cs - oy * sn), y: by - (ox * sn + oy * cs), cs, sn, mir, a, bx, by, br: ub.rad * a + 1, phi: makeShell(p, a, prof, lines) });
      };
      if (p.layout === 'slab') {
        const N = Math.max(2, Math.round(p.count));
        const clear = Math.max(MIN_W, p.seam) + 2;
        const base = Math.sqrt((0.7 * bw * bh) / (Math.PI * N)) * 1.15;
        const radii = Array.from({ length: N }, () => base * (0.5 + 0.5 * rand())).sort((x, y) => y - x);
        const placed = [];
        for (let rr of radii) {
          rr = Math.min(rr, bw / 2, bh / 2);
          for (let tries = 0; tries < 8 && rr > 6; tries++, rr *= 0.85) {
            let bestC = null, bestD = -Infinity;
            for (let c = 0; c < 240; c++) {
              const x = mg + rr + rand() * Math.max(0, bw - 2 * rr), y = mg + rr + rand() * Math.max(0, bh - 2 * rr);
              let dmin = Infinity;
              for (const q of placed) dmin = Math.min(dmin, Math.hypot(x - q.x, y - q.y) - q.r - rr - clear);
              if (dmin >= 0 && dmin > bestD) { bestD = dmin; bestC = { x, y }; }
            }
            if (bestC) { placed.push({ x: bestC.x, y: bestC.y, r: rr }); break; }
          }
        }
        for (const q of placed) add(q.x, q.y, q.r / ub.rad, rand() * TAU, rand() < 0.5 ? 1 : -1);
      } else {
        const a = Math.min(bw / ub.w, bh / ub.h);
        add(B.w / 2, B.h / 2, a, 0, 1);
      }

      const evalFn = (x, y) => {
        let best = DMAX;
        for (const s of shells) {
          const lb = Math.hypot(x - s.bx, y - s.by) - s.br;
          if (lb > 0 && lb >= best) continue;
          const dx = x - s.x, dy = y - s.y;
          const lx = dx * s.cs + dy * s.sn, ly = (-dx * s.sn + dy * s.cs) * s.mir;
          let f = s.phi(lx, ly);
          if (lines) f = Math.abs(f) - Math.max(MIN_W, p.gap) / 2;
          if (lb > 0) f = Math.max(f, lb);
          if (f < best) best = f;
        }
        return best;
      };
      return { evalFn, domain: { x0: mg - 3, y0: mg - 3, x1: B.w - mg + 3, y1: B.h - mg + 3 }, count: shells.length };
    },
  };
})();
