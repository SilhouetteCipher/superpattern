// Spiral Tiling: a ring tiling cut in half and slid along the cut until its rings join up into spirals.
// An even number of wedges, each a triangular lattice of one isosceles tile, meet at a centre. The tiles form
// closed rings (n-gons of growing size). Any straight line through the centre that follows tile edges cuts the
// plane into halves, and both halves have the same evenly spaced corners along it. So one half can slide by a
// whole number of tiles and still fit edge to edge. Ring r on one side then meets ring r − s on the other, every
// turn steps 2s rings outwards, and the rings become 2s spiral arms, all built from one unchanged tile.
// Triangles can be joined in pairs, across the base into rhombs or along the row into slabs, or the whole row can
// run on as one band. Edges may bend into a sine S-curve: that curve is its own half-turn, so the two halves of
// the cut still match after sliding, and it leaves each corner in the direction it arrived, so bent lines stay smooth.
// The field is half the groove width minus the distance to the nearest kept edge, with a soft-min between nearby
// lattice lines to round corners (weighted by how sharply they meet), clipped by the plate.
(function () {
  const SP = (window.SP = window.SP || {});
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smin = (a, b, k) => { if (k <= 1e-6) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  function inPoly(P, x, y) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }
    return c;
  }

  // Edge from A to B as a polyline, bent into `waves` full sine periods whose end slope is `bend`.
  // Reversing A and B gives the same points, so both tiles at an edge agree.
  function edgePts(A, B, bend, waves) {
    if (Math.abs(bend) < 0.01) return [A, B];
    const n = 12 * waves, dx = B[0] - A[0], dy = B[1] - A[1], a = bend / (TAU * waves), out = [];
    for (let i = 0; i <= n; i++) { const t = i / n, h = i === 0 || i === n ? 0 : a * Math.sin(TAU * waves * t); out.push([A[0] + dx * t - dy * h, A[1] + dy * t + dx * h]); }
    return out;
  }

  // All lattice triangles whose box touches `box`, and the edges between them (each edge once, with its tiles).
  function build(o) {
    const { n, s, L, rot, cx, cy, box } = o, th = TAU / n, cr = Math.cos(rot), sr = Math.sin(rot);
    const W = (x, y) => [cx + x * cr - y * sr, cy + x * sr + y * cr];
    const tris = [], edges = [], cells = new Map();
    // Edges are matched by midpoint; neighbouring midpoints are always millimetres apart.
    const edge = (A, B, kind, line, ti) => {
      const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, i = Math.round(mx), j = Math.round(my);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = cells.get(i + a + ',' + (j + b));
        if (l) for (const e of l) if (Math.hypot(e.mx - mx, e.my - my) < 0.02) { e.tiles.push(ti); return e; }
      }
      const e = { mx, my, kind, line, tiles: [ti], pts: edgePts(A, B, kind === 'base' ? o.bendBase : o.bendSpoke, o.waves) };
      edges.push(e);
      const k = i + ',' + j;
      (cells.get(k) || cells.set(k, []).get(k)).push(e);
      return e;
    };
    const pad = L * 0.2;
    const put = (V, info, sides) => {
      const X = V.map((v) => v[0]), Y = V.map((v) => v[1]);
      if (Math.max(...X) + pad < box[0] || Math.min(...X) - pad > box[2] || Math.max(...Y) + pad < box[1] || Math.min(...Y) - pad > box[3]) return;
      const ti = tris.length, P = [];
      for (let q = 0; q < 3; q++) {
        const A = V[q], B = V[(q + 1) % 3], e = edge(A, B, sides[q][0], sides[q][1], ti), near = e.pts[0];
        const fwd = Math.hypot(near[0] - A[0], near[1] - A[1]) < 0.02, l = e.pts.length;
        for (let i = 0; i < l - 1; i++) P.push(e.pts[fwd ? i : l - 1 - i]);
      }
      const xs = P.map((v) => v[0]), ys = P.map((v) => v[1]);
      tris.push(Object.assign({ P, bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }, info));
    };
    const reach = Math.hypot(Math.max(cx - box[0], box[2] - cx), Math.max(cy - box[1], box[3] - cy));
    const rows = Math.ceil(reach / (L * Math.cos(th / 2)) + s / 2) + 1;
    for (let k = 0; k < n; k++) {
      const h = k < n / 2 ? 0 : 1, ox = (h ? s / 2 : -s / 2) * L; // the halves slide ± half the shift
      const u = [Math.cos(k * th) * L, Math.sin(k * th) * L], v = [Math.cos((k + 1) * th) * L, Math.sin((k + 1) * th) * L];
      const at = (i, j) => W(ox + i * u[0] + j * v[0], i * u[1] + j * v[1]);
      const spoke = (q) => (q % (n / 2) === 0 ? 'seam' : 'r' + q);
      const uLine = (j) => (j ? k + 'u' + j : spoke(k)), vLine = (i) => (i ? k + 'v' + i : spoke(k + 1));
      for (let i = 0; i < rows; i++)
        for (let j = 0; i + j < rows; j++) {
          const c = i + j + h * s, P = at(i, j), U = at(i + 1, j), V = at(i, j + 1), Q = at(i + 1, j + 1);
          put([P, U, V], { up: true, k, i, row: c, pair: c }, [['u', uLine(j)], ['base', k + 'b' + (i + j + 1)], ['v', vLine(i)]]);
          put([U, Q, V], { up: false, k, i: i + 1, i0: i, row: c + 1, pair: c }, [['v', vLine(i + 1)], ['u', uLine(j + 1)], ['base', k + 'b' + (i + j + 1)]]);
        }
    }
    return { tris, edges };
  }

  let cache = { key: null };

  SP.generators.spiraltile = {
    id: 'spiraltile',
    name: 'Spiral Tiling',
    board: true,
    schema: [
      { group: 'Tiling' },
      { key: 'wedges', label: 'Wedges round the centre', min: 4, max: 36, step: 2, def: 14, int: true, rand: [6, 24] },
      { key: 'shift', label: 'Slide (tiles) — 2 arms each', min: 0, max: 6, step: 1, def: 1, int: true, rand: [1, 3] },
      { key: 'size', label: 'Tile width (mm)', min: 6, max: 50, step: 0.5, def: 8, rand: [9, 18] },
      { key: 'tile', label: 'Tile', type: 'select', def: 'slab', options: [['tri', 'Triangles'], ['rhomb', 'Rhombs'], ['slab', 'Slabs'], ['arm', 'Unbroken arms']] },
      { key: 'show', label: 'Raise', type: 'select', def: 'arms', options: [['all', 'Every tile'], ['arms', 'Every other arm'], ['sectors', 'Every other wedge'], ['checker', 'Arms × wedges checker'], ['alt', 'Every other tile']] },
      { key: 'rotate', label: 'Rotate °', min: -180, max: 180, step: 0.5, def: 0, rand: [-180, 180] },
      { group: 'Edges' },
      { key: 'bendSpoke', label: 'Bend spokes', min: -0.9, max: 0.9, step: 0.01, def: 0.6, rand: [-0.8, 0.8] },
      { key: 'bendBase', label: 'Bend ring edges', min: -0.9, max: 0.9, step: 0.01, def: 0, rand: [-0.5, 0.5] },
      { key: 'waves', label: 'Waves per edge', min: 1, max: 3, step: 1, def: 1, int: true, rand: [1, 2] },
      { group: 'Plate' },
      { key: 'shape', label: 'Outline', type: 'select', def: 'circle', options: [['square', 'Rounded rectangle'], ['circle', 'Circle'], ['whole', 'Whole tiles in a rectangle'], ['wholeCircle', 'Whole tiles in a circle']] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 8 },
      { key: 'frame', label: 'Frame bar (mm)', min: 0, max: 20, step: 0.1, def: 0, rand: [0, 4], show: (o) => o.shape === 'square' || o.shape === 'circle' },
      { group: 'Finish' },
      { key: 'draw', label: 'Draw', type: 'select', def: 'cells', options: [['cells', 'Tiles'], ['frames', 'Hollow tiles'], ['lines', 'Lattice']] },
      { key: 'gap', label: 'Groove / bar width (mm)', min: 0.6, max: 8, step: 0.05, def: 1.2, rand: [1, 2.2] },
      { key: 'wall', label: 'Hollow tile wall (mm)', min: 0.8, max: 8, step: 0.05, def: 1.4, rand: [1, 2], show: (o) => o.draw === 'frames' },
      { key: 'round', label: 'Corner round (mm)', min: 0, max: 10, step: 0.1, def: 1.6, rand: [0.6, 3] },
      { key: 'fieldGain', label: 'Points → widen grooves', min: -1, max: 2, step: 0.01, def: 0.8 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const m = clamp(p.margin, 0, Math.min(B.w, B.h) / 2 - 5), cx = B.w / 2, cy = B.h / 2, W = B.w - 2 * m, H = B.h - 2 * m;
      const whole = p.shape === 'whole' || p.shape === 'wholeCircle', round = p.shape === 'circle' || p.shape === 'wholeCircle';
      const R = Math.min(W, H) / 2, rc = whole ? 0 : Math.min(6, R);
      const outline = round
        ? (x, y) => Math.hypot(x - cx, y - cy) - R
        : (x, y) => { const qx = Math.abs(x - cx) - W / 2 + rc, qy = Math.abs(y - cy) - H / 2 + rc; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc; };
      const n = clamp(2 * Math.round(p.wedges / 2), 4, 48), s = clamp(Math.round(p.shift), 0, 8), size = Math.max(4, p.size);
      const g = Math.max(0.3, p.gap / 2), kr = Math.max(0, p.round), F = whole ? 0 : Math.max(0, p.frame), wall = Math.max(0.6, p.wall);
      const waves = clamp(Math.round(p.waves), 1, 3), tile = p.tile, show = p.show;
      // Bending opens one base corner of the triangle by the difference of the two end slopes and closes the other:
      // ease both bends off before that corner gets sharper than 30°, where the edges would start to cross.
      let bendSpoke = clamp(p.bendSpoke, -1, 1), bendBase = clamp(p.bendBase, -1, 1);
      const spare = Math.PI / 2 - Math.PI / n - Math.PI / 6, bentBy = Math.abs(Math.atan(bendSpoke) - Math.atan(bendBase));
      if (bentBy > spare) { bendSpoke = Math.tan((Math.atan(bendSpoke) * spare) / bentBy); bendBase = Math.tan((Math.atan(bendBase) * spare) / bentBy); }
      const key = JSON.stringify([n, s, size, tile, show, p.rotate, bendSpoke, bendBase, waves, p.shape, m, B.w, B.h]);

      if (cache.key !== key) {
        const L = size / (2 * Math.sin(Math.PI / n));
        const { tris, edges } = build({ n, s, L, rot: (-p.rotate * Math.PI) / 180, cx, cy, box: [m - 3, m - 3, B.w - m + 3, B.h - m + 3], bendSpoke, bendBase, waves });
        // Joined triangles: rhombs drop the base, slabs drop the v edges inside a wedge, arms keep only bases.
        const joins = (e) => (tile === 'rhomb' ? e.kind === 'base' : tile === 'arm' ? e.kind !== 'base'
          : tile === 'slab' ? e.tiles.length === 2 && tris[e.tiles[0]].k === tris[e.tiles[1]].k && e.kind === 'v' : false);
        const parent = tris.map((_, i) => i);
        const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
        for (const t of tris) {
          const r = tile === 'rhomb' ? t.pair : t.row, arm = ((r % 2) + 2) % 2, sec = t.k % 2;
          const along = tile === 'tri' ? (t.up ? 0 : 1) : tile === 'rhomb' ? (t.up ? t.i : t.i0) % 2 : tile === 'slab' ? t.i % 2 : arm;
          t.on = show === 'arms' ? !arm : show === 'sectors' ? !sec : show === 'checker' ? arm === sec : show === 'alt' ? !along : true;
        }
        for (const e of edges) if (e.tiles.length === 2) { const [a, b] = e.tiles; if (tris[a].on === tris[b].on && joins(e)) parent[find(a)] = find(b); }
        if (whole) {
          // A joined tile stays only if every corner of it is on the plate. Arms are cut triangle by triangle.
          const bad = new Set(), id = (i) => (tile === 'arm' ? i : find(i));
          tris.forEach((t, i) => { if (t.P.some((v) => outline(v[0], v[1]) > 0)) bad.add(id(i)); });
          tris.forEach((t, i) => { if (bad.has(id(i))) t.on = false; });
        }
        if (!whole && show !== 'all' && tile !== 'arm') {
          // Sparse patterns: a tile centred off the plate (or barely on it) would only leave a thin clipped sliver.
          const mid = new Map();
          tris.forEach((t, i) => {
            const c = mid.get(find(i)) || mid.set(find(i), [0, 0, 0]).get(find(i));
            c[0] += (t.bb[0] + t.bb[2]) / 2; c[1] += (t.bb[1] + t.bb[3]) / 2; c[2]++;
          });
          const off = new Set([...mid].filter(([, c]) => outline(c[0] / c[2], c[1] / c[2]) > -F - size * 0.15).map(([i]) => i));
          tris.forEach((t, i) => { if (off.has(find(i))) t.on = false; });
        }
        const lines = new Map(), segs = [];
        for (const e of edges) {
          const a = tris[e.tiles[0]], b = tris[e.tiles[1]], A = a.on, Z = b ? b.on : false;
          if (!A && !Z) continue;
          if (A && Z && joins(e)) continue;
          if (!lines.has(e.line)) lines.set(e.line, lines.size);
          for (let i = 0; i + 1 < e.pts.length; i++) segs.push([e.pts[i][0], e.pts[i][1], e.pts[i + 1][0], e.pts[i + 1][1], lines.get(e.line)]);
        }
        const groups = new Set();
        tris.forEach((t, i) => { if (t.on && outline((t.bb[0] + t.bb[2]) / 2, (t.bb[1] + t.bb[3]) / 2) < 0) groups.add(find(i)); });
        // Bins: segments for distance, triangles for "which tile is here?".
        const bs = Math.max(4, size / 2), bins = new Map(), tb = new Map();
        const drop = (M, a, b, c, d, i) => { for (let y = Math.floor(b / bs); y <= Math.floor(d / bs); y++) for (let x = Math.floor(a / bs); x <= Math.floor(c / bs); x++) { const k = y * 4096 + x; (M.get(k) || M.set(k, []).get(k)).push(i); } };
        segs.forEach((q, i) => drop(bins, Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3]), i));
        tris.forEach((t, i) => drop(tb, t.bb[0], t.bb[1], t.bb[2], t.bb[3], i));
        cache = { key, tris, segs, bins, tb, bs, count: groups.size, masked: whole || show !== 'all' };
      }
      const { tris, segs, bins, tb, bs, count, masked } = cache;

      const isOn = (x, y) => {
        const l = tb.get(Math.floor(y / bs) * 4096 + Math.floor(x / bs));
        if (l) for (const i of l) { const t = tris[i]; if (x >= t.bb[0] && x <= t.bb[2] && y >= t.bb[1] && y <= t.bb[3] && inPoly(t.P, x, y)) return t.on; }
        return false;
      };
      // Distance to the nearest kept edge less `gl`, softened over every pair of nearby lines so it stays continuous
      // where several lines meet. A pair counts by how far its nearest points differ in direction (0 at a shared point).
      const near = new Map();
      const edgeDist = (x, y, gl) => {
        const bi = Math.floor(x / bs), bj = Math.floor(y / bs);
        near.clear();
        let d1 = bs; // nothing beyond one bin is certain
        for (let j = bj - 1; j <= bj + 1; j++) for (let i = bi - 1; i <= bi + 1; i++) {
          const l = bins.get(j * 4096 + i);
          if (l) for (const si of l) {
            const q = segs[si], dx = q[2] - q[0], dy = q[3] - q[1];
            const t = clamp(((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy), 0, 1);
            const ex = x - q[0] - dx * t, ey = y - q[1] - dy * t, d = Math.hypot(ex, ey);
            if (d >= bs || d >= d1 + kr) continue;
            const c = near.get(q[4]);
            if (!c) near.set(q[4], [d, ex, ey]);
            else if (d < c[0]) { c[0] = d; c[1] = ex; c[2] = ey; }
            if (d < d1) d1 = d;
          }
        }
        if (d1 < 1e-6 || kr <= 0) return d1 - gl;
        const c = [...near.values()].filter((v) => v[0] < d1 + kr);
        let e = d1;
        for (let i = 1; i < c.length; i++) for (let j = 0; j < i; j++) {
          const A = c[i], Z = c[j], turn = clamp(1 - (A[1] * Z[1] + A[2] * Z[2]) / (A[0] * Z[0]), 0, 1);
          e = Math.min(e, smin(A[0], Z[0], kr * turn));
        }
        return e - gl;
      };

      const warp = points.length && p.fieldGain;
      const evalFn = (x, y) => {
        const o = outline(x, y);
        if (o > 2 && !whole) return o;
        const gl = warp ? clamp(g * (1 + p.fieldGain * fieldAt(x, y)), 0.3, g * 4) : g;
        const e = edgeDist(x, y, gl), kb = Math.min(kr, g) * 0.5 + 0.2;
        if (p.draw === 'lines') {
          if (whole) return e;
          const band = F > 0 ? Math.abs(o + F / 2) - F / 2 : 1e9;
          return Math.max(smin(e, band, kb), o);
        }
        const inner = whole ? -1e9 : o + (F > 0 ? F + g : 0);
        let v;
        // Lowered tiles: positive everywhere, meeting −e at the groove's centre line.
        if (masked && !isOn(x, y)) v = Math.max(e, -gl) + 2 * gl;
        else v = -e;
        v = whole ? v : smax(v, inner, kb);
        if (p.draw === 'frames') v = Math.max(v, -v - wall);
        return F > 0 ? Math.min(v, Math.abs(o + F / 2) - F / 2) : v;
      };
      const pad = 3 + g;
      return { evalFn, domain: { x0: m - pad, y0: m - pad, x1: B.w - m + pad, y1: B.h - m + pad }, count };
    },
  };
  SP.spiralTiling = { build }; // exposed for testing
})();
