// Tread: tyre treads and lug soles, built the way a tread designer lays one out. A band (one tyre's width)
// runs along the board's long axis, the rolling direction. Circumferential grooves split it into ribs
// (straight or zig-zag); lateral grooves cut the ribs into blocks, and their shape is the tread type:
// symmetric (one slant everywhere), directional (an arrowhead V meeting on the centre line), asymmetric (a
// steep inner half and a stiff, near-straight outer half with blocks twice as long), or lug (each rib slanted
// the other way and staggered, the chevron lugs of off-road tyres and boot soles). Pitch sequencing, the
// rule tyre makers use against tonal road noise: the lateral grooves are not evenly spaced but use three
// pitch lengths (short, medium, long) in a seeded sequence that only steps one size at a time, so a short
// pitch never sits next to a long one. Sipes are narrow closed slots across each block, parallel to its
// lateral grooves. A block the band end cuts is kept only if at least half of it remains, so there are no
// slivers. The board is a signed-distance field: the band, minus grooves joined by a smooth-min (which
// rounds every block corner), minus sipe capsules.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function smin(a, b, k) { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function smax(a, b, k) { return -smin(-a, -b, k); }
  // Signed distance to a box of half-size (hx, hy) with corners rounded by r, centred on the origin.
  function sdBox(x, y, hx, hy, r) {
    const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  }
  // Index of the last entry of sorted array C that is <= q (-1 if none).
  function below(C, q) {
    let lo = 0, hi = C.length - 1, k = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (C[mid] <= q) { k = mid; lo = mid + 1; } else hi = mid - 1; }
    return k;
  }
  const tri = (x) => { const f = x - Math.floor(x); return f < 0.5 ? 4 * f - 1 : 3 - 4 * f; }; // triangle wave in [-1, 1]

  let cache = { key: null };

  SP.generators.tread = {
    id: 'tread',
    name: 'Tread',
    board: true,
    schema: [
      { group: 'Tread' },
      { key: 'pattern', label: 'Pattern', type: 'select', def: 'directional', options: [['directional', 'Directional (V)'], ['symmetric', 'Symmetric slant'], ['asymmetric', 'Asymmetric'], ['lug', 'Chevron lugs']] },
      { key: 'bands', label: 'Bands', min: 1, max: 4, step: 1, def: 1, int: true, rand: [1, 3] },
      { key: 'ribs', label: 'Ribs', min: 1, max: 7, step: 1, def: 4, int: true, rand: [2, 5] },
      { key: 'angle', label: 'Groove angle °', min: -65, max: 65, step: 0.5, def: 32, rand: [-45, 45] },
      { key: 'stagger', label: 'Rib stagger', min: 0, max: 1, step: 0.01, def: 0, rand: [0, 0.6] },
      { key: 'centreRib', label: 'Solid centre rib', type: 'bool', def: false },
      { group: 'Pitch sequence' },
      { key: 'pitch', label: 'Pitch (mm)', min: 8, max: 60, step: 0.5, def: 16, rand: [11, 26] },
      { key: 'pitchVar', label: 'Pitch variation', min: 0, max: 0.4, step: 0.01, def: 0.2, rand: [0, 0.3] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 7, int: true, rand: [1, 9999] },
      { group: 'Grooves' },
      { key: 'groove', label: 'Rib groove (mm)', min: 0.8, max: 12, step: 0.05, def: 4, rand: [2.5, 6] },
      { key: 'lateral', label: 'Lateral groove (mm)', min: 0.8, max: 10, step: 0.05, def: 3, rand: [2, 4.5] },
      { key: 'zig', label: 'Rib groove zig-zag (mm)', min: 0, max: 10, step: 0.1, def: 0, rand: [0, 4] },
      { key: 'round', label: 'Block corner round (mm)', min: 0, max: 6, step: 0.05, def: 1.5, rand: [0.6, 2.5] },
      { group: 'Sipes' },
      { key: 'sipes', label: 'Sipes per block', min: 0, max: 4, step: 1, def: 1, int: true, rand: [0, 2] },
      { key: 'sipeW', label: 'Sipe width (mm)', min: 0.6, max: 3, step: 0.05, def: 0.9, rand: [0.7, 1.4] },
      { key: 'sipeLen', label: 'Sipe length', min: 0.1, max: 0.9, step: 0.01, def: 0.6, rand: [0.35, 0.8] },
      { group: 'Frame' },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 60, step: 0.5, def: 8 },
    ],

    generateBoard(p, ctx) {
      const Bd = ctx.board;
      const m = clamp(p.margin, 0, Math.min(Bd.w, Bd.h) / 2 - 10);
      // Rolling direction (v) runs along the longer side of the board; u runs across the bands.
      const vert = Bd.h >= Bd.w;
      const Across = (vert ? Bd.w : Bd.h) - 2 * m, Lr = (vert ? Bd.h : Bd.w) - 2 * m;
      const key = JSON.stringify([p, Bd.w, Bd.h]);
      if (cache.key !== key) {
        const rand = rng(p.seed * 2654435761);
        const nb = clamp(Math.round(p.bands), 1, 4);
        const g = clamp(p.groove, 0.8, 12);
        const bandGap = Math.max(3, g * 1.5);
        const bw = (Across - (nb - 1) * bandGap) / nb;
        let nr = clamp(Math.round(p.ribs), 1, 7);
        while (nr > 1 && (bw - (nr - 1) * g) / nr < 6) nr--;
        const ribW = (bw - (nr - 1) * g) / nr;
        const t = Math.tan(clamp(p.angle, -65, 65) * D2R);
        const P = Math.max(6, p.pitch), dv = clamp(p.pitchVar, 0, 0.4);
        const sizes = [P * (1 - dv), P, P * (1 + dv)];
        const lw = Math.min(clamp(p.lateral, 0.8, 10), sizes[0] * 0.45);
        // Pitch sequence: a walk over the three sizes that steps at most one size at a time.
        const reach = (bw / 2) * Math.abs(t) * 1.2 + 3 * P + Lr * 0.05 + nb * P * 2;
        const C = [];
        let v = -reach - P, lvl = 1;
        while (v < Lr + reach + P) {
          C.push(v);
          v += sizes[lvl];
          const r = rand();
          lvl = clamp(lvl + (r < 0.3 ? -1 : r < 0.6 ? 1 : 0), 0, 2);
        }
        const Ceven = C.filter((_, i) => i % 2 === 0);
        const zig = Math.min(Math.max(0, p.zig), ribW * 0.3);
        const ribs = [];
        for (let r = 0; r < nr; r++) {
          const uc = -bw / 2 + r * (ribW + g) + ribW / 2;
          let lat = C;
          if (p.pattern === 'asymmetric' && uc > 0) lat = Ceven;
          if (p.centreRib && nr % 2 === 1 && r === (nr - 1) / 2) lat = null;
          ribs.push({ uc, uL: uc - ribW / 2, uR: uc + ribW / 2, lat, off: (r % 2) * clamp(p.stagger, 0, 1) * P, sign: r % 2 ? -1 : 1 });
        }
        const grooveU = [];
        for (let j = 1; j < nr; j++) grooveU.push(-bw / 2 + j * (ribW + g) - g / 2);
        const k = clamp(p.round, 0, Math.min(ribW, sizes[0] - lw) * 0.3);
        const sw = clamp(p.sipeW, 0.6, 3);
        const nsMax = Math.max(0, Math.floor((sizes[0] - lw) / (sw + 1.6)) - 1);
        const ns = clamp(Math.round(p.sipes), 0, Math.min(4, nsMax));
        cache = { key, nb, bw, bandGap, nr, ribW, ribs, grooveU, g, lw, t, P, C, k, sw, ns, zig };
      }
      const { nb, bw, bandGap, ribs, grooveU, g, lw, t, P, C, k, sw, ns, zig } = cache;
      const pat = p.pattern;
      const sipeHalf = (cache.ribW / 2) * clamp(p.sipeLen, 0.1, 0.9);
      // Lateral groove centre-line offset h(u) for a rib (u relative to the band centre).
      const h = (u, rib) => {
        if (pat === 'directional') return t * Math.sqrt(u * u + 4);
        if (pat === 'asymmetric') return t * (0.325 * u - 0.675 * Math.sqrt(u * u + 9));
        if (pat === 'lug') return t * (u - rib.uc) * rib.sign;
        return t * u;
      };
      const rr = Math.min(6, bw / 4);
      const evalFn = (x, y) => {
        const U = (vert ? x : y) - m, V = (vert ? y : x) - m;
        const b = clamp(Math.floor((U + bandGap / 2) / (bw + bandGap)), 0, nb - 1);
        const u = U - b * (bw + bandGap) - bw / 2, vv = V + b * P * 1.7;
        const band = sdBox(u, V - Lr / 2, bw / 2, Lr / 2, rr);
        if (band > 3) return band;
        // Circumferential grooves (zig-zag in v) and the rib this point belongs to.
        let dCirc = 1e9, ri = 0;
        const slope = zig ? (4 * zig) / P : 0, cs = 1 / Math.sqrt(1 + slope * slope);
        for (let j = 0; j < grooveU.length; j++) {
          const c = grooveU[j] + zig * tri(vv / P);
          if (u > c) ri = j + 1;
          dCirc = Math.min(dCirc, Math.abs(u - c) * cs);
        }
        const rib = ribs[ri];
        const hu = h(u, rib), dh = (h(u + 0.01, rib) - h(u - 0.01, rib)) / 0.02, ch = 1 / Math.sqrt(1 + dh * dh);
        const q = vv - rib.off - hu;
        let dLat = 1e9, drop = false;
        if (rib.lat) {
          const L = rib.lat, i = below(L, q);
          for (let n = i - 1; n <= i + 2; n++) if (n >= 0 && n < L.length) dLat = Math.min(dLat, Math.abs(q - L[n]) * ch);
          // A block the band end cuts is kept only if its whole mid-line is inside, so every remnant is at
          // least half a block deep and the ends never leave thin wedges.
          if (i >= 0 && i + 1 < L.length) {
            const vm = (L[i] + L[i + 1]) / 2 + rib.off - b * P * 1.7;
            for (let s = 0; s <= 4 && !drop; s++) {
              const vs = vm + h(rib.uL + ((rib.uR - rib.uL) * s) / 4, rib);
              if (vs < 0 || vs > Lr) drop = true;
            }
          } else drop = true;
        }
        let f = -smin(dCirc - g / 2, dLat - lw / 2, k);
        f = smax(band, f, k);
        if (drop) f = Math.max(f, lw / 2 + dLat);
        if (ns > 0) {
          // Sipes split each pitch cell (of the full sequence) evenly, as closed slots centred on the rib.
          const i = below(C, q);
          if (i >= 0 && i + 1 < C.length) {
            const a = C[i], c = C[i + 1];
            const du = Math.max(0, Math.abs(u - rib.uc) - sipeHalf);
            for (let s = 1; s <= ns; s++) {
              const qs = a + ((c - a) * s) / (ns + 1);
              f = Math.max(f, sw / 2 - Math.hypot((q - qs) * ch, du));
            }
          }
        }
        return f;
      };
      const pad = 3;
      const count = nb * ribs.length * Math.max(1, Math.round(Lr / P));
      return { evalFn, domain: { x0: m - pad, y0: m - pad, x1: Bd.w - m + pad, y1: Bd.h - m + pad }, count };
    },
  };
})();
