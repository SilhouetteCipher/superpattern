// Bubble Chamber: the tracks a particle physicist reads off a bubble-chamber photograph, drawn from the rule that
// made them. A uniform magnetic field bends every charged particle onto a circle of radius R = p / qB, so the sign
// of the charge sets the turning sense and the momentum sets how tight it turns. Beam particles cross the chamber
// almost straight; some interact at a vertex and burst into a forward spray of secondaries. Energy loss shrinks R
// as a particle travels (dR/ds = −loss): light electrons lose fast enough to wind into inward spirals, pions barely
// slow and leave long arcs, slow recoil protons range out in a few centimetres and swell as they ionise harder.
// Knock-on electrons (delta rays) curl off the fast tracks; neutral particles leave no track, so a photon shows up
// as an e⁺e⁻ pair curling apart in opposite senses, and a V⁰ as a "V" of two opposite charges, both displaced from
// the vertex. For a clean relief a spiral stops once its next turn would come within width + gap of the last
// (2πR·loss < width + gap). In the stop modes a track also ends where it meets an earlier one (or any earlier one
// but the beams), so the sprays never cross each other. Field points become extra interaction vertices. Output is
// strokes and vertex bulbs only.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_R = 0.3;
  const TAU = Math.PI * 2;

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Uniform-grid point index for the "stop at tracks" test (cell = search radius).
  function makeGrid(cell) {
    const m = new Map();
    const key = (i, j) => i * 73856093 ^ j * 19349663;
    return {
      add(x, y, id) {
        const kk = key(Math.floor(x / cell), Math.floor(y / cell));
        let b = m.get(kk);
        if (!b) m.set(kk, (b = []));
        b.push(x, y, id);
      },
      // True if any stored point not on track `skip` (or `skip2`) lies within r of (x, y); r ≤ cell.
      hit(x, y, r, skip, skip2) {
        const ci = Math.floor(x / cell), cj = Math.floor(y / cell), r2 = r * r;
        for (let j = cj - 1; j <= cj + 1; j++)
          for (let i = ci - 1; i <= ci + 1; i++) {
            const b = m.get(key(i, j));
            if (!b) continue;
            for (let t = 0; t < b.length; t += 3) {
              if (b[t + 2] === skip || b[t + 2] === skip2) continue;
              const dx = b[t] - x, dy = b[t + 1] - y;
              if (dx * dx + dy * dy < r2) return true;
            }
          }
        return false;
      },
    };
  }

  SP.generators.chamber = {
    id: 'chamber',
    name: 'Bubble Chamber',
    board: true,
    schema: [
      { group: 'Chamber' },
      { key: 'beams', label: 'Beam tracks', min: 1, max: 24, step: 1, def: 6, int: true, rand: [3, 9] },
      { key: 'angle', label: 'Beam angle °', min: -180, max: 180, step: 1, def: 0, rand: [-25, 25] },
      { key: 'field', label: 'Magnetic field', min: 0.2, max: 3, step: 0.01, def: 1, rand: [0.6, 1.8] },
      { key: 'events', label: 'Interactions (share of beams)', min: 0, max: 1, step: 0.01, def: 0.6, rand: [0.3, 0.9] },
      { key: 'mult', label: 'Multiplicity', min: 2, max: 10, step: 1, def: 6, int: true, rand: [3, 8] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 23, int: true, rand: [1, 9999] },
      { group: 'Particles' },
      { key: 'spiral', label: 'Electron energy loss', min: 0.02, max: 0.15, step: 0.001, def: 0.07, rand: [0.045, 0.11] },
      { key: 'leptons', label: 'Electron share', min: 0, max: 1, step: 0.01, def: 0.25, rand: [0.1, 0.5] },
      { key: 'deltas', label: 'Delta rays (per 100 mm)', min: 0, max: 4, step: 0.05, def: 0.5, rand: [0, 1.2] },
      { key: 'neutrals', label: 'Pairs and V⁰ decays', min: 0, max: 10, step: 1, def: 3, int: true, rand: [0, 5] },
      { key: 'crossing', label: 'Crossings', type: 'select', def: 'beams', options: [['beams', 'Stop, but cross beams'], ['stop', 'Stop at every track'], ['cross', 'Tracks cross']] },
      { group: 'Tracks' },
      { key: 'width', label: 'Width (mm)', min: 0.6, max: 4, step: 0.05, def: 1.2, rand: [0.9, 1.8] },
      { key: 'ionise', label: 'Proton swell', min: 0, max: 1.5, step: 0.01, def: 0.8, rand: [0.3, 1.2] },
      { key: 'gap', label: 'Min gap (mm)', min: 0.6, max: 4, step: 0.05, def: 1 },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 6 },
    ],

    generateBoard(p, ctx) {
      const { board: B, points } = ctx;
      const rand = rng(p.seed * 2654435761 + 5);
      const out = { strokes: [], blobs: [], count: 0 };
      const w = Math.max(0.6, p.width), rw = Math.max(MIN_R, w / 2), gap = Math.max(0.6, p.gap);
      const mg = Math.max(0, Math.min(p.margin, Math.min(B.w, B.h) / 2 - 10));
      const x0 = mg + rw, y0 = mg + rw, x1 = B.w - mg - rw, y1 = B.h - mg - rw;
      if (x1 - x0 < 10 || y1 - y0 < 10) return out;
      const S = Math.min(x1 - x0, y1 - y0) / 190; // board scale: momenta and decay lengths grow with the board
      const Rp = (100 * S) / Math.max(0.2, p.field); // radius of a unit-momentum track
      const spiral = Math.max(0.005, p.spiral);
      const inside = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
      const a0 = p.angle * D2R, ux = Math.cos(a0), uy = -Math.sin(a0);
      const stop = p.crossing === 'stop' || p.crossing === 'beams';
      const solid = (t) => p.crossing === 'stop' || t.kind !== 'beam'; // tracks the stop test can hit
      const sep = w + gap; // centre distance at which two tracks touch with a clear gap
      const grid = stop ? makeGrid(sep) : null;
      const free = 2 * sep + 1.5; // run-out from a vertex before the stop test starts
      // Per kind: loss rate dR/ds, width factor, whether it swells as it slows.
      const KIND = {
        beam: { loss: 0, wf: 1 },
        pion: { loss: spiral * 0.04, wf: 1 },
        proton: { loss: 0.7, wf: 1.1, swell: true },
        electron: { loss: spiral, wf: 0.85 },
      };
      // A track ends when it gets too tight to read; spirals also end once successive turns would come within
      // `sep` (tested in run). reR is the radius where an electron spiral reaches that spacing.
      const rTight = 1.5 * w, reR = Math.max(rTight, sep / (TAU * spiral));
      const tracks = [], vertices = [];
      const MAX_TRACKS = 600;

      // Integrate one track: θ' = q/R, R' = −loss. Returns its samples; commits it to the stop grid.
      const run = (o) => {
        const K = KIND[o.kind], id = tracks.length;
        let x = o.x, y = o.y, th = o.th, R = o.R, turned = 0, len = 0;
        const R0 = R, Re = o.kind === 'beam' ? 0 : rTight, lmax = o.maxLen || 6 * (B.w + B.h);
        const pts = [[x, y]], rr = [];
        const radius = () => {
          let r = rw * K.wf;
          if (K.swell) r *= 1 + p.ionise * Math.min(1, Math.max(0, 1 - R / R0)) * 0.9;
          return Math.max(MIN_R, r);
        };
        rr.push(radius());
        if (!inside(x, y)) return null;
        while (len < lmax) {
          const h = Math.max(0.25, Math.min(1.2, R * 0.06));
          const dth = (o.q * h) / R;
          const tm = th + dth / 2;
          const nx = x + Math.cos(tm) * h, ny = y + Math.sin(tm) * h;
          if (!inside(nx, ny)) break;
          if (stop && len > free && grid.hit(nx, ny, sep, id, o.parent)) break;
          if (stop && len > free * 3 && grid.hit(nx, ny, sep, id, -2)) break;
          th += dth; turned += Math.abs(dth); len += h;
          R -= K.loss * h;
          if (R <= Re) break;
          if (turned > 1.5 * Math.PI && TAU * R * Math.max(K.loss, 1e-9) < sep) break;
          x = nx; y = ny;
          pts.push([x, y]); rr.push(radius());
        }
        if (len < Math.max(2 * w + 2, o.minLen || 0)) return null;
        const t = { id, pts, r: rr, kind: o.kind, q: o.q, len };
        tracks.push(t);
        if (stop && solid(t)) for (const q of pts) grid.add(q[0], q[1], id);
        return t;
      };
      // Point and heading a given arc length along a track.
      const along = (t, s) => {
        let acc = 0;
        for (let i = 1; i < t.pts.length; i++) {
          const a = t.pts[i - 1], b = t.pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (acc + d >= s) { const f = (s - acc) / (d || 1); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, th: Math.atan2(b[1] - a[1], b[0] - a[0]), i }; }
          acc += d;
        }
        return null;
      };
      const logU = (lo, hi) => lo * Math.pow(hi / lo, rand());

      // A primary interaction: forward spray of pions and electrons, maybe one recoil proton.
      const burst = (vx, vy, th0, n, parent) => {
        vertices.push([vx, vy]);
        const made = [];
        for (let k = 0; k < n; k++) {
          const r = rand(), q = rand() < 0.5 ? 1 : -1;
          const th = th0 + (rand() - 0.5) * (1.1 + rand() * 0.9);
          let o;
          if (r < p.leptons) o = { kind: 'electron', q: -1, R: Math.max(reR * 1.8, Rp * logU(0.18, 0.7)) };
          else o = { kind: 'pion', q, R: Rp * logU(0.3, 3.5) };
          made.push(run(Object.assign(o, { x: vx, y: vy, th, parent })));
        }
        if (rand() < 0.6) made.push(run({ kind: 'proton', q: 1, R: Rp * (0.12 + 0.2 * rand()) * 0.7, x: vx, y: vy, th: th0 + (rand() - 0.5) * 2.4, parent }));
        return made.filter(Boolean);
      };

      // ---- Beam tracks, evenly spread across the chamber, entering on its upstream side ----
      const nB = Math.max(1, Math.round(p.beams));
      const nx = -uy, ny = ux, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const ext = (Math.abs(nx) * (x1 - x0) + Math.abs(ny) * (y1 - y0)) / 2;
      const beams = [];
      for (let i = 0; i < nB; i++) {
        const off = ext * (-0.88 + (1.76 * (i + 0.5 + (rand() - 0.5) * 0.5)) / nB);
        // Back up along the beam to the box edge (slab entry of the ray c + n·off + u·s).
        const bx = cx + nx * off, by = cy + ny * off;
        let s0 = -Infinity;
        if (Math.abs(ux) > 1e-9) s0 = Math.max(s0, Math.min((x0 - bx) / ux, (x1 - bx) / ux));
        if (Math.abs(uy) > 1e-9) s0 = Math.max(s0, Math.min((y0 - by) / uy, (y1 - by) / uy));
        const ex = bx + ux * (s0 + 0.01), ey = by + uy * (s0 + 0.01);
        const hits = rand() < p.events, sv = 0.1 + 0.55 * rand();
        beams.push({ ex, ey, hits, sv });
      }
      // Beams go in first (so in stop mode they are never cut), each ending at its vertex if it interacts.
      const events = [];
      for (const b of beams) {
        const probe = { kind: 'beam', q: 1, R: Rp * 9, x: b.ex, y: b.ey, th: Math.atan2(uy, ux), parent: -1 };
        const t = run(probe);
        if (!t) continue;
        if (b.hits && tracks.length) {
          const v = along(t, t.len * b.sv);
          if (v) {
            t.pts = t.pts.slice(0, v.i); t.r = t.r.slice(0, v.i); t.pts.push([v.x, v.y]); t.r.push(rw); t.len *= b.sv;
            events.push({ x: v.x, y: v.y, th: v.th, n: Math.max(2, Math.round(p.mult)), parent: t.id });
          }
        }
      }
      if (stop) { // the stop grid was filled with the full beams; rebuild it from the trimmed ones
        const g2 = makeGrid(sep);
        for (const t of tracks) if (solid(t)) for (const q of t.pts) g2.add(q[0], q[1], t.id);
        Object.assign(grid, g2);
      }
      for (const q of points) // field points: extra interactions, stronger points throw more tracks
        if (inside(q.x, q.y)) events.push({ x: q.x, y: q.y, th: Math.atan2(uy, ux), n: Math.max(2, Math.round(p.mult * (0.6 + Math.abs(q.strength || 0)))), parent: -1 });

      for (const e of events) if (tracks.length < MAX_TRACKS) burst(e.x, e.y, e.th, e.n, e.parent);

      // ---- Neutrals: invisible flight from a vertex, then a pair (photon) or a V⁰ decay ----
      for (let k = 0; k < Math.round(p.neutrals) && tracks.length < MAX_TRACKS; k++) {
        const src = vertices.length ? vertices[Math.floor(rand() * vertices.length)] : [x0 + (x1 - x0) * rand(), y0 + (y1 - y0) * rand()];
        const th = Math.atan2(uy, ux) + (rand() - 0.5) * 1.4, d = S * (14 + 34 * rand());
        const vx = src[0] + Math.cos(th) * d, vy = src[1] + Math.sin(th) * d;
        if (!inside(vx, vy)) continue;
        const pair = rand() < 0.5, before = tracks.length;
        if (pair) {
          // Photon conversion: e⁺ and e⁻ share the photon's heading and curl apart in opposite senses.
          const R = Math.max(reR * 1.8, Rp * logU(0.15, 0.5)), f = 0.3 + 0.4 * rand();
          const a = run({ kind: 'electron', q: -1, R: Math.max(reR * 1.6, R * f * 2), x: vx, y: vy, th: th + 0.04, parent: -1 });
          run({ kind: 'electron', q: 1, R: Math.max(reR * 1.6, R * (1 - f) * 2), x: vx, y: vy, th: th - 0.04, parent: a ? a.id : -1 });
        } else {
          const open = (0.3 + 0.6 * rand()) / 2;
          const a = run({ kind: 'pion', q: 1, R: Rp * logU(0.25, 1.5), x: vx, y: vy, th: th + open, parent: -1 });
          run({ kind: 'pion', q: -1, R: Rp * logU(0.25, 1.5), x: vx, y: vy, th: th - open, parent: a ? a.id : -1 });
        }
        if (tracks.length > before) vertices.push([vx, vy]);
      }

      // ---- Delta rays: knock-on electrons that curl off the fast tracks ----
      const fast = tracks.filter((t) => t.kind === 'beam' || t.kind === 'pion');
      for (const t of fast) {
        let s = (-Math.log(1 - rand() * 0.999) * 100) / Math.max(1e-3, p.deltas);
        while (p.deltas > 0 && s < t.len - 3 && tracks.length < MAX_TRACKS) {
          const v = along(t, s);
          if (!v) break;
          const side = rand() < 0.5 ? 1 : -1;
          run({ kind: 'electron', q: side, R: reR * (1.5 + 2.2 * rand()), x: v.x, y: v.y, th: v.th - side * (1.2 + 0.4 * rand()), parent: t.id });
          s += (-Math.log(1 - rand() * 0.999) * 100) / p.deltas;
        }
      }

      for (const t of tracks) { out.strokes.push({ pts: t.pts, r: t.r }); out.count++; }
      for (const v of vertices) out.blobs.push({ x: v[0], y: v[1], r: rw * 1.7 });
      out.k = Math.max(0.15, 0.3 * w);
      return out;
    },
  };
})();
