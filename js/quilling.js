// Quilling: rolled-paper filigree. Quillers build everything from one move: wind a paper strip into a coil, let it
// relax, glue the end, then pinch it. Pinch once and it's a teardrop, twice (opposite sides) a marquise or "eye",
// four times a square, three a triangle. Leave the core pushed to one side and it's an eccentric coil, with the
// turns crowded on one side and open on the other. This generator does the same. Each shape is a closed outline
// plus a core point; a coil is the outline scaled about its core from `core` up to 1 over n turns (homothetic
// copies of a star-shaped outline nest, so the turns never cross), ending on a closed outer wall like the glued
// last turn. n is the largest count that keeps every turn at least `pitch` apart on the tightest side, so walls stay
// printable at any size. Three layouts: flowers (a centre coil ringed by pinched petals, on a hex lattice), a
// medallion (concentric rings of petals that alternate shape and direction) and a mosaic (greedy packing, one coil
// per hole). Flowers and medallion can fill their leftovers with small packed coils; field points grow the
// packed coils. Strips are never under 0.6 mm and small pieces fall back from coil → ring → solid.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3; // narrowest half-width (mm) of any strip or hole
  const TAU = 2 * Math.PI;
  const CANDIDATES = 24, PATIENCE = 200;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const mod = (a, m) => ((a % m) + m) % m;
  const KINDS = ['teardrop', 'marquise', 'circle', 'square', 'triangle'];

  // Unit shape in its own frame: pinch tip (if any) on +x, roughly spanning x ∈ [-1, 1]. `k` is the half-width
  // (pinched shapes only), `curl` bends the tip side, `ecc` slides the core toward the back (-x) wall.
  function makeShape(kind, k, curl, ecc) {
    let raw;
    if (kind === 'teardrop') raw = (t) => [Math.cos(t), Math.sin(t) * Math.abs(Math.sin(t / 2))];
    else if (kind === 'marquise') raw = (t) => [Math.cos(t), Math.sin(t) * Math.abs(Math.sin(t))];
    else if (kind === 'square' || kind === 'triangle') {
      const n = kind === 'square' ? 4 : 3, seg = TAU / n;
      raw = (t) => {
        const poly = Math.cos(Math.PI / n) / Math.cos(mod(t, seg) - seg / 2);
        const r = poly + (1 - poly) * 0.12; // sides bow out a little, corners stay pinched
        return [r * Math.cos(t), r * Math.sin(t)];
      };
    } else raw = (t) => [Math.cos(t), Math.sin(t)];
    // Normalise the half-width of pinched shapes to k.
    let ys = 1;
    if (kind === 'teardrop' || kind === 'marquise') {
      let my = 0;
      for (let i = 0; i < 96; i++) my = Math.max(my, Math.abs(raw((i / 96) * TAU)[1]));
      ys = k / my;
    }
    const P = (t) => {
      const q = raw(mod(t, TAU));
      const x = q[0], y = q[1] * ys;
      return [x, y + curl * 0.5 * Math.max(0, x) * Math.max(0, x)];
    };
    const base = kind === 'teardrop' ? -0.3 : 0;
    const left = P(Math.PI)[0];
    const c = [base + (left - base) * ecc * 0.8, 0];
    // Tightest core-to-wall reach, perimeter and extent from the origin.
    let dmin = Infinity, per = 0, ext = 0, prev = P(0);
    for (let i = 0; i <= 128; i++) {
      const q = P((i / 128) * TAU);
      dmin = Math.min(dmin, Math.hypot(q[0] - c[0], q[1] - c[1]));
      ext = Math.max(ext, Math.hypot(q[0], q[1]));
      per += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
      prev = q;
    }
    return { P, c, dmin, per, ext };
  }

  // Wind one coil of `sh` placed at (x0, y0), turned by `ang`, `S` mm per unit.
  function coil(out, sh, x0, y0, ang, S, half, pitch, core) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const at = (u, v) => [x0 + (u * ca - v * sa) * S, y0 + (u * sa + v * ca) * S];
    const { P, c } = sh;
    const reach = sh.dmin * S;
    const m = Math.max(20, Math.min(160, Math.ceil((sh.per * S) / 1.2))); // points per full turn
    const wall = () => {
      const pts = [], r = [];
      for (let i = 0; i <= m; i++) { const q = P((i / m) * TAU); pts.push(at(q[0], q[1])); r.push(half); }
      out.strokes.push({ pts, r });
    };
    const n = Math.floor(((1 - core) * reach) / pitch);
    if (n >= 1) {
      const pts = [], r = [], N = n * m;
      for (let i = 0; i <= N; i++) {
        const t = (i / m) * TAU, s = core + (1 - core) * (i / N);
        const q = P(t);
        pts.push(at(c[0] + s * (q[0] - c[0]), c[1] + s * (q[1] - c[1])));
        r.push(half);
      }
      out.strokes.push({ pts, r });
      wall();
      out.count++;
    } else if (reach - half >= 2 * MIN_R) {
      wall(); // too small to wind: just the glued outer turn
      out.count++;
    } else if (reach >= MIN_R) {
      wall(); // too small to leave a hole: a solid pinched bead
      const cc = at(c[0], c[1]);
      out.blobs.push({ x: cc[0], y: cc[1], r: reach });
      out.count++;
    }
  }

  // Greedy largest-hole-first packing around fixed obstacle discs (as in Circle Pack).
  function pack(rand, box, room, cap, rMin, gap, max, fixed) {
    const all = fixed.slice(), out = [];
    let fails = 0;
    while (out.length < max && fails < PATIENCE) {
      let best = null;
      for (let k = 0; k < CANDIDATES; k++) {
        const x = box.x0 + rand() * (box.x1 - box.x0), y = box.y0 + rand() * (box.y1 - box.y0);
        let r = Math.min(room(x, y), cap(x, y));
        for (let i = 0; i < all.length && r >= rMin; i++) r = Math.min(r, Math.hypot(x - all[i].x, y - all[i].y) - all[i].r - gap);
        if (r >= rMin && (!best || r > best.r)) best = { x, y, r };
      }
      if (best) { all.push(best); out.push(best); fails = 0; } else fails++;
    }
    return out;
  }

  SP.generators.quilling = {
    id: 'quilling',
    name: 'Quilling',
    board: true,
    schema: [
      { group: 'Layout' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'flowers', options: [['flowers', 'Flowers'], ['medallion', 'Medallion'], ['mosaic', 'Mosaic']] },
      { key: 'size', label: 'Petal / coil size (mm)', min: 6, max: 60, step: 0.5, def: 20, rand: [14, 30] },
      { key: 'petals', label: 'Petals', min: 3, max: 16, step: 1, def: 7, int: true, rand: [5, 10], show: (o) => o.layout !== 'mosaic' },
      { key: 'shape', label: 'Pinch', type: 'select', def: 'teardrop', options: [['teardrop', 'Teardrop'], ['marquise', 'Marquise (eye)'], ['circle', 'Loose coil'], ['square', 'Square'], ['triangle', 'Triangle'], ['mixed', 'Mixed']] },
      { key: 'width', label: 'Petal width', min: 0.25, max: 1, step: 0.01, def: 0.55, rand: [0.4, 0.8] },
      { key: 'curl', label: 'Curl', min: -1, max: 1, step: 0.01, def: 0, rand: [-0.6, 0.6] },
      { key: 'tipsIn', label: 'Tips point in', type: 'bool', def: true },
      { key: 'jitter', label: 'Jitter', min: 0, max: 1, step: 0.01, def: 0.3, rand: [0, 1] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 21, int: true, rand: [1, 9999] },
      { group: 'Coil' },
      { key: 'strip', label: 'Strip width (mm)', min: 0.6, max: 4, step: 0.05, def: 0.8, rand: [0.7, 1.3] },
      { key: 'pitch', label: 'Turn spacing (mm)', min: 1.2, max: 8, step: 0.05, def: 1.6, rand: [1.4, 2.6] },
      { key: 'core', label: 'Core size', min: 0.05, max: 0.7, step: 0.01, def: 0.15, rand: [0.08, 0.35] },
      { key: 'ecc', label: 'Eccentric', min: 0, max: 0.9, step: 0.01, def: 0.25, rand: [0, 0.7] },
      { group: 'Board' },
      { key: 'fill', label: 'Fill gaps with coils', type: 'bool', def: true, show: (o) => o.layout !== 'mosaic' },
      { key: 'gap', label: 'Gap (mm)', min: 0.6, max: 8, step: 0.05, def: 1.2, rand: [0.8, 2] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 6 },
      { key: 'fillet', label: 'Merge', min: 0.02, max: 3, step: 0.01, def: 0.3, rand: [0.15, 0.8] },
      { key: 'fieldGain', label: 'Points → grow', min: -2, max: 2, step: 0.01, def: 0.8 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const rand = rng(p.seed * 2654435761 + 7);
      const out = { strokes: [], blobs: [], dots: [], count: 0, k: p.fillet };
      const cx = B.w / 2, cy = B.h / 2;
      const mg = Math.max(0, p.margin);
      const hw = Math.max(2, B.w / 2 - mg), hh = Math.max(2, B.h / 2 - mg);
      const half = Math.max(MIN_R, p.strip / 2);
      const pitch = Math.max(2 * half + 2 * MIN_R, p.pitch);
      const gap = Math.max(2 * MIN_R, p.gap);
      const core = Math.min(0.9, Math.max(0.02, p.core));
      const ecc = Math.min(0.9, Math.max(0, p.ecc));
      const L = Math.max(4, p.size);
      const N0 = Math.max(3, Math.round(p.petals));
      const jit = Math.min(1, Math.max(0, p.jitter));
      const pick = () => KINDS[Math.floor(rand() * KINDS.length) % KINDS.length];
      const kindOf = () => (p.shape === 'mixed' ? pick() : p.shape);
      const shapes = {};
      const shapeFor = (kind, k) => {
        const key = kind + ':' + k.toFixed(3);
        return shapes[key] || (shapes[key] = makeShape(kind, k, p.curl, ecc));
      };
      const wind = (kind, k, x, y, ang, S) => coil(out, shapeFor(kind, k), x, y, ang, S, half, pitch, core);

      // A ring of N petals of length Lp around (x, y), starting `rIn` from the centre. Petal width is clamped so
      // neighbours keep the gap at their widest point.
      const ring = (x, y, rIn, Lp, N, kind, tipsIn, rot) => {
        const rm = rIn + Lp / 2;
        const room = (rm - 0.4 * Lp / 2) * Math.sin(Math.PI / N) - gap / 2;
        const k = Math.max(0.12, Math.min(p.width, room / (Lp / 2)));
        for (let i = 0; i < N; i++) {
          const th = rot + (i / N) * TAU;
          wind(kind, k, x + rm * Math.cos(th), y + rm * Math.sin(th), tipsIn ? th + Math.PI : th, Lp / 2);
        }
      };
      const fixed = [];

      if (p.layout === 'flowers') {
        const Rc = L * 0.35, Rf = Rc + gap + L;
        // Curl swings the petal tips sideways, so neighbouring flowers stand a little further apart.
        const sp = 2 * Rf + 2 * gap + Math.abs(p.curl) * L * 0.3, dy = sp * Math.sqrt(3) / 2;
        const rows = Math.max(1, Math.floor((2 * hh - 2 * Rf) / dy) + 1);
        const y0 = cy - ((rows - 1) * dy) / 2;
        for (let j = 0; j < rows; j++) {
          const off = rows > 1 && j % 2 ? sp / 2 : 0;
          const cols = Math.max(1, Math.floor((2 * hw - 2 * Rf - off) / sp) + 1);
          const x0 = cx - ((cols - 1) * sp) / 2;
          for (let i = 0; i < cols; i++) {
            const x = x0 + i * sp, y = y0 + j * dy;
            if (Math.abs(x - cx) + Rf > hw + 1e-6 || Math.abs(y - cy) + Rf > hh + 1e-6) continue;
            const kind = kindOf();
            wind('circle', 1, x, y, rand() * TAU * jit, Rc);
            ring(x, y, Rc + gap, L, N0, kind === 'circle' ? 'teardrop' : kind, p.tipsIn, (rand() - 0.5) * jit * (TAU / N0));
            fixed.push({ x, y, r: Rf });
          }
        }
      } else if (p.layout === 'medallion') {
        const R = Math.min(hw, hh), Rc = L * 0.45;
        wind('circle', 1, cx, cy, 0, Rc);
        let rIn = Rc + gap, i = 0, rot = rand() * TAU * jit;
        let kind = kindOf();
        const alt = { teardrop: 'marquise', marquise: 'teardrop', circle: 'marquise', square: 'teardrop', triangle: 'marquise' };
        for (; ; i++) {
          const Lp = L * (1 + 0.15 * i);
          if (rIn + Lp > R + 1e-6) break;
          const fit = Math.floor((TAU * (rIn + Lp * 0.3)) / (p.width * Lp + gap));
          const N = N0 * Math.max(1, Math.floor(fit / N0));
          ring(cx, cy, rIn, Lp, N, kind === 'circle' ? 'teardrop' : kind, i % 2 ? !p.tipsIn : p.tipsIn, rot + (i % 2) * Math.PI / N);
          rIn += Lp + gap;
          kind = p.shape === 'mixed' ? pick() : alt[kind];
        }
        fixed.push({ x: cx, y: cy, r: rIn - gap });
      }

      // Packed coils: the whole mosaic, or the leftovers around flowers / medallion.
      if (p.layout === 'mosaic' || p.fill) {
        const mosaic = p.layout === 'mosaic';
        const rMin = Math.max(2, pitch * (mosaic ? 1.8 : 0.9)); // pinched mosaic coils need room for at least a ring
        const rMax = Math.max(rMin, mosaic ? L / 2 : L * 0.35);
        const warp = points.length && p.fieldGain ? (x, y) => Math.max(0.25, 1 + p.fieldGain * fieldAt(x, y)) : () => 1;
        const cap = (x, y) => rMax * warp(x, y);
        const room = (x, y) => Math.min(hw - Math.abs(x - cx), hh - Math.abs(y - cy));
        const box = { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
        const circles = pack(rand, box, room, cap, rMin, gap, mosaic ? 600 : 300, fixed);
        for (const c of circles) {
          const kind = mosaic ? kindOf() : p.shape === 'mixed' ? pick() : 'circle';
          const k = Math.min(1, p.width * (0.8 + 0.4 * rand()));
          const sh = shapeFor(kind, kind === 'teardrop' || kind === 'marquise' ? Math.round(k * 20) / 20 : 1);
          const toward = Math.atan2(cy - c.y, cx - c.x);
          const ang = toward + (rand() - 0.5) * TAU * jit;
          coil(out, sh, c.x, c.y, ang, c.r / sh.ext, half, pitch, core);
        }
      }
      return out;
    },
  };
})();
