// Kleinian: nested circle chains from a Schottky group, the construction behind Mumford, Series and Wright's
// "Indra's Pearls". Place 2n circles round a ring and pair each with the circle opposite it. Every pair defines a
// Möbius map that sends the outside of one circle onto the inside of its partner, z ↦ cᵢ + rᵢrⱼe^{iθ} / (z − cⱼ),
// and its inverse does the reverse. Applying the maps over and over (every reduced word in the generators) carries
// each circle into ever smaller copies nested inside the others: three copies inside each circle, three inside each
// of those, and so on toward the limit set. When neighbouring circles touch (the "kissing" case) Möbius maps keep
// every tangency, so the copies stay strung together and the dust closes into a necklace of pearls; with a gap they
// break into separate clusters. θ twists each pair's map, which slides the copies round inside their parent.
// The tree is walked depth-first, composing 2×2 complex matrices, and a branch stops when a copy would drop below
// the smallest radius in mm or the depth limit is reached. Drawn as rings (every copy, band width tapering with
// size, small copies solid) or as pearls (only the last copy on each branch, shrunk by a gap so they stand apart).
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_R = 0.3; // narrowest half-width (mm) of any band or hole
  const MAX_DISKS = 6000; // hard cap on drawn circles

  // ---- Complex numbers as [re, im] ----
  const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const cdiv = (a, b) => { const d = b[0] * b[0] + b[1] * b[1] || 1e-300; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const cadd = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const csub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const cabs = (a) => Math.hypot(a[0], a[1]);

  // Möbius matrices [a, b, c, d]: z ↦ (a·z + b) / (c·z + d). Products are rescaled so entries never overflow.
  function mmul(M, N) {
    const r = [
      cadd(cmul(M[0], N[0]), cmul(M[1], N[2])), cadd(cmul(M[0], N[1]), cmul(M[1], N[3])),
      cadd(cmul(M[2], N[0]), cmul(M[3], N[2])), cadd(cmul(M[2], N[1]), cmul(M[3], N[3])),
    ];
    const s = Math.max(cabs(r[0]), cabs(r[1]), cabs(r[2]), cabs(r[3])) || 1;
    return r.map((z) => [z[0] / s, z[1] / s]);
  }
  const apply = (M, z) => cdiv(cadd(cmul(M[0], z), M[1]), cadd(cmul(M[2], z), M[3]));
  // Image of the circle (centre z0, radius r): the point z0 − r² / conj(d/c + z0) maps to the new centre
  // (it is the inverse of the pole in the circle). With c ≈ 0 the map is affine.
  function circleImage(M, z0, r) {
    const ac = cabs(M[2]), ad = cabs(M[3]);
    if (ac < 1e-12 * Math.max(1, ad)) {
      const ctr = apply(M, z0);
      return { c: ctr, r: r * cabs(cdiv(M[0], M[3])) };
    }
    const q = cadd(cdiv(M[3], M[2]), z0);
    const qq = q[0] * q[0] + q[1] * q[1];
    if (qq < 1e-24) return null; // pole at the centre: maps to a line
    const z = [z0[0] - (r * r * q[0]) / qq, z0[1] - (r * r * q[1]) / qq];
    const ctr = apply(M, z);
    return { c: ctr, r: cabs(csub(ctr, apply(M, [z0[0] + r, z0[1]]))) };
  }

  // Closed polyline around a circle, fine enough that the capsule union reads as a true circle.
  function ring(x, y, rc, half) {
    const n = Math.max(16, Math.min(160, Math.ceil((2 * Math.PI * rc) / 1.2)));
    const pts = [], r = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 * Math.PI;
      pts.push([x + rc * Math.cos(a), y + rc * Math.sin(a)]);
      r.push(half);
    }
    return { pts, r };
  }

  SP.generators.kleinian = {
    id: 'kleinian',
    name: 'Kleinian',
    board: true,
    schema: [
      { group: 'Group' },
      { key: 'pairs', label: 'Circle pairs', min: 2, max: 4, step: 1, def: 2, int: true, rand: [2, 3] },
      { key: 'kiss', label: 'Tangency', min: 0.5, max: 1, step: 0.005, def: 1, rand: [0.9, 1] },
      { key: 'spread', label: 'Alternate size', min: 0.3, max: 0.7, step: 0.01, def: 0.5, rand: [0.38, 0.62] },
      { key: 'twist', label: 'Twist ° (pair 1)', min: -180, max: 180, step: 0.5, def: 0, rand: [-60, 60] },
      { key: 'twist2', label: 'Twist ° (others)', min: -180, max: 180, step: 0.5, def: 0, rand: [-60, 60] },
      { key: 'rotate', label: 'Rotate °', min: 0, max: 180, step: 0.5, def: 45, rand: [0, 90] },
      { group: 'Detail' },
      { key: 'minR', label: 'Smallest circle (mm)', min: 0.6, max: 20, step: 0.1, def: 1.2, rand: [1, 2.6] },
      { key: 'depth', label: 'Depth', min: 1, max: 14, step: 1, def: 12, int: true, rand: [6, 14] },
      { group: 'Draw' },
      { key: 'draw', label: 'Draw', type: 'select', def: 'rings', randomize: false, options: [['rings', 'Rings (every copy)'], ['pearls', 'Pearls (last copies)']] },
      { key: 'width', label: 'Band width (mm)', min: 0.6, max: 8, step: 0.05, def: 2.4, rand: [1.4, 3.4], show: (o) => o.draw === 'rings' },
      { key: 'skip', label: 'Hide outer levels', min: 0, max: 2, step: 1, def: 0, int: true, show: (o) => o.draw === 'rings' },
      { key: 'taper', label: 'Band taper', min: 0, max: 1, step: 0.01, def: 0.5, rand: [0.2, 0.8], show: (o) => o.draw === 'rings' },
      { key: 'gap', label: 'Pearl gap (mm)', min: 0.6, max: 8, step: 0.05, def: 1, rand: [0.7, 2], show: (o) => o.draw === 'pearls' },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'frame', label: 'Frame band', type: 'bool', def: false },
      { key: 'fillet', label: 'Merge', min: 0.02, max: 4, step: 0.01, def: 0.5, rand: [0.2, 1.2] },
      { key: 'fieldGain', label: 'Points → widen', min: -2, max: 2, step: 0.01, def: 0.8 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const n = Math.max(2, Math.min(4, Math.round(p.pairs)));
      const m = 2 * n;
      const cx = B.w / 2, cy = B.h / 2;
      const mg = Math.max(0, p.margin);
      const fh = Math.max(MIN_R, p.draw === 'rings' ? p.width / 2 : 1); // frame band half-width
      const R = Math.max(4, Math.min(B.w / 2, B.h / 2) - mg - (p.frame ? 2 * fh + 1.5 : 0)); // figure radius (mm)

      // ---- Generator circles: 2n round a unit ring, sizes alternating so neighbours sum to kiss × spacing ----
      const d = 2 * Math.sin(Math.PI / m); // neighbour spacing on the unit ring
      const kiss = Math.max(0.5, Math.min(1, p.kiss));
      const s = Math.max(0.3, Math.min(0.7, p.spread));
      const rr = [kiss * s * d, kiss * (1 - s) * d].map((v) => Math.min(0.95, v)); // never reach the centre
      const rot = p.rotate * D2R;
      const C = [];
      for (let i = 0; i < m; i++) {
        const a = rot + (i / m) * 2 * Math.PI;
        C.push({ c: [Math.cos(a), Math.sin(a)], r: rr[i % 2] });
      }
      const ext = 1 + Math.max(rr[0], rr[1]);
      const S = R / ext; // unit → mm
      const opp = (i) => (i + n) % m;
      // T_i sends the outside of C[opp(i)] onto the inside of C[i]; T_i and T_opp(i) share k, so they are inverse.
      const T = C.map((ci, i) => {
        const cj = C[opp(i)];
        const th = (i % n === 0 ? p.twist : p.twist2) * D2R;
        const k = [ci.r * cj.r * Math.cos(th), ci.r * cj.r * Math.sin(th)];
        return [ci.c, csub(k, cmul(ci.c, cj.c)), [1, 0], [-cj.c[0], -cj.c[1]]];
      });

      // ---- Depth-first walk of reduced words; a copy is a leaf when its children would be too small ----
      const minR = Math.max(0.6, p.minR) / S;
      const maxDepth = Math.max(1, Math.round(p.depth));
      // Copies near a tangency shrink fastest, so each child is judged on its own: big enough ones are walked on,
      // the rest are kept as `small`. A copy with no walked children is a leaf. The leaves plus the small children
      // of non-leaves are disjoint and together cover the limit set: the necklace at this resolution.
      const disks = [], small = []; // { x, y, r (mm), leaf, depth }
      const I = [[1, 0], [0, 0], [0, 0], [1, 0]];
      const mm = (dk, leaf, depth) => ({ x: cx + dk.c[0] * S, y: cy + dk.c[1] * S, r: dk.r * S, leaf, depth });
      const visit = (M, i, disk, depth) => {
        if (disks.length >= MAX_DISKS) return;
        const rec = mm(disk, true, depth);
        disks.push(rec);
        if (depth >= maxDepth) return;
        const M2 = mmul(M, T[i]);
        const tiny = [];
        for (let g = 0; g < m; g++) {
          if (g === opp(i)) continue;
          const im = circleImage(M2, C[g].c, C[g].r);
          if (!im || !isFinite(im.r) || !isFinite(im.c[0]) || !isFinite(im.c[1])) continue;
          if (im.r >= minR) { rec.leaf = false; visit(M2, g, im, depth + 1); }
          else tiny.push(mm(im, false, depth + 1));
        }
        // Inside a leaf the tiny copies are redundant for pearls (the leaf already covers them).
        for (const t of tiny) { t.leaf = !rec.leaf; small.push(t); }
      };
      for (let i = 0; i < m; i++) visit(I, i, C[i], 1);

      const out = { strokes: [], blobs: [], dots: [], count: disks.length, k: p.fillet };
      const widen = points.length && p.fieldGain ? (x, y) => Math.max(0.25, 1 + p.fieldGain * fieldAt(x, y)) : () => 1;
      const rTop = Math.max(rr[0], rr[1]) * S;

      if (p.draw === 'pearls') {
        const g2 = Math.max(2 * MIN_R, p.gap) / 2;
        for (const dk of disks.concat(small)) {
          if (!dk.leaf) continue;
          const r = dk.r * Math.min(1, widen(dk.x, dk.y)) - g2;
          if (r >= 0.5) out.blobs.push({ x: dk.x, y: dk.y, r });
        }
      } else {
        // Band sits just inside each circle, so the bands of tangent copies touch and fuse; a copy too small to
        // keep a 0.6 mm hole becomes a solid disc.
        const w0 = Math.max(2 * MIN_R, p.width) / 2;
        const tp = Math.max(0, Math.min(1, p.taper));
        const skip = Math.max(0, Math.round(p.skip));
        for (const dk of disks) {
          if (dk.depth <= skip) continue;
          const half = Math.max(MIN_R, w0 * Math.pow(Math.min(1, dk.r / rTop), tp) * widen(dk.x, dk.y));
          if (dk.r - 2 * half >= MIN_R) out.strokes.push(ring(dk.x, dk.y, dk.r - half, half));
          else if (dk.r >= 0.5) out.blobs.push({ x: dk.x, y: dk.y, r: dk.r });
        }
        // Copies below the cutoff sit inside a drawn ring (tangent to it when the circles kiss): keep the ones
        // large enough to print as solid crumbs, capped so the count stays sane.
        const crumb = Math.max(0.8, Math.min(minR * S * 0.5, 2 * w0));
        for (let i = 0; i < small.length && out.blobs.length < MAX_DISKS; i++) {
          const dk = small[i];
          if (dk.r >= crumb) out.blobs.push({ x: dk.x, y: dk.y, r: dk.r });
        }
      }

      if (p.frame) {
        // A rounded band round the board margin; the outer generator circles sit just inside it.
        const half = fh;
        const x0 = cx - (B.w / 2 - mg) + half, x1 = cx + (B.w / 2 - mg) - half;
        const y0 = cy - (B.h / 2 - mg) + half, y1 = cy + (B.h / 2 - mg) - half;
        if (x1 > x0 && y1 > y0) {
          const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
          out.strokes.push({ pts, r: pts.map(() => half) });
        }
      }
      return out;
    },
  };
})();
