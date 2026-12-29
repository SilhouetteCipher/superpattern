// Paisley: the boteh (buta) of Kashmir shawls and Paisley mills, built from one rule rather than traced. A boteh is
// a tapered stroke along a curling spine. The spine starts at the round head and its heading turns by curl·π·t²,
// so it runs nearly straight out of the head and then rolls into the hooked tip, like a clothoid. The half-width
// falls from the head radius to nothing as (1 − t)^taper, and is capped at 0.85 × the spine's radius of curvature so
// the inner side of the curl never folds over. Every outline is the same spine pushed sideways by w(t) − d, with a
// round cap at the head (and at the tip while it still has width). That makes the classic echo lines of a printed
// paisley exact parallels of the body: d > 0 nests inward (the "outline" style, drawn as bands with an eye in the
// head) and d < 0 haloes outward round a solid body (the "solid" style, whose eye is a carved dot). Where an echo
// strays too close to the line inside it, which happens in the tight inner side of the curl, it is cut into open
// runs, so every gap stays at least the clearance. Beads can ring the outermost line, spaced along its length.
// Motifs sit on a grid, a half-drop or in nested pairs (two botehs, 6 and 9 fashion, turned 180° and slid together until the
// clearance is met). They can face one way, mirror or turn in alternate cells, or pick a seeded flip per cell. Size
// is fitted to the cell, so the band and gap stay in true mm at any board size, and the margin clips the edge.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3; // narrowest half-width (mm): 0.6 mm bands
  const NS = 56; // spine samples
  const TAPER = 1.15; // width falloff exponent along the spine
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hash(a, b, seed) {
    let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(seed | 0, 2654435761);
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  // Distance from (x, y) to a set of polylines (closed ones repeat their first point at the end).
  function runsDist(x, y, runs) {
    let d = Infinity;
    for (const pts of runs)
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = pts[k], b = pts[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        const t = L2 > 1e-12 ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L2, 0, 1) : 0;
        d = Math.min(d, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t));
      }
    return d;
  }
  // Resample a closed polyline to roughly `step` mm spacing (keeps the field and the clearance test even).
  function resample(poly, step) {
    const out = [];
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.ceil(L / step));
      for (let i = 0; i < n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
    }
    return out;
  }

  // ---- One boteh in mm, head centre at the origin, unrotated: spine, width, outline(d) ----
  function makeBoteh(R, len, curl) {
    const Ls = len * R, sp = [], th = [], w = [];
    const th0 = -Math.PI / 2; // leaves the head going up the page (y down)
    for (let i = 0; i <= NS; i++) {
      const t = i / NS;
      th.push(th0 + curl * Math.PI * t * t);
    }
    let x = 0, y = 0;
    for (let i = 0; i <= NS; i++) {
      if (i > 0) { const a = (th[i] + th[i - 1]) / 2, dl = Ls / NS; x += Math.cos(a) * dl; y += Math.sin(a) * dl; }
      sp.push([x, y]);
      const t = i / NS, kap = (2 * Math.abs(curl) * Math.PI * t) / Ls;
      let wi = R * Math.pow(1 - t, TAPER);
      if (kap > 1e-9) wi = Math.min(wi, 0.85 / kap);
      w.push(wi);
    }
    // Closed outline of the body grown by −d (d > 0 shrinks): left side out, tip cap, right side back, head cap.
    const outline = (d) => {
      const wd = w.map((v) => v - d);
      if (wd[0] <= MIN_R) return null;
      let end = NS;
      while (end > 0 && wd[end] <= 1e-6) end--;
      const L = [], Rt = [];
      for (let i = 0; i <= end; i++) {
        const c = Math.cos(th[i]), s = Math.sin(th[i]);
        L.push([sp[i][0] - s * wd[i], sp[i][1] + c * wd[i]]);
        Rt.push([sp[i][0] + s * wd[i], sp[i][1] - c * wd[i]]);
      }
      const poly = L.slice();
      if (end < NS) {
        // The width runs out between end and end + 1: meet at the interpolated spine point.
        const f = wd[end] / (wd[end] - wd[end + 1]);
        poly.push([sp[end][0] + (sp[end + 1][0] - sp[end][0]) * f, sp[end][1] + (sp[end + 1][1] - sp[end][1]) * f]);
      } else {
        const r = wd[NS];
        for (let k = 1; k < 8; k++) { const a = th[NS] + Math.PI / 2 - (k / 8) * Math.PI; poly.push([sp[NS][0] + Math.cos(a) * r, sp[NS][1] + Math.sin(a) * r]); }
      }
      for (let i = end; i >= 0; i--) poly.push(Rt[i]);
      for (let k = 1; k < 16; k++) { const a = th[0] - Math.PI / 2 - (k / 16) * Math.PI; poly.push([Math.cos(a) * wd[0], Math.sin(a) * wd[0]]); }
      return poly;
    };
    return { sp, w, outline, R };
  }

  // ---- A boteh's drawn parts in local mm (unrotated), plus its outermost line for fitting and bead placement ----
  function buildMotif(R, p) {
    const B = makeBoteh(R, p.length, p.curl);
    const band = Math.max(MIN_R, p.band / 2), gap = Math.max(0.6, p.gap), pitch = (2 * band + gap) * 1.1;
    const step = Math.max(0.5, band);
    const strokes = [], blobs = [], dots = [];
    // Keep the runs of `pts` (closed) that stay `need` clear of `inner`; return them as open or closed polylines.
    const clearRuns = (pts, inner, need) => {
      const ok = pts.map((q) => runsDist(q[0], q[1], inner) >= need * 0.98);
      if (ok.every(Boolean)) return [[...pts, pts[0]]];
      const runs = [];
      const s0 = ok.indexOf(false);
      let cur = [];
      for (let k = 1; k <= pts.length; k++) {
        const i = (s0 + k) % pts.length;
        if (ok[i]) cur.push(pts[i]);
        else { if (cur.length >= 4) runs.push(cur); cur = []; }
      }
      if (cur.length >= 4) runs.push(cur);
      return runs;
    };
    const emit = (runs) => { for (const r of runs) strokes.push({ pts: r, r: r.map(() => band) }); };
    let outer; // outermost drawn line (as runs) and its half-width
    let outerR;
    if (p.style === 'solid') {
      // Tapered body, eye carved out of the head, haloes outward.
      const pts = [], rs = [];
      for (let i = 0; i <= NS; i++) { if (B.w[i] < MIN_R && i > 0) { pts.push(B.sp[i]); rs.push(MIN_R); break; } pts.push(B.sp[i]); rs.push(B.w[i]); }
      strokes.push({ pts, r: rs });
      if (p.eye) {
        const er = R * 0.3;
        if (er >= MIN_R * 2 && R - er - gap >= MIN_R * 2) dots.push({ x: 0, y: -R * 0.12, r: er, gap });
      }
      let inner = [[...resample(B.outline(0), step), resample(B.outline(0), step)[0]]];
      outer = inner; outerR = 0;
      for (let k = 0; k < Math.round(p.echoes); k++) {
        const d = -(gap + band + k * pitch) * 1.04;
        const ring = resample(B.outline(d), step);
        const runs = clearRuns(ring, inner, (k === 0 ? 0 : band) + gap + band);
        if (!runs.length) break;
        emit(runs); inner = runs; outer = runs; outerR = band;
      }
    } else {
      // Nested outlines inward from the body edge, then an eye blob in what is left of the head.
      let inner = null, d = band, lastD = 0;
      outer = null; outerR = band;
      for (let k = 0; k <= Math.round(p.echoes); k++) {
        const poly = B.outline(d);
        if (!poly || R - d < band + gap * 0.5) break;
        const ring = resample(poly, step);
        const runs = inner ? clearRuns(ring, inner, 2 * band + gap) : [[...ring, ring[0]]];
        if (!runs.length) break;
        emit(runs);
        if (!outer) outer = runs;
        inner = runs; lastD = d; d += pitch;
      }
      if (!outer) { // too small for a band: fall back to a solid body
        const pts = B.sp.slice(), rs = B.w.map((v) => Math.max(MIN_R, v));
        strokes.push({ pts, r: rs });
        outer = [[...resample(B.outline(0), step), resample(B.outline(0), step)[0]]]; outerR = 0;
      } else if (p.eye) {
        const room = R - lastD - band - gap; // clear radius left inside the innermost ring at the head
        const er = Math.min(room, R * 0.32);
        if (er >= MIN_R * 2) blobs.push({ x: 0, y: -R * 0.08, r: er });
      }
    }
    // Beads ringing the outermost line, one clearance out.
    if (p.beads) {
      const br = Math.max(MIN_R * 2, band * 1.3);
      const poly = B.outline(-(outerExtra(p, band, gap, pitch) + gap + br));
      if (poly) {
        const ring = resample(poly, 0.25);
        let acc = Infinity;
        const sp = 2 * br + gap;
        for (let k = 0; k < ring.length; k++) {
          const a = ring[k], b = ring[(k + 1) % ring.length];
          acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (acc < sp) continue;
          if (runsDist(a[0], a[1], outer) - outerR - br < gap * 0.98) continue;
          let clash = false;
          for (const q of blobs) if (q.bead && Math.hypot(q.x - a[0], q.y - a[1]) < 2 * br + gap * 0.98) { clash = true; break; }
          if (clash) continue;
          blobs.push({ x: a[0], y: a[1], r: br, bead: true });
          acc = 0;
        }
      }
    }
    return { strokes, blobs, dots };
  }
  // Solid style: how far the outermost halo's centreline sits outside the body (0 with no haloes).
  function outerExtra(p, band, gap, pitch) {
    const n = Math.round(p.echoes);
    if (p.style !== 'solid' || n < 1) return 0;
    return (gap + band + (n - 1) * pitch) * 1.04 + band;
  }

  // ---- Transforms: tilt upright, then flip (mirror x / turn 180°) and place ----
  function bbox(m) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y, r) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
    for (const s of m.strokes) s.pts.forEach((q, i) => add(q[0], q[1], s.r[i]));
    for (const b of m.blobs) add(b.x, b.y, b.r);
    for (const d of m.dots) add(d.x, d.y, d.r + d.gap);
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  function xform(m, f) {
    return {
      strokes: m.strokes.map((s) => ({ pts: s.pts.map((q) => f(q[0], q[1])), r: s.r.slice() })),
      blobs: m.blobs.map((b) => { const q = f(b.x, b.y); return { x: q[0], y: q[1], r: b.r }; }),
      dots: m.dots.map((d) => { const q = f(d.x, d.y); return { x: q[0], y: q[1], r: d.r, gap: d.gap }; }),
    };
  }
  function merge(a, b) { return { strokes: a.strokes.concat(b.strokes), blobs: a.blobs.concat(b.blobs), dots: a.dots.concat(b.dots) }; }
  // All sample points of a motif, for pair clearance.
  function samples(m) {
    const out = [];
    for (const s of m.strokes) s.pts.forEach((q, i) => out.push([q[0], q[1], s.r[i]]));
    for (const b of m.blobs) out.push([b.x, b.y, b.r]);
    for (const d of m.dots) out.push([d.x, d.y, d.r]);
    return out;
  }

  // Motif (single or yin-yang pair) at head radius R, centred on its bbox, tilted upright.
  function unitAt(R, p) {
    let m = buildMotif(R, p);
    // Tilt so the head → body-centroid axis points straight up.
    let sx = 0, sy = 0, n = 0;
    for (const q of m.strokes[0].pts) { sx += q[0]; sy += q[1]; n++; }
    const ang = -Math.PI / 2 - Math.atan2(sy / n, sx / n) + (p.lean * Math.PI) / 180;
    const c = Math.cos(ang), s = Math.sin(ang);
    m = xform(m, (x, y) => [x * c - y * s, x * s + y * c]);
    if (p.arrange === 'pairs') {
      // Nested pair: a copy turned 180° about the origin, both slid apart along u until they clear by the gap. Try
      // directions on a coarse sample, keep the one with the smallest bounding circle (the most nested pair), then
      // settle the distance on a finer sample and turn the pair so u lies across the cell.
      const all = samples(m), gap = Math.max(0.6, p.gap);
      const sub = (n) => all.filter((_, i) => i % Math.max(1, Math.ceil(all.length / n)) === 0);
      const sepFor = (A, ux, uy, hi) => {
        const clear = (sd) => {
          let mn = Infinity;
          for (const a of A) for (const b of A) mn = Math.min(mn, Math.hypot(a[0] + b[0] + 2 * sd * ux, a[1] + b[1] + 2 * sd * uy) - a[2] - b[2]);
          return mn;
        };
        if (clear(0) >= gap) return 0;
        let lo = 0;
        for (let it = 0; it < 16; it++) { const mid = (lo + hi) / 2; if (clear(mid) >= gap) hi = mid; else lo = mid; }
        return hi;
      };
      const bb0 = bbox(m), far = Math.hypot(bb0.w, bb0.h) + gap;
      const A0 = sub(150);
      let best = null;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * 2 * Math.PI, ux = Math.cos(a), uy = Math.sin(a);
        const sd = sepFor(A0, ux, uy, far);
        let rad = 0;
        for (const q of all) rad = Math.max(rad, Math.hypot(q[0] + sd * ux, q[1] + sd * uy) + q[2]);
        if (!best || rad < best.rad) best = { rad, ux, uy };
      }
      const sd = sepFor(sub(600), best.ux, best.uy, far) + 0.05;
      const ca = best.ux, sa = -best.uy; // rotate u onto +x
      const a = xform(m, (x, y) => { const X = x + sd * best.ux, Y = y + sd * best.uy; return [X * ca - Y * sa, X * sa + Y * ca]; });
      m = merge(a, xform(a, (x, y) => [-x, -y]));
    }
    const bb = bbox(m);
    return { m: xform(m, (x, y) => [x - bb.cx, y - bb.cy]), w: bb.w, h: bb.h };
  }

  SP.generators.paisley = {
    id: 'paisley',
    name: 'Paisley',
    board: true,
    schema: [
      { group: 'Layout' },
      { key: 'cols', label: 'Motifs across', min: 1, max: 12, step: 1, def: 4, int: true, rand: [2, 6] },
      { key: 'aspect', label: 'Cell height (× width)', min: 0.5, max: 2.5, step: 0.01, def: 1.15, rand: [0.8, 1.5] },
      { key: 'arrange', label: 'Arrange', type: 'select', def: 'drop', options: [['grid', 'Grid'], ['drop', 'Half-drop'], ['pairs', 'Nested pairs']] },
      { key: 'orient', label: 'Facing', type: 'select', def: 'mirror', options: [['same', 'All the same'], ['mirror', 'Mirror alternate'], ['turn', 'Turn alternate'], ['random', 'Seeded flips']] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 11, int: true, rand: [1, 9999] },
      { group: 'Boteh' },
      { key: 'length', label: 'Length (× head)', min: 1.5, max: 6, step: 0.05, def: 3.2, rand: [2.4, 4.4] },
      { key: 'curl', label: 'Curl', min: 0, max: 1.8, step: 0.01, def: 1.05, rand: [0.6, 1.5] },
      { key: 'lean', label: 'Lean °', min: -60, max: 60, step: 1, def: 12, rand: [-25, 30] },
      { group: 'Lines' },
      { key: 'style', label: 'Style', type: 'select', def: 'outline', options: [['outline', 'Nested outlines'], ['solid', 'Solid with haloes']] },
      { key: 'echoes', label: 'Echo lines', min: 0, max: 6, step: 1, def: 2, int: true, rand: [0, 4] },
      { key: 'band', label: 'Band width (mm)', min: 0.6, max: 6, step: 0.05, def: 1.6, rand: [1, 2.4] },
      { key: 'gap', label: 'Gap (mm)', min: 0.6, max: 8, step: 0.05, def: 1.6, rand: [1, 2.6] },
      { key: 'eye', label: 'Eye in the head', type: 'bool', def: true },
      { key: 'beads', label: 'Bead border', type: 'bool', def: false },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
    ],

    generateBoard(p, ctx) {
      const { board: B } = ctx;
      const mg = clamp(p.margin, 0, Math.min(B.w, B.h) / 2 - 5);
      const W = B.w - 2 * mg, H = B.h - 2 * mg;
      const cols = Math.max(1, Math.round(p.cols));
      const cw = W / cols;
      const rows = Math.max(1, Math.round(H / (cw * Math.max(0.3, p.aspect))));
      const ch = H / rows;
      const gap = Math.max(0.6, p.gap);
      const tw = cw - gap, th = ch - gap;
      // Fit the head radius: the unit's size is close to affine in R (bands stay in mm), so solve from two trials,
      // then shrink until it fits.
      const u1 = unitAt(5, p), u2 = unitAt(10, p);
      const fitR = (a1, a2, t) => { const k = (a2 - a1) / 5; return k > 1e-6 ? 5 + (t - a1) / k : 10; };
      let R = Math.min(fitR(u1.w, u2.w, tw), fitR(u1.h, u2.h, th));
      R = clamp(R, 1, Math.max(cw, ch));
      let U = unitAt(R, p);
      for (let it = 0; it < 25 && (U.w > tw || U.h > th) && R > 1; it++) { R *= 0.96; U = unitAt(R, p); }
      const out = { strokes: [], blobs: [], dots: [], count: 0, k: 0.3 };
      const rand = rng(p.seed * 2654435761);
      const salt = Math.floor(rand() * 1e6);
      for (let i = 0; i < cols; i++) {
        const drop = p.arrange === 'drop' && i % 2 === 1 ? 0.5 : 0;
        for (let j = -1; j <= rows; j++) {
          const yc = mg + (j + 0.5 + drop) * ch, xc = mg + (i + 0.5) * cw;
          if (yc - ch / 2 >= B.h - mg - 1e-6 || yc + ch / 2 <= mg + 1e-6) continue;
          let fx = 1, fy = 1; // mirror x, then turn (both −1)
          if (p.orient === 'mirror') fx = (i + j) % 2 ? -1 : 1;
          else if (p.orient === 'turn') { if ((i + j) % 2) { fx = -1; fy = -1; } }
          else if (p.orient === 'random') { const h = hash(i, j, salt); if (h < 1 / 3) fx = -1; else if (h < 2 / 3) { fx = -1; fy = -1; } }
          const m = xform(U.m, (x, y) => [xc + x * fx, yc + y * fy]);
          out.strokes.push(...m.strokes); out.blobs.push(...m.blobs); out.dots.push(...m.dots);
          out.count++;
        }
      }
      // Carved eyes: the dots carve their clearance out of the body, then sit inside it.
      if (out.dots.length) {
        out.cuts = out.dots.map((d) => { const r = d.r + d.gap; return { pts: [[d.x, d.y], [d.x, d.y]], r: [r, r] }; });
        out.post = out.dots.map((d) => ({ pts: [[d.x, d.y], [d.x, d.y]], r: [d.r, d.r] }));
        out.dots = [];
      }
      out.clip = { x0: mg, y0: mg, x1: B.w - mg, y1: B.h - mg, k: 0.2 };
      out.count = Math.max(1, out.count);
      return out;
    },
  };
})();
