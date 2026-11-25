// Physarum: the transport network of the slime mould Physarum polycephalum, grown with Jeff Jones's multi-agent model
// ("Characteristics of pattern formation and evolution in approximations of Physarum transport networks", Artificial
// Life 16, 2010). Thousands of seeded agents walk a trail grid inside the bounds. Each step every agent samples the
// trail at three sensors (ahead, and Sensor angle to either side, Sensor distance away), turns toward the strongest by
// the Turn angle, moves one cell and deposits trail; the grid is then blurred (diffusion) and faded (decay). The
// positive feedback condenses the agents into a web of veins whose cell size follows the sensor distance, which
// slowly coarsens as small loops starve. Food sources (seeded, plus every field point) deposit trail each step, so
// veins grow between them the way the real mould links oat flakes into a near-Steiner network; each food source
// that a vein reaches is drawn as a round node.
// The trail map is then turned into CAD-ready strokes: blurred, thresholded against a high percentile, small specks
// dropped, thinned to a one-cell skeleton (Zhang–Suen), traced into a graph and smoothed. Spurs shorter than the
// Prune length are removed (or all dead ends, for "Loops only"), so only clean veins remain; each vein's width follows
// its trail strength between Min and Max width, so the busy trunks swell. An optional rim encloses the bounds.
// Results are memoised so the simulation only reruns when a parameter, the board or the field points change.
(function () {
  const SP = (window.SP = window.SP || {});
  const MAX_CELLS = 90000;
  const MAX_AGENTS = 40000;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  let memoKey = '', memoOut = null;

  SP.generators.physarum = {
    id: 'physarum',
    name: 'Physarum',
    board: true,
    schema: [
      { group: 'Bounds' },
      { key: 'bound', label: 'Shape', type: 'select', def: 'rect', options: [['rect', 'Rounded rectangle'], ['ellipse', 'Ellipse']] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'rim', label: 'Rim width (mm)', min: 0, max: 8, step: 0.1, def: 2.4, rand: [0, 4] },
      { group: 'Agents' },
      { key: 'start', label: 'Start', type: 'select', def: 'scatter', options: [['scatter', 'Scattered'], ['disc', 'Central disc'], ['ring', 'Ring, facing in']] },
      { key: 'density', label: 'Population (%)', min: 2, max: 40, step: 1, def: 15, int: true, rand: [8, 30] },
      { key: 'sensorA', label: 'Sensor angle (°)', min: 10, max: 90, step: 0.5, def: 45, rand: [22.5, 60] },
      { key: 'sensorD', label: 'Sensor distance (mm)', min: 3, max: 30, step: 0.1, def: 7, rand: [5, 13] },
      { key: 'turnA', label: 'Turn angle (°)', min: 5, max: 90, step: 0.5, def: 45, rand: [20, 60] },
      { key: 'steps', label: 'Steps', min: 50, max: 1500, step: 10, def: 400, int: true, rand: [250, 700] },
      { key: 'decay', label: 'Decay', min: 0.01, max: 0.5, step: 0.01, def: 0.1, rand: [0.05, 0.2] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 11, int: true, rand: [1, 9999] },
      { group: 'Food' },
      { key: 'food', label: 'Food sources', min: 0, max: 20, step: 1, def: 0, int: true, rand: [0, 9] },
      { key: 'foodStr', label: 'Food strength', min: 1, max: 40, step: 0.5, def: 12, rand: [6, 20] },
      { key: 'nodeW', label: 'Node size (mm)', min: 0, max: 24, step: 0.5, def: 12, rand: [9, 16] },
      { group: 'Veins' },
      { key: 'thresh', label: 'Threshold', min: 0.05, max: 0.9, step: 0.01, def: 0.3, rand: [0.2, 0.45] },
      { key: 'prune', label: 'Prune spurs (mm)', min: 0, max: 30, step: 0.5, def: 8, rand: [4, 14] },
      { key: 'loops', label: 'Loops only', type: 'bool', def: false },
      { key: 'minW', label: 'Min width (mm)', min: 0.6, max: 6, step: 0.05, def: 1.2, rand: [0.9, 1.8] },
      { key: 'maxW', label: 'Max width (mm)', min: 0.6, max: 12, step: 0.1, def: 4, rand: [2, 6] },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 3, step: 0.01, def: 0.6, rand: [0.3, 1.2] },
    ],

    generateBoard(p, ctx) {
      const { board: B, points } = ctx;
      const key = JSON.stringify([p, B.w, B.h, points.map((q) => [q.x, q.y])]);
      if (key === memoKey && memoOut) return memoOut;
      const out = grow(p, B, points);
      memoKey = key;
      memoOut = out;
      return out;
    },
  };

  // Closed outline polygon of the bounds, shrunk by `inset` mm; first point is not repeated.
  function outline(p, B, inset) {
    const m = Math.max(0, p.margin) + inset;
    const cx = B.w / 2, cy = B.h / 2, hx = B.w / 2 - m, hy = B.h / 2 - m;
    if (hx < 1 || hy < 1) return null;
    const pts = [];
    if (p.bound === 'ellipse') {
      for (let i = 0; i < 160; i++) { const a = (i / 160) * 2 * Math.PI; pts.push([cx + hx * Math.cos(a), cy + hy * Math.sin(a)]); }
    } else {
      const cr = Math.max(0.5, Math.min(hx, hy, 12 - inset));
      const corners = [[hx - cr, hy - cr, 0], [-(hx - cr), hy - cr, 1], [-(hx - cr), -(hy - cr), 2], [hx - cr, -(hy - cr), 3]];
      for (const [ox, oy, q] of corners)
        for (let i = 0; i <= 10; i++) { const a = (q + i / 10) * Math.PI / 2; pts.push([cx + ox + cr * Math.cos(a), cy + oy + cr * Math.sin(a)]); }
    }
    return pts;
  }

  function inside(poly, x, y) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }

  // 3×3 box blur of `src` into `dst`, restricted to the mask (cells outside stay 0).
  function blur(src, dst, mask, gw, gh) {
    for (let j = 0; j < gh; j++)
      for (let i = 0; i < gw; i++) {
        const c = j * gw + i;
        if (!mask[c]) { dst[c] = 0; continue; }
        let s = 0;
        for (let dj = -1; dj <= 1; dj++) {
          const jj = j + dj;
          if (jj < 0 || jj >= gh) continue;
          for (let di = -1; di <= 1; di++) { const ii = i + di; if (ii >= 0 && ii < gw) s += src[jj * gw + ii]; }
        }
        dst[c] = s / 9;
      }
  }

  function grow(p, B, points) {
    const rand = rng(p.seed * 2654435761 + 29);
    const minR = Math.max(0.3, p.minW / 2), maxR = Math.max(minR, p.maxW / 2);
    const rimR = p.rim > 0 ? Math.max(0.5, p.rim / 2) : 0;
    const out = { strokes: [], blobs: [], count: 0, k: p.fillet || 0.3 };
    const poly = outline(p, B, rimR); // rim centreline
    const inner = outline(p, B, 2 * rimR + minR + 0.6); // agents stay inside this
    if (!poly || !inner) return out;
    if (rimR) out.strokes.push({ pts: [...poly, poly[0]], r: poly.map(() => rimR).concat(rimR) });

    // ---- Grid: about 1 mm cells, coarser on big boards ----
    const cs = Math.max(0.8, Math.sqrt((B.w * B.h) / MAX_CELLS));
    const gw = Math.ceil(B.w / cs), gh = Math.ceil(B.h / cs), NC = gw * gh;
    const mask = new Uint8Array(NC);
    let inCells = 0;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (inside(inner, (i + 0.5) * cs, (j + 0.5) * cs)) { mask[j * gw + i] = 1; inCells++; }
    if (inCells < 50) return out;
    const ok = (x, y) => { const i = Math.floor(x), j = Math.floor(y); return i >= 0 && j >= 0 && i < gw && j < gh && mask[j * gw + i] === 1; };

    // ---- Agents (positions in cell units) ----
    const NA = Math.min(MAX_AGENTS, Math.round((inCells * Math.max(1, p.density)) / 100));
    const ax = new Float32Array(NA), ay = new Float32Array(NA), ah = new Float32Array(NA);
    const occ = new Uint8Array(NC); // one agent per cell, as in Jones's model, so veins keep their width
    const ccx = gw / 2, ccy = gh / 2, R0 = Math.min(gw, gh) / 2;
    for (let a = 0; a < NA; a++) {
      let x = 0, y = 0, h = rand() * 2 * Math.PI;
      for (let t = 0; t < 60; t++) {
        if (p.start === 'disc') { const r = R0 * 0.3 * Math.sqrt(rand()), th = rand() * 2 * Math.PI; x = ccx + r * Math.cos(th); y = ccy + r * Math.sin(th); }
        else if (p.start === 'ring') { const th = rand() * 2 * Math.PI, r = R0 * (0.78 + 0.08 * rand()); x = ccx + r * Math.cos(th); y = ccy + r * Math.sin(th); h = th + Math.PI + (rand() - 0.5) * 0.6; }
        else { x = rand() * gw; y = rand() * gh; }
        if (ok(x, y)) break;
      }
      if (!ok(x, y)) { x = ccx; y = ccy; }
      ax[a] = x; ay[a] = y; ah[a] = h;
      occ[Math.floor(y) * gw + Math.floor(x)] = 1;
    }

    // ---- Food: seeded sources at least a sensor distance apart, plus field points ----
    const food = [];
    const SD = Math.max(2, p.sensorD / cs);
    for (let t = 0; food.length < p.food && t < p.food * 200; t++) {
      const x = rand() * gw, y = rand() * gh;
      if (!ok(x, y)) continue;
      if (food.some((f) => Math.hypot(f[0] - x, f[1] - y) < SD * 2)) continue;
      food.push([x, y]);
    }
    for (const q of points) if (ok(q.x / cs, q.y / cs)) food.push([q.x / cs, q.y / cs]);
    const foodCells = [], nearFood = new Uint8Array(NC); // food halos are left out of the percentile below
    for (const [fx, fy] of food)
      for (let dj = -6; dj <= 6; dj++)
        for (let di = -6; di <= 6; di++) {
          const i = Math.floor(fx) + di, j = Math.floor(fy) + dj;
          if (di * di + dj * dj <= 36 && i >= 0 && j >= 0 && i < gw && j < gh) nearFood[j * gw + i] = 1;
        }
    for (const [fx, fy] of food)
      for (let dj = -2; dj <= 2; dj++)
        for (let di = -2; di <= 2; di++) {
          if (di * di + dj * dj > 5) continue;
          const i = Math.floor(fx) + di, j = Math.floor(fy) + dj;
          if (i >= 0 && j >= 0 && i < gw && j < gh && mask[j * gw + i]) foodCells.push(j * gw + i);
        }

    // ---- Simulation ----
    let trail = new Float32Array(NC), tmp = new Float32Array(NC);
    const SA = (p.sensorA * Math.PI) / 180, RA = (p.turnA * Math.PI) / 180, DEP = 5, keep = 1 - Math.min(0.9, Math.max(0, p.decay));
    const sense = (x, y, h) => {
      const i = Math.floor(x + Math.cos(h) * SD), j = Math.floor(y + Math.sin(h) * SD);
      return i >= 0 && j >= 0 && i < gw && j < gh ? trail[j * gw + i] : -1;
    };
    const steps = Math.max(1, Math.min(3000, Math.round(p.steps)));
    for (let s = 0; s < steps; s++) {
      for (let a = 0; a < NA; a++) {
        const x = ax[a], y = ay[a];
        let h = ah[a];
        const F = sense(x, y, h), FL = sense(x, y, h - SA), FR = sense(x, y, h + SA);
        if (F >= FL && F >= FR) { /* keep heading */ }
        else if (F < FL && F < FR) h += rand() < 0.5 ? -RA : RA;
        else if (FL > FR) h -= RA;
        else h += RA;
        const nx = x + Math.cos(h), ny = y + Math.sin(h);
        const c0 = Math.floor(y) * gw + Math.floor(x), c1 = Math.floor(ny) * gw + Math.floor(nx);
        if (ok(nx, ny) && (c1 === c0 || !occ[c1])) { occ[c0] = 0; occ[c1] = 1; ax[a] = nx; ay[a] = ny; trail[c1] += DEP; }
        else h = rand() * 2 * Math.PI; // blocked by the rim or another agent: pick a new heading, as in Jones's model
        ah[a] = h;
      }
      for (const c of foodCells) trail[c] += DEP * p.foodStr;
      blur(trail, tmp, mask, gw, gh);
      for (let c = 0; c < NC; c++) tmp[c] *= keep;
      [trail, tmp] = [tmp, trail];
    }

    // ---- Threshold against a high percentile of the (twice blurred) trail ----
    blur(trail, tmp, mask, gw, gh);
    blur(tmp, trail, mask, gw, gh);
    const vals = [];
    for (let c = 0; c < NC; c++) if (mask[c] && !nearFood[c]) vals.push(trail[c]);
    vals.sort((u, v) => u - v);
    const top = vals[Math.floor(vals.length * 0.97)] || 1;
    if (!(top > 0)) return out;
    const th = Math.max(0.01, p.thresh);
    const bin = new Uint8Array(NC);
    for (let c = 0; c < NC; c++) bin[c] = mask[c] && trail[c] / top >= th ? 1 : 0;

    // Drop specks: 4-connected components smaller than a few sensor lengths of vein.
    {
      const lab = new Int32Array(NC).fill(-1), minArea = Math.max(8, SD * 3);
      const stack = [];
      for (let c0 = 0; c0 < NC; c0++) {
        if (!bin[c0] || lab[c0] >= 0) continue;
        const comp = [];
        lab[c0] = c0; stack.push(c0);
        while (stack.length) {
          const c = stack.pop(); comp.push(c);
          const i = c % gw, j = (c / gw) | 0;
          for (const [ii, jj] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
            if (ii < 0 || jj < 0 || ii >= gw || jj >= gh) continue;
            const n = jj * gw + ii;
            if (bin[n] && lab[n] < 0) { lab[n] = c0; stack.push(n); }
          }
        }
        if (comp.length < minArea) for (const c of comp) bin[c] = 0;
      }
    }

    // ---- Zhang–Suen thinning to a one-cell skeleton ----
    const at = (i, j) => (i >= 0 && j >= 0 && i < gw && j < gh ? bin[j * gw + i] : 0);
    for (let changed = true, iter = 0; changed && iter < 200; iter++) {
      changed = false;
      for (let pass = 0; pass < 2; pass++) {
        const del = [];
        for (let j = 0; j < gh; j++)
          for (let i = 0; i < gw; i++) {
            if (!bin[j * gw + i]) continue;
            const n = [at(i, j - 1), at(i + 1, j - 1), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), at(i - 1, j + 1), at(i - 1, j), at(i - 1, j - 1)];
            const b = n.reduce((s, v) => s + v, 0);
            if (b < 2 || b > 6) continue;
            let a = 0;
            for (let k = 0; k < 8; k++) if (!n[k] && n[(k + 1) % 8]) a++;
            if (a !== 1) continue;
            if (pass === 0 ? n[0] * n[2] * n[4] || n[2] * n[4] * n[6] : n[0] * n[2] * n[6] || n[0] * n[4] * n[6]) continue;
            del.push(j * gw + i);
          }
        if (del.length) { changed = true; for (const c of del) bin[c] = 0; }
      }
    }

    // ---- Trace the skeleton into edges between nodes (cells whose neighbour count isn't 2) ----
    const OFF = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const nbrs = (c) => {
      const i = c % gw, j = (c / gw) | 0, r = [];
      for (const [di, dj] of OFF) if (at(i + di, j + dj)) r.push((j + dj) * gw + i + di);
      return r;
    };
    const isNode = new Uint8Array(NC);
    for (let c = 0; c < NC; c++) if (bin[c] && nbrs(c).length !== 2) isNode[c] = 1;
    const used = new Uint8Array(NC), seen = new Set();
    let edges = [];
    const walk = (startNode, first) => {
      const path = [startNode, first];
      let prev = startNode, cur = first;
      while (!isNode[cur]) {
        used[cur] = 1;
        const ns = nbrs(cur).filter((n) => n !== prev && (isNode[n] ? n !== startNode || path.length > 2 : !used[n]));
        if (!ns.length) break;
        const nxt = ns.find((n) => isNode[n]) ?? ns[0];
        prev = cur; cur = nxt; path.push(cur);
      }
      return path;
    };
    for (let c = 0; c < NC; c++) {
      if (!isNode[c]) continue;
      for (const n of nbrs(c)) {
        if (isNode[n]) { const k = Math.min(c, n) + ',' + Math.max(c, n); if (!seen.has(k)) { seen.add(k); edges.push([c, n]); } continue; }
        if (used[n]) continue;
        edges.push(walk(c, n));
      }
    }
    for (let c = 0; c < NC; c++) { // pure loops with no node on them
      if (!bin[c] || isNode[c] || used[c]) continue;
      isNode[c] = 1;
      const ns = nbrs(c);
      const path = walk(c, ns[0]);
      if (path[path.length - 1] !== c) path.push(c);
      isNode[c] = 0;
      edges.push(path);
    }

    // ---- Prune spurs and short islands; "Loops only" strips every dead end ----
    const lenOf = (e) => { let L = 0; for (let k = 1; k < e.length; k++) { const a = e[k - 1], b = e[k]; L += Math.hypot((a % gw) - (b % gw), ((a / gw) | 0) - ((b / gw) | 0)); } return L * cs; };
    const pl = Math.max(0, p.prune);
    const prune = (list, loops) => {
      for (let pass = 0; pass < (loops ? 60 : 4); pass++) {
        const deg = new Map();
        for (const e of list) for (const c of [e[0], e[e.length - 1]]) deg.set(c, (deg.get(c) || 0) + 1);
        const keepE = list.filter((e) => {
          const d0 = deg.get(e[0]), d1 = deg.get(e[e.length - 1]);
          if (e[0] === e[e.length - 1]) return lenOf(e) >= pl * 2 + SD * cs;
          if (d0 > 1 && d1 > 1) return true;
          if (loops) return false;
          const L = lenOf(e);
          return d0 === 1 && d1 === 1 ? L >= Math.max(pl * 3, SD * cs * 2) : L >= pl;
        });
        if (keepE.length === list.length) break;
        list = keepE;
      }
      return list;
    };
    edges = prune(edges, false);
    if (p.loops) { const closed = prune(edges, true); if (closed.length) edges = closed; } // keep the tree if no loop survives
    // Drop connected pieces whose total vein length is tiny.
    {
      const parent = new Map();
      const find = (c) => { while (parent.get(c) !== c) { parent.set(c, parent.get(parent.get(c))); c = parent.get(c); } return c; };
      for (const e of edges) for (const c of [e[0], e[e.length - 1]]) if (!parent.has(c)) parent.set(c, c);
      for (const e of edges) { const a = find(e[0]), b = find(e[e.length - 1]); if (a !== b) parent.set(a, b); }
      const tot = new Map();
      for (const e of edges) { const r = find(e[0]); tot.set(r, (tot.get(r) || 0) + lenOf(e)); }
      const minTot = Math.max(pl * 3, SD * cs * 3);
      edges = edges.filter((e) => tot.get(find(e[0])) >= minTot);
    }

    // Join edges that meet end to end at a joint left with only two veins, so no cap bumps sit mid-vein.
    for (let merged = true; merged;) {
      merged = false;
      const inc = new Map();
      edges.forEach((e, k) => { for (const c of [e[0], e[e.length - 1]]) { if (!inc.has(c)) inc.set(c, []); inc.get(c).push(k); } });
      const gone = new Set();
      for (const [c, ks] of inc) {
        if (ks.length !== 2 || ks[0] === ks[1] || gone.has(ks[0]) || gone.has(ks[1])) continue;
        let a = edges[ks[0]], b = edges[ks[1]];
        if (a[a.length - 1] !== c) a = a.slice().reverse();
        if (b[0] !== c) b = b.slice().reverse();
        edges[ks[0]] = a.concat(b.slice(1));
        gone.add(ks[0]); gone.add(ks[1]); // both ends changed: re-index next round
        edges[ks[1]] = null;
        merged = true;
      }
      edges = edges.filter(Boolean);
    }

    // ---- Strokes: smoothed edge polylines, width from trail strength ----
    const wOf = (c) => { const t = Math.max(0, Math.min(1, (trail[c] / top - th) / Math.max(0.05, 1 - th))); return minR + (maxR - minR) * Math.sqrt(t); };
    for (const e of edges) {
      const closed = e[0] === e[e.length - 1] && e.length > 3;
      let pts = e.map((c) => [((c % gw) + 0.5) * cs, (((c / gw) | 0) + 0.5) * cs]);
      let r = e.map(wOf);
      for (let pass = 0; pass < 12; pass++) {
        const q = pts.map((v) => v.slice()), rq = r.slice(), n = pts.length;
        for (let k = 0; k < n; k++) {
          const end = k === 0 || k === n - 1;
          if (end && !closed) continue;
          const a = end ? n - 2 : k - 1, b = end ? 1 : k + 1;
          q[k] = [0.25 * pts[a][0] + 0.5 * pts[k][0] + 0.25 * pts[b][0], 0.25 * pts[a][1] + 0.5 * pts[k][1] + 0.25 * pts[b][1]];
          rq[k] = 0.25 * r[a] + 0.5 * r[k] + 0.25 * r[b];
        }
        if (closed) { q[n - 1] = q[0].slice(); rq[n - 1] = rq[0]; }
        pts = q; r = rq;
      }
      // Widths swell and thin slowly: a long running average, pulled halfway toward the vein's mean.
      {
        const n = r.length, W = 6, mean = r.reduce((u, v) => u + v, 0) / n, rs = r.slice();
        for (let k = 0; k < n; k++) {
          let sum = 0, cnt = 0;
          for (let d = -W; d <= W; d++) { const m = closed ? (((k + d) % (n - 1)) + (n - 1)) % (n - 1) : Math.max(0, Math.min(n - 1, k + d)); sum += r[m]; cnt++; }
          rs[k] = Math.max(minR, 0.5 * (sum / cnt) + 0.5 * mean);
        }
        if (closed) rs[n - 1] = rs[0];
        r = rs;
      }
      // Thin to about one point per 2 cells, keeping both ends.
      if (pts.length > 4) {
        const P = [], Rr = [];
        for (let k = 0; k < pts.length; k++) if (k % 2 === 0 || k === pts.length - 1) { P.push(pts[k]); Rr.push(r[k]); }
        pts = P; r = Rr;
      }
      if (pts.length === 1) out.blobs.push({ x: pts[0][0], y: pts[0][1], r: r[0] });
      else out.strokes.push({ pts, r });
    }
    // Food sources become round nodes the veins run into (only where a vein reaches them).
    const nodeR = Math.max(maxR, p.nodeW / 2);
    if (p.nodeW > 0) for (const [fx, fy] of food) {
      const x = (fx) * cs, y = (fy) * cs;
      if (out.strokes.some((st) => st.pts.some((q) => Math.hypot(q[0] - x, q[1] - y) < nodeR + 3 * cs))) out.blobs.push({ x, y, r: nodeR });
    }
    out.count = edges.length;
    return out;
  }
})();
