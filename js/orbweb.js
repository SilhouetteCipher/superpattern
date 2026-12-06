// Orb Web: the construction rule an orb-weaving spider follows, as described in the web-building studies of
// Zschokke & Vollrath and modelled in NetSpinner. It runs in a fixed order. First come anchor (bridge)
// threads out to the surroundings and a frame polygon strung between them. Then come radii from the hub to
// the frame, spaced around the circle with the spider's own irregularity, and a hub of tight turns. Last is
// the sticky capture spiral, laid from the outside in, one short thread from radius to radius. It starts
// a little way out from the hub (the free zone) and stops short of the frame. Where the frame comes close,
// the spiral cannot finish a turn, so it ends there (the "turn-backs" of a real web), which keeps every turn
// clear of the frame. Each capture thread sags between its two radii, which gives the web its scalloped
// look. Some spiders (Zygiella) leave an open sector with only a signal thread across it; the Notch option
// does that. The spiral can keep an even pitch (Archimedean) or follow the frame, its turns widening where
// the frame is far away. One web fills the board, or several smaller webs are scattered over it, each with
// its own frame. Everything is strokes, so the shared field fillets every junction and the holes between
// threads become closed, rounded cells.
(function () {
  const SP = (window.SP = window.SP || {});
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const MIN_R = 0.3; // narrowest thread half-width (mm): 0.6 mm wide

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Distance from (hx, hy) along direction a to a closed polygon (nearest hit), or Infinity.
  function rayHit(P, hx, hy, a) {
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = Infinity;
    for (let i = 0, n = P.length; i < n; i++) {
      const A = P[i], B = P[(i + 1) % n];
      const ex = B[0] - A[0], ey = B[1] - A[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const wx = A[0] - hx, wy = A[1] - hy;
      const t = (wx * ey - wy * ex) / den, u = (wx * dy - wy * dx) / den;
      if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.min(best, t);
    }
    return best;
  }

  // One web. `box` is the anchor boundary: a rectangle {x0,y0,x1,y1} or a circle {cx,cy,R}. Pushes strokes.
  function web(out, p, rand, hub, box, thick) {
    const [hx, hy] = hub;
    const N = Math.max(5, Math.round(p.radii));
    const nA = Math.max(3, Math.round(p.anchors));
    // Anchor points: one per sector around the hub, on the boundary, pulled in by a random amount.
    const toBound = (a) => {
      if (box.R) {
        // Circle centred near the hub: solve |h + t·d − c| = R.
        const dx = Math.cos(a), dy = Math.sin(a), wx = hx - box.cx, wy = hy - box.cy;
        const b = wx * dx + wy * dy, c = wx * wx + wy * wy - box.R * box.R;
        return -b + Math.sqrt(Math.max(0, b * b - c));
      }
      return rayHit([[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]], hx, hy, a);
    };
    const a0 = rand() * TAU, frame = [], bridges = [];
    for (let k = 0; k < nA; k++) {
      const a = a0 + ((k + 0.5 + (rand() - 0.5) * 0.4) * TAU) / nA;
      const L = toBound(a);
      const t = L * (1 - p.frameIn * (0.45 + 0.55 * rand()));
      frame.push([hx + t * Math.cos(a), hy + t * Math.sin(a)]);
      bridges.push([[hx + t * Math.cos(a), hy + t * Math.sin(a)], [hx + L * Math.cos(a), hy + L * Math.sin(a)]]);
    }
    const wF = Math.max(MIN_R, p.frameW / 2) * thick, wR = Math.max(MIN_R, p.radialW / 2) * thick, wS = Math.max(MIN_R, p.spiralW / 2) * thick;
    for (let k = 0; k < nA; k++) {
      out.strokes.push({ pts: [frame[k], frame[(k + 1) % nA]], r: [wF, wF] });
      if (p.bridges) out.strokes.push({ pts: bridges[k], r: [wF, wF] });
    }

    // Radii: even around the circle with jitter; their length is the distance to the frame.
    const ang = [], len = [];
    const r0 = rand() * TAU;
    for (let i = 0; i < N; i++) {
      const a = r0 + ((i + (rand() - 0.5) * p.irregular) * TAU) / N;
      ang.push(a);
      len.push(rayHit(frame, hx, hy, a));
    }
    // The notch: an open sector with one signal thread across its middle.
    const notchMid = r0 + Math.PI * 0.5 + (rand() - 0.5) * 0.6;
    const inNotch = (a) => p.notch && Math.abs(Math.atan2(Math.sin(a - notchMid), Math.cos(a - notchMid))) < (p.notchW * D2R) / 2;
    const hubR = Math.max(wR * 1.6, p.hubR);
    for (let i = 0; i < N; i++) {
      if (!isFinite(len[i])) continue;
      if (inNotch(ang[i])) continue;
      const a = ang[i], L = len[i];
      out.strokes.push({ pts: [[hx + hubR * 0.5 * Math.cos(a), hy + hubR * 0.5 * Math.sin(a)], [hx + L * Math.cos(a), hy + L * Math.sin(a)]], r: [wR * 1.15, wR] });
    }
    if (p.notch) {
      const L = rayHit(frame, hx, hy, notchMid);
      if (isFinite(L)) out.strokes.push({ pts: [[hx, hy], [hx + L * Math.cos(notchMid), hy + L * Math.sin(notchMid)]], r: [wS, wS] });
    }
    out.blobs.push({ x: hx, y: hy, r: hubR * 0.55 + wR });

    // Hub: a few tight rings joining the radii near the centre.
    const hubPitch = Math.max(2 * wS + 1.1, p.spacing * 0.35);
    for (let k = 1; k <= Math.round(p.hubTurns); k++) {
      const r = hubR * 0.5 + k * hubPitch;
      const pts = [], rr = [];
      for (let j = 0; j <= 48; j++) { const a = (j / 48) * TAU; pts.push([hx + r * Math.cos(a), hy + r * Math.sin(a)]); rr.push(wS); }
      out.strokes.push({ pts, r: rr });
    }

    // Capture spiral, outside in: the turn radius at each radius blends an even pitch with a pitch that
    // follows the frame, and each thread exists only if both its ends sit clear of the frame.
    const order = ang.map((a, i) => i).sort((i, j) => ((ang[i] - r0 + TAU * 4) % TAU) - ((ang[j] - r0 + TAU * 4) % TAU));
    const finite = len.filter(isFinite);
    if (!finite.length) return;
    const Lmean = finite.reduce((s, v) => s + v, 0) / finite.length;
    const rIn = hubR * 0.5 + Math.round(p.hubTurns) * hubPitch + p.freeZone;
    const pitch = Math.max(p.spacing, 2 * wS + 1.2);
    const turns = Math.max(1, Math.floor((Lmean * p.fill - rIn) / pitch));
    const edge = p.spacing * 0.5 + wF + wS;
    // Never closer than this between turns, so threads near a close frame end rather than crowd together.
    const minPitch = Math.max(2 * wS + 1.2, pitch * 0.6);
    const at = (i, u) => {
      const L = len[i];
      const local = Math.max(minPitch, pitch + ((L * p.fill - rIn) / turns - pitch) * p.follow);
      const r = rIn + u * local;
      return r <= L - edge && r >= rIn - 1e-6 ? r : null;
    };
    let run = null;
    const flush = () => { if (run && run.pts.length > 1) out.strokes.push(run); run = null; };
    for (let k = 0; k < turns + 2; k++) {
      for (let j = 0; j < N; j++) {
        const i = order[j], i2 = order[(j + 1) % N];
        const u1 = k + j / N, u2 = k + (j + 1) / N;
        const ra = at(i, u1), rb = at(i2, u2);
        let mid = ang[i2] - ang[i];
        mid = (mid + TAU * 4) % TAU;
        const aMid = ang[i] + mid / 2;
        if (ra === null || rb === null || inNotch(ang[i]) || inNotch(ang[i2]) || inNotch(aMid)) { flush(); continue; }
        const A = [hx + ra * Math.cos(ang[i]), hy + ra * Math.sin(ang[i])];
        const B = [hx + rb * Math.cos(ang[i2]), hy + rb * Math.sin(ang[i2])];
        // Sag: the thread bows toward the hub (positive) or away from it, a share of its own length.
        const seg = Math.hypot(B[0] - A[0], B[1] - A[1]);
        const rm = ((ra + rb) / 2) * Math.cos(mid / 2) - p.sag * seg;
        const C = [hx + rm * Math.cos(aMid), hy + rm * Math.sin(aMid)];
        if (!run) run = { pts: [A], r: [wS] };
        for (let s = 1; s <= 6; s++) {
          const t = s / 6, v = 1 - t;
          run.pts.push([v * v * A[0] + 2 * v * t * C[0] + t * t * B[0], v * v * A[1] + 2 * v * t * C[1] + t * t * B[1]]);
          run.r.push(wS);
        }
      }
    }
    flush();
  }

  SP.generators.orbweb = {
    id: 'orbweb',
    name: 'Orb Web',
    board: true,
    schema: [
      { group: 'Webs' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'single', options: [['single', 'One web'], ['scatter', 'Scattered webs']] },
      { key: 'webs', label: 'Webs', min: 2, max: 9, step: 1, def: 4, int: true, rand: [3, 6], show: (o) => o.layout === 'scatter' },
      { key: 'hubShift', label: 'Hub above centre', min: -0.4, max: 0.4, step: 0.01, def: 0.12, rand: [-0.05, 0.25] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 4 },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 11, int: true, rand: [1, 9999] },
      { group: 'Frame & radii' },
      { key: 'anchors', label: 'Frame anchors', min: 3, max: 9, step: 1, def: 5, int: true, rand: [3, 7] },
      { key: 'frameIn', label: 'Frame pulled in', min: 0, max: 0.5, step: 0.01, def: 0.22, rand: [0.08, 0.35] },
      { key: 'bridges', label: 'Anchor threads', type: 'bool', def: true },
      { key: 'radii', label: 'Radii', min: 8, max: 48, step: 1, def: 24, int: true, rand: [14, 34] },
      { key: 'irregular', label: 'Radius jitter', min: 0, max: 0.8, step: 0.01, def: 0.35, rand: [0.1, 0.6] },
      { group: 'Spiral' },
      { key: 'spacing', label: 'Turn spacing (mm)', min: 2.5, max: 20, step: 0.1, def: 6, rand: [4, 9] },
      { key: 'follow', label: 'Follow frame', min: 0, max: 1, step: 0.01, def: 0.6, rand: [0, 1] },
      { key: 'fill', label: 'Reach toward frame', min: 0.5, max: 1, step: 0.01, def: 0.92, rand: [0.8, 0.98] },
      { key: 'sag', label: 'Thread sag', min: -0.3, max: 0.3, step: 0.01, def: 0.1, rand: [-0.05, 0.2] },
      { key: 'freeZone', label: 'Free zone (mm)', min: 0, max: 30, step: 0.5, def: 7, rand: [3, 12] },
      { key: 'hubR', label: 'Hub size (mm)', min: 1, max: 15, step: 0.1, def: 4, rand: [2.5, 6] },
      { key: 'hubTurns', label: 'Hub turns', min: 0, max: 5, step: 1, def: 2, int: true, rand: [0, 3] },
      { key: 'notch', label: 'Open sector', type: 'bool', def: false },
      { key: 'notchW', label: 'Sector width °', min: 15, max: 90, step: 1, def: 45, rand: [30, 60], show: (o) => o.notch },
      { group: 'Threads' },
      { key: 'frameW', label: 'Frame width (mm)', min: 0.6, max: 8, step: 0.05, def: 2.6, rand: [1.6, 3.6] },
      { key: 'radialW', label: 'Radius width (mm)', min: 0.6, max: 6, step: 0.05, def: 1.6, rand: [1.1, 2.2] },
      { key: 'spiralW', label: 'Spiral width (mm)', min: 0.6, max: 5, step: 0.05, def: 1.2, rand: [0.8, 1.7] },
      { key: 'fillet', label: 'Fillet', min: 0.05, max: 3, step: 0.01, def: 0.5, rand: [0.3, 0.9] },
      { key: 'fieldGain', label: 'Points → thicker', min: -1, max: 1, step: 0.01, def: 0.4 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const out = { strokes: [], blobs: [], dots: [], k: p.fillet, count: 0 };
      const rand = rng(p.seed * 2654435761);
      const mg = Math.max(0, Math.min(p.margin, Math.min(B.w, B.h) / 2 - 10));
      const box = { x0: mg, y0: mg, x1: B.w - mg, y1: B.h - mg };
      const thickAt = (x, y) => (points.length && p.fieldGain ? Math.max(0.5, 1 + p.fieldGain * fieldAt(x, y)) : 1);
      if (p.layout !== 'scatter') {
        const W = box.x1 - box.x0, H = box.y1 - box.y0;
        // y grows downward on the board, so "above centre" is a smaller y.
        const hub = [box.x0 + W * (0.5 + (rand() - 0.5) * 0.08), box.y0 + H * (0.5 - p.hubShift * 0.5)];
        web(out, p, rand, hub, box, thickAt(hub[0], hub[1]));
        out.count = 1;
        return out;
      }
      // Scattered webs: dart-throw hub positions, largest free circles first, each web inside its own circle.
      const want = Math.max(2, Math.round(p.webs)), circles = [];
      const minR = Math.max(18, Math.min(B.w, B.h) * 0.1);
      for (let n = 0; n < want; n++) {
        let best = null;
        for (let t = 0; t < 300; t++) {
          const x = box.x0 + rand() * (box.x1 - box.x0), y = box.y0 + rand() * (box.y1 - box.y0);
          let r = Math.min(x - box.x0, box.x1 - x, y - box.y0, box.y1 - y);
          for (const c of circles) r = Math.min(r, Math.hypot(x - c.cx, y - c.cy) - c.R - 1.5);
          if (r >= minR && (!best || r > best.R)) best = { cx: x, cy: y, R: r };
        }
        if (!best) break;
        best.R = Math.min(best.R, (Math.min(B.w, B.h) * 0.62) / Math.sqrt(want) * (0.8 + 0.4 * rand()));
        circles.push(best);
      }
      for (const c of circles) {
        const hub = [c.cx, c.cy - c.R * p.hubShift * 0.5];
        // A smaller web gets fewer radii, a slightly finer spiral and fewer hub turns, but the same threads.
        const f = Math.min(1, c.R / 60);
        const sub = Object.assign({}, p, { radii: Math.max(8, Math.round(p.radii * f)), spacing: p.spacing * Math.max(0.7, f), hubTurns: f < 0.5 ? 0 : p.hubTurns, freeZone: p.freeZone * Math.max(0.5, f) });
        web(out, sub, rand, hub, c, thickAt(hub[0], hub[1]));
      }
      out.count = circles.length;
      return out;
    },
  };
})();
