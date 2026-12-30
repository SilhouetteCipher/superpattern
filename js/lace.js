// Bobbin lace: torchon grounds, spiders and cloth patches on a pricking. Torchon lace is worked on a 45° grid of
// pins (the pricking). Pairs of threads travel diagonally from pin to pin, and at each pin two pairs meet, are
// worked (half stitch, pin, half stitch) and part again. So the ground reads as a diagonal mesh with a small knot
// at every pin. The pricking is split into square blocks of S × S pins, and each block is worked as one of three
// stitches. Ground: plain torchon mesh. Spider: the S pairs entering from each of the two upper sides are drawn
// together into a dense woven body in the middle of the block and fan out again on the far sides, so the legs
// cross the block in the same order they entered. Cloth: the pairs are woven through each other so tightly that
// the block reads as a solid diamond, here with an optional round eye in the middle.
//
// The field is an exact-ish distance in lattice units (one unit = one pin spacing). The lattice is turned by the
// grid angle (45° is the lace convention, so the block edges run diagonally across the board). Thread lines sit at
// half-integers, so block edges fall between pins and every pair runs continuously from block to block. A spider
// leg is the curve u = c + (u₀ − c)·g(v), with g = 1 − (1 − squeeze)·sin²(πv/S): it leaves each edge straight
// (g′ = 0 there, so it is G1 with the ground next door) and pinches to `squeeze` at the body. The distance to it is
// the first-order |u − f(v)| / √(1 + f′²), which is accurate for these gentle curves. Each point checks its own
// block and any neighbour within reach. Threads, knots, bodies and cloth are joined with a smooth-min, a footside
// band can run round the edge, and the margin rectangle clips the board.
(function () {
  const SP = (window.SP = window.SP || {});
  const MIN_W = 0.6; // narrowest thread (mm)

  function smin(a, b, k) { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function smax(a, b, k) { if (k <= 0) return Math.max(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
  // Seeded hash of a block index, in [0, 1): random layouts do not depend on evaluation order.
  function hash(i, j, s) {
    let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  const mod = (a, n) => ((a % n) + n) % n;
  const GROUND = 0, SPIDER = 1, CLOTH = 2;

  SP.generators.lace = {
    id: 'lace',
    name: 'Bobbin Lace',
    board: true,
    schema: [
      { group: 'Pricking' },
      { key: 'pitch', label: 'Pin spacing (mm)', min: 4, max: 24, step: 0.1, def: 8, rand: [6.5, 11] },
      { key: 'block', label: 'Pins per block', min: 2, max: 7, step: 1, def: 4, int: true, rand: [3, 5] },
      { key: 'angle', label: 'Grid angle °', min: 0, max: 90, step: 0.5, def: 45, rand: [45, 45] },
      { group: 'Layout' },
      { key: 'layout', label: 'Blocks', type: 'select', def: 'trails', options: [['trails', 'Cloth trails, spiders between'], ['checker', 'Spiders and ground, chequered'], ['medallion', 'Medallion rings'], ['random', 'Seeded mix'], ['ground', 'Plain torchon ground']] },
      { key: 'spiders', label: 'Share of spiders', min: 0, max: 1, step: 0.01, def: 0.35, rand: [0.2, 0.5], show: (o) => o.layout === 'random' },
      { key: 'cloth', label: 'Share of cloth', min: 0, max: 1, step: 0.01, def: 0.2, rand: [0.1, 0.35], show: (o) => o.layout === 'random' },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { group: 'Threads' },
      { key: 'width', label: 'Pair width (mm)', min: 0.6, max: 5, step: 0.05, def: 1.6, rand: [1.2, 2.2] },
      { key: 'knot', label: 'Pin knot radius (mm)', min: 0, max: 4, step: 0.05, def: 1.5, rand: [0, 2.2] },
      { key: 'round', label: 'Join rounding (mm)', min: 0, max: 4, step: 0.05, def: 0.8, rand: [0.4, 1.4] },
      { group: 'Spiders & cloth' },
      { key: 'squeeze', label: 'Leg squeeze', min: 0.05, max: 0.9, step: 0.01, def: 0.18, rand: [0.1, 0.35] },
      { key: 'body', label: 'Spider body radius (mm)', min: 0, max: 15, step: 0.1, def: 3, rand: [1.8, 4.5] },
      { key: 'eye', label: 'Cloth eye radius (mm)', min: 0, max: 15, step: 0.1, def: 0, rand: [0, 3.5] },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'footside', label: 'Footside band (mm)', min: 0, max: 12, step: 0.1, def: 3, rand: [0, 4] },
      { key: 'edgeRound', label: 'Outline corner (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'fillet', label: 'Edge fillet', min: 0.02, max: 3, step: 0.01, def: 0.4 },
      { key: 'fieldGain', label: 'Points → widen', min: -2, max: 2, step: 0.01, def: 1 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const P = Math.max(1, p.pitch);
      const S = Math.max(2, Math.round(p.block));
      const c = S / 2;
      const mg = Math.max(0, p.margin);
      const cx = B.w / 2, cy = B.h / 2, hw = Math.max(1, B.w / 2 - mg), hh = Math.max(1, B.h / 2 - mg);
      const rot = (p.angle * Math.PI) / 180, cr = Math.cos(rot), sr = Math.sin(rot);
      const seed = Math.round(p.seed);

      // All block geometry in lattice units.
      const w2 = Math.max(MIN_W, p.width) / 2 / P;
      const kr = Math.max(0, p.round) / P;
      const knot = Math.max(0, p.knot) / P;
      const q = Math.min(0.95, Math.max(0.05, p.squeeze));
      const body = Math.max(0, p.body) / P;
      const eye = Math.max(0, p.eye) / P;
      const half = (S - 1) / 2; // outermost thread offset from the block centre

      // Block type. The board centre is the centre of block (0, 0), so the layouts are symmetric.
      const typeOf = (I, J) => {
        switch (p.layout) {
          case 'ground': return GROUND;
          case 'checker': return mod(I + J, 2) === 0 ? SPIDER : GROUND;
          case 'medallion': return [SPIDER, GROUND, CLOTH][Math.max(Math.abs(I), Math.abs(J)) % 3];
          case 'random': {
            const r = hash(I, J, seed);
            return r < p.spiders ? SPIDER : r < p.spiders + p.cloth ? CLOTH : GROUND;
          }
          default: // trails: diagonal cloth trails every third block, spiders and ground alternating between
            if (mod(I - J, 3) === 0) return CLOTH;
            return mod(I + J, 2) === 0 ? SPIDER : GROUND;
        }
      };

      // Distance from local point (a, b) to the threads of one family in a plain block: lines a = i + ½, running
      // along b from 0 to S (clamped so a neighbour block's lines end at its own edge).
      const straight = (a, b) => {
        const i = Math.min(S - 1, Math.max(0, Math.floor(a)));
        const da = Math.abs(a - (i + 0.5));
        const db = Math.max(0, -b, b - S);
        return db > 0 ? Math.hypot(da, db) : da;
      };
      // Spider legs of one family: u = c + (u₀ − c)·g(b).
      const legs = (a, b) => {
        const bb = Math.min(S, Math.max(0, b));
        const s = Math.sin((Math.PI * bb) / S);
        const g = 1 - (1 - q) * s * s;
        const dg = -(1 - q) * (Math.PI / S) * Math.sin((2 * Math.PI * bb) / S);
        const f0 = (a - c) / g + c - 0.5; // fractional leg index under the point
        const i0 = Math.min(S - 1, Math.max(0, Math.floor(f0)));
        let best = Infinity;
        for (let i = i0; i <= Math.min(S - 1, i0 + 1); i++) {
          const off = i + 0.5 - c;
          const da = Math.abs(a - (c + off * g)) / Math.sqrt(1 + off * dg * off * dg);
          best = Math.min(best, da);
        }
        const db = Math.max(0, -b, b - S);
        return db > 0 ? Math.hypot(best, db) : best;
      };
      // Signed distance (lattice units) of one block's geometry, local point (a, b) in block coordinates.
      const blockDist = (t, a, b) => {
        if (t === SPIDER) {
          let d = smin(legs(a, b), legs(b, a), kr) - w2;
          if (body > 0) d = smin(d, Math.hypot(a - c, b - c) - body, kr);
          return d;
        }
        let d = smin(straight(a, b), straight(b, a), kr) - w2;
        if (t === CLOTH) {
          // Solid diamond over the outer threads' centres, optionally with an eye.
          const qa = Math.abs(a - c) - half, qb = Math.abs(b - c) - half;
          const box = Math.hypot(Math.max(qa, 0), Math.max(qb, 0)) + Math.min(Math.max(qa, qb), 0) - w2;
          d = smin(d, box, kr);
          // The eye is cut through the threads too, so no stray cross is left standing inside it.
          if (eye > 0) d = smax(d, eye - Math.hypot(a - c, b - c), kr);
        } else if (knot > w2) {
          const ka = Math.min(S - 1, Math.max(0, Math.floor(a))) + 0.5, kb = Math.min(S - 1, Math.max(0, Math.floor(b))) + 0.5;
          d = smin(d, Math.hypot(a - ka, b - kb) - knot, kr);
        }
        return d;
      };
      // Reach into neighbour blocks for anything within this distance of an edge.
      const reach = Math.max(w2, knot, body > c - 0.5 ? body - c + 0.5 : 0) + kr + 0.6;

      const dist = (x, y) => {
        const px = x - cx, py = y - cy;
        const u = (px * cr + py * sr) / P + c, v = (-px * sr + py * cr) / P + c;
        const I = Math.floor(u / S), J = Math.floor(v / S);
        const a = u - I * S, b = v - J * S;
        let d = blockDist(typeOf(I, J), a, b);
        const nI0 = a < reach ? -1 : 0, nI1 = a > S - reach ? 1 : 0;
        const nJ0 = b < reach ? -1 : 0, nJ1 = b > S - reach ? 1 : 0;
        for (let di = nI0; di <= nI1; di++)
          for (let dj = nJ0; dj <= nJ1; dj++) {
            if (!di && !dj) continue;
            d = smin(d, blockDist(typeOf(I + di, J + dj), a - di * S, b - dj * S), kr);
          }
        return d * P;
      };

      const rr = Math.min(p.edgeRound, hw, hh);
      const outline = (x, y) => { const qx = Math.abs(x - cx) - hw + rr, qy = Math.abs(y - cy) - hh + rr; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr; };
      const fw = p.footside > 0 ? Math.max(MIN_W, p.footside) : 0;
      const warp = points.length && p.fieldGain ? (x, y) => Math.max(0.3, 1 + p.fieldGain * fieldAt(x, y)) : null;
      const wmm = w2 * P;
      const k = Math.max(0.02, p.fillet);
      const evalFn = (x, y) => {
        let d = dist(x, y);
        if (warp) d -= wmm * (warp(x, y) - 1);
        if (fw) d = smin(d, Math.abs(outline(x, y) + fw / 2) - fw / 2, kr * P);
        return smax(d, outline(x, y), k);
      };
      return { evalFn, domain: { x0: mg - 3, y0: mg - 3, x1: B.w - mg + 3, y1: B.h - mg + 3 }, count: 1 };
    },
  };
})();
