// Geodesic Dome: Buckminster Fuller's construction, read from above as a plan. Start from an icosahedron.
// Split every face into a triangular grid of a chosen frequency (Class I, "alternate" breakdown: ν divisions
// per edge). Push every grid point out onto the sphere, cut the sphere at a chosen height, and project what
// is left into the plane. The struts are great-circle arcs, so in the plan they bow gently. Three framings
// come from the same net:
//   Geodesic  — the triangle struts themselves; the 12 original vertices are the only 5-way hubs.
//   Goldberg  — the dual: hexagonal cells with exactly 12 pentagons (Goldberg's GP(ν,0) polyhedra, the
//               football and the virus capsid).
//   Trihex    — struts between edge midpoints: small triangles round hexagons and pentagons (a kagome
//               on the sphere, as in many Fuller and Zeiss planetarium frames).
// The plan projection decides how the rim reads: Orthographic is the true view from above (cells crowd
// toward the rim), Equidistant and Equal-area keep the cells an even size, Stereographic swells them
// outward. The sphere can be turned so a vertex, a face or an edge points at the viewer, and tilted for an
// off-axis patch. Struts crossing the cut end exactly on it, where a rim ring can tie them together.
// Optional dots sit in the holes (only the 12 pentagons, or every hole) as islands with a clearance ring
// (a carve stroke plus a post stroke, since board generators don't take `dots`).
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_R = 0.3; // narrowest strut half-width (mm): 0.6 mm wide

  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // Rotation (3×3, rows) taking unit vector v onto +z (Rodrigues).
  function toZ(v) {
    const z = [0, 0, 1], c = dot3(v, z);
    if (c > 1 - 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    if (c < -1 + 1e-12) return [[1, 0, 0], [0, -1, 0], [0, 0, -1]];
    const k = norm(cross(v, z)), s = Math.sqrt(1 - c * c), t = 1 - c;
    const [x, y, w] = k;
    return [
      [t * x * x + c, t * x * y - s * w, t * x * w + s * y],
      [t * x * y + s * w, t * y * y + c, t * y * w - s * x],
      [t * x * w - s * y, t * y * w + s * x, t * w * w + c],
    ];
  }
  const mulM = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const apply = (M, v) => [dot3(M[0], v), dot3(M[1], v), dot3(M[2], v)];

  // Class I geodesic sphere of frequency f: unit vertices, triangles (vertex ids), and which ids are the 12
  // original icosahedron corners. Built once per frequency and cached.
  const cache = {};
  function geodesic(f) {
    if (cache[f]) return cache[f];
    const g = (1 + Math.sqrt(5)) / 2;
    const V0 = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(norm);
    const F0 = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const verts = [], index = new Map(), tris = [];
    const id = (v) => {
      const u = norm(v), key = u.map((c) => Math.round(c * 1e6)).join(',');
      if (!index.has(key)) { index.set(key, verts.length); verts.push(u); }
      return index.get(key);
    };
    for (const [ia, ib, ic] of F0) {
      const A = V0[ia], B = V0[ib], C = V0[ic];
      const P = (i, j) => [0, 1, 2].map((k) => A[k] + ((B[k] - A[k]) * i) / f + ((C[k] - A[k]) * j) / f);
      const row = [];
      for (let i = 0; i <= f; i++) { row[i] = []; for (let j = 0; j <= f - i; j++) row[i][j] = id(P(i, j)); }
      for (let i = 0; i < f; i++)
        for (let j = 0; j < f - i; j++) {
          tris.push([row[i][j], row[i + 1][j], row[i][j + 1]]);
          if (j < f - i - 1) tris.push([row[i + 1][j], row[i + 1][j + 1], row[i][j + 1]]);
        }
    }
    const corners = V0.map((v) => id(v));
    // Edges with the triangles on each side, and the triangles round each vertex.
    const edges = new Map(), around = verts.map(() => []);
    tris.forEach((t, ti) => {
      for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k + 1) % 3], key = a < b ? a + '_' + b : b + '_' + a;
        if (!edges.has(key)) edges.set(key, { a: Math.min(a, b), b: Math.max(a, b), t: [] });
        edges.get(key).t.push(ti);
        around[a].push(ti);
      }
    });
    return (cache[f] = { verts, tris, corners, edges: [...edges.values()], around });
  }

  // Order points round a unit-sphere centre c by angle in its tangent plane.
  function ringOrder(c, pts) {
    const u = norm(Math.abs(c[2]) < 0.9 ? cross(c, [0, 0, 1]) : cross(c, [1, 0, 0])), w = cross(c, u);
    return pts.map((p) => ({ p, a: Math.atan2(dot3(p, w), dot3(p, u)) })).sort((x, y) => x.a - y.a).map((o) => o.p);
  }

  function slerp(A, B, t) {
    const c = Math.max(-1, Math.min(1, dot3(A, B))), om = Math.acos(c);
    if (om < 1e-9) return A;
    const s = Math.sin(om), ka = Math.sin((1 - t) * om) / s, kb = Math.sin(t * om) / s;
    return [A[0] * ka + B[0] * kb, A[1] * ka + B[1] * kb, A[2] * ka + B[2] * kb];
  }

  // One dome centred at (cx, cy), radius R mm, into out.
  function dome(out, p, cx, cy, R) {
    const f = Math.max(1, Math.round(p.freq));
    const G = geodesic(f);
    // Orientation: put a vertex, a face centre or an edge midpoint on the axis, then spin and tilt.
    const g = G.verts;
    const t0 = G.tris[0];
    const axis = p.top === 'face' ? norm([0, 1, 2].map((k) => g[t0[0]][k] + g[t0[1]][k] + g[t0[2]][k]))
      : p.top === 'edge' ? norm([0, 1, 2].map((k) => g[G.corners[0]][k] + g[G.corners[11]][k])) : g[G.corners[5]];
    const sp = p.spin * D2R, tl = p.tilt * D2R;
    const Rz = [[Math.cos(sp), -Math.sin(sp), 0], [Math.sin(sp), Math.cos(sp), 0], [0, 0, 1]];
    const Rx = [[1, 0, 0], [0, Math.cos(tl), -Math.sin(tl)], [0, Math.sin(tl), Math.cos(tl)]];
    const M = mulM(Rx, mulM(Rz, toZ(axis)));
    const V = g.map((v) => apply(M, v));

    // Cut height: share of the sphere's diameter kept (0.5 = hemisphere). Orthographic can't see past it.
    const proj = p.proj;
    const cut = proj === 'ortho' ? Math.min(0.5, p.cut) : p.cut;
    const zc = 1 - 2 * cut, thMax = Math.acos(zc);
    const rho = (th) => {
      if (proj === 'ortho') return Math.sin(th) / Math.sin(thMax);
      if (proj === 'stereo') return Math.tan(th / 2) / Math.tan(thMax / 2);
      if (proj === 'area') return Math.sin(th / 2) / Math.sin(thMax / 2);
      return th / thMax;
    };
    const P2 = (v) => {
      const th = Math.acos(Math.max(-1, Math.min(1, v[2]))), r = R * rho(th), a = Math.atan2(v[1], v[0]);
      return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
    };
    const w = Math.max(MIN_R, p.width / 2);
    const inside = (v) => v[2] >= zc - 1e-9;

    // A great-circle strut A→B, sampled, clipped to the kept cap (ends land exactly on the cut).
    const arc = (A, B) => {
      const om = Math.acos(Math.max(-1, Math.min(1, dot3(A, B))));
      const n = Math.max(2, Math.ceil(om / (4 * D2R)));
      let run = null, prev = null, prevIn = false;
      const flush = () => { if (run && run.pts.length > 1) out.strokes.push(run); run = null; };
      for (let s = 0; s <= n; s++) {
        const t = s / n, v = slerp(A, B, t), isIn = inside(v);
        if (s && isIn !== prevIn) {
          // Bisect for the crossing with the cut plane.
          let lo = (s - 1) / n, hi = t;
          for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (inside(slerp(A, B, m)) === prevIn) lo = m; else hi = m; }
          const X = P2(slerp(A, B, (lo + hi) / 2));
          if (isIn) run = { pts: [X], r: [w] };
          else { run.pts.push(X); run.r.push(w); flush(); }
        }
        if (isIn) { if (!run) run = { pts: [], r: [] }; run.pts.push(P2(v)); run.r.push(w); }
        prev = v; prevIn = isIn;
      }
      flush();
    };

    const mid = (a, b) => norm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
    const cen = (t) => norm([0, 1, 2].map((k) => V[t[0]][k] + V[t[1]][k] + V[t[2]][k]));
    const holes = []; // { c: unit centre, ring: unit boundary pts, pent }
    const isCorner = new Set(G.corners);
    const hubs = [];

    if (p.mode === 'goldberg') {
      const C = G.tris.map(cen);
      for (const e of G.edges) if (e.t.length === 2) arc(C[e.t[0]], C[e.t[1]]);
      C.forEach((c) => hubs.push(c));
      V.forEach((v, i) => holes.push({ c: v, ring: ringOrder(v, G.around[i].map((t) => C[t])), pent: isCorner.has(i) }));
    } else if (p.mode === 'trihex') {
      for (const t of G.tris) {
        const m = [mid(V[t[0]], V[t[1]]), mid(V[t[1]], V[t[2]]), mid(V[t[2]], V[t[0]])];
        for (let k = 0; k < 3; k++) arc(m[k], m[(k + 1) % 3]);
        holes.push({ c: cen(t), ring: m, pent: false });
      }
      for (const e of G.edges) hubs.push(mid(V[e.a], V[e.b]));
      V.forEach((v, i) => {
        const ring = G.around[i].map((ti) => { const t = G.tris[ti], k = t.indexOf(i); return mid(v, V[t[(k + 1) % 3]]); });
        holes.push({ c: v, ring: ringOrder(v, ring), pent: isCorner.has(i) });
      });
    } else {
      for (const e of G.edges) arc(V[e.a], V[e.b]);
      V.forEach((v) => hubs.push(v));
      for (const t of G.tris) holes.push({ c: cen(t), ring: t.map((i) => V[i]), pent: false });
    }

    // Hubs: round bosses where struts meet (inside the cap only).
    if (p.hub > 0) for (const h of hubs) if (inside(h)) { const [x, y] = P2(h); out.blobs.push({ x, y, r: w + p.hub }); }
    // The 12 five-way corners of the geodesic net get a larger boss when pentagon dots are asked for.
    if (p.mode === 'geodesic' && p.holeDots === 'pent')
      for (const i of G.corners) if (inside(V[i])) { const [x, y] = P2(V[i]); out.blobs.push({ x, y, r: w * 2.2 + p.hub + p.gap }); }

    // Dots in holes: radius = projected inradius less the strut and the clearance gap.
    if (p.holeDots !== 'none') {
      for (const h of holes) {
        if (p.holeDots === 'pent' && !h.pent) continue;
        if (!inside(h.c) || !h.ring.every(inside)) continue;
        const c = P2(h.c), ring = h.ring.map(P2);
        let inr = Infinity;
        for (let k = 0; k < ring.length; k++) {
          const A = ring[k], B = ring[(k + 1) % ring.length];
          const ex = B[0] - A[0], ey = B[1] - A[1], L2 = ex * ex + ey * ey || 1;
          const u = Math.max(0, Math.min(1, ((c[0] - A[0]) * ex + (c[1] - A[1]) * ey) / L2));
          inr = Math.min(inr, Math.hypot(c[0] - A[0] - u * ex, c[1] - A[1] - u * ey));
        }
        const r = (inr - w - p.gap) * 0.85;
        if (r < 0.6) continue;
        // Board generators carve with `cuts` and add islands with `post` (unioned after the carve).
        out.cuts.push({ pts: [c, c], r: [r + p.gap, r + p.gap] });
        out.post.push({ pts: [c, c], r: [r, r] });
        out.dots.push({ x: c[0], y: c[1], r, gap: p.gap });
      }
    }

    if (p.rim) {
      const rw = Math.max(MIN_R, w * 1.6), pts = [], rr = [];
      for (let j = 0; j <= 96; j++) { const a = (j / 96) * Math.PI * 2; pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); rr.push(rw); }
      out.strokes.push({ pts, r: rr });
    }
  }

  SP.generators.geodome = {
    id: 'geodome',
    name: 'Geodesic Dome',
    board: true,
    schema: [
      { group: 'Layout' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'single', options: [['single', 'One dome'], ['grid', 'Grid of domes']] },
      { key: 'cols', label: 'Domes across', min: 2, max: 8, step: 1, def: 3, int: true, rand: [2, 4], show: (o) => o.layout === 'grid' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 5 },
      { group: 'Sphere' },
      { key: 'freq', label: 'Frequency', min: 1, max: 16, step: 1, def: 5, int: true, rand: [3, 8] },
      { key: 'mode', label: 'Framing', type: 'select', def: 'geodesic', options: [['geodesic', 'Geodesic (triangles)'], ['goldberg', 'Goldberg (hex + 12 pent)'], ['trihex', 'Trihex (kagome)']] },
      { key: 'top', label: 'Facing viewer', type: 'select', def: 'vertex', options: [['vertex', 'Vertex (5-fold)'], ['face', 'Face (3-fold)'], ['edge', 'Edge (2-fold)']] },
      { key: 'spin', label: 'Spin °', min: 0, max: 360, step: 1, def: 0, rand: [0, 72] },
      { key: 'tilt', label: 'Tilt °', min: 0, max: 60, step: 0.5, def: 0, rand: [0, 25] },
      { key: 'cut', label: 'Dome height', min: 0.2, max: 1, step: 0.01, def: 0.62, rand: [0.4, 0.8] },
      { key: 'proj', label: 'Plan projection', type: 'select', def: 'equidist', options: [['equidist', 'Equidistant'], ['area', 'Equal-area'], ['stereo', 'Stereographic'], ['ortho', 'Orthographic (true view)']] },
      { group: 'Struts' },
      { key: 'width', label: 'Strut width (mm)', min: 0.6, max: 8, step: 0.05, def: 2, rand: [1.2, 3] },
      { key: 'hub', label: 'Hub boss (mm)', min: 0, max: 5, step: 0.05, def: 0.8, rand: [0, 1.6] },
      { key: 'rim', label: 'Rim ring', type: 'bool', def: true },
      { key: 'holeDots', label: 'Dots in holes', type: 'select', def: 'none', options: [['none', 'None'], ['pent', 'The 12 pentagons'], ['all', 'Every hole']] },
      { key: 'gap', label: 'Dot clearance (mm)', min: 0.4, max: 5, step: 0.05, def: 1.2, rand: [0.8, 2], show: (o) => o.holeDots !== 'none' },
      { key: 'fillet', label: 'Fillet', min: 0.05, max: 3, step: 0.01, def: 0.6, rand: [0.3, 1] },
    ],

    generateBoard(p, ctx) {
      const B = ctx.board;
      const out = { strokes: [], blobs: [], dots: [], cuts: [], post: [], k: p.fillet, count: 0 };
      const mg = Math.max(0, Math.min(p.margin, Math.min(B.w, B.h) / 2 - 10));
      const W = B.w - 2 * mg, H = B.h - 2 * mg;
      const pad = Math.max(MIN_R, p.width / 2) * (p.rim ? 1.6 : 1);
      if (p.layout === 'grid') {
        const cols = Math.max(2, Math.round(p.cols)), cell = W / cols;
        const rows = Math.max(1, Math.floor(H / cell + 1e-6));
        // Smaller domes get proportionally finer struts, hubs and gaps (never below the 0.6 mm minimum), so
        // a grid reads like a set of scaled-down single domes instead of clogging up.
        const sc = Math.max(0.35, Math.min(1, cell / 2 / 95));
        const q = Object.assign({}, p, { width: p.width * sc, hub: p.hub * sc, gap: Math.max(0.5, p.gap * sc) });
        const padQ = Math.max(MIN_R, q.width / 2) * (p.rim ? 1.6 : 1);
        const y0 = mg + (H - rows * cell) / 2, R = cell / 2 - padQ - Math.max(1, q.width * 0.4);
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < cols; i++) { dome(out, q, mg + (i + 0.5) * cell, y0 + (j + 0.5) * cell, R); out.count++; }
        return out;
      }
      dome(out, p, B.w / 2, B.h / 2, Math.min(W, H) / 2 - pad);
      out.count = 1;
      return out;
    },
  };
})();
