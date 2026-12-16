// Diatoms: the glass shells of single-celled algae, and the Victorian craft of arranging them on microscope slides.
// A diatom valve is a flat plate pierced by rows of pores (areolae), and its outline and its pore rule go together:
//   wheel    – a spider-web disc: radial ribs that double whenever the chambers between them get too wide
//   rings    – a disc with concentric rings of pores, each ring holding a whole number of pores per sector
//   fascicle – a disc cut into sectors, each filled with straight rows parallel to its own middle ray
//   sectors  – a disc whose sectors alternate between pores and ribbed chambers
//   triangle, square – curved-sided plates on a hex or diagonal lattice, with one large pore (ocellus) per corner
//   lens, linear, waisted – long valves: slanted cross rows (striae) either side of a split centre slit (raphe),
//              or plain slots straight across when the valve is too narrow for both
// Valves are shown alone, as a rosette (rings of one form each, the count always a multiple of the symmetry, then
// discs packed into the leftover spaces under the same mirror symmetry), or as a type slide (justified rows).
// Every pore keeps a full wall to its neighbours and a full rim to the outline, so each valve is one solid plate.
// Fields are local SDFs: plate = intersection of discs; valve = max(plate, −nearest pore).
(function () {
  const SP = (window.SP = window.SP || {});
  const TAU = Math.PI * 2;
  const MIN_PORE = 0.7; // smallest pore radius (mm)
  const MIN_WALL = 0.9; // thinnest wall field points may leave (mm)
  const ROUND = ['wheel', 'rings', 'fascicle', 'sectors'];
  const LONG = ['lens', 'linear', 'waisted'];

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
  const smin = (a, b, k) => -smax(-a, -b, k);
  // Angle wrapped to the nearest multiple of `step`: result in [-step/2, step/2].
  const fold = (t, step) => t - step * Math.round(t / step);

  // ---- Outlines: local SDFs, +y pointing along the valve's axis, `a` = half-extent along it ----
  function outline(form, a, o) {
    if (ROUND.includes(form)) {
      const fr = a > 14 ? Math.min(o.fringe, a * 0.12) : 0;
      if (fr < 0.6) return { R: a, hw: a, plate: a, sdf: (x, y) => Math.hypot(x, y) - a };
      // Marginal processes: round knobs half-sunk into the rim, blended at the root.
      const R = a - fr, kr = Math.max(0.6, fr * 0.6);
      const n = o.M * Math.max(1, Math.round((TAU * R) / (o.M * kr * 5)));
      return { R: a, hw: a, plate: R, sdf: (x, y) => {
        const r = Math.hypot(x, y), d = r - R;
        const t = fold(Math.atan2(x, y), TAU / n);
        return smin(d, Math.hypot(r * Math.sin(t), r * Math.cos(t) - (a - kr)) - kr, fr * 0.8);
      } };
    }
    if (form === 'triangle' || form === 'square') {
      const m = form === 'triangle' ? 3 : 4, half = Math.PI / m;
      const ap = a * Math.cos(half), c = a * Math.sin(half);
      const b = Math.abs(o.bulge) < 0.02 ? 0.02 : o.bulge, s = Math.abs(b) * c, rho = (c * c + s * s) / (2 * s);
      const oc = b > 0 ? ap + s - rho : ap - s + rho, sg = Math.sign(b), k = a * 0.22;
      const side = (r, t) => sg * (Math.hypot(r * Math.sin(t), r * Math.cos(t) - oc) - rho);
      const sdf = (x, y) => {
        const r = Math.hypot(x, y);
        const t = Math.abs(fold(Math.atan2(x, y) - half, 2 * half)); // angle from the nearest side's normal
        return smax(smax(side(r, t), side(r, 2 * half - t), k), r - a, k * 0.6);
      };
      // Half-width, measured: it depends on the bulge and the rounding.
      let hw = 0;
      for (let i = 0; i <= 60; i++) {
        const t = (i / 60) * Math.PI;
        let q = a;
        while (q > 0 && sdf(q * Math.sin(t), q * Math.cos(t)) > 0) q -= a / 200;
        hw = Math.max(hw, q * Math.sin(t));
      }
      return { R: a, hw, plate: a, m, sdf };
    }
    // Long valves.
    const w = a * o.aspect;
    if (form === 'lens') {
      const rho = (a * a + w * w) / (2 * w), k = w * 0.5;
      return { R: a, hw: w, plate: a, sdf: (x, y) => smax(smax(Math.hypot(x - w + rho, y) - rho, Math.hypot(x + w - rho, y) - rho, k), Math.abs(y) - a, k) };
    }
    const cap = (x, y) => Math.hypot(x, Math.max(0, Math.abs(y) - (a - w))) - w;
    if (form === 'linear') return { R: a, hw: w, plate: a, sdf: cap };
    // Waisted: the capsule with a large disc bitten from each flank.
    const bite = w * 0.38, ch = a * 0.62, rho = (ch * ch + bite * bite) / (2 * bite);
    return { R: a, hw: w, plate: a, sdf: (x, y) => smax(cap(x, y), rho - Math.hypot(Math.abs(x) - (w - bite + rho), y), w * 0.5) };
  }

  // ---- Pores. Capsule: { ax, ay, bx, by, r }. Ribbed chamber: { cell: 1, t (mid angle), ha, rm, h } about the centre ----
  function pores(form, shape, a, o) {
    const out = [], { sdf } = shape, wall = o.wall, rim = o.rim;
    const pitch = Math.max(wall + 2 * MIN_PORE, Math.min(o.pitch, Math.max(wall + 1.6, a * 0.42)));
    const r0 = (pitch - wall) / 2;
    // A round pore, shrunk to keep the rim; skipped if it would shrink to a speck.
    const pore = (x, y, r = r0) => {
      const q = Math.min(r, -sdf(x, y) - rim);
      if (q >= Math.max(MIN_PORE, r * 0.5)) out.push({ ax: x, ay: y, bx: x, by: y, r: q });
    };
    const cell = (t, ha, ra, rb) => {
      const rm = (ra + rb) / 2, h = (rb - ra) / 2;
      if (2 * h >= 2 * MIN_PORE && 2 * rm * Math.sin(Math.min(ha, Math.PI / 2)) - wall >= 2 * MIN_PORE) out.push({ cell: 1, t, ha, rm, h });
    };
    const R = shape.plate, M = o.M;

    if (ROUND.includes(form)) {
      const core = Math.max(pitch * 0.5, R * o.core), outer = R - rim;
      // Chamber rings between two radii: the rib count doubles as soon as half-width chambers fit.
      const web = (from, keep) => {
        const span = outer - from, K = Math.max(1, Math.round(span / (pitch * 1.35)));
        let n = M;
        for (let i = 0; i < K; i++) {
          const ra = from + (span * i) / K + (i ? wall / 2 : 0), rb = from + (span * (i + 1)) / K - (i < K - 1 ? wall / 2 : 0);
          while ((TAU * ra) / (2 * n) >= pitch) n *= 2;
          for (let j = 0; j < n; j++) {
            const t = ((j + 0.5) / n) * TAU;
            if (!keep || keep(t)) cell(t, Math.PI / n, ra, rb);
          }
        }
      };
      // Hub: a ring of petal slots when the core has room, else one centre pore.
      const hub = () => {
        const ra = core * 0.36, rb = core - wall;
        if (rb - ra >= 1.6 && (TAU * ra) / M >= wall + 1.4) for (let j = 0; j < M; j++) cell(((j + 0.5) / M) * TAU, Math.PI / M, ra, rb);
        else if (core - wall >= MIN_PORE * 1.6) { const r = Math.min(core - wall, r0 * 1.2); out.push({ ax: 0, ay: 0, bx: 0, by: 0, r }); }
      };
      // Straight rows parallel to each sector's middle ray, on a hex lattice, clear of the sector borders.
      const fasc = (keep) => {
        const ha = Math.PI / M, row = pitch * 0.866;
        for (let s = 0; s < M; s++) {
          if (keep && !keep(s)) continue;
          const t = ((s + 0.5) / M) * TAU, c = Math.cos(t), sn = Math.sin(t);
          const nr = Math.ceil((outer * Math.sin(Math.min(ha, Math.PI / 2))) / row);
          for (let i = -nr; i <= nr; i++)
            for (let j = 0; j * pitch < R; j++) {
              const u = i * row, v = core + r0 + (j + (i & 1 ? 0.5 : 0)) * pitch;
              const edge = Math.hypot(u, v) * Math.sin(ha - Math.abs(Math.atan2(u, v))) - wall / 2;
              if (Math.hypot(u, v) - core < r0) continue;
              const r = Math.min(r0, edge);
              if (r >= r0 * 0.6) pore(u * c + v * sn, -u * sn + v * c, r);
            }
        }
      };
      hub();
      if (form === 'wheel') web(core);
      else if (form === 'rings') {
        const K = Math.max(1, Math.round((outer - core) / (pitch * 0.9))), dr = (outer - core) / K;
        for (let i = 0; i < K; i++) {
          const r = core + dr * (i + 0.5), n = M * Math.max(1, Math.floor((TAU * r) / (M * pitch)));
          const pr = Math.min((TAU * r) / n - wall, dr - wall) / 2;
          if (pr < MIN_PORE) continue;
          for (let j = 0; j < n; j++) { const t = ((j + (i % 2) * 0.5) / n) * TAU; pore(r * Math.sin(t), r * Math.cos(t), pr); }
        }
      } else if (form === 'fascicle') fasc();
      else { // sectors
        const odd = (t) => Math.floor((t / TAU) * M + 1e-9) % 2 === 1;
        fasc((s) => s % 2 === 0);
        web(core, odd);
      }
      return { pores: out, pitch };
    }

    if (shape.m) {
      // Ocelli: the largest pore each corner can hold, up to 1.7 × the normal one. They also claim a ring of plate.
      const oc = [];
      let best = 0, yo = 0;
      for (let y = a * 0.55; y < a; y += a / 100) { const q = Math.min(r0 * 1.7, -sdf(0, y) - rim); if (q >= r0 * 0.8 && q >= best - 1e-9) { best = q; yo = y; } }
      if (best > MIN_PORE) for (let i = 0; i < shape.m; i++) { const t = (i / shape.m) * TAU; oc.push({ x: yo * Math.sin(t), y: yo * Math.cos(t), r: best }); }
      for (const c of oc) out.push({ ax: c.x, ay: c.y, bx: c.x, by: c.y, r: c.r });
      const n = Math.ceil(a / pitch) + 2, put = (x, y) => {
        let r = r0;
        for (const c of oc) r = Math.min(r, Math.hypot(x - c.x, y - c.y) - c.r - wall * 1.4);
        if (r >= r0 * 0.6) pore(x, y, r);
      };
      for (let j = -2 * n; j <= 2 * n; j++)
        for (let i = -2 * n; i <= 2 * n; i++) {
          if (shape.m === 3) put((i + (j & 1 ? 0.5 : 0)) * pitch, j * pitch * 0.866);
          else put(((i - j) * pitch) / Math.SQRT2, ((i + j) * pitch) / Math.SQRT2);
        }
      return { pores: out, pitch };
    }

    // Long valves: raphe slits, then striae marched outwards from the axial area to the rim.
    const w = shape.hw, sp = Math.min(pitch, Math.max(wall + 1.4, w * 0.6)), rr = Math.max(MIN_PORE, Math.min(0.9, w * 0.07));
    const node = Math.max(wall, a * 0.05), tilt = (o.tilt * Math.PI) / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
    const rs = (sp * ct - wall) / 2;
    if (w - rim - rr - wall - 2 * rs < rs * 1.5) {
      // Too narrow for a slit with rows beside it: an araphid valve, with single slots straight across.
      const sq = Math.min(pitch, wall + Math.max(2 * MIN_PORE, w * 0.4)), r = (sq - wall) / 2, n = Math.floor(a / sq);
      for (let i = -n; i <= n; i++) {
        let L = -1;
        for (let q = 0; q < w; q += 0.1) { if (sdf(q, i * sq) > -(rim + r)) break; L = q; }
        if (L >= 0) out.push({ ax: -L, ay: i * sq, bx: L, by: i * sq, r });
      }
      return { pores: out, pitch };
    }
    let end = a;
    while (end > node && sdf(0, end) > -(rim + rr)) end -= a / 200;
    if (end - node > 4 * rr) for (const s of [-1, 1]) out.push({ ax: 0, ay: s * (node + rr), bx: 0, by: s * end, r: rr });
    if (rs < MIN_PORE) return { pores: out, pitch };
    for (let i = 0; ; i++) {
      const y0 = sp * (i + 0.5), r = rs;
      if (y0 > a) break;
      const x0 = rr + wall + r;
      let L = -1;
      for (let q = 0; q < w * 1.5; q += 0.1) { if (sdf(x0 + q * ct, y0 + q * st) > -(rim + r)) break; L = q; }
      if (L < 0) continue;
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          const at = (q) => [sx * (x0 + q * ct), sy * (y0 + q * st)];
          if (o.striae === 'slots') { const [ax, ay] = at(0), [bx, by] = at(L); out.push({ ax, ay, bx, by, r }); }
          else {
            const n = Math.floor(L / (2 * r + wall)), gap = n ? L / n : 0;
            for (let k = 0; k <= n; k++) { const [x, y] = at(k * gap); out.push({ ax: x, ay: y, bx: x, by: y, r }); }
          }
        }
    }
    return { pores: out, pitch };
  }

  // ---- Layouts: lists of { form, a, x, y, rot } (rot turns local +y clockwise on screen from "up") ----
  const pick = (rand, list) => list[Math.floor(rand() * list.length) % list.length];

  function rosette(p, o, B, m) {
    const rand = rng(p.seed * 2654435761 + 5), cx = B.w / 2, cy = B.h / 2, n = o.M, gap = Math.max(0.8, p.gap);
    const Rm = Math.min(cx, cy) - m, K = clamp(Math.round(p.rings), 1, 4);
    const list = [{ form: p.form, a: Rm * [0, 0.44, 0.31, 0.24, 0.2][K], x: cx, y: cy, rot: 0 }];
    let rho = list[0].a + gap, last = '';
    const wt = Array.from({ length: K }, () => 0.75 + rand() * 0.6), sum = wt.reduce((s, v) => s + v, 0);
    const room = Rm - rho - (K - 1) * gap;
    for (let i = 0; i < K; i++) {
      let a = (room * wt[i]) / sum / 2;
      // Alternate long and compact forms so neighbouring rings contrast.
      const compact = ROUND.concat('triangle', 'square');
      const form = pick(rand, (i % 2 === 0 ? LONG : compact).filter((f) => f !== last));
      last = form;
      // Most copies (a multiple of the symmetry) whose outline stays half a gap inside its own wedge.
      const clear = (aa, c) => {
        const s = outline(form, aa, o).sdf, t = Math.PI / c, mid = rho + a;
        for (let q = 0; q <= 60; q++) { const r = rho + (2 * a * q) / 60; if (s(r * Math.sin(t), r * Math.cos(t) - mid) < gap / 2) return false; }
        return true;
      };
      let c = n * 5, aa = a;
      while (c > n && !clear(aa, c)) c -= n;
      while (aa > 2 && !clear(aa, c)) aa *= 0.95;
      for (let j = 0; j < c; j++) {
        const t = ((j + (i % 2) * 0.5) / c) * TAU;
        list.push({ form, a: aa, x: cx + (rho + a) * Math.sin(t), y: cy - (rho + a) * Math.cos(t), rot: t });
      }
      rho += 2 * a + gap;
    }
    if (!p.fill) return list;

    // Leftover spaces: the roomiest point of one mirror wedge takes a disc, copied round by the symmetry. Then the
    // same in one quadrant for whatever the round design leaves of the board's corners.
    const made = list.map((v) => ({ v, s: outline(v.form, v.a, o), c: Math.cos(v.rot), n: Math.sin(v.rot) }));
    const free = (x, y) => {
      let d = Infinity;
      for (const q of made) {
        const dx = x - q.v.x, dy = y - q.v.y;
        if (Math.hypot(dx, dy) - q.s.R > d) continue;
        d = Math.min(d, q.s.sdf(dx * q.c + dy * q.n, dx * q.n - dy * q.c));
      }
      return d - gap;
    };
    const add = (form, a, x, y, rot) => { const v = { form, a, x, y, rot }; list.push(v); made.push({ v, s: outline(form, a, o), c: Math.cos(rot), n: Math.sin(rot) }); };
    const aMin = Math.max(3, o.rim + 1.2, Rm * 0.045);
    const half = Math.PI / n;
    for (let k = 0; k < 8; k++) {
      let best = null;
      for (let i = 0; i <= 16; i++)
        for (let r = list[0].a; r < Rm - aMin; r += 0.8) {
          const t = (half * i) / 16, off = r * Math.sin(Math.min(t, half - t)); // clearance to its own mirror image
          const on = i === 0 || i === 16;
          const a = Math.min(free(cx + r * Math.sin(t), cy - r * Math.cos(t)), Rm - r, r * Math.sin(half) - gap / 2, on ? 1e9 : off - gap / 2);
          if (a >= aMin && (!best || a > best.a + 1e-6)) best = { a, t, r, on };
        }
      if (!best) break;
      const a = Math.min(best.a, Rm * 0.2);
      for (let j = 0; j < n; j++)
        for (const s of best.on ? [1] : [1, -1]) { const t = j * 2 * half + s * best.t; add('rings', a, cx + best.r * Math.sin(t), cy - best.r * Math.cos(t), t); }
    }
    const form = pick(rand, ROUND);
    for (let k = 0; k < 14; k++) {
      let best = null;
      const st = Math.max(1, Math.max(cx, cy) / 90);
      for (let y = 0; y < cy - m - aMin; y += st)
        for (let x = 0; x < cx - m - aMin; x += st) {
          if (Math.hypot(x, y) < Rm) continue;
          const a = Math.min(free(cx + x, cy + y), free(cx + x, cy - y), free(cx - x, cy + y), free(cx - x, cy - y), cx - m - x, cy - m - y, x ? x - gap / 2 : 1e9, y ? y - gap / 2 : 1e9);
          if (a >= aMin && (!best || a > best.a + 1e-6)) best = { a, x, y };
        }
      if (!best) break;
      for (const sx of best.x ? [1, -1] : [1]) for (const sy of best.y ? [1, -1] : [1]) add(k % 2 ? 'rings' : form, best.a, cx + sx * best.x, cy + sy * best.y, Math.atan2(sx * best.x, -sy * best.y));
    }
    return list;
  }

  function typeSlide(p, o, B, m) {
    const rand = rng(p.seed * 2654435761 + 11), gap = Math.max(0.8, p.gap), W = B.w - 2 * m, H = B.h - 2 * m;
    const K = clamp(Math.round(p.rows), 1, 10), h = (H - (K - 1) * gap) / K, all = ROUND.concat('triangle', 'square', LONG, LONG);
    const list = [];
    for (let i = 0; i < K; i++) {
      const row = [];
      let used = -gap, last = '';
      for (let tries = 0; tries < 60; tries++) {
        const form = pick(rand, all.filter((f) => f !== last));
        const a = Math.min(h, W) / 2, wd = 2 * outline(form, a, o).hw;
        if (used + gap + wd > W) continue;
        used += gap + wd; last = form;
        row.push({ form, a, wd });
      }
      // Justify: leftover width is shared between the gaps.
      const extra = (W - used) / Math.max(1, row.length - 1);
      let x = row.length > 1 ? m : B.w / 2 - row[0].wd / 2;
      for (const v of row) {
        // A triangle's box is off its centre: drop it so it sits level in the row.
        list.push({ form: v.form, a: v.a, x: x + v.wd / 2, y: m + h / 2 + i * (h + gap) + (v.form === 'triangle' ? v.a * 0.18 : 0), rot: 0 });
        x += v.wd + gap + extra;
      }
    }
    return list;
  }

  SP.generators.diatom = {
    id: 'diatom',
    name: 'Diatoms',
    board: true,
    schema: [
      { group: 'Arrangement' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'rosette', options: [['valve', 'One valve'], ['rosette', 'Victorian rosette'], ['slide', 'Type slide (rows)']] },
      { key: 'form', label: 'Form (valve / centre)', type: 'select', def: 'wheel', options: [['wheel', 'Wheel (spider-web ribs)'], ['rings', 'Pore rings'], ['fascicle', 'Fascicled rows'], ['sectors', 'Alternating sectors'], ['triangle', 'Triangle'], ['square', 'Square'], ['lens', 'Lens'], ['linear', 'Linear'], ['waisted', 'Waisted']], show: (o) => o.layout !== 'slide' },
      { key: 'sym', label: 'Symmetry', min: 4, max: 16, step: 1, def: 8, int: true, rand: [5, 12] },
      { key: 'rings', label: 'Rings of valves', min: 1, max: 4, step: 1, def: 2, int: true, rand: [1, 3], show: (o) => o.layout === 'rosette' },
      { key: 'fill', label: 'Fill gaps with discs', type: 'bool', def: true, show: (o) => o.layout === 'rosette' },
      { key: 'rows', label: 'Rows', min: 1, max: 10, step: 1, def: 4, int: true, rand: [2, 5], show: (o) => o.layout === 'slide' },
      { key: 'gap', label: 'Gap between valves (mm)', min: 0.8, max: 12, step: 0.1, def: 2, rand: [1.2, 4], show: (o) => o.layout !== 'valve' },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 4, int: true, rand: [1, 9999], show: (o) => o.layout !== 'valve' },
      { group: 'Pores' },
      { key: 'pitch', label: 'Pore pitch (mm)', min: 2.5, max: 20, step: 0.1, def: 5, rand: [4, 8] },
      { key: 'wall', label: 'Wall (mm)', min: 0.7, max: 5, step: 0.05, def: 1.3, rand: [1, 2] },
      { key: 'core', label: 'Hub size', min: 0.05, max: 0.6, step: 0.01, def: 0.24, rand: [0.12, 0.35] },
      { key: 'striae', label: 'Cross rows', type: 'select', def: 'slots', options: [['slots', 'Slots'], ['pores', 'Pores']] },
      { key: 'tilt', label: 'Cross row slant °', min: 0, max: 40, step: 1, def: 14, rand: [0, 28] },
      { group: 'Outline' },
      { key: 'rim', label: 'Rim (mm)', min: 0.8, max: 10, step: 0.1, def: 1.8, rand: [1.2, 3] },
      { key: 'bulge', label: 'Side bulge', min: -0.5, max: 0.6, step: 0.01, def: 0.2, rand: [-0.35, 0.45] },
      { key: 'aspect', label: 'Long valve width', min: 0.15, max: 0.6, step: 0.01, def: 0.32, rand: [0.24, 0.45] },
      { key: 'fringe', label: 'Rim knobs (mm)', min: 0, max: 6, step: 0.1, def: 2, rand: [0, 4] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'fieldGain', label: 'Points → open pores', min: -2, max: 2, step: 0.01, def: 0.8 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const m = clamp(p.margin, 0, Math.min(B.w, B.h) / 2 - 5);
      const o = { M: clamp(Math.round(p.sym), 3, 24), pitch: Math.max(2, p.pitch), wall: Math.max(0.7, p.wall), rim: Math.max(0.8, p.rim), core: clamp(p.core, 0.05, 0.7),
        bulge: clamp(p.bulge, -0.5, 0.6), aspect: clamp(p.aspect, 0.12, 0.7), fringe: Math.max(0, p.fringe), striae: p.striae, tilt: clamp(p.tilt, 0, 45) };
      // Alternating sectors only close up with an even count.
      const opt = (form) => (form === 'sectors' && o.M % 2 ? Object.assign({}, o, { M: o.M + 1 }) : o);

      let list;
      if (p.layout === 'rosette') list = rosette(p, o, B, m);
      else if (p.layout === 'slide') list = typeSlide(p, o, B, m);
      else {
        // Long valves lie along the longer side of the board, and narrow to fit the shorter one.
        const wide = B.w > B.h, long = LONG.includes(p.form);
        const a = long ? Math.min(Math.max(B.w, B.h) / 2 - m, (Math.min(B.w, B.h) / 2 - m) / o.aspect) : Math.min(B.w, B.h) / 2 - m;
        list = [{ form: p.form, a, x: B.w / 2, y: B.h / 2 + (p.form === 'triangle' ? a * 0.12 : 0), rot: long && wide ? Math.PI / 2 : 0 }];
      }

      // ---- Valves and their pores in world space ----
      const memo = new Map(), valves = [], holes = [];
      for (const v of list) {
        const key = v.form + v.a.toFixed(4);
        if (!memo.has(key)) { const oo = opt(v.form), s = outline(v.form, v.a, oo); memo.set(key, { s, q: pores(v.form, s, v.a, oo) }); }
        const { s, q } = memo.get(key), c = Math.cos(v.rot), n = Math.sin(v.rot);
        valves.push({ x: v.x, y: v.y, R: s.R, sdf: s.sdf, c, n });
        // Local (x right, y up the axis) -> screen (y down).
        const W = (x, y) => [v.x + x * c + y * n, v.y + x * n - y * c];
        const live = points.length && p.fieldGain;
        for (const h of q.pores) {
          const [mx, my] = h.cell ? W(h.rm * Math.sin(h.t), h.rm * Math.cos(h.t)) : W((h.ax + h.bx) / 2, (h.ay + h.by) / 2);
          const g = live ? p.fieldGain * fieldAt(mx, my) : 0;
          const grow = Math.max(0, (Math.min(o.wall, o.rim) - MIN_WALL) / 2); // pores may widen this far per side
          if (h.cell) {
            const wd = h.rm * Math.sin(Math.min(h.ha, Math.PI / 2)) - o.wall / 2, small = Math.min(h.h, wd);
            const d = Math.min(grow, g * small);
            if (small + d < MIN_PORE) continue;
            const hh = h.h + d, k = Math.min(hh, wd + d) * 0.7, R = h.rm + hh;
            holes.push({ cell: 1, x: v.x, y: v.y, t: h.t + v.rot, ha: h.ha, rm: h.rm, h: hh, w2: o.wall / 2 - d, k,
              box: (() => { let b = [1e9, 1e9, -1e9, -1e9]; for (let i = -4; i <= 4; i++) for (const r of [h.rm - hh, R]) { const t = h.t + v.rot + (h.ha * i) / 4, X = v.x + r * Math.sin(t), Y = v.y - r * Math.cos(t); b = [Math.min(b[0], X), Math.min(b[1], Y), Math.max(b[2], X), Math.max(b[3], Y)]; } const e = R * (1 - Math.cos(h.ha / 4)); return [b[0] - e, b[1] - e, b[2] + e, b[3] + e]; })() });
          } else {
            const r = h.r + Math.min(grow, g * h.r);
            if (r < MIN_PORE) continue;
            const [ax, ay] = W(h.ax, h.ay), [bx, by] = W(h.bx, h.by);
            holes.push({ ax, ay, dx: bx - ax, dy: by - ay, l2: (bx - ax) ** 2 + (by - ay) ** 2, r, box: [Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r] });
          }
        }
      }

      // ---- Pore lookup: each bin lists the pores whose box comes within REACH of it ----
      const REACH = 2, S = 4, nx = Math.ceil(B.w / S) + 1, ny = Math.ceil(B.h / S) + 1;
      const bins = new Array(nx * ny);
      for (const h of holes) {
        const i0 = clamp(Math.floor((h.box[0] - REACH) / S), 0, nx - 1), i1 = clamp(Math.floor((h.box[2] + REACH) / S), 0, nx - 1);
        const j0 = clamp(Math.floor((h.box[1] - REACH) / S), 0, ny - 1), j1 = clamp(Math.floor((h.box[3] + REACH) / S), 0, ny - 1);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (bins[j * nx + i] || (bins[j * nx + i] = [])).push(h);
      }
      const poreDist = (x, y) => {
        const L = bins[clamp(Math.floor(y / S), 0, ny - 1) * nx + clamp(Math.floor(x / S), 0, nx - 1)];
        let d = REACH;
        if (L) for (const h of L) {
          let q;
          if (h.cell) {
            const dx = x - h.x, dy = h.y - y, r = Math.hypot(dx, dy);
            const t = h.ha - Math.abs(fold(Math.atan2(dx, dy) - h.t, TAU));
            q = smax(Math.abs(r - h.rm) - h.h, h.w2 - r * Math.sin(clamp(t, -Math.PI / 2, Math.PI / 2)), h.k);
          } else {
            const px = x - h.ax, py = y - h.ay, t = h.l2 > 0 ? clamp((px * h.dx + py * h.dy) / h.l2, 0, 1) : 0;
            q = Math.hypot(px - t * h.dx, py - t * h.dy) - h.r;
          }
          if (q < d) d = q;
        }
        return d;
      };
      const evalFn = (x, y) => {
        let f = 1e9;
        for (const v of valves) {
          const dx = x - v.x, dy = y - v.y;
          if (Math.hypot(dx, dy) - v.R > f) continue;
          f = Math.min(f, v.sdf(dx * v.c + dy * v.n, dx * v.n - dy * v.c));
        }
        return f < 0 ? Math.max(f, -poreDist(x, y)) : f;
      };
      return { evalFn, domain: { x0: m - 3, y0: m - 3, x1: B.w - m + 3, y1: B.h - m + 3 }, count: valves.length, pores: holes.length };
    },
  };
})();
