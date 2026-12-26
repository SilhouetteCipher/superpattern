// Triskele: Celtic spiral fields in the La Tène / Book of Kells manner, where every spiral is tied to its
// neighbours so the whole carpet reads as one coiled strand. The rule is the old hand construction: a spiral whose
// end is copied rotated 180° about the point where the two "stems" meet forms an S-curve (same-handed spirals),
// and a copy mirrored across that point forms a C-curve (opposite-handed spirals). Put a spiral of k interleaved
// arms on every node of a lattice in which each node has k neighbours and every arm can leave toward one neighbour:
//   honeycomb (3 neighbours) → triskeles, square grid (4 neighbours) → tetraskeles.
// Each arm is an Archimedean spiral winding out from the hub, then a connector (a cubic in polar coordinates, so it
// only ever moves outward) that leaves the spiral along its tangent and reaches the edge midpoint. The arm is defined in the frame of its edge (u toward the midpoint,
// v sideways × chirality), so the neighbour's arm toward the same midpoint is automatically the point-reflected
// copy (S-joins: both nodes the same hand; any join angle is smooth because point reflection keeps the tangent)
// or the mirrored copy (C-joins: the two sublattices of the bipartite lattice take opposite hands; the tangent at
// the midpoint is forced along the edge, the only angle a mirror-symmetric curve can cross its mirror smoothly).
// Arms interleave at a fixed radial pitch, so the strand width is capped to leave at least 0.6 mm (plus room for
// the fillet) between turns.
// Arms thin toward the hub (taper) and can flare toward the joins (trumpet spirals). The hub is a solid boss, an
// open whirl of free arm ends, or an eye (a carved island inside the whirl). Field points thicken or thin strands.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_W = 0.6; // narrowest strand and narrowest gap between turns (mm)

  SP.generators.triskele = {
    id: 'triskele',
    name: 'Triskele',
    board: true,
    schema: [
      { group: 'Lattice' },
      { key: 'lattice', label: 'Lattice', type: 'select', def: 'hex', options: [['hex', 'Honeycomb · triskeles'], ['square', 'Square · tetraskeles']] },
      { key: 'size', label: 'Node spacing (mm)', min: 12, max: 100, step: 0.5, def: 36, rand: [28, 48] },
      { key: 'angle', label: 'Rotation °', min: -180, max: 180, step: 1, def: 0, rand: [-30, 30] },
      { key: 'join', label: 'Joins', type: 'select', def: 's', options: [['s', 'S-curves (same hand)'], ['c', 'C-curves (alternating hands)']] },
      { key: 'flip', label: 'Mirror hand', type: 'bool', def: false },
      { group: 'Spiral' },
      { key: 'turns', label: 'Turns', min: 0.4, max: 3, step: 0.05, def: 1, rand: [0.7, 1.4] },
      { key: 'reach', label: 'Spiral size', min: 0.35, max: 0.9, step: 0.01, def: 0.8, rand: [0.62, 0.86] },
      { key: 'lead', label: 'Exit angle °', min: 10, max: 150, step: 1, def: 75, rand: [45, 105] },
      { key: 'twist', label: 'Join angle °', min: -60, max: 25, step: 1, def: 0, rand: [-30, 15] },
      { key: 'hub', label: 'Hub', type: 'select', def: 'hub', options: [['hub', 'Solid boss'], ['open', 'Open whirl'], ['eye', 'Eye (island)']] },
      { group: 'Strand' },
      { key: 'width', label: 'Strand width (mm)', min: 0.6, max: 8, step: 0.05, def: 1.8, rand: [1.4, 2.6] },
      { key: 'taper', label: 'Taper to hub', min: 0, max: 0.8, step: 0.01, def: 0.35, rand: [0, 0.6] },
      { key: 'flare', label: 'Flare at joins', min: 0, max: 0.8, step: 0.01, def: 0.15, rand: [0, 0.5] },
      { key: 'fillet', label: 'Fillet', min: 0.05, max: 4, step: 0.01, def: 0.6, rand: [0.3, 1] },
      { group: 'Board' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 6 },
      { key: 'frame', label: 'Frame', type: 'bool', def: false },
      { key: 'fieldGain', label: 'Points → width', min: -1, max: 1, step: 0.01, def: 0.5 },
    ],

    generateBoard(p, ctx) {
      const { board: B, fieldAt, points } = ctx;
      const out = { strokes: [], blobs: [], dots: [], k: Math.max(0.05, p.fillet), count: 0 };
      const hex = p.lattice !== 'square';
      const K = hex ? 3 : 4; // arms per node = neighbours per node
      const L = Math.max(6, p.size); // edge length (node to node)
      const d = L / 2; // node to edge midpoint
      const R = Math.min(0.9, Math.max(0.3, p.reach)) * d;
      const turns = Math.max(0.3, p.turns);
      const rIn = R * (p.hub === 'hub' ? 0.12 : 0.22);
      const pitch = (R - rIn) / (turns * K); // radial distance between neighbouring strands
      // The smooth union bulges by ~k/4 into each gap, so leave MIN_W plus that on both sides.
      const kF = Math.max(0.05, p.fillet);
      const wMax = Math.max(MIN_W, pitch - MIN_W - 0.6 * kF);
      const w2 = Math.min(Math.max(MIN_W, p.width), wMax) / 2;
      const taper = Math.min(0.8, Math.max(0, p.taper));
      const flare = Math.min(0.8, Math.max(0, p.flare));
      // Keep each connector inside its own sector so arms of one node never cross.
      const lead = Math.min(Math.max(5, p.lead), 360 / K - 15) * D2R;
      const sCurve = p.join !== 'c';
      // S-joins cross the midpoint on a diagonal (~55°, the way the strand is already travelling as it leaves the
      // spiral); `twist` offsets that. C-joins must cross square to their mirror, i.e. along the edge.
      const tau = sCurve ? Math.min(80, Math.max(-80, 55 + p.twist)) * D2R : 0;
      const hand0 = p.flip ? -1 : 1;
      const widthAt = points.length && p.fieldGain
        ? (x, y) => Math.min(2.2, Math.max(0.4, 1 + p.fieldGain * fieldAt(x, y)))
        : () => 1;

      // One arm in its edge frame: local (x, y) → world c + x·u + y·v with u toward the midpoint, v = hand·perp(u).
      const span = 2 * Math.PI * turns;
      const phiE = -lead, phi0 = phiE - span;
      const nS = Math.max(16, Math.ceil(turns * 56));
      const local = [], lrad = [];
      for (let i = 0; i <= nS; i++) {
        const f = i / nS, ph = phi0 + span * f, r = rIn + (R - rIn) * f;
        local.push([r * Math.cos(ph), r * Math.sin(ph)]);
        lrad.push(w2 * (1 - taper * (1 - f)));
      }
      const b = (R - rIn) / span; // dr/dφ
      // Connector: a cubic in polar (φ, r) from the spiral end to the midpoint M = (d, 0). Every control radius is
      // ≥ R, so the connector never dips back into the node's own turns. It starts with the spiral's slope dr/dφ = b
      // and reaches M heading at τ to the edge: in polar terms (dr, r·dφ) ∝ (cos τ, sin τ).
      const a = lead / 3;
      const c = ((d - R) * 0.9) / Math.max(0.35, Math.cos(tau));
      const q0 = [phiE, R], q1 = [phiE + a, Math.min(d, R + b * a)], q2 = [(-c * Math.sin(tau)) / d, d - c * Math.cos(tau)], q3 = [0, d];
      const nC = 24;
      for (let i = 1; i <= nC; i++) {
        const t = i / nC, s = 1 - t;
        const k0 = s * s * s, k1 = 3 * s * s * t, k2 = 3 * s * t * t, k3 = t * t * t;
        const ph = k0 * q0[0] + k1 * q1[0] + k2 * q2[0] + k3 * q3[0], r = k0 * q0[1] + k1 * q1[1] + k2 * q2[1] + k3 * q3[1];
        local.push([r * Math.cos(ph), r * Math.sin(ph)]);
        lrad.push(w2 * (1 + flare * t * t * (3 - 2 * t))); // smoothstep: flat where it meets the neighbour
      }

      const arm = (cx, cy, dir, hand) => {
        const ux = Math.cos(dir), uy = Math.sin(dir), vx = -uy * hand, vy = ux * hand;
        const pts = local.map(([x, y]) => [cx + x * ux + y * vx, cy + x * uy + y * vy]);
        const r = pts.map((q, i) => Math.max(MIN_W / 2, lrad[i] * widthAt(q[0], q[1])));
        return { pts, r };
      };
      // One edge as a single stroke: this node's arm, then the neighbour's arm run backwards. Two separate strokes
      // meeting end to end would be smooth-unioned into a bead at the midpoint.
      const edge = (cx, cy, dir, hand, handB) => {
        const a = arm(cx, cy, dir, hand), b = arm(cx + 2 * d * Math.cos(dir), cy + 2 * d * Math.sin(dir), dir + Math.PI, handB);
        b.pts.reverse(); b.r.reverse();
        out.strokes.push({ pts: a.pts.concat(b.pts.slice(1)), r: a.r.concat(b.r.slice(1)) });
      };

      // ---- Lattice nodes, rotated about the board centre; keep those whose spirals can touch the board ----
      const mg = Math.max(0, p.margin);
      const cx0 = B.w / 2, cy0 = B.h / 2, rot = p.angle * D2R, cr = Math.cos(rot), sr = Math.sin(rot);
      const reachOut = Math.hypot(B.w, B.h) / 2 + L * 1.5;
      const pad = d + w2 * 3;
      const onBoard = (x, y, e = 0) => x > mg - pad - e && x < B.w - mg + pad + e && y > mg - pad - e && y < B.h - mg + pad + e;
      const nodes = []; // [x, y, baseDirection, sublattice]
      if (hex) {
        // Honeycomb: A sites on a triangular lattice, B = A + (0, L); A's edges point 90°, 210°, 330°, B's opposite.
        const ax = Math.sqrt(3) * L, ay = 1.5 * L;
        const nj = Math.ceil(reachOut / ay) + 1;
        for (let j = -nj; j <= nj; j++) {
          const ni = Math.ceil(reachOut / ax) + 2;
          for (let i = -ni; i <= ni; i++) {
            const x = i * ax + j * ax / 2, y = j * ay - L / 2;
            nodes.push([x, y, Math.PI / 2, 0], [x, y + L, -Math.PI / 2, 1]);
          }
        }
      } else {
        const n = Math.ceil(reachOut / L) + 1;
        for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) nodes.push([(i + 0.5) * L, (j + 0.5) * L, 0, (i + j) & 1]);
      }
      // Both lattices are bipartite and every edge joins sublattice 0 to 1, so sublattice-0 nodes draw all the edges
      // (looking one edge further out, so edges whose far node alone is on the board are not lost).
      for (const [lx, ly, dir0, sub] of nodes) {
        const x = cx0 + lx * cr - ly * sr, y = cy0 + lx * sr + ly * cr;
        if (sub === 0 && onBoard(x, y, L)) {
          const hB = sCurve ? hand0 : -hand0;
          for (let k = 0; k < K; k++) edge(x, y, dir0 + rot + (k * 2 * Math.PI) / K, hand0, hB);
        }
        if (!onBoard(x, y)) continue;
        const wf = widthAt(x, y);
        if (p.hub === 'hub') out.blobs.push({ x, y, r: Math.max(MIN_W / 2, (rIn + w2 * (1 - taper)) * wf) });
        else if (p.hub === 'eye') {
          const er = rIn - w2 * (1 - taper) * wf - MIN_W;
          // A free island: a post stroke is unioned hard after the blend, so the fillet can't bridge the gap.
          if (er >= 0.5) (out.post = out.post || []).push({ pts: [[x, y], [x, y]], r: [er, er] });
        }
        out.count++;
      }

      if (p.frame) {
        const fw = Math.max(w2, MIN_W);
        const f0 = [mg + fw, mg + fw], f1 = [B.w - mg - fw, mg + fw], f2 = [B.w - mg - fw, B.h - mg - fw], f3 = [mg + fw, B.h - mg - fw];
        out.strokes.push({ pts: [f0, f1, f2, f3, f0], r: [fw, fw, fw, fw, fw] });
      }
      out.clip = { x0: mg, y0: mg, x1: B.w - mg, y1: B.h - mg, k: 0.2 };
      out.count = Math.max(1, out.count);
      return out;
    },
  };
})();
