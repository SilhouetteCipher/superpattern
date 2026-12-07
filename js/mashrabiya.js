// Mashrabiya: the turned-wood lattice of Cairene window screens. The joiner turns short spindles on a lathe into
// a bead-and-reel profile — fat beads separated by thin necks — and plugs them into turned balls at the joints,
// so the lattice reads as strings of beads rather than flat strips. Here every span of a lattice (square,
// diagonal "maymoun", three-way, or kanaysi — long upright balusters tied by rails every few cells) becomes a
// stroke whose per-point radius follows that turned profile: a neck radius, beads of sin^k shape, an envelope
// that swells the middle beads, and an alternate-bead ratio for the classic big/small bead-and-reel rhythm.
// A share of spans can be left as plain dowels, field points fatten the beads, and an optional frame bar
// closes the panel. Bead and ball sizes are clamped against the lattice pitch so every opening stays open.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // Liang–Barsky: the parameter range [t0, t1] of P→Q inside the rectangle, or null.
  function clipSeg(P, Q, x0, y0, x1, y1) {
    const dx = Q[0] - P[0], dy = Q[1] - P[1];
    let t0 = 0, t1 = 1;
    const tests = [[-dx, P[0] - x0], [dx, x1 - P[0]], [-dy, P[1] - y0], [dy, y1 - P[1]]];
    for (const [pp, q] of tests) {
      if (Math.abs(pp) < 1e-12) { if (q < 0) return null; continue; }
      const r = q / pp;
      if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return t1 - t0 > 1e-6 ? [t0, t1] : null;
  }

  SP.generators.mashrabiya = {
    id: 'mashrabiya',
    name: 'Mashrabiya',
    board: true,
    schema: [
      { group: 'Lattice' },
      { key: 'lattice', label: 'Lattice', type: 'select', def: 'diagonal', options: [['square', 'Square'], ['diagonal', 'Diagonal (maymoun)'], ['three', 'Three-way'], ['kanaysi', 'Kanaysi balusters']] },
      { key: 'pitch', label: 'Pitch (mm)', min: 6, max: 60, step: 0.5, def: 16, rand: [11, 24] },
      { key: 'tieEvery', label: 'Kanaysi rail every', min: 2, max: 8, step: 1, def: 3, int: true, rand: [2, 5] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 6 },
      { key: 'frame', label: 'Frame bar (mm)', min: 0, max: 16, step: 0.1, def: 4, rand: [0, 6] },
      { group: 'Turning' },
      { key: 'neck', label: 'Neck width (mm)', min: 0.6, max: 6, step: 0.05, def: 1.4, rand: [1, 2] },
      { key: 'bead', label: 'Bead width (mm)', min: 0.6, max: 20, step: 0.1, def: 5, rand: [3.2, 7] },
      { key: 'beads', label: 'Beads per span', min: 1, max: 6, step: 1, def: 3, int: true, rand: [1, 4] },
      { key: 'roundness', label: 'Bead fullness', min: 0.3, max: 3, step: 0.05, def: 0.8, rand: [0.5, 1.6] },
      { key: 'reel', label: 'Alternate bead', min: 0.2, max: 1, step: 0.01, def: 0.55, rand: [0.35, 1] },
      { key: 'swell', label: 'Middle swell', min: 0, max: 1, step: 0.01, def: 0.35, rand: [0, 0.7] },
      { group: 'Joints' },
      { key: 'ball', label: 'Ball width (mm)', min: 0, max: 24, step: 0.1, def: 5.6, rand: [3, 8] },
      { key: 'plain', label: 'Plain dowel share', min: 0, max: 1, step: 0.01, def: 0, rand: [0, 0.3] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { key: 'fieldGain', label: 'Field → bead size', min: -1, max: 1, step: 0.01, def: 0.5 },
      { key: 'fillet', label: 'Fillet / fuse', min: 0.05, max: 4, step: 0.01, def: 0.6, rand: [0.3, 1.2] },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const out = { strokes: [], blobs: [], dots: [] };
      const fv = (x, y) => (points.length ? fieldAt(x, y) : 0);
      const rand = rng(p.seed * 2654435761 + 11);
      const F = Math.max(0, p.frame);
      const m = clamp(p.margin + F / 2, 0, Math.min(B.w, B.h) / 2 - 5);
      const x0 = m, y0 = m, x1 = B.w - m, y1 = B.h - m, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const s = Math.max(4, p.pitch);
      const lat = p.lattice;
      // Gaps between neighbouring beads and balls must stay open: limit radii by the lattice's tightest spot.
      const room = lat === 'three' ? 0.22 : 0.36;
      const rNeck = clamp(p.neck / 2, 0.3, s * 0.12);
      const rBeadMax = Math.max(rNeck, Math.min(p.bead / 2, s * room));
      const rBall = Math.min(p.ball / 2, s * (lat === 'three' ? 0.3 : 0.42));
      const k = Math.max(1, Math.round(p.tieEvery));

      // Lattice: nodes (with balls) and spans between them, generated around the panel centre.
      const nodes = [], spans = [];
      const span = Math.hypot(x1 - x0, y1 - y0) / 2 + 2 * s;
      if (lat === 'three') {
        const h = (s * Math.sqrt(3)) / 2;
        const V = (a, b) => [cx + (a + b / 2) * s, cy + b * h];
        const nb = Math.ceil(span / h) + 1, na = Math.ceil(span / s) + nb;
        for (let b = -nb; b <= nb; b++)
          for (let a = -na; a <= na; a++) {
            const P = V(a, b);
            if (Math.abs(P[0] - cx) > span || Math.abs(P[1] - cy) > span) continue;
            nodes.push(P);
            spans.push([P, V(a + 1, b)], [P, V(a, b + 1)], [P, V(a - 1, b + 1)]);
          }
      } else {
        const rot = lat === 'diagonal' ? 45 * D2R : 0, cr = Math.cos(rot), sr = Math.sin(rot);
        const V = (i, j) => [cx + (i * cr - j * sr) * s, cy + (i * sr + j * cr) * s];
        const n = Math.ceil(span / s) + 1;
        // Kanaysi rails sit on rows j ≡ 0 (mod k), with the middle rail through the centre.
        const rail = (j) => lat !== 'kanaysi' || ((j % k) + k) % k === 0;
        for (let j = -n; j <= n; j++)
          for (let i = -n; i <= n; i++) {
            const P = V(i, j);
            if (rail(j)) { nodes.push(P); spans.push([P, V(i + 1, j)]); }
            spans.push([P, V(i, j + 1)]);
          }
      }

      // One turned spindle per span: beads of sin^k shape between necks, big/small alternating, middle swelled.
      const nb = Math.max(1, Math.round(p.beads)), per = 10, M = nb * per;
      const fullness = clamp(p.roundness, 0.3, 3);
      let count = 0;
      for (const [P, Q] of spans) {
        const c = clipSeg(P, Q, x0, y0, x1, y1);
        if (!c) continue;
        const plain = p.plain > 0 && rand() < p.plain;
        const mx = (P[0] + Q[0]) / 2, my = (P[1] + Q[1]) / 2;
        const gain = clamp(1 + p.fieldGain * fv(mx, my), 0.3, 1.6);
        const pts = [], r = [];
        const i0 = Math.floor(c[0] * M), i1 = Math.ceil(c[1] * M);
        for (let i = i0; i <= i1; i++) {
          const t = clamp(i / M, c[0], c[1]);
          const u = t * nb, bi = Math.min(nb - 1, Math.floor(u)), f = u - bi;
          const env = 1 - p.swell * (1 - Math.sin(Math.PI * t));
          const big = Math.floor(Math.abs(2 * bi - (nb - 1)) / 2) % 2 === 0 ? 1 : p.reel; // middle bead(s) big
          const amp = plain ? 0 : Math.max(0, Math.min(rBeadMax, rBeadMax * gain) * env * big - rNeck);
          pts.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]);
          r.push(rNeck + amp * Math.pow(Math.sin(Math.PI * f), fullness));
        }
        if (pts.length >= 2) { out.strokes.push({ pts, r }); count++; }
      }
      // Turned balls at the joints that lie inside the panel.
      if (rBall > rNeck) for (const N of nodes) if (N[0] >= x0 - 1e-6 && N[0] <= x1 + 1e-6 && N[1] >= y0 - 1e-6 && N[1] <= y1 + 1e-6) out.blobs.push({ x: N[0], y: N[1], r: rBall });
      // Frame bar along the panel edge, through the clipped spindle ends.
      if (F > 0) {
        const fr = Math.max(0.3, F / 2);
        const ring = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
        for (let i = 0; i < 4; i++) out.strokes.push({ pts: [ring[i], ring[i + 1]], r: [fr, fr] });
      }
      out.k = p.fillet;
      out.count = count;
      return out;
    },
  };
})();
