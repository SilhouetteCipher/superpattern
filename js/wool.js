// Wool Threads: Frei Otto's wet wool-thread experiments for "optimised path systems" (IL Stuttgart, 1980s–90s).
// Otto tied woollen threads between pins on a ring, each a little longer than the straight line it spans, then dipped
// the frame in water. Surface tension pulls neighbouring wet threads together; where they touch they zip into a
// thicker strand and stay joined, and the spare length (slack) runs out, so the tangle settles into a branching
// network of merged bundles around rounded open cells, a physical computer for short path systems.
// This generator re-runs the experiment as a small position-based simulation. Anchors sit on a ring (an ellipse),
// round the frame (a rounded rectangle that follows the board), or scattered inside it; each thread joins two anchors
// (Pairing sets how far round the ring its partner is; in Scattered mode each node links to its three nearest). Threads
// are chains of points whose segments may shorten but never stretch past their rest length, which is the straight span
// plus Slack. Every step each free point is drawn toward the points of other threads within the Capture radius by
// Cohesion; points that come closer than about a thread width are zipped together for good (a union–find group that
// moves as one), and the length limit pulls everything taut again. Field points add nodes in Scattered mode.
// For CAD each thread becomes a tapered stroke whose width grows with the number of threads zipped into its bundle
// (Swell is the exponent on that count, capped at Max width), smoothed, with pins at the anchors and an optional rim.
// Results are memoised so the simulation only reruns when a parameter, the board or the field points change.
(function () {
  const SP = (window.SP = window.SP || {});
  const MAX_POINTS = 9000;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  let memoKey = '', memoOut = null;

  SP.generators.wool = {
    id: 'wool',
    name: 'Wool Threads',
    board: true,
    schema: [
      { group: 'Frame' },
      { key: 'layout', label: 'Anchors', type: 'select', def: 'ring', options: [['ring', 'Ring'], ['frame', 'Frame edge'], ['scatter', 'Scattered nodes']] },
      { key: 'anchors', label: 'Anchor count', min: 6, max: 120, step: 1, def: 40, int: true, rand: [20, 64] },
      { key: 'spread', label: 'Pairing (ring/frame)', min: 0.1, max: 0.5, step: 0.01, def: 0.42, rand: [0.22, 0.5] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 8 },
      { key: 'rim', label: 'Rim width (mm)', min: 0, max: 8, step: 0.1, def: 2.4, rand: [0, 3.5] },
      { key: 'pin', label: 'Pin size (mm)', min: 0, max: 12, step: 0.1, def: 3.6, rand: [0, 5] },
      { group: 'Threads' },
      { key: 'slack', label: 'Slack', min: 0, max: 0.3, step: 0.005, def: 0.08, rand: [0.03, 0.16] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { group: 'Wetting' },
      { key: 'capture', label: 'Capture radius (mm)', min: 2, max: 20, step: 0.1, def: 7, rand: [4, 11] },
      { key: 'cohesion', label: 'Cohesion', min: 0.05, max: 1, step: 0.01, def: 0.35, rand: [0.2, 0.6] },
      { key: 'iters', label: 'Steps', min: 20, max: 600, step: 10, def: 220, int: true, rand: [120, 320] },
      { group: 'Body' },
      { key: 'width', label: 'Thread width (mm)', min: 0.6, max: 4, step: 0.05, def: 1.2, rand: [0.9, 1.8] },
      { key: 'swell', label: 'Bundle swell', min: 0, max: 1, step: 0.01, def: 0.5, rand: [0.3, 0.7] },
      { key: 'maxW', label: 'Max width (mm)', min: 1, max: 14, step: 0.1, def: 6, rand: [3.5, 8] },
      { key: 'fillet', label: 'Fillet', min: 0.05, max: 3, step: 0.01, def: 0.8, rand: [0.4, 1.4] },
    ],

    generateBoard(p, ctx) {
      const { board: B, points } = ctx;
      const key = JSON.stringify([p, B.w, B.h, (points || []).map((q) => [q.x, q.y])]);
      if (key === memoKey && memoOut) return memoOut;
      const out = spin(p, B, points || []);
      memoKey = key;
      memoOut = out;
      return out;
    },
  };

  // Closed outline of the frame, shrunk by `inset` mm, as a dense polygon (first point not repeated).
  function outline(p, B, inset) {
    const m = Math.max(0, p.margin) + inset;
    const cx = B.w / 2, cy = B.h / 2, hx = B.w / 2 - m, hy = B.h / 2 - m;
    if (hx < 4 || hy < 4) return null;
    const pts = [];
    if (p.layout === 'ring') {
      for (let i = 0; i < 240; i++) { const a = (i / 240) * 2 * Math.PI; pts.push([cx + hx * Math.cos(a), cy + hy * Math.sin(a)]); }
    } else {
      const cr = Math.max(0.5, Math.min(hx, hy, 14 - inset));
      const corners = [[hx - cr, hy - cr, 0], [-(hx - cr), hy - cr, 1], [-(hx - cr), -(hy - cr), 2], [hx - cr, -(hy - cr), 3]];
      for (const [ox, oy, q] of corners) {
        for (let i = 0; i <= 12; i++) { const a = (q + i / 12) * Math.PI / 2; pts.push([cx + ox + cr * Math.cos(a), cy + oy + cr * Math.sin(a)]); }
      }
    }
    return pts;
  }

  // Point at fraction t (0..1) of the outline's perimeter.
  function along(poly, t) {
    const n = poly.length, cum = [0];
    for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const L = cum[n], s = (((t % 1) + 1) % 1) * L;
    let i = 0;
    while (i < n - 1 && cum[i + 1] < s) i++;
    const a = poly[i], b = poly[(i + 1) % n], u = (s - cum[i]) / Math.max(1e-9, cum[i + 1] - cum[i]);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  }

  function spin(p, B, fieldPts) {
    const rand = rng(p.seed * 2654435761 + 41);
    const w = Math.max(0.3, p.width / 2), maxR = Math.max(w, p.maxW / 2);
    const rimR = p.rim > 0 ? Math.max(0.5, p.rim / 2) : 0;
    const pinR = Math.max(0, p.pin / 2);
    const out = { strokes: [], blobs: [], count: 0, k: p.fillet || 0.3 };
    const poly = outline(p, B, rimR);
    if (!poly) return out;
    if (rimR) out.strokes.push({ pts: [...poly, poly[0]], r: poly.map(() => rimR).concat(rimR) });

    // ---- Anchors and the threads between them ----
    const N = Math.max(3, Math.round(p.anchors));
    const anchors = [], pairs = [], seen = new Set();
    const addPair = (i, j) => {
      if (i === j) return;
      const k = i < j ? i + ',' + j : j + ',' + i;
      if (!seen.has(k)) { seen.add(k); pairs.push([i, j]); }
    };
    if (p.layout === 'scatter') {
      const m = Math.max(0, p.margin) + 2 * rimR + Math.max(pinR, w) + 2;
      const x0 = m, y0 = m, x1 = B.w - m, y1 = B.h - m;
      if (x1 - x0 < 8 || y1 - y0 < 8) return out;
      const d0 = 0.7 * Math.sqrt(((x1 - x0) * (y1 - y0)) / N);
      for (const q of fieldPts) if (q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1) anchors.push([q.x, q.y]);
      // Mitchell's best-candidate sampling: an even scatter of exactly N seeded nodes.
      for (let n = 0; n < N; n++) {
        let best = null, bd = -1;
        for (let c = 0; c < 16; c++) {
          const x = x0 + rand() * (x1 - x0), y = y0 + rand() * (y1 - y0);
          let d = Infinity;
          for (const a of anchors) d = Math.min(d, Math.hypot(a[0] - x, a[1] - y));
          if (d > bd) { bd = d; best = [x, y]; }
        }
        anchors.push(best);
      }
      // Each node links to its three nearest neighbours.
      anchors.forEach((a, i) => {
        const near = anchors.map((b, j) => [Math.hypot(b[0] - a[0], b[1] - a[1]), j]).filter((e) => e[1] !== i).sort((u, v) => u[0] - v[0]);
        for (let k = 0; k < Math.min(3, near.length); k++) if (near[k][0] < 3 * d0) addPair(i, near[k][1]);
      });
    } else {
      const ph = rand();
      for (let i = 0; i < N; i++) anchors.push(along(poly, (i + ph) / N));
      for (let i = 0; i < N; i++) {
        const off = Math.round(N * p.spread + (rand() - 0.5) * N * 0.16);
        addPair(i, (((i + Math.max(1, off)) % N) + N) % N);
      }
    }
    if (!pairs.length) return out;

    // ---- Thread chains: about 2 mm segments, rest length = straight span × (1 + slack) ----
    let totalLen = 0;
    for (const [i, j] of pairs) totalLen += Math.hypot(anchors[j][0] - anchors[i][0], anchors[j][1] - anchors[i][1]);
    const seg = Math.max(1.2, Math.min(p.capture / 3, (totalLen * (1 + p.slack)) / MAX_POINTS));
    const X = [], Y = [], T = [], I = [], pin = [], threads = [];
    for (let t = 0; t < pairs.length; t++) {
      const A = anchors[pairs[t][0]], Bp = anchors[pairs[t][1]];
      const dx = Bp[0] - A[0], dy = Bp[1] - A[1], L = Math.hypot(dx, dy);
      if (L < 1) continue;
      const M = Math.max(4, Math.ceil((L * (1 + p.slack)) / seg));
      const nx = -dy / L, ny = dx / L;
      const a1 = (rand() - 0.5) * L * Math.sqrt(p.slack) * 0.5, a2 = (rand() - 0.5) * L * Math.sqrt(p.slack) * 0.25;
      const idx = [];
      for (let k = 0; k <= M; k++) {
        const u = k / M, bow = a1 * Math.sin(Math.PI * u) + a2 * Math.sin(2 * Math.PI * u);
        idx.push(X.length);
        X.push(A[0] + dx * u + nx * bow); Y.push(A[1] + dy * u + ny * bow);
        T.push(threads.length); I.push(k); pin.push(k === 0 || k === M ? 1 : 0);
      }
      threads.push({ idx, rest: (L * (1 + p.slack)) / M });
    }
    const NP = X.length;
    if (!NP) return out;

    // ---- Simulation ----
    const Rc = Math.max(1, p.capture), Rc2 = Rc * Rc;
    const zipD = Math.max(0.4, 0.9 * w * 2), zip2 = zipD * zipD;
    const parent = new Int32Array(NP);
    for (let i = 0; i < NP; i++) parent[i] = i;
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const unite = (a, b) => { a = find(a); b = find(b); if (a !== b) { if (pin[b] && !pin[a]) parent[a] = b; else parent[b] = a; } };
    const gw = Math.ceil(B.w / Rc) + 1, gh = Math.ceil(B.h / Rc) + 1;
    const head = new Int32Array(gw * gh), next = new Int32Array(NP);
    const mx = new Float64Array(NP), my = new Float64Array(NP);
    const gx = new Float64Array(NP), gy = new Float64Array(NP), gn = new Float64Array(NP), gp = new Uint8Array(NP);
    const cellOf = (x, y) => Math.min(gh - 1, Math.max(0, Math.floor(y / Rc))) * gw + Math.min(gw - 1, Math.max(0, Math.floor(x / Rc)));
    const selfGap = Math.ceil((2 * Rc) / seg) + 1;
    const steps = Math.max(1, Math.round(p.iters));
    const coh = Math.max(0, Math.min(1, p.cohesion));
    const cm = Math.max(0, p.margin) + w, cx0 = cm, cy0 = cm, cx1 = B.w - cm, cy1 = B.h - cm;

    const snap = () => {
      gx.fill(0); gy.fill(0); gn.fill(0); gp.fill(0);
      for (let i = 0; i < NP; i++) {
        const r = find(i);
        if (pin[i]) { if (!gp[r]) { gp[r] = 1; gx[r] = 0; gy[r] = 0; gn[r] = 0; } }
        else if (gp[r]) continue;
        gx[r] += X[i]; gy[r] += Y[i]; gn[r]++;
      }
      for (let i = 0; i < NP; i++) {
        if (pin[i]) continue;
        const r = find(i);
        if (gn[r] > 1 || r !== i) { X[i] = gx[r] / gn[r]; Y[i] = gy[r] / gn[r]; }
      }
    };

    for (let it = 0; it < steps; it++) {
      // Cohesion: draw each free point toward nearby points of other threads; zip the ones that touch.
      head.fill(-1);
      for (let i = 0; i < NP; i++) { const c = cellOf(X[i], Y[i]); next[i] = head[c]; head[c] = i; }
      for (let a = 0; a < NP; a++) {
        mx[a] = 0; my[a] = 0;
        const xa = X[a], ya = Y[a];
        const ci = Math.min(gw - 1, Math.max(0, Math.floor(xa / Rc))), cj = Math.min(gh - 1, Math.max(0, Math.floor(ya / Rc)));
        let sx = 0, sy = 0, sw = 0;
        const ra = find(a);
        for (let dj = -1; dj <= 1; dj++) {
          const jj = cj + dj;
          if (jj < 0 || jj >= gh) continue;
          for (let di = -1; di <= 1; di++) {
            const ii = ci + di;
            if (ii < 0 || ii >= gw) continue;
            for (let b = head[jj * gw + ii]; b >= 0; b = next[b]) {
              if (b === a || (T[b] === T[a] && Math.abs(I[b] - I[a]) < selfGap)) continue;
              const ex = X[b] - xa, ey = Y[b] - ya, d2 = ex * ex + ey * ey;
              if (d2 >= Rc2) continue;
              if (d2 < zip2 && find(b) !== ra) unite(a, b);
              const wt = 1 - Math.sqrt(d2) / Rc;
              sx += wt * ex; sy += wt * ey; sw += wt;
            }
          }
        }
        if (sw > 0 && !pin[a]) { const f = (coh * 0.5) / Math.max(1, sw); mx[a] = sx * f; my[a] = sy * f; }
      }
      for (let a = 0; a < NP; a++) { X[a] += mx[a]; Y[a] += my[a]; }

      // Bending: a light smoothing along each thread so threads stay fair.
      for (const th of threads) {
        const id = th.idx;
        for (let k = 1; k < id.length - 1; k++) {
          const a = id[k - 1], c = id[k], b = id[k + 1];
          X[c] += 0.08 * ((X[a] + X[b]) / 2 - X[c]); Y[c] += 0.08 * ((Y[a] + Y[b]) / 2 - Y[c]);
        }
      }
      // Inextensible: no segment longer than its rest length.
      for (let pass = 0; pass < 4; pass++) {
        for (const th of threads) {
          const id = th.idx, L0 = th.rest;
          for (let k = 0; k + 1 < id.length; k++) {
            const a = id[k], b = id[k + 1];
            const ex = X[b] - X[a], ey = Y[b] - Y[a], d = Math.hypot(ex, ey);
            if (d <= L0 || d < 1e-9) continue;
            const pa = pin[a], pb = pin[b];
            if (pa && pb) continue;
            const c = (d - L0) / d, fa = pa ? 0 : pb ? 1 : 0.5, fb = pb ? 0 : pa ? 1 : 0.5;
            X[a] += ex * c * fa; Y[a] += ey * c * fa; X[b] -= ex * c * fb; Y[b] -= ey * c * fb;
          }
        }
      }
      // Keep free points inside the frame.
      for (let a = 0; a < NP; a++) {
        if (pin[a]) continue;
        X[a] = Math.min(cx1, Math.max(cx0, X[a])); Y[a] = Math.min(cy1, Math.max(cy0, Y[a]));
      }
      snap();
    }

    // ---- Bundle size: distinct threads zipped into each point's group ----
    const groupThreads = new Map();
    for (let i = 0; i < NP; i++) {
      const r = find(i);
      if (!groupThreads.has(r)) groupThreads.set(r, new Set());
      groupThreads.get(r).add(T[i]);
    }
    const sw = Math.max(0, p.swell);

    // ---- Strokes ----
    for (const th of threads) {
      const id = th.idx, n = id.length;
      let pts = id.map((i) => [X[i], Y[i]]);
      let r = id.map((i) => Math.min(maxR, w * Math.pow(groupThreads.get(find(i)).size, sw)));
      for (let pass = 0; pass < 4; pass++) {
        const q = pts.map((v) => v.slice()), rq = r.slice();
        for (let k = 1; k < n - 1; k++) {
          q[k] = [0.25 * pts[k - 1][0] + 0.5 * pts[k][0] + 0.25 * pts[k + 1][0], 0.25 * pts[k - 1][1] + 0.5 * pts[k][1] + 0.25 * pts[k + 1][1]];
          rq[k] = 0.25 * r[k - 1] + 0.5 * r[k] + 0.25 * r[k + 1];
        }
        pts = q; r = rq;
      }
      // Drop points bunched closer than 0.3 mm (zipped runs can fold slack into a knot of points).
      const P = [pts[0]], Rr = [r[0]];
      for (let k = 1; k < n; k++) {
        const last = P[P.length - 1];
        if (k < n - 1 && Math.hypot(pts[k][0] - last[0], pts[k][1] - last[1]) < 0.3) { Rr[Rr.length - 1] = Math.max(Rr[Rr.length - 1], r[k]); continue; }
        P.push(pts[k]); Rr.push(r[k]);
      }
      if (P.length > 1) out.strokes.push({ pts: P, r: Rr });
    }
    if (pinR > 0) for (const a of anchors) out.blobs.push({ x: a[0], y: a[1], r: Math.max(pinR, w) });
    out.count = threads.length;
    return out;
  }
})();
