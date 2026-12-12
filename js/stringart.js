// String Art: curves drawn only with straight threads. Mary Everest Boole's curve stitching (late 1800s) pricks
// evenly spaced holes along two lines that meet at a corner and joins hole i on one line to hole i on the other,
// counted from the far end. Every thread is straight, but together they are tangent to a parabola (a quadratic
// Bézier with the corner as control point), so a curve appears where no thread bends: the envelope. Three
// rules are offered. Corners stitches every corner of a polygon (or of the board itself), so parabolas swing
// in from each corner. Star stitches each pair of neighbouring spokes of an asterisk, from the tip of one spoke
// toward the centre of the next, so a flower of parabolic petals appears. Circle is the modular times table:
// N nails round a hoop and a thread from nail i to nail m·i (mod N). The threads envelope an epicycloid with
// m − 1 cusps: m = 2 gives the cardioid (the caustic in a coffee cup), 3 the nephroid, 4 the trefoiloid; a
// fractional m sits between them. A board is one figure or a grid of cells; in a grid of circles the
// multiplier can step cell by cell, as in the Mathologer tables. Every thread runs nail to nail and the frame
// (hoop, polygon or spokes) is drawn too, so the whole piece is one connected plate. The holes between threads
// become closed cells that crowd along the envelope.
(function () {
  const SP = (window.SP = window.SP || {});
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const MIN_R = 0.3; // narrowest thread half-width (mm): 0.6 mm wide
  const MIN_LEN = 3; // threads shorter than this (mm) are dropped: they would only make a lump at a nail

  SP.generators.stringart = {
    id: 'stringart',
    name: 'String Art',
    board: true,
    schema: [
      { group: 'Figure' },
      { key: 'figure', label: 'Rule', type: 'select', def: 'circle', options: [['circle', 'Circle: nail i → m·i'], ['corners', 'Corners: stitched angles'], ['star', 'Star: stitched spokes']] },
      { key: 'pins', label: 'Nails', min: 12, max: 240, step: 1, def: 72, int: true, rand: [40, 120], show: (o) => o.figure === 'circle' },
      { key: 'mult', label: 'Multiplier m', min: 1.5, max: 12, step: 0.01, def: 2, rand: [2, 6] },
      { key: 'shape', label: 'Polygon', type: 'select', def: 'rect', options: [['rect', 'Board / cell rectangle'], ['3', 'Triangle'], ['4', 'Square'], ['5', 'Pentagon'], ['6', 'Hexagon'], ['8', 'Octagon']], show: (o) => o.figure === 'corners' },
      { key: 'spokes', label: 'Spokes', min: 3, max: 16, step: 1, def: 8, int: true, rand: [5, 12], show: (o) => o.figure === 'star' },
      { key: 'stitches', label: 'Holes per line', min: 4, max: 40, step: 1, def: 16, int: true, rand: [10, 24], show: (o) => o.figure !== 'circle' },
      { key: 'reach', label: 'Line reach', min: 0.3, max: 1, step: 0.01, def: 1, rand: [0.55, 1], show: (o) => o.figure === 'corners' },
      { key: 'alt', label: 'Every other one', type: 'bool', def: false },
      { group: 'Layout' },
      { key: 'layout', label: 'Layout', type: 'select', def: 'single', options: [['single', 'One large figure'], ['grid', 'Grid of cells']] },
      { key: 'cols', label: 'Columns', min: 1, max: 8, step: 1, def: 3, int: true, rand: [2, 4], show: (o) => o.layout === 'grid' },
      { key: 'rows', label: 'Rows', min: 1, max: 8, step: 1, def: 3, int: true, rand: [2, 4], show: (o) => o.layout === 'grid' },
      { key: 'mStep', label: 'Multiplier step / cell', min: 0, max: 2, step: 0.05, def: 1, rand: [0, 1], show: (o) => o.layout === 'grid' && o.figure === 'circle' },
      { key: 'rot', label: 'Rotation °', min: -180, max: 180, step: 1, def: 0, rand: [-30, 30] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 6 },
      { group: 'Threads' },
      { key: 'thread', label: 'Thread width (mm)', min: 0.6, max: 4, step: 0.05, def: 1, rand: [0.8, 1.5] },
      { key: 'taper', label: 'Mid-thread width', min: 0.4, max: 1.5, step: 0.01, def: 1, rand: [0.6, 1.2] },
      { key: 'frameW', label: 'Frame width (mm)', min: 0, max: 8, step: 0.05, def: 2.4, rand: [1.6, 3.4] },
      { key: 'nail', label: 'Nail heads (mm)', min: 0, max: 4, step: 0.05, def: 1.6, rand: [0, 2.2] },
      { key: 'fillet', label: 'Fillet', min: 0.05, max: 3, step: 0.01, def: 0.35, rand: [0.2, 0.7] },
      { key: 'fieldGain', label: 'Points → thicker', min: -1, max: 1, step: 0.01, def: 0.4 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const out = { strokes: [], blobs: [], dots: [], k: p.fillet, count: 0 };
      const grid = p.layout === 'grid';
      const C = grid ? Math.max(1, Math.round(p.cols)) : 1, R = grid ? Math.max(1, Math.round(p.rows)) : 1;
      const mg = Math.max(0, Math.min(p.margin, Math.min(B.w, B.h) / 2 - 5));
      const cw = (B.w - 2 * mg) / C, ch = (B.h - 2 * mg) / R;
      const thick = (x, y) => (points.length && p.fieldGain ? Math.max(0.5, Math.min(1.8, 1 + p.fieldGain * fieldAt(x, y))) : 1);
      const tw = Math.max(MIN_R, p.thread / 2), fw = p.frameW / 2;
      const seen = new Set();

      // One straight thread a → b, optionally pinched (or swollen) at its middle.
      const thread = (a, b) => {
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < MIN_LEN) return;
        const key = [a, b].map((q) => q.map((v) => Math.round(v * 20)).join(',')).sort().join(';');
        if (seen.has(key)) return;
        seen.add(key);
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const r = tw * thick(m[0], m[1]);
        out.strokes.push({ pts: [a, m, b], r: [r, Math.max(MIN_R, r * p.taper), r] });
      };
      // A frame member (hoop, polygon side or spoke), wider than the threads so it carries them.
      const frame = (pts, closed) => {
        if (fw < MIN_R) return;
        const q = closed ? [...pts, pts[0]] : pts;
        out.strokes.push({ pts: q, r: q.map(([x, y]) => Math.max(MIN_R, fw * thick(x, y))) });
      };
      const nailed = new Set();
      const nail = (x, y) => {
        const key = Math.round(x * 10) + ',' + Math.round(y * 10);
        if (p.nail <= 0 || nailed.has(key)) return;
        nailed.add(key);
        out.blobs.push({ x, y, r: Math.max(MIN_R, p.nail / 2) });
      };
      const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      // Curve stitching on one angle: line u ← v → w, n holes per line counted from v. Hole i on the first
      // line (from its far end) meets hole i on the second (from v): their envelope is a parabola.
      const stitchAngle = (u, v, w, n) => {
        for (let i = 1; i < n; i++) thread(lerp(v, u, 1 - i / n), lerp(v, w, i / n));
      };

      for (let j = 0; j < R; j++)
        for (let i = 0; i < C; i++) {
          const cx = mg + (i + 0.5) * cw, cy = mg + (j + 0.5) * ch;
          const half = Math.min(cw, ch) / 2 - fw - (grid ? 1.5 : 0);
          if (half < 6) continue;
          const rot = p.rot * D2R - Math.PI / 2; // first nail / vertex / spoke at the top
          const at = (a, r) => [cx + r * Math.cos(rot + a), cy + r * Math.sin(rot + a)];

          if (p.figure === 'circle') {
            const N = Math.max(12, Math.round(p.pins));
            const m = p.mult + (grid ? p.mStep * (j * C + i) : 0);
            const Rr = half;
            // Hoop: enough segments that its facets are far below the thread width.
            const hoop = [];
            const hs = Math.max(96, Math.ceil(TAU * Rr / 2));
            for (let k = 0; k < hs; k++) hoop.push(at((k / hs) * TAU, Rr));
            frame(hoop, true);
            for (let k = 0; k < N; k++) {
              const t = (m * k) % N;
              if (p.alt && k % 2) continue;
              thread(at((k / N) * TAU, Rr), at((t / N) * TAU, Rr));
            }
            for (let k = 0; k < N; k++) { const q = at((k / N) * TAU, Rr); nail(q[0], q[1]); }
          } else if (p.figure === 'corners') {
            let V;
            if (p.shape === 'rect') {
              const hx = cw / 2 - fw - (grid ? 1.5 : 0), hy = ch / 2 - fw - (grid ? 1.5 : 0);
              // The rectangle always fills its cell, so Rotation does not apply to it.
              V = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => [cx + x, cy + y]);
            } else {
              const n = Number(p.shape) || 4;
              V = [];
              for (let k = 0; k < n; k++) V.push(at((k / n) * TAU, half));
            }
            const n = Math.max(4, Math.round(p.stitches)), nv = V.length;
            frame(V, true);
            for (let k = 0; k < nv; k++) {
              if (p.alt && k % 2) continue;
              const u = V[(k + nv - 1) % nv], v = V[k], w = V[(k + 1) % nv];
              // With reach < 1 each line stops short of the next corner, so the parabolas stay apart.
              stitchAngle(lerp(v, u, p.reach), v, lerp(v, w, p.reach), n);
              for (let h = 1; h < n; h++) for (const e of [u, w]) { const q = lerp(v, e, (h / n) * p.reach); nail(q[0], q[1]); }
            }
            for (const q of V) nail(q[0], q[1]);
          } else {
            const S = Math.max(3, Math.round(p.spokes)), n = Math.max(4, Math.round(p.stitches));
            const c0 = [cx, cy], tips = [];
            for (let k = 0; k < S; k++) tips.push(at((k / S) * TAU, half));
            for (const t of tips) frame([c0, t], false);
            for (let k = 0; k < S; k++) {
              if (p.alt && k % 2) continue;
              // Tip of spoke k toward the centre, centre toward the tip of spoke k + 1.
              stitchAngle(tips[k], c0, tips[(k + 1) % S], n);
            }
            for (const t of tips) for (let h = 1; h <= n; h++) { const q = lerp(c0, t, h / n); nail(q[0], q[1]); }
            nail(cx, cy);
          }
          out.count++;
        }
      out.count = Math.max(1, out.count);
      return out;
    },
  };
})();
