// Isostatic Ribs: the rule behind Pier Luigi Nervi's ribbed floors (Gatti wool mill, Palazzo del Lavoro),
// worked out by his engineer Aldo Arcangeli. A loaded plate has, at every point, two principal stress
// directions at right angles. Following them gives two families of curves, the isostatics, that cross only
// at right angles. Ribs laid along these curves carry the load as pure tension and compression, and the
// cells between them become curved coffers. The code builds an analytic stress field for one of four load cases. The first is
// simply supported slab bays: Navier's first term, w = sin(πu)·sin(πv), whose Hessian gives the bending-moment
// directions. The second and third are beams, simply supported or cantilevered (Navier–Jourawski bending and
// shear: the textbook trajectory arcs that Culmann compared with the trabeculae of the femur). The fourth is
// a plate in tension with circular holes, which sums Kirsch's exact solution for each hole. The two
// families are traced separately with Jobard–Lefer evenly-spaced placement. The first lines run along a spine
// through each bay. New seeds are tried one spacing either side of every finished line, and any holes left
// are filled by a scan. A line stops at its bay edge, at a hole, near an isotropic point (where the
// directions are undefined), or when it comes too close to a line of its own family. Lines of the other
// family are meant to cross it. Rib width can follow the principal stress it carries. Frame, beams and hole
// rims are strokes too, so the shared field fillets every junction into one connected, closed-path lattice.
(function () {
  const SP = (window.SP = window.SP || {});
  const D2R = Math.PI / 180;
  const MIN_R = 0.3; // narrowest rib half-width (mm): 0.6 mm wide
  const GAP = 0.9; // minimum clear gap between parallel ribs (mm)

  function rng(seed) {
    let a = seed >>> 0 || 1;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Uniform-grid point index for separation tests (cell = spacing).
  function makeGrid(cell) {
    const m = new Map();
    const key = (i, j) => (i * 73856093) ^ (j * 19349663);
    return {
      add(x, y, line) {
        const kk = key(Math.floor(x / cell), Math.floor(y / cell));
        let b = m.get(kk);
        if (!b) m.set(kk, (b = []));
        b.push(x, y, line);
      },
      near(x, y, r, skip) {
        const ci = Math.floor(x / cell), cj = Math.floor(y / cell), n = Math.ceil(r / cell);
        let best = r * r;
        for (let j = cj - n; j <= cj + n; j++)
          for (let i = ci - n; i <= ci + n; i++) {
            const b = m.get(key(i, j));
            if (!b) continue;
            for (let t = 0; t < b.length; t += 3) {
              if (b[t + 2] === skip) continue;
              const dx = b[t] - x, dy = b[t + 1] - y, d = dx * dx + dy * dy;
              if (d < best) best = d;
            }
          }
        return Math.sqrt(best);
      },
    };
  }

  // Kirsch: stress at local (x, y) round a hole of radius a at the origin, unit tension along x.
  // Returns the perturbation (total minus the far field) as [sxx, syy, sxy].
  function kirsch(x, y, a) {
    const r2 = x * x + y * y, r = Math.sqrt(r2);
    if (r < a) return [0, 0, 0];
    const c = x / r, s = y / r, c2 = c * c - s * s, s2 = 2 * s * c;
    const q = (a * a) / r2, q2 = q * q;
    const srr = 0.5 * (1 - q) + 0.5 * (1 - 4 * q + 3 * q2) * c2;
    const stt = 0.5 * (1 + q) - 0.5 * (1 + 3 * q2) * c2;
    const srt = -0.5 * (1 + 2 * q - 3 * q2) * s2;
    const sxx = srr * c * c + stt * s * s - 2 * srt * s * c;
    const syy = srr * s * s + stt * c * c + 2 * srt * s * c;
    const sxy = (srr - stt) * s * c + srt * (c * c - s * s);
    return [sxx - 1, syy, sxy];
  }

  SP.generators.isostatic = {
    id: 'isostatic',
    name: 'Isostatic Ribs',
    board: true,
    schema: [
      { group: 'Load case' },
      { key: 'load', label: 'Structure', type: 'select', def: 'slab', options: [['slab', 'Slab bays (Nervi)'], ['beam', 'Beams, simply supported'], ['cantilever', 'Cantilevers'], ['holes', 'Plate with holes (Kirsch)']] },
      { key: 'bays', label: 'Bays / beams', min: 1, max: 6, step: 1, def: 2, int: true, rand: [1, 3] },
      { key: 'holes', label: 'Holes', min: 1, max: 12, step: 1, def: 5, int: true, rand: [2, 8] },
      { key: 'holeR', label: 'Hole radius (mm)', min: 4, max: 30, step: 0.5, def: 12, rand: [7, 18] },
      { key: 'angle', label: 'Tension angle °', min: -90, max: 90, step: 1, def: 0, rand: [-45, 45] },
      { key: 'biaxial', label: 'Cross load (× tension)', min: -0.8, max: 0.6, step: 0.01, def: -0.2, rand: [-0.6, 0.4] },
      { key: 'seed', label: 'Seed', min: 1, max: 9999, step: 1, def: 11, int: true, rand: [1, 9999] },
      { group: 'Ribs' },
      { key: 'families', label: 'Families', type: 'select', def: 'both', options: [['both', 'Both (coffers)'], ['major', 'Major only'], ['minor', 'Minor only']] },
      { key: 'spacing', label: 'Spacing (mm)', min: 4, max: 25, step: 0.1, def: 9, rand: [6.5, 13] },
      { key: 'secondary', label: 'Minor spacing (×)', min: 0.5, max: 3, step: 0.05, def: 1, rand: [0.8, 1.8] },
      { key: 'width', label: 'Rib width (mm)', min: 1.2, max: 6, step: 0.05, def: 2.2, rand: [1.6, 3.2] },
      { key: 'weight', label: 'Follow stress', min: 0, max: 1, step: 0.01, def: 0.5, rand: [0, 0.9] },
      { group: 'Frame' },
      { key: 'edge', label: 'Frame / beam width (mm)', min: 0, max: 12, step: 0.1, def: 5, rand: [3, 7] },
      { key: 'margin', label: 'Margin (mm)', min: 0, max: 40, step: 0.5, def: 6 },
      { key: 'fillet', label: 'Fillet', min: 0.05, max: 3, step: 0.01, def: 0.7, rand: [0.3, 1.2] },
    ],

    generateBoard(p, ctx) {
      const { board: B, points } = ctx;
      const out = { strokes: [], blobs: [], count: 0 };
      const mg = Math.max(0, p.margin);
      const eR = Math.max(0, p.edge) / 2;
      const ribR = Math.max(MIN_R, p.width / 2);
      const x0 = mg + Math.max(eR, ribR), y0 = mg + Math.max(eR, ribR);
      const x1 = B.w - x0, y1 = B.h - y0;
      const W = x1 - x0, H = y1 - y0;
      if (W < 10 || H < 10) return out;
      const rand = rng(p.seed * 2654435761 + 7);
      const nb = Math.max(1, Math.min(6, Math.round(p.bays)));

      // ---- Load case: regions and stress tensor [sxx, syy, sxy] ----
      const regs = []; // { x0, y0, x1, y1 } rectangles; holes mode uses one
      const holes = [];
      let stress;
      const frame = [];
      if (p.load === 'slab') {
        // Bays split the longer side into nb; the shorter side gets fewer, so bays come out oblong (about 1.5 : 1)
        // like Nervi's. A square bay has an isotropic point at its centre where the ribs can only stop.
        const along = W >= H;
        const L = along ? W : H, S = along ? H : W;
        const nL = nb, nS = Math.max(1, Math.round(S / (L / nL) / 1.5));
        const cw = (along ? nL : nS), ch = (along ? nS : nL);
        const bw = W / cw, bh = H / ch;
        for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) regs.push({ x0: x0 + i * bw, y0: y0 + j * bh, x1: x0 + (i + 1) * bw, y1: y0 + (j + 1) * bh });
        stress = (x, y, g) => {
          const u = (x - g.x0) / (g.x1 - g.x0), v = (y - g.y0) / (g.y1 - g.y0);
          const ka = Math.PI / (g.x1 - g.x0), kb = Math.PI / (g.y1 - g.y0);
          const su = Math.sin(Math.PI * u), sv = Math.sin(Math.PI * v), cu = Math.cos(Math.PI * u), cv = Math.cos(Math.PI * v);
          const wxx = -ka * ka * su * sv, wyy = -kb * kb * su * sv, wxy = ka * kb * cu * cv, nu = 0.2;
          // Bending moments M = −D[(H) + ν·tr(H)·I] (sign and D dropped: only directions and ratios matter).
          return [-(wxx + nu * wyy), -(wyy + nu * wxx), -(1 - nu) * wxy];
        };
        for (let i = 0; i <= cw; i++) frame.push([[x0 + i * bw, y0], [x0 + i * bw, y1]]);
        for (let j = 0; j <= ch; j++) frame.push([[x0, y0 + j * bh], [x1, y0 + j * bh]]);
      } else if (p.load === 'beam' || p.load === 'cantilever') {
        // Beams stacked across the shorter side, each spanning the longer side.
        const along = W >= H;
        const L = along ? W : H, S = along ? H : W;
        const n = Math.max(1, Math.min(nb, Math.floor(S / 12)));
        const d = S / n;
        for (let k = 0; k < n; k++)
          regs.push(along ? { x0, y0: y0 + k * d, x1, y1: y0 + (k + 1) * d } : { x0: x0 + k * d, y0, x1: x0 + (k + 1) * d, y1 });
        const cant = p.load === 'cantilever';
        stress = (x, y, g) => {
          const s = along ? x - g.x0 : y - g.y0;
          const t = along ? y - (g.y0 + g.y1) / 2 : x - (g.x0 + g.x1) / 2;
          const M = cant ? -0.5 * (L - s) * (L - s) : 0.5 * s * (L - s);
          const V = cant ? L - s : L / 2 - s;
          const sx = (12 * M * t) / (d * d * d), tau = (1.5 * V / d) * (1 - (4 * t * t) / (d * d));
          return along ? [sx, 0, tau] : [0, sx, tau];
        };
        for (let k = 0; k <= n; k++) frame.push(along ? [[x0, y0 + k * d], [x1, y0 + k * d]] : [[x0 + k * d, y0], [x0 + k * d, y1]]);
        frame.push(along ? [[x0, y0], [x0, y1]] : [[x0, y0], [x1, y0]]);
        frame.push(along ? [[x1, y0], [x1, y1]] : [[x0, y1], [x1, y1]]);
      } else {
        regs.push({ x0, y0, x1, y1 });
        // Holes by seeded dart throwing, kept clear of each other and of the frame.
        const R0 = Math.max(2, p.holeR), want = Math.max(1, Math.min(12, Math.round(p.holes)));
        const sp = Math.max(4, p.spacing);
        const fits = (x, y, r) => x - r > x0 + sp && x + r < x1 - sp && y - r > y0 + sp && y + r < y1 - sp &&
          holes.every((h) => Math.hypot(h.x - x, h.y - y) > h.r + r + Math.max(2 * sp, 0.6 * (h.r + r)));
        for (const q of points) { const r = R0; if (fits(q.x, q.y, r)) holes.push({ x: q.x, y: q.y, r }); }
        for (let tries = 0; tries < 600 && holes.length < want + points.length; tries++) {
          const r = R0 * (0.7 + 0.6 * rand());
          const x = x0 + rand() * W, y = y0 + rand() * H;
          if (fits(x, y, r)) holes.push({ x, y, r });
        }
        const loads = [[p.angle * D2R, 1], [p.angle * D2R + Math.PI / 2, Math.max(-0.8, Math.min(0.6, p.biaxial))]];
        stress = (x, y) => {
          let sxx = 0, syy = 0, sxy = 0;
          for (const [a, mag] of loads) {
            if (!mag) continue;
            const c = Math.cos(a), s = Math.sin(a);
            let lxx = 1, lyy = 0, lxy = 0; // far field in the load's own frame
            for (const h of holes) {
              const dx = x - h.x, dy = y - h.y;
              const k = kirsch(c * dx + s * dy, -s * dx + c * dy, h.r);
              lxx += k[0]; lyy += k[1]; lxy += k[2];
            }
            // Rotate back to board axes.
            sxx += mag * (lxx * c * c + lyy * s * s - 2 * lxy * s * c);
            syy += mag * (lxx * s * s + lyy * c * c + 2 * lxy * s * c);
            sxy += mag * ((lxx - lyy) * s * c + lxy * (c * c - s * s));
          }
          return [sxx, syy, sxy];
        };
        frame.push([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]);
      }

      const regionOf = (x, y) => {
        for (let i = 0; i < regs.length; i++) {
          const g = regs[i];
          if (x >= g.x0 && x <= g.x1 && y >= g.y0 && y <= g.y1) {
            for (const h of holes) if (Math.hypot(x - h.x, y - h.y) < h.r) return -1;
            return i;
          }
        }
        return -1;
      };
      // Principal stresses: σ = m ± R; family 0 (major) along angle θ, family 1 at θ + 90°.
      const principal = (x, y, g) => {
        const [sxx, syy, sxy] = stress(x, y, g);
        const m = (sxx + syy) / 2, A = (sxx - syy) / 2, R = Math.hypot(A, sxy);
        const th = 0.5 * Math.atan2(sxy, A);
        return { R, th, s: [m + R, m - R] };
      };

      // Reference levels for the isotropic-point cut-off and the stress-weighted width.
      const ref = regs.map((g) => {
        const Rs = [], S0 = [], S1 = [];
        for (let j = 1; j < 20; j++) for (let i = 1; i < 20; i++) {
          const x = g.x0 + ((g.x1 - g.x0) * i) / 20, y = g.y0 + ((g.y1 - g.y0) * j) / 20;
          if (regionOf(x, y) < 0) continue;
          const pr = principal(x, y, g);
          Rs.push(pr.R); S0.push(Math.abs(pr.s[0])); S1.push(Math.abs(pr.s[1]));
        }
        const q = (a, f) => { a.sort((u, v) => u - v); return a.length ? a[Math.floor((a.length - 1) * f)] : 1; };
        return { R: q(Rs, 0.5) || 1e-9, s: [q(S0, 0.9) || 1e-9, q(S1, 0.9) || 1e-9] };
      });

      const fams = p.families === 'major' ? [0] : p.families === 'minor' ? [1] : [0, 1];
      const base = Math.max(4, p.spacing);
      const lines = [];

      for (const f of fams) {
        const dsep = f === 1 && fams.length === 2 ? base * Math.max(0.5, p.secondary) : base;
        const dtest = 0.5 * dsep;
        const h = Math.min(1, dsep * 0.12);
        const grid = makeGrid(dsep);
        const famLines = [];

        // Unit direction of family f at (x, y), in region gi, aligned with `prev` if given.
        const dir = (x, y, gi, prev) => {
          if (regionOf(x, y) !== gi) return null;
          const pr = principal(x, y, regs[gi]);
          if (pr.R < 0.03 * ref[gi].R) return null; // near an isotropic point: no direction
          const a = pr.th + (f ? Math.PI / 2 : 0);
          let dx = Math.cos(a), dy = Math.sin(a);
          if (prev) {
            const dot = dx * prev[0] + dy * prev[1];
            if (Math.abs(dot) < 0.8) return null; // direction field flips here: stop
            if (dot < 0) { dx = -dx; dy = -dy; }
          }
          return [dx, dy];
        };
        const maxSteps = Math.ceil((3 * (W + H)) / h);
        const trace = (sx, sy, gi, d0, id) => {
          const pts = [];
          let x = sx, y = sy, prev = d0, edge = false;
          const own = makeGrid(dsep), lag = Math.ceil((2.2 * dtest) / h);
          for (let k = 0; k < maxSteps; k++) {
            const a = dir(x, y, gi, prev);
            if (!a) break;
            const b = dir(x + a[0] * h * 0.5, y + a[1] * h * 0.5, gi, a);
            if (!b) break;
            let nx = x + b[0] * h, ny = y + b[1] * h;
            if (regionOf(nx, ny) !== gi) {
              edge = true;
              // Run on to the bay edge / hole rim so the rib joins the frame.
              for (let t = 0.5, lo = 0, hi = 1; t > 0.01; t /= 2) {
                const mx = x + b[0] * h * ((lo + hi) / 2), my = y + b[1] * h * ((lo + hi) / 2);
                if (regionOf(mx, my) === gi) lo = (lo + hi) / 2; else hi = (lo + hi) / 2;
                nx = x + b[0] * h * lo; ny = y + b[1] * h * lo;
              }
              pts.push([nx, ny]);
              break;
            }
            if (grid.near(nx, ny, dtest, id) < dtest) break;
            if (pts.length > lag) { const q = pts[pts.length - lag]; own.add(q[0], q[1], 0); }
            if (own.near(nx, ny, dtest, -1) < dtest) break;
            pts.push([nx, ny]);
            prev = b; x = nx; y = ny;
          }
          return { pts, edge };
        };
        const tryLine = (sx, sy) => {
          const gi = regionOf(sx, sy);
          if (gi < 0) return null;
          const d = dir(sx, sy, gi, null);
          if (!d) return null;
          if (grid.near(sx, sy, dsep * 0.98, -1) < dsep * 0.98) return null;
          const id = lines.length + famLines.length;
          const fw = trace(sx, sy, gi, d, id);
          const bk = trace(sx, sy, gi, [-d[0], -d[1]], id);
          const pts = [...bk.pts.reverse(), [sx, sy], ...fw.pts];
          // Short lines are stubs unless they run frame to frame; one free end needs a longer run.
          const len = (pts.length - 1) * h, ends = fw.edge + bk.edge;
          if (len < (ends === 2 ? 1.2 : ends === 1 ? 2.5 : 3.5) * dsep) return null;
          const line = { pts, f, gi, id };
          famLines.push(line);
          pts.forEach((q) => grid.add(q[0], q[1], id));
          return line;
        };

        // Spine seeds: a straight line through each region's centre, across the family's direction there.
        for (let gi = 0; gi < regs.length; gi++) {
          const g = regs[gi];
          const cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2;
          let d = null;
          for (const [ox, oy] of [[0, 0], [0.11, 0.07], [-0.13, 0.09], [0.07, -0.17]]) {
            d = dir(cx + ox * (g.x1 - g.x0), cy + oy * (g.y1 - g.y0), gi, null);
            if (d) break;
          }
          const nx = d ? -d[1] : 0, ny = d ? d[0] : 1;
          const reach = Math.hypot(g.x1 - g.x0, g.y1 - g.y0) / 2;
          for (let k = 0; (k + 0.5) * dsep < reach; k++)
            for (const s of [1, -1]) tryLine(cx + s * nx * (k + 0.5) * dsep, cy + s * ny * (k + 0.5) * dsep);
        }
        // Jobard–Lefer: try seeds a spacing either side of every finished line, then scan for holes left.
        const every = Math.max(1, Math.round(dsep / 2 / h));
        const grow = () => {
          for (let li = 0; li < famLines.length && famLines.length < 3000; li++) {
            const P = famLines[li].pts;
            for (let k = 0; k < P.length; k += every) {
              const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)];
              const tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
              for (const s of [-1, 1]) tryLine(P[k][0] - (s * ty * dsep) / tl, P[k][1] + (s * tx * dsep) / tl);
            }
          }
        };
        grow();
        for (let y = y0 + dsep / 2; y < y1; y += dsep / 2)
          for (let x = x0 + dsep / 2; x < x1; x += dsep / 2) {
            const n0 = famLines.length;
            tryLine(x, y);
            if (famLines.length > n0) grow();
          }

        // ---- Rib widths: optionally follow the principal stress, never closer than GAP to a neighbour ----
        const rMax = Math.max(MIN_R, Math.min(ribR, (dsep - GAP) / 2));
        const wgt = Math.max(0, Math.min(1, p.weight));
        for (const line of famLines) {
          const { pts, gi, id } = line;
          const g = regs[gi], sref = ref[gi].s[f];
          const bound = pts.map(([x, y]) => {
            const sm = Math.min(1.6, Math.abs(principal(x, y, g).s[f]) / sref);
            const want = rMax * (1 - wgt + wgt * Math.sqrt(sm));
            return Math.max(MIN_R, Math.min(want, (grid.near(x, y, 2 * rMax + GAP, id) - GAP) / 2, rMax * 1.25));
          });
          let r = bound.slice();
          for (let pass = 0; pass < 4; pass++) {
            const s = r.slice();
            for (let k = 1; k < r.length - 1; k++) s[k] = Math.min(bound[k], (r[k - 1] + 2 * r[k] + r[k + 1]) / 4);
            r = s;
          }
          r = r.map((v) => Math.max(MIN_R, v));
          out.strokes.push({ pts, r });
          out.count++;
        }
        lines.push(...famLines);
      }

      // ---- Frame, bay beams and hole rims ----
      if (eR >= MIN_R) {
        for (const seg of frame) out.strokes.push({ pts: seg, r: seg.map(() => eR) });
        for (const hl of holes) {
          const rr = hl.r + eR * 0.5, n = Math.max(24, Math.ceil((2 * Math.PI * rr) / 1.5)), pts = [];
          for (let k = 0; k <= n; k++) pts.push([hl.x + rr * Math.cos((k / n) * 2 * Math.PI), hl.y + rr * Math.sin((k / n) * 2 * Math.PI)]);
          out.strokes.push({ pts, r: pts.map(() => eR * 0.75) });
        }
      }
      return out;
    },
  };
})();
