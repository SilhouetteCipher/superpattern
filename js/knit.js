// Knit: hand-knitted fabric from a stitch chart. A chart is a grid of cells, one per stitch, each either knit or
// purl; the cloth's texture is nothing but the arrangement of the two. A knit stitch shows on the face as a "V"
// (two legs of the loop meeting at the bottom), and in stockinette the Vs of a column nest into one another; a
// purl stitch shows the back of the loop, a horizontal bump. The classic textures are simple rules on the cell
// indices: rib (columns), garter (rows), seed (checkerboard), moss (2-row checkerboard), basketweave (blocks),
// diamond and chevron brocades, or a seeded mirrored motif. Cables are the one move that breaks the grid: a cable
// panel is two ropes of knit stitches on a purl ground, and every `twist` rows the ropes swap sides, one passing
// in front of the other (C4F / C4B in a pattern). Aran cloth sets cable panels on a textured background.
// Every stitch is its own closed island: V legs are leaf-shaped tapered strokes whose width is derived from the
// gauge so nested Vs keep `gap` of clearance along their slanted legs, and a V is trimmed short whenever the
// stitch above is not a knit it can nest into. Purl bumps are gently arched bars, alternating smile / frown by row.
// Cable ropes are sheared through a smooth step while they cross; the front rope is unioned after the back rope
// has been carved by a band around it, so the crossing reads as a real over/under in relief.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_R = 0.3; // narrowest half-width anywhere (mm): 0.6 mm features
  const MAX_CELLS = 120; // per axis

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const mod = (a, n) => ((a % n) + n) % n;
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

  // Chart rule: knit(i, j) → true for a knit stitch at centred column i, row j.
  function makeChart(p, rand) {
    const b = Math.max(1, Math.round(p.block));
    switch (p.chart) {
      case 'reverse': return () => false;
      case 'rib1': return (i) => mod(i, 2) === 0;
      case 'rib2': return (i) => mod(i, 4) < 2;
      case 'rib31': return (i) => mod(i, 4) < 3;
      case 'garter': return (i, j) => mod(j, b + 2) < b; // b knit rows, then a two-row purl ridge
      case 'seed': return (i, j) => mod(i + j, 2) === 0;
      case 'moss': return (i, j) => mod(i + Math.floor(j / 2), 2) === 0;
      case 'basket': return (i, j) => mod(Math.floor(i / b) + Math.floor(j / b), 2) === 0;
      case 'diamond': return (i, j) => Math.abs(mod(i, 2 * b) - b + 0.5) + Math.abs(mod(j, 2 * b) - b + 0.5) < b;
      case 'chevron': return (i, j) => mod(j + Math.abs(mod(i, 2 * b) - b), 2 * b) < b;
      case 'random': {
        // A b × b motif drawn by the seed, mirrored both ways into a 2b × 2b repeat (a knit-purl brocade).
        const m = [];
        for (let y = 0; y < b; y++) { const row = []; for (let x = 0; x < b; x++) row.push(rand() < 0.5); m.push(row); }
        const fold = (k) => { const q = mod(k, 2 * b); return q < b ? q : 2 * b - 1 - q; };
        return (i, j) => m[fold(j)][fold(i)];
      }
      default: return () => true; // stockinette
    }
  }

  SP.generators.knit = {
    id: 'knit',
    name: 'Knit',
    board: true,
    schema: [
      { group: 'Chart' },
      { key: 'chart', label: 'Stitch pattern', type: 'select', def: 'moss', options: [['stockinette', 'Stockinette'], ['reverse', 'Reverse stockinette'], ['rib1', 'Rib 1×1'], ['rib2', 'Rib 2×2'], ['rib31', 'Rib 3×1'], ['garter', 'Garter ridges'], ['seed', 'Seed'], ['moss', 'Moss'], ['basket', 'Basketweave'], ['diamond', 'Diamond brocade'], ['chevron', 'Chevron'], ['random', 'Random brocade']] },
      { key: 'block', label: 'Block size (stitches)', min: 2, max: 10, step: 1, def: 4, int: true, rand: [2, 6], show: (o) => ['garter', 'basket', 'diamond', 'chevron', 'random'].includes(o.chart) },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 17, int: true, rand: [1, 9999], show: (o) => o.chart === 'random' },
      { group: 'Cables' },
      { key: 'cables', label: 'Cable panels', type: 'bool', def: true },
      { key: 'ropeW', label: 'Stitches per rope', min: 1, max: 4, step: 1, def: 2, int: true, rand: [1, 3], show: (o) => o.cables },
      { key: 'cableGap', label: 'Stitches between cables', min: 0, max: 16, step: 1, def: 2, int: true, rand: [1, 7], show: (o) => o.cables },
      { key: 'twist', label: 'Rows between crosses', min: 3, max: 24, step: 1, def: 10, int: true, rand: [7, 14], show: (o) => o.cables },
      { key: 'cross', label: 'Front rope', type: 'select', def: 'mirror', options: [['left', 'Left cross (C·F)'], ['right', 'Right cross (C·B)'], ['alternate', 'Alternate (wave)'], ['mirror', 'Mirror neighbours']], show: (o) => o.cables },
      { group: 'Stitches' },
      { key: 'gauge', label: 'Stitch width (mm)', min: 4, max: 24, step: 0.1, def: 10, rand: [7, 13] },
      { key: 'rowRatio', label: 'Row height (× width)', min: 0.5, max: 1.2, step: 0.01, def: 0.75, rand: [0.62, 0.9] },
      { key: 'depth', label: 'V nesting', min: 0.9, max: 1.6, step: 0.01, def: 1.2, rand: [1, 1.35] },
      { key: 'yarn', label: 'Yarn fullness', min: 0.4, max: 1, step: 0.01, def: 0.9, rand: [0.7, 1] },
      { key: 'gap', label: 'Gap (mm)', min: 0.8, max: 4, step: 0.05, def: 1, rand: [0.9, 1.6] },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'fillet', label: 'Fillet', min: 0.02, max: 2, step: 0.01, def: 0.3 },
      { key: 'fieldFlip', label: 'Points flip knit ↔ purl', type: 'bool', def: true },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const out = { strokes: [], blobs: [], cuts: [], post: [], count: 0 };
      const rand = rng(Math.round(p.seed) * 2654435761 + 7);
      const chart = makeChart(p, rand);

      // ---- Gauge and board fit ----
      const W = Math.max(4, p.gauge), g = Math.max(0.8, p.gap);
      const H = Math.max(g * 2 + 2 * MIN_R + 0.5, W * Math.min(1.2, Math.max(0.5, p.rowRatio)));
      const mg = Math.max(0, p.margin);
      const C = Math.max(1, Math.min(MAX_CELLS, Math.floor((B.w - 2 * mg) / W)));
      const R = Math.max(1, Math.min(MAX_CELLS, Math.floor((B.h - 2 * mg) / H)));
      const x0 = (B.w - C * W) / 2, y0 = (B.h - R * H) / 2; // cell (i, j) spans x0 + iW … , y0 + jH …
      const ic = Math.floor(C / 2), jc = Math.floor(R / 2);
      const L = H * Math.min(1.6, Math.max(0.9, p.depth)); // tip-to-top length of a full V leg
      const yarn = Math.min(1, Math.max(0.4, p.yarn));

      // ---- Leg radius from the clearance between nested Vs ----
      // Parallel legs one row apart sit H·a/√(a²+L²) apart (a = half-spread of the V); keep 2·r + gap.
      let rM = W / 4, rE = rM * 0.65;
      for (let it = 0; it < 6; it++) {
        const a = Math.max(0.2, W / 2 - g / 2 - rE);
        const d = (H * a) / Math.hypot(a, L);
        rM = Math.max(MIN_R, Math.min(((d - g) / 2) * yarn, (H - g) / 2));
        rE = Math.max(MIN_R, rM * 0.65);
      }
      const aV = Math.max(0.2, W / 2 - g / 2 - rE);
      // Purl bar: arched by S, radius leaves `gap` to the rows above and below.
      const S = H * 0.1;
      const rP = Math.max(MIN_R, ((H - g) / 2 - S) * yarn);
      const bP = Math.max(0.2, W / 2 - g / 2 - rP);

      // ---- Column map: background, purl gutters, and cable panels ----
      const h = Math.max(1, Math.round(p.ropeW));
      const panels = [];
      const colType = new Array(C).fill('bg');
      if (p.cables) {
        const bg = Math.max(0, Math.round(p.cableGap));
        const unit = 2 * h + 2;
        let n = Math.floor((C - bg) / (unit + bg));
        if (n < 1 && C >= unit) n = 1;
        if (n >= 1) {
          const used = n * unit + (n - 1) * bg;
          let c = Math.floor((C - used) / 2);
          for (let k = 0; k < n; k++) {
            colType[c] = 'gutter'; colType[c + unit - 1] = 'gutter';
            for (let q = 1; q <= 2 * h; q++) colType[c + q] = 'cable';
            panels.push({ left: c + 1, k });
            c += unit + bg;
          }
        }
      }

      const flip = p.fieldFlip && points.length ? (x, y) => fieldAt(x, y) > 0.5 : () => false;
      const isKnit = (i, j) => {
        if (i < 0 || i >= C || j < 0 || j >= R) return false;
        const t = colType[i];
        if (t === 'cable') return true;
        if (t === 'gutter') return false;
        const k = chart(i - ic, j - jc);
        return flip(x0 + (i + 0.5) * W, y0 + (j + 0.5) * H) ? !k : k;
      };

      // ---- Stitch drawing in a local frame: tf(lx, ly) maps stitch-local mm (y down) to the board. ----
      const legPts = (tf, tipY, sgn, topLimit) => {
        // Leg from the tip (0, tipY) up and outward to (±aV, tipY − L), cut short at local y = topLimit.
        const tMax = Math.min(1, Math.max(0.05, (tipY - topLimit) / L));
        const n = Math.max(4, Math.ceil((L * tMax) / Math.max(0.8, W / 6)));
        const pts = [], r = [];
        for (let s = 0; s <= n; s++) {
          const t = (tMax * s) / n;
          pts.push(tf(sgn * aV * t, tipY - L * t));
          // Leaf profile: full in the middle of the visible leg, round ends.
          r.push(Math.max(MIN_R, rE + (rM - rE) * Math.sin(Math.PI * Math.min(1, (s / n) * 1.1))));
        }
        return { pts, r };
      };
      const knitV = (tf, nest, dest) => {
        const tipY = H / 2 - g / 2 - rE;
        const topLimit = nest ? tipY - L : -H / 2 + g / 2 + rE;
        dest.push(legPts(tf, tipY, -1, topLimit));
        dest.push(legPts(tf, tipY, 1, topLimit));
      };
      const purlBar = (cx, yc, j, dest) => {
        const sgn = mod(j, 2) ? -1 : 1; // smile / frown alternate by row
        const n = 8, pts = [], r = [];
        for (let s = 0; s <= n; s++) {
          const u = (2 * s) / n - 1;
          pts.push([cx + bP * u, yc + sgn * S * (0.5 - u * u)]);
          r.push(Math.max(MIN_R, rP * (0.8 + 0.2 * (1 - u * u))));
        }
        dest.push({ pts, r });
      };
      const at = (cx, cy) => (lx, ly) => [cx + lx, cy + ly];

      // ---- Background, gutters ----
      for (let i = 0; i < C; i++) {
        if (colType[i] === 'cable') continue;
        const cx = x0 + (i + 0.5) * W;
        for (let j = 0; j < R; j++) {
          const cy = y0 + (j + 0.5) * H;
          if (isKnit(i, j)) knitV(at(cx, cy), isKnit(i, j - 1), out.strokes);
          else purlBar(cx, cy, j, out.strokes);
        }
      }

      // ---- Cable panels ----
      // Each rope follows a centre path; its stitches lean with the path (a rigid rotation of the rope's own
      // little grid), so Vs keep their shape and their clearances while the ropes swing across.
      const T = Math.min(2 * h + 2, 10); // rows a crossing takes
      const tw = Math.max(T + 2, Math.round(p.twist));
      const phase = Math.max(1, Math.floor((tw - T) / 2));
      const crosses = [];
      for (let c = phase; c + T <= R; c += tw) crosses.push(c);
      const rCut = (h * W) / 2 + g / 2;
      for (const pn of panels) {
        // Rope side (in columns: 0 = left half, h = right half) as a smooth function of the continuous row v.
        const pos = (rope, v) => {
          let side = rope === 0 ? 0 : h;
          for (const c of crosses) {
            if (v <= c) break;
            const to = h - side;
            if (v < c + T) return side + (to - side) * smooth((v - c) / T);
            side = to;
          }
          return side;
        };
        const leftX = x0 + pn.left * W;
        const yOf = (v) => y0 + (v + 0.5) * H;
        const pathAt = (rope, v) => {
          const e = 0.05;
          const x = leftX + (pos(rope, v) + h / 2) * W;
          const dx = ((pos(rope, v + e) - pos(rope, v - e)) / (2 * e)) * W;
          const l = Math.hypot(dx, H);
          return { x, y: yOf(v), tx: dx / l, ty: H / l };
        };
        const wins = crosses.map((c, k) => {
          let dir = p.cross;
          if (dir === 'alternate') dir = k % 2 ? 'right' : 'left';
          if (dir === 'mirror') dir = pn.k % 2 ? 'right' : 'left';
          // Left cross: the rope that starts on the right (and moves left) is in front.
          const right = pos(0, c) === h ? 0 : 1;
          return { c, front: dir === 'left' ? right : 1 - right, v1: c - rCut / H, v2: c + T + rCut / H };
        });
        for (const w of wins) {
          // Carve band around the front rope through the crossing; its stitches are unioned afterwards.
          const pts = [], r = [], n = 4 * T;
          for (let s = 0; s <= n; s++) {
            const q = pathAt(w.front, w.c - 0.3 + ((T + 0.6) * s) / n);
            pts.push([q.x, q.y]);
            r.push(rCut);
          }
          out.cuts.push({ pts, r });
        }
        // Stitches sit one row pitch apart along the rope's arc length (the swing is longer than the rows it
        // spans, so a crossing takes a stitch or two more), which keeps nested Vs nested through the lean.
        const vEnd = R - 0.5, dv = 0.02;
        for (let rope = 0; rope < 2; rope++) {
          let v = 0, acc = 0, first = true;
          let prev = pathAt(rope, v);
          while (v <= vEnd + 1e-9) {
            if (first || acc >= H - 1e-6) {
              if (!first) acc -= H;
              first = false;
              const q = pathAt(rope, v);
              const ex = [q.ty, -q.tx], ey = [q.tx, q.ty];
              const win = wins.find((w) => v + 0.5 > w.v1 && v - L / H + 0.5 < w.v2);
              const dest = win && win.front === rope ? out.post : out.strokes;
              for (let c = 0; c < h; c++) {
                const o = (c - (h - 1) / 2) * W;
                const cx = q.x + o * ex[0], cy = q.y + o * ex[1];
                if (win && win.front !== rope) {
                  // Back-rope stitches mostly under the front rope's carve band are left out entirely, so the
                  // band never leaves slivers; the rest are only nibbled at their edges.
                  const f = pathAt(win.front, (cy - y0) / H - 0.5);
                  if (Math.abs(cx - f.x) * f.ty < rCut + W * 0.1) continue;
                }
                const tf = (lx, ly) => [cx + lx * ex[0] + ly * ey[0], cy + lx * ex[1] + ly * ey[1]];
                knitV(tf, v > 0.5, dest);
              }
            }
            v += dv;
            const q = pathAt(rope, v);
            acc += Math.hypot(q.x - prev.x, q.y - prev.y);
            prev = q;
          }
        }
      }

      out.k = Math.min(Math.max(0.02, p.fillet), g * 0.35);
      out.count = C * R;
      return out;
    },
  };
})();
