// Origami: the crease patterns of origami tessellations, the sheets that engineers and folders pleat from one flat
// piece by a lattice of mountain (M) and valley (V) folds. Each pattern is a rule for placing vertices and the
// creases between them. Miura-ori: straight vertical creases cross zigzag rows, so every facet is the same
// parallelogram (rows of zigzags alternate M / V, the verticals alternate along each column). Yoshimura: rows of
// isosceles triangles, horizontal valleys and diagonal mountains (the buckling pattern of a crushed cylinder).
// Waterbomb: 2 : 1 rectangles each holding a six-crease waterbomb base (both diagonals as mountains, the midline as
// a valley), alternate rows shifted half a base. Kresling: horizontals and two unequal diagonal families, the
// sheared triangles of the twist-folding cylinder. Hypar: the Bauhaus hyperbolic paraboloid (Albers' preliminary
// course, 1927), concentric rectangles alternating M / V cut by both diagonals, fitted to the board. The relief is
// read straight off the crease pattern: either the facets stand proud with each crease cut as a groove (mountains
// wider than valleys, so the fold hierarchy shows), or the creases themselves are the raised network. Skew moves
// every pattern away from (or, for Miura, into) its classic proportions; bend curves the whole lattice and wobble
// jitters its vertices (seeded, so shared vertices move together and creases stay continuous). Facets the frame
// cuts down to less than `trim` of their area are dropped (with their creases), so the edge has no slivers.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function smin(a, b, k) { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function smax(a, b, k) { if (k <= 0) return Math.max(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
  // Seeded hash of a lattice point to [-1, 1]² (so a vertex shared by several facets always moves the same way).
  function hash2(x, y, seed) {
    let h = Math.imul((Math.round(x * 100) | 0) ^ 0x27d4eb2d, 0x9e3779b1) ^ Math.imul((Math.round(y * 100) | 0) ^ 0x165667b1, 0x85ebca77) ^ Math.imul(seed | 0, 0xc2b2ae3d);
    const f = () => { h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
    return [f() * 2 - 1, f() * 2 - 1];
  }
  function sdSeg(x, y, ax, ay, bx, by) {
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    const t = l2 > 0 ? clamp(((x - ax) * ex + (y - ay) * ey) / l2, 0, 1) : 0;
    return Math.hypot(x - ax - ex * t, y - ay - ey * t);
  }
  // Exact signed distance to a simple polygon given as [[x, y], ...].
  function sdPoly(x, y, v) {
    const n = v.length;
    let d = (x - v[0][0]) ** 2 + (y - v[0][1]) ** 2, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i, i++) {
      const ax = v[i][0], ay = v[i][1], bx = v[j][0], by = v[j][1];
      const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1);
      const qx = wx - ex * t, qy = wy - ey * t;
      d = Math.min(d, qx * qx + qy * qy);
      const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
  }
  const areaOf = (v) => { let a = 0; for (let i = 0, j = v.length - 1; i < v.length; j = i, i++) a += v[j][0] * v[i][1] - v[i][0] * v[j][1]; return Math.abs(a) / 2; };
  // Sutherland–Hodgman clip of a polygon to an axis-aligned rectangle.
  function clipRect(v, x0, y0, x1, y1) {
    const planes = [[(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
      [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
      [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
      [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]]];
    let out = v;
    for (const [inside, cut] of planes) {
      const src = out; out = [];
      for (let i = 0; i < src.length; i++) {
        const a = src[(i + src.length - 1) % src.length], b = src[i];
        if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
      }
      if (!out.length) return out;
    }
    return out;
  }

  // Crease patterns in lattice-local mm, centred on the origin and covering a disc of radius R. Each facet is
  // { v: [[x, y], ...], e: [type of edge v[i] → v[i+1]] } with type 'M', 'V' or '' (no crease). `cw` / `ch` are
  // the cell width and height, `sk` the skew in [0, 1] (0.5 = the pattern's classic proportions).
  function pattern(kind, cw, ch, sk, R, Wf, Hf) {
    const faces = [];
    const rows = (cb) => { const nj = Math.ceil(R / ch) + 2; for (let j = -nj; j <= nj; j++) cb(j, j * ch); };
    // Columns i for which x = i·cw + off stays within the cover.
    const cols = (off, cb) => { const i0 = Math.floor((-R - off) / cw) - 2, i1 = Math.ceil((R - off) / cw) + 2; for (let i = i0; i <= i1; i++) cb(i, i * cw + off); };
    switch (kind) {
      case 'yoshimura': {
        // Odd rows shift half a cell (plus the skew), so each row pair is a strip of alternating triangles.
        const off = (j) => (j & 1 ? cw / 2 + (sk - 0.5) * 0.7 * cw : 0);
        rows((j, y) => {
          const d = j & 1 ? 1 : 0, o0 = off(j), o1 = off(j + 1);
          cols(o0, (i, x) => {
            const P0 = [x, y], P1 = [x + cw, y], Q0 = [(i + d - 1) * cw + o1, y + ch], Q1 = [(i + d) * cw + o1, y + ch];
            faces.push({ v: [P0, P1, Q1], e: ['V', 'M', 'M'] });
            faces.push({ v: [Q0, P0, Q1], e: ['M', 'M', 'V'] });
          });
        });
        break;
      }
      case 'waterbomb': {
        // Row j of 2:1 bases (2·cw × ch), shifted cw on odd rows; O = base centre on the row's midline.
        const shift = (sk - 0.5) * 0.8 * cw;
        rows((j, y) => {
          const off = j & 1 ? cw : 0, ym = y + ch / 2;
          const nk0 = Math.floor((-R - off) / (2 * cw)) - 2, nk1 = Math.ceil((R - off) / (2 * cw)) + 2;
          for (let k = nk0; k <= nk1; k++) {
            const x0 = 2 * k * cw + off, x1 = x0 + 2 * cw;
            const O0 = [x0 + cw + shift, ym], O1 = [x1 + cw + shift, ym];
            const T0 = [x0, y], Tm = [x0 + cw, y], T1 = [x1, y], B0 = [x0, y + ch], Bm = [x0 + cw, y + ch], B1 = [x1, y + ch];
            // Row lines carry a vertex every cw (the next row's corners), so they are split there.
            faces.push({ v: [T0, Tm, T1, O0], e: ['V', 'V', 'M', 'M'] });
            faces.push({ v: [B0, O0, B1, Bm], e: ['M', 'M', 'V', 'V'] });
            faces.push({ v: [T1, O1, O0], e: ['M', 'V', 'M'] });
            faces.push({ v: [B1, O0, O1], e: ['M', 'V', 'M'] });
          }
        });
        break;
      }
      case 'kresling': {
        // Every row shears by s, so lattice point (i, j) sits at (i·cw + j·s, j·ch).
        const s = (0.15 + 0.35 * sk) * cw;
        rows((j, y) => {
          cols(j * s, (i, x) => {
            const P0 = [x, y], P1 = [x + cw, y], Q0 = [x + s, y + ch], Q1 = [x + cw + s, y + ch];
            faces.push({ v: [P0, P1, Q0], e: ['M', 'V', 'M'] });
            faces.push({ v: [P1, Q1, Q0], e: ['M', 'M', 'V'] });
          });
        });
        break;
      }
      case 'hypar': {
        // N concentric rectangles proportional to the frame; skew bends the spacing (0.5 = even rings).
        const N = Math.max(2, Math.round(Math.min(Wf, Hf) / 2 / ch));
        const ex = 0.4 + 1.2 * sk;
        const ring = (k) => { const t = Math.pow(k / N, ex); return [(Wf / 2) * t, (Hf / 2) * t]; };
        for (let k = 1; k <= N; k++) {
          const [ax, ay] = ring(k - 1), [bx, by] = ring(k);
          const tIn = (k - 1) & 1 ? 'M' : 'V', tOut = k === N ? '' : k & 1 ? 'M' : 'V';
          const inner = [[ax, ay], [-ax, ay], [-ax, -ay], [ax, -ay]], outer = [[bx, by], [-bx, by], [-bx, -by], [bx, -by]];
          for (let q = 0; q < 4; q++) {
            const o0 = outer[q], o1 = outer[(q + 1) % 4], i0 = inner[q], i1 = inner[(q + 1) % 4];
            if (k === 1) faces.push({ v: [o0, o1, [0, 0]], e: [tOut, 'V', 'V'] });
            else faces.push({ v: [o0, o1, i1, i0], e: [tOut, 'V', tIn, 'V'] });
          }
        }
        break;
      }
      default: {
        // Miura-ori: vertices (i·cw, j·ch + a on odd columns); straight verticals, zigzag rows.
        const a = (0.1 + 0.9 * sk) * ch;
        rows((j, y) => {
          cols(0, (i, x) => {
            const z0 = i & 1 ? a : 0, z1 = i & 1 ? 0 : a;
            const rowT = (r) => (r & 1 ? 'V' : 'M'), colT = (c) => ((c + j) & 1 ? 'M' : 'V');
            faces.push({ v: [[x, y + z0], [x + cw, y + z1], [x + cw, y + ch + z1], [x, y + ch + z0]], e: [rowT(j), colT(i + 1), rowT(j + 1), colT(i)] });
          });
        });
      }
    }
    return faces;
  }

  let cache = { key: null };

  SP.generators.origami = {
    id: 'origami',
    name: 'Origami',
    board: true,
    schema: [
      { group: 'Crease pattern' },
      { key: 'pattern', label: 'Tessellation', type: 'select', def: 'miura', options: [['miura', 'Miura-ori'], ['yoshimura', 'Yoshimura'], ['waterbomb', 'Waterbomb'], ['kresling', 'Kresling'], ['hypar', 'Hypar (Bauhaus)']] },
      { key: 'cellW', label: 'Cell width (mm)', min: 6, max: 60, step: 0.5, def: 22, rand: [14, 32] },
      { key: 'cellH', label: 'Cell height / ring pitch (mm)', min: 5, max: 60, step: 0.5, def: 16, rand: [10, 24] },
      { key: 'skew', label: 'Skew', min: 0, max: 1, step: 0.01, def: 0.5, rand: [0.2, 0.8] },
      { key: 'angle', label: 'Angle °', min: -90, max: 90, step: 0.5, def: 0, rand: [-30, 30] },
      { group: 'Distort' },
      { key: 'bend', label: 'Bend', min: -1, max: 1, step: 0.01, def: 0, rand: [-0.5, 0.5] },
      { key: 'wobble', label: 'Wobble', min: 0, max: 0.25, step: 0.005, def: 0, rand: [0, 0.08] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 5, int: true, rand: [1, 9999] },
      { group: 'Folds' },
      { key: 'style', label: 'Relief', type: 'select', def: 'facets', options: [['facets', 'Raised facets, grooved creases'], ['creases', 'Raised creases']] },
      { key: 'mountain', label: 'Mountain width (mm)', min: 0.6, max: 6, step: 0.05, def: 2.2, rand: [1.4, 3.2] },
      { key: 'valley', label: 'Valley width (mm)', min: 0.6, max: 6, step: 0.05, def: 1, rand: [0.7, 1.6] },
      { key: 'round', label: 'Corner round (mm)', min: 0, max: 4, step: 0.05, def: 0.8, rand: [0.3, 1.6] },
      { group: 'Frame' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 8 },
      { key: 'rim', label: 'Rim (mm)', min: 0, max: 20, step: 0.1, def: 0, rand: [0, 6] },
      { key: 'trim', label: 'Keep cut facets ≥ %', min: 0, max: 100, step: 1, def: 40, rand: [25, 60] },
    ],

    generateBoard(p, ctx) {
      const { board: Bd, fieldAt, points } = ctx;
      const m = clamp(p.margin, 0, Math.min(Bd.w, Bd.h) / 2 - 5);
      const W = Bd.w - 2 * m, H = Bd.h - 2 * m, cx = Bd.w / 2, cy = Bd.h / 2;
      const oR = Math.min(4, W / 2, H / 2);
      const outline = (x, y) => { const qx = Math.abs(x - cx) - W / 2 + oR, qy = Math.abs(y - cy) - H / 2 + oR; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - oR; };
      const facets = p.style !== 'creases';
      const rim = Math.max(0, p.rim);
      const mw = Math.max(0.6, p.mountain), vw = Math.max(0.6, p.valley);
      // Facets stop a valley groove short of the rim; raised creases run into it.
      const inset = rim > 0 ? (facets ? rim + vw : rim * 0.5) : 0;
      const inner = (x, y) => outline(x, y) + inset;
      const useField = points.length > 0;

      const key = JSON.stringify([p.pattern, p.cellW, p.cellH, p.skew, p.angle, p.bend, p.wobble, p.seed, p.style, mw, vw, p.round, m, rim, p.trim, Bd.w, Bd.h, useField ? points : 0]);
      if (cache.key !== key) {
        const cw = Math.max(4, p.cellW), ch = Math.max(4, p.cellH), sk = clamp(p.skew, 0, 1);
        const hypar = p.pattern === 'hypar';
        const Rc = Math.hypot(W, H) / 2;
        const sag = hypar ? 0 : p.bend * 0.35 * Rc;
        const R = Rc + 2 * Math.max(cw, ch) + Math.abs(sag);
        const Wf = W - 2 * inset, Hf = H - 2 * inset;
        const faces = pattern(p.pattern, cw, ch, sk, R, Wf, Hf);
        const ang = hypar ? 0 : p.angle * D2R, ca = Math.cos(ang), sa = Math.sin(ang);
        const wob = clamp(p.wobble, 0, 0.25) * Math.min(cw, ch);
        // Local → board: wobble (hashed on the undistorted vertex), bend (a parabola across the lattice), turn.
        const warp = (q) => {
          let x = q[0], y = q[1];
          if (wob > 0) { const h = hash2(x, y, p.seed); x += h[0] * wob; y += h[1] * wob; }
          if (sag) y += sag * ((x / Rc) ** 2 - 0.5);
          return [cx + x * ca - y * sa, cy + x * sa + y * ca];
        };
        const fx0 = cx - Wf / 2, fy0 = cy - Hf / 2, fx1 = cx + Wf / 2, fy1 = cy + Hf / 2;
        const keepFrac = clamp(p.trim / 100, 0, 1);
        const segs = [], seen = new Set(), voids = [];
        let kept = 0;
        for (const f of faces) {
          const v = f.v.map(warp);
          // Share of the facet inside the frame: whole-outside facets go, slivers become part of the edge.
          const full = areaOf(v), cut = clipRect(v, fx0, fy0, fx1, fy1);
          const inA = cut.length > 2 ? areaOf(cut) : 0;
          if (inA <= 1e-6) continue;
          if (inA / full < keepFrac) { if (facets) voids.push(v); continue; }
          kept++;
          f.e.forEach((t, i) => {
            if (!t) return;
            const a = v[i], b = v[(i + 1) % v.length];
            const k = [a, b].map((q) => q[0].toFixed(2) + ',' + q[1].toFixed(2)).sort().join('|');
            if (seen.has(k)) return;
            seen.add(k);
            let hw = (t === 'M' ? mw : vw) / 2;
            if (useField) hw = Math.max(0.3, hw * (1 + 0.8 * (fieldAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) || 0)));
            segs.push([a[0], a[1], b[0], b[1], hw]);
          });
        }
        // Spatial bins: each crease and dropped facet registered in every bin its bounding box touches.
        const rc = Math.max(0, p.round);
        const bs = Math.max(6, Math.min(cw, ch)), bins = new Map();
        const reg = (x0, y0, x1, y1, item) => {
          for (let j = Math.floor(y0 / bs); j <= Math.floor(y1 / bs); j++)
            for (let i = Math.floor(x0 / bs); i <= Math.floor(x1 / bs); i++) { const k = i + ',' + j; (bins.get(k) || bins.set(k, []).get(k)).push(item); }
        };
        for (const s of segs) { const e = s[4] + rc + 1; reg(Math.min(s[0], s[2]) - e, Math.min(s[1], s[3]) - e, Math.max(s[0], s[2]) + e, Math.max(s[1], s[3]) + e, s); }
        for (const v of voids) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of v) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } reg(x0 - rc - 1, y0 - rc - 1, x1 + rc + 1, y1 + rc + 1, { v }); }
        cache = { key, bins, bs, rc, count: kept };
      }
      const { bins, bs, rc } = cache;
      const kr = Math.min(rc, vw / 2) * 0.5 + 0.2;
      const evalFn = (x, y) => {
        const o = outline(x, y);
        if (o > 2) return o;
        // G < 0 on the crease network (plus, in facet relief, any dropped edge facets), rounded into its junctions by rc.
        let G = bs;
        const L = bins.get(Math.floor(x / bs) + ',' + Math.floor(y / bs));
        if (L)
          for (const it of L) {
            const d = it.v ? sdPoly(x, y, it.v) : sdSeg(x, y, it[0], it[1], it[2], it[3]) - it[4];
            G = it.v ? Math.min(G, d) : smin(G, d, rc);
          }
        let f = facets ? smax(-G, inner(x, y), kr) : smax(G, inner(x, y), kr);
        if (rim > 0) f = Math.min(f, Math.max(o, -(o + rim)));
        return Math.max(f, o);
      };
      const pad = 3;
      return { evalFn, domain: { x0: m - pad, y0: m - pad, x1: Bd.w - m + pad, y1: Bd.h - m + pad }, count: cache.count };
    },
  };
})();
