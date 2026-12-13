// Bargello: Florentine "flame stitch" needlepoint. Every stitch is a straight vertical bar spanning the same
// number of canvas threads (`len`, classically 4), and each column's stitch starts a few threads (`step`)
// higher or lower than its neighbour's. One stepped line, repeated straight down the canvas, makes the whole
// design: every colour band is that line thickened to one stitch length, so the bands nest exactly and their
// peaks and valleys stack into flames. The line is built from a profile: flame peaks (rising runs, with
// alternate peaks shorter), smooth Florentine waves, scalloped arches, or a seeded random walk; plateaus
// double the stitches at each crest the way bargello charts soften a point. Steps are capped below a stitch
// length so a band never comes apart. Four-way bargello (Dorothy Kaestner) mirrors the line into the four
// triangles of the canvas: the stitches turn to stand perpendicular to the nearest edge, the bands become
// concentric frames, and the peaks meet at the diagonals as chevrons, giving the kaleidoscope look.
// Relief reads: each colour band as one stepped ribbon (runs of equal columns merged into one rounded box,
// boxes extended by the corner radius under their neighbours so steps stay solid, concave steps filleted),
// or every stitch as its own rounded bar. "Every Nth band" keeps one colour of an N-colour repeat, so 2
// gives the classic two-tone read and 1 raises every band, separated by grooves. Board-filling; the plate
// respects the board's width and height. Field points widen the grooves.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_W = 0.6; // narrowest groove / ribbon (mm)

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function smin(a, b, k) { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function smax(a, b, k) { if (k <= 0) return Math.max(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
  // Rounded box between x0..x1, y0..y1 (corner radius r).
  function sdBox(x, y, x0, x1, y0, y1, r) {
    const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
    const rr = Math.max(0, Math.min(r, hx - 0.01, hy - 0.01));
    const qx = Math.abs(x - (x0 + x1) / 2) - hx + rr, qy = Math.abs(y - (y0 + y1) / 2) - hy + rr;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
  }
  const mod = (a, n) => ((a % n) + n) % n;

  // The stepped line: stitch offset (in canvas threads) for profile index j = 0..n-1.
  function profile(p, n, maxStep) {
    const c = new Array(n).fill(0);
    const rand = rng(Math.round(p.seed) * 7919 + 3);
    const step = Math.max(1, Math.round(p.step)), plat = Math.max(0, Math.round(p.plateau));
    if (p.profile === 'flame' || p.profile === 'random') {
      let j = 0, y = 0, m = 0;
      const push = (v) => { if (j < n) c[j++] = v; };
      while (j < n) {
        if (p.profile === 'flame') {
          const runs = m % 2 ? Math.max(1, Math.round(p.rise * p.alt)) : Math.max(1, Math.round(p.rise));
          for (let k = 0; k < runs; k++) { y -= step; push(y); }
          for (let k = 0; k < plat; k++) push(y);
          for (let k = 0; k < runs; k++) { y += step; push(y); }
          for (let k = 0; k < plat; k++) push(y);
          m++;
        } else {
          // Random walk, pulled back toward the start so it never drifts off the board.
          const s = Math.round((rand() * 2 - 1) * step - y * 0.04);
          y += s; push(y);
          if (plat && rand() < 0.15 * plat) push(y);
        }
      }
    } else {
      const per = Math.max(2, p.period), amp = p.amp;
      for (let j = 0; j < n; j++) {
        const t = j / per;
        if (p.profile === 'wave') c[j] = Math.round(amp * Math.sin(2 * Math.PI * t));
        else { const f = t - Math.floor(t); c[j] = -Math.round(amp * Math.sqrt(Math.max(0, 1 - (2 * f - 1) * (2 * f - 1)))); }
      }
    }
    // Cap every step below a stitch length (minus the groove) so each band stays one connected ribbon.
    for (let j = 1; j < n; j++) c[j] = Math.min(c[j - 1] + maxStep, Math.max(c[j - 1] - maxStep, c[j]));
    return c;
  }

  let cache = { key: null };

  SP.generators.bargello = {
    id: 'bargello',
    name: 'Bargello',
    board: true,
    schema: [
      { group: 'Canvas' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'linear', options: [['linear', 'Straight (flame bands)'], ['fourway', 'Four-way (mirrored frames)']] },
      { key: 'orient', label: 'Stitches', type: 'select', def: 'vertical', options: [['vertical', 'Vertical'], ['horizontal', 'Horizontal']], show: (o) => o.layout === 'linear' },
      { key: 'col', label: 'Column width (mm)', min: 3, max: 20, step: 0.1, def: 6, rand: [4.5, 9] },
      { key: 'unit', label: 'Thread step (mm)', min: 1, max: 8, step: 0.05, def: 2.5, rand: [1.8, 3.4] },
      { key: 'len', label: 'Stitch length (threads)', min: 2, max: 8, step: 1, def: 4, int: true, rand: [3, 5] },
      { group: 'Line' },
      { key: 'profile', label: 'Profile', type: 'select', def: 'flame', options: [['flame', 'Flame peaks'], ['wave', 'Florentine wave'], ['arch', 'Scalloped arches'], ['random', 'Random walk']] },
      { key: 'step', label: 'Step (threads)', min: 1, max: 4, step: 1, def: 2, int: true, rand: [1, 3], show: (o) => o.profile === 'flame' || o.profile === 'random' },
      { key: 'rise', label: 'Peak height (stitches)', min: 1, max: 14, step: 1, def: 5, int: true, rand: [3, 8], show: (o) => o.profile === 'flame' },
      { key: 'alt', label: 'Alternate peak', min: 0.1, max: 1, step: 0.01, def: 0.5, rand: [0.3, 1], show: (o) => o.profile === 'flame' },
      { key: 'plateau', label: 'Crest plateau', min: 0, max: 3, step: 1, def: 0, int: true, rand: [0, 2], show: (o) => o.profile === 'flame' || o.profile === 'random' },
      { key: 'amp', label: 'Amplitude (threads)', min: 1, max: 30, step: 0.5, def: 9, rand: [5, 14], show: (o) => o.profile === 'wave' || o.profile === 'arch' },
      { key: 'period', label: 'Period (columns)', min: 4, max: 60, step: 1, def: 16, int: true, rand: [10, 28], show: (o) => o.profile === 'wave' || o.profile === 'arch' },
      { key: 'mirror', label: 'Mirror about centre', type: 'bool', def: true, show: (o) => o.layout === 'linear' },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999], show: (o) => o.profile === 'random' },
      { group: 'Relief' },
      { key: 'draw', label: 'Draw', type: 'select', def: 'ribbons', options: [['ribbons', 'Bands as stepped ribbons'], ['stitches', 'Every stitch']] },
      { key: 'every', label: 'Every Nth band', min: 1, max: 4, step: 1, def: 2, int: true, rand: [1, 3] },
      { key: 'gap', label: 'Groove (mm)', min: 0.6, max: 6, step: 0.05, def: 1.4, rand: [1, 2.2] },
      { key: 'round', label: 'Corner round (mm)', min: 0, max: 5, step: 0.05, def: 1.2, rand: [0.6, 2] },
      { key: 'phase', label: 'Band phase', min: 0, max: 1, step: 0.01, def: 0, rand: [0, 1] },
      { key: 'mitre', label: 'Mitre groove (mm)', min: 0, max: 5, step: 0.05, def: 0, show: (o) => o.layout === 'fourway' },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 8 },
      { key: 'edgeRound', label: 'Outline corner (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'fillet', label: 'Edge fillet', min: 0.02, max: 3, step: 0.01, def: 0.4 },
      { key: 'fieldGain', label: 'Points → widen grooves', min: -2, max: 2, step: 0.01, def: 1 },
    ],

    generateBoard(p, ctx) {
      const { board: Bd, fieldAt, points } = ctx;
      const mg = Math.max(0, Math.min(p.margin, Math.min(Bd.w, Bd.h) / 2 - 5));
      const W = Bd.w - 2 * mg, H = Bd.h - 2 * mg, cx = Bd.w / 2, cy = Bd.h / 2, hw = W / 2, hh = H / 2;
      const four = p.layout === 'fourway';
      const horiz = !four && p.orient === 'horizontal';
      const unit = Math.max(0.5, p.unit), Bn = Math.max(2, Math.round(p.len)), band = Bn * unit;
      const gap = Math.max(MIN_W, Math.min(p.gap, band - MIN_W - 0.2, Math.max(1, p.col) - MIN_W - 0.2)), g2 = gap / 2;
      const r = Math.max(0, Math.min(p.round, (band - gap) / 2 - 0.05));
      const N = Math.max(1, Math.round(p.every));
      const ribbons = p.draw !== 'stitches';
      // Steps must leave at least MIN_W + r of overlap between neighbouring columns of one ribbon.
      const maxStep = Math.max(1, Math.min(Bn - 1, Math.floor((band - gap - MIN_W - r) / unit)));
      const ph = mod(p.phase, 1) * N * Bn;
      // Columns: linear centres a whole number of columns across the plate. Four-way counts columns from each
      // corner and snaps their width per edge pair so the edge centre lands on a column boundary (the "+"
      // where four stitches meet); the column past the centre is the mirror image of the one before it.
      const U = horiz ? H : W, V = horiz ? W : H;
      const snap = (half) => half / Math.max(1, Math.round(half / Math.max(1, p.col)));
      const quads = four
        ? [hw, hh].map((half) => { const col = snap(half); return { col, uOff: 0, n: Math.round(half / col), mirror: true, vMax: Infinity }; })
        : [(() => { const col = Math.max(1, p.col), n = Math.max(1, Math.floor(U / col)); return { col, uOff: (U - n * col) / 2, n, mirror: false, vMax: V }; })()];
      const ncol = Math.max(...quads.map((q) => q.n)) + 1;
      // Cells the plate edge cuts shorter than this are dropped (never a whole cell).
      const minKeep = Math.min(Math.max(1.2, 2 * r + 0.2), band - gap - 0.01);

      const key = JSON.stringify([p.layout, p.profile, p.step, p.rise, p.alt, p.plateau, p.amp, p.period, p.mirror, p.seed, ncol, maxStep]);
      if (cache.key !== key) {
        let c;
        if (!four && p.mirror) {
          const half = Math.ceil(ncol / 2) + 1, base = profile(p, half, maxStep), mid = (ncol - 2) / 2;
          c = []; for (let i = 0; i < ncol; i++) c.push(base[Math.floor(Math.abs(i - mid))]);
        } else c = profile(p, ncol, maxStep);
        cache = { key, c };
      }
      const { c } = cache;
      const kf = Math.max(0.2, r);
      const far = band * 2 + Math.max(...quads.map((q) => q.col));

      // Distance to the shown bands in a local frame: u along the rows (columns are counted along u), v down
      // the canvas from the edge. Every stitch cell is a core box inset by half the groove on all sides, with
      // all four corners rounded. In ribbon mode a sharp bridge joins two neighbouring cores of the same band
      // over the height they share, reaching into each core by the corner radius: it covers the corners that
      // would otherwise notch the join, while exposed step corners stay rounded and the riser of the groove,
      // where a column meets the next band of its neighbour, keeps its full width.
      const local = (u, v, Q) => {
        const { col, uOff, n } = Q;
        const ci = (i) => c[Q.mirror && i >= n ? 2 * n - 1 - i : i] + ph;
        const valid = (i) => i >= 0 && (Q.mirror ? i < 2 * n : i < n);
        const cell = (i, kb) => {
          if (!valid(i)) return null;
          const a = Math.max((ci(i) + kb * Bn) * unit + g2, 0), b = Math.min((ci(i) + (kb + 1) * Bn) * unit - g2, Q.vMax);
          return b - a < minKeep ? null : [a, b];
        };
        const i0 = Math.floor((u - uOff) / col);
        const ic = Math.max(0, Math.min(n - 1, i0));
        const kb0 = Math.floor((v / unit - ci(ic)) / Bn);
        let best = far;
        // Bands are indexed absolutely (the same kb is the same ribbon in every column; neighbouring columns
        // differ by less than a stitch, so kb0 ± 2 covers everything near). Each band is filleted across
        // columns on its own, then bands are combined with a hard min so the groove never pinches shut.
        for (let kb = kb0 - 2; kb <= kb0 + 2; kb++) {
          if (mod(kb, N) !== 0) continue;
          let bd = far;
          for (let i = i0 - 1; i <= i0 + 1; i++) {
            const A = cell(i, kb);
            if (!A) continue;
            const x0 = i * col + uOff, x1 = x0 + col;
            const d = sdBox(u, v, x0 + g2, x1 - g2, A[0], A[1], r);
            bd = ribbons ? smin(bd, d, kf) : Math.min(bd, d);
            if (!ribbons) continue;
            const Bc = cell(i + 1, kb);
            if (!Bc) continue;
            const a = Math.max(A[0], Bc[0]), b = Math.min(A[1], Bc[1]);
            if (b - a < MIN_W) continue;
            bd = smin(bd, sdBox(u, v, x1 - g2 - r - 0.01, x1 + g2 + r + 0.01, a, b, 0), kf);
          }
          best = Math.min(best, bd);
        }
        return best;
      };

      let pattern;
      if (four) {
        const mt = Math.max(0, p.mitre) / 2;
        pattern = (x, y) => {
          const ax = Math.abs(x - cx), ay = Math.abs(y - cy);
          // Top/bottom quadrant: u from the corner along the edge, v in from the edge; side quadrant likewise.
          const vT = hh - ay, vS = hw - ax;
          const w = (vT - vS) / Math.SQRT2; // < 0 where the top/bottom edge is nearer
          const fT = smax(local(hw - ax, vT, quads[0]), w + mt, mt > 0 ? kf : 0.6);
          const fS = smax(local(hh - ay, vS, quads[1]), -w + mt, mt > 0 ? kf : 0.6);
          return mt > 0 ? Math.min(fT, fS) : smin(fT, fS, kf);
        };
      } else if (horiz) pattern = (x, y) => local(y - mg, x - mg, quads[0]);
      else pattern = (x, y) => local(x - mg, y - mg, quads[0]);

      const warp = points.length && p.fieldGain ? (x, y) => p.fieldGain * fieldAt(x, y) * g2 : null;
      const rr = Math.min(p.edgeRound, hw, hh);
      const outline = (x, y) => { const qx = Math.abs(x - cx) - hw + rr, qy = Math.abs(y - cy) - hh + rr; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr; };
      const kE = Math.max(0.02, p.fillet);
      const evalFn = (x, y) => {
        const o = outline(x, y);
        if (o > 2) return o;
        let f = pattern(x, y);
        if (warp) f += warp(x, y);
        return smax(f, o, kE);
      };
      const bandsDown = Math.ceil((four ? Math.max(hw, hh) : V) / band);
      return { evalFn, domain: { x0: mg - 3, y0: mg - 3, x1: Bd.w - mg + 3, y1: Bd.h - mg + 3 }, count: Math.max(1, Math.round((quads[0].n * bandsDown * (four ? 4 : 1)) / N)) };
    },
  };
})();
