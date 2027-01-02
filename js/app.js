(function () {
  const SP = window.SP;
  const $ = (id) => document.getElementById(id);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const defaultsOf = (schema) => { const o = {}; for (const s of schema) if (s.key) o[s.key] = s.def; return o; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const chance = (p) => Math.random() < p;

  // ---------------- State ----------------
  const state = {
    gen: 'molecule',
    params: SP.defaultsFor('molecule'),
    layout: defaultsOf(SP.layoutSchema),
    field: Object.assign(defaultsOf(SP.fieldSchema), { points: [] }),
    board: { w: 200, h: 200 },
    render: defaultsOf(SP.renderSchema),
    tile: defaultsOf(SP.tileSchema),
  };
  const ui = {
    ref: { show: false, opacity: 0.4, w: 220.8, x: 100, y: 100 },
    exp: { mode: 'shapes', tol: 0.004, res: 0.08, dp: 4 },
    showNodes: false, showField: false, refMove: false, selected: -1, showRepeats: true,
  };
  const view = { cx: 100, cy: 100, zoom: 3 };

  const refSchema = [
    { key: 'show', label: 'Show underlay', type: 'bool', def: false },
    { key: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.01, def: 0.4 },
    { key: 'w', label: 'Width (mm)', min: 10, max: 600, step: 0.1, def: 220.8 },
    { key: 'x', label: 'Centre X', min: -200, max: 600, step: 0.1, def: 100 },
    { key: 'y', label: 'Centre Y', min: -200, max: 600, step: 0.1, def: 100 },
  ];
  const exportSchema = [
    { key: 'mode', label: 'Structure', type: 'select', def: 'shapes',
      tip: 'No effect on file weight.\n\nHow the loops are grouped into <path> elements. Same geometry and file size either way; this only changes what you get when you select or import.\n• One path per shape: each solid piece with its holes is one path (best for CAD).\n• Single compound path: the whole pattern is one path.\n• Every loop separate: each outline and each hole is its own path.',
      options: [['shapes', 'One path per shape'], ['compound', 'Single compound path'], ['separate', 'Every loop separate']] },
    { key: 'tol', label: 'Curve tolerance (mm)', min: 0.001, max: 0.05, step: 0.001, def: 0.004,
      tip: 'Slide right for a lighter file, left for a more exact outline.\n\nHow far the exported Bézier curves may stray from the true outline, in mm. This is the main control over file weight: a looser tolerance fits each loop with fewer, longer curves (lighter file, fewer nodes in CAD); a tighter one splits the loop into more curves to hug the shape. 0.004 mm is already far below anything you can print; 0.01–0.02 mm is usually fine and much lighter.' },
    { key: 'res', label: 'Sampling step (mm)', min: 0.02, max: 0.4, step: 0.01, def: 0.08,
      tip: 'Slide left for finer detail (slower), right for a faster export. Little effect on file weight.\n\nGrid spacing used to trace the outline before curve fitting, in mm. It sets the smallest detail that can be captured and how smooth the trace is; it does not add curves by itself (the tolerance decides that). Smaller = finer detail but slower export and more memory; larger = faster but can smooth away tight corners, and features thinner than about 2× the step may vanish. 0.08 mm suits most patterns.' },
    { key: 'dp', label: 'Decimals', min: 2, max: 6, step: 1, def: 4, int: true,
      tip: 'Slide left for a slightly lighter file, right for more precision.\n\nDecimal places written for each coordinate in the SVG. More digits = bigger file for the same number of curves, with no visible difference past about 3 (0.001 mm). Dropping from 4 to 3 trims file size by roughly 15–20%; going below 3 can introduce tiny steps at curve joins.' },
  ];

  // ---------------- Presets ----------------
  const P = (over) => Object.assign(SP.defaultsFor('molecule'), over);
  const BUILTIN = [
    { name: 'Molecule', ref: { src: 'ref/molecule.png', w: 220.8, x: 100, y: 100 },
      state: { gen: 'molecule', params: P({}), layout: defaultsOf(SP.layoutSchema), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Molecule field', state: {
      gen: 'molecule', params: P({}), layout: Object.assign(defaultsOf(SP.layoutSchema), { type: 'hex', spacing: 34, scale: 0.29, fit: 'whole' }),
      field: { scaleAmt: 1, thickAmt: 0, dotAmt: 0, points: [{ x: 92, y: 96, radius: 115, strength: -0.8, falloff: 'smooth' }] } } },
    { name: 'Snowflake', state: { gen: 'molecule', params: P({ branches: 6, branchR: 40, arms: 3, spread: 110, armLen: 20, stemLen: 26, stroke: 3.6, bulb: 1.5, dotR: 4.2, dotRing: 44, gap: 3.2, centerDot: true, centerR: 7 }) } },
    { name: 'Swirl', state: { gen: 'molecule', params: P({ branches: 8, branchR: 44, arms: 2, spread: 90, armLen: 22, stemLen: 16, bend: 0.8, twist: 28, stroke: 4, bulb: 1.35, dotR: 5, dotRing: 40, gap: 3.5 }) } },
    { name: 'Tri node', state: { gen: 'molecule', params: P({ branches: 3, branchR: 34, arms: 2, spread: 150, armLen: 30, stemLen: 20, stroke: 6.5, bulb: 1.3, fillet: 2.4, dotR: 9, dotRing: 42, gap: 5 }) } },
    { name: 'Petals', state: { gen: 'molecule', params: P({ branches: 10, branchR: 48, arms: 1, spread: 0, armLen: 18, stemLen: 26, taper: 0.6, stroke: 4.2, bulb: 1.6, fillet: 2, dotR: 4, dotRing: 58, gap: 3, centerDot: true, centerR: 10 }) } },
    { name: 'Lattice', state: {
      gen: 'molecule', params: P({ branches: 4, branchR: 22, arms: 2, spread: 90, armLen: 14, stemLen: 10, stroke: 3.4, bulb: 1.35, fillet: 1.8, dotR: 3.6, dotRing: 25, gap: 2.6 }),
      layout: Object.assign(defaultsOf(SP.layoutSchema), { type: 'square', spacing: 64, scale: 1, alternate: true }),
      field: { scaleAmt: 0, thickAmt: 0.7, dotAmt: 0.7, points: [{ x: 100, y: 100, radius: 120, strength: 0.8, falloff: 'smooth' }] } } },
  ];
  const DG = (over) => Object.assign(SP.defaultsFor('dashgrid'), over);
  BUILTIN.push(
    { name: 'Dash grid', ref: { src: 'ref/dashgrid.png', w: 224.4, x: 61.5, y: 60.5 },
      state: { gen: 'dashgrid', params: DG({}), field: { points: [{ x: 74.2, y: 61.2, radius: 82.7, strength: 0.89, falloff: 'smooth' }] }, board: { w: 120, h: 120 } } },
    { name: 'Dash field', state: { gen: 'dashgrid', params: DG({ cols: 17, rows: 17, pitch: 10, base: 0.15, gradAmt: 0.2, jitter: 0.15, fieldGain: 1.2 }),
      field: { points: [{ x: 70, y: 75, radius: 85, strength: 1, falloff: 'smooth' }, { x: 150, y: 140, radius: 50, strength: 0.7, falloff: 'gauss' }] }, board: { w: 200, h: 200 } } },
    { name: 'Dash square', state: { gen: 'dashgrid', params: DG({ lattice: 'square', cols: 14, rows: 14, pitch: 12, gradAngle: -45, gradAmt: 1.4, bias: 0.5, dotMax: 0.38, dashMax: 0.4, crossT: 1.05 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const TU = (over) => Object.assign(SP.defaultsFor('turing'), over);
  BUILTIN.push(
    { name: 'Turing', state: { gen: 'turing', params: TU({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Turing fine', state: { gen: 'turing', params: TU({ wavelength: 12, seed: 11 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Turing flow', state: { gen: 'turing', params: TU({ shape: 'hex', aniso: 0.6, flowAngle: 30, seed: 5, cellSize: 170 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Turing field', state: { gen: 'turing', params: TU({ shape: 'board', wavelength: 11, seed: 21, fieldThick: 0.6, fieldBias: 1.2 }),
      field: { points: [{ x: 70, y: 70, radius: 90, strength: 0.9, falloff: 'smooth' }, { x: 145, y: 145, radius: 60, strength: -0.6, falloff: 'smooth' }] }, board: { w: 200, h: 200 } } },
  );
  const MA = (over) => Object.assign(SP.defaultsFor('marble'), over);
  BUILTIN.push(
    { name: 'Marble', state: { gen: 'marble', params: MA({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Marble fine', state: { gen: 'marble', params: MA({ spacing: 9, warp: 30, warpScale: 120, seed: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Marble board', state: { gen: 'marble', params: MA({ shape: 'board', spacing: 11, warp: 55, warpScale: 170, seed: 14 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Marble vortex', state: { gen: 'marble', params: MA({ seed: 14, fieldWarp: 2.2, fieldThick: 0.2 }),
      field: { points: [{ x: 100, y: 100, radius: 70, strength: 1, falloff: 'smooth' }] }, board: { w: 200, h: 200 } } },
  );
  const DT = (over) => Object.assign(SP.defaultsFor('dotgrid'), over);
  BUILTIN.push(
    { name: 'Dot grid', state: { gen: 'dotgrid', params: DT({}), field: { points: [{ x: 145, y: 145, radius: 80, strength: 1, falloff: 'smooth' }] }, board: { w: 200, h: 200 } } },
    { name: 'Dot field', state: { gen: 'dotgrid', params: DT({ cols: 18, rows: 18, pitch: 10, depth: 0, gather: 0.55, stretch: 0.6, shrink: 0.15, pull: 0 }),
      field: { points: [{ x: 128, y: 120, radius: 75, strength: 1, falloff: 'smooth' }, { x: 55, y: 60, radius: 45, strength: 0.8, falloff: 'gauss' }] }, board: { w: 200, h: 200 } } },
    { name: 'Dot bloom', state: { gen: 'dotgrid', params: DT({ lattice: 'hex', cols: 13, rows: 15, pitch: 12, gain: -0.8, shrink: 0.6, stretch: 0.8, subdiv: 3, merge: 0 }),
      field: { points: [{ x: 100, y: 100, radius: 85, strength: 1, falloff: 'smooth' }] }, board: { w: 200, h: 200 } } },
  );
  const TR = (over) => Object.assign(SP.defaultsFor('truchet'), over);
  BUILTIN.push(
    { name: 'Truchet path', state: { gen: 'truchet', params: TR({ seed: 234, flip: 0.1 }), field: { points: [] }, board: { w: 150, h: 200 } } },
    { name: 'Truchet weave', state: { gen: 'truchet', params: TR({ pattern: 'random', cols: 10, rows: 10, select: 'all', width: 0.2, seed: 7 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Truchet tracks', state: { gen: 'truchet', params: TR({ pattern: 'random', cols: 7, rows: 7, select: 'all', width: 0.3, tracks: 3, trackGap: 0.13, seed: 21 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Truchet circles', state: { gen: 'truchet', params: TR({ pattern: 'checker', flip: 0.18, cols: 9, rows: 9, select: 'all', width: 0.26, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Truchet field', state: { gen: 'truchet', params: TR({ pattern: 'random', cols: 12, rows: 12, select: 'all', width: 0.18, fieldWidth: 1.2, seed: 12 }),
      field: { points: [{ x: 100, y: 100, radius: 90, strength: 1, falloff: 'smooth' }] }, board: { w: 200, h: 200 } } },
  );
  BUILTIN.push(
    { name: 'Truchet → grid', state: { gen: 'truchet', params: TR({ pattern: 'random', cols: 14, rows: 14, select: 'all', width: 0.22, fieldMorph: 1.5, morphSharp: 3, seed: 8 }),
      field: { points: [{ x: 125, y: 90, radius: 85, strength: 1, falloff: 'smooth' }] }, board: { w: 200, h: 200 } } },
    { name: 'Halftone G', state: { gen: 'halftone', params: Object.assign(SP.defaultsFor('halftone'), {}), field: { points: [], minIsland: 0.3 }, board: { w: 140, h: 200 } } },
    { name: 'Halftone word', state: { gen: 'halftone', params: Object.assign(SP.defaultsFor('halftone'), { text: 'Aa', size: 0.7, offY: 0.1, cols: 34, lattice: 'hex', diffAngle: 0, diffStart: -0.2, streak: 0.3 }), field: { points: [], minIsland: 0.3 } } },
    { name: 'Tile twist', state: { gen: 'tilegrid', params: Object.assign(SP.defaultsFor('tilegrid'), { rotGrad: 0, fieldRot: 90, fieldScale: -0.4 }),
      field: { points: [{ x: 100, y: 100, radius: 90, strength: 1, falloff: 'smooth' }] } } },
    { name: 'Hex rhythm', state: { gen: 'tilegrid', params: Object.assign(SP.defaultsFor('tilegrid'), { shape: 'poly', sides: 6, cols: 10, rows: 10, size: 0.8, rotGrad: 30, scaleGrad: -0.8, scaleAngle: 90 }) } },
    { name: 'Shape tiles fine', state: { gen: 'shapetiles', params: Object.assign(SP.defaultsFor('shapetiles'), { cols: 8, rows: 8, gap: 1.6, round: 1.2, seed: 7 }) } },
  );
  const KW = (over) => Object.assign(SP.defaultsFor('knotwork'), over);
  BUILTIN.push(
    { name: 'Knotwork', state: { gen: 'knotwork', params: KW({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Knot panels', state: { gen: 'knotwork', params: KW({ pattern: 'panels', cols: 8, rows: 8, period: 2, doors: 0.3, width: 0.38, gap: 1.4, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Knot rings', state: { gen: 'knotwork', params: KW({ pattern: 'rings', cols: 8, rows: 8, period: 2, doors: 0.15, width: 0.4, sharp: 0.55, gap: 1.8, seed: 41 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const HK = (over) => Object.assign(SP.defaultsFor('hankin'), over);
  BUILTIN.push(
    { name: 'Hankin stars', state: { gen: 'hankin', params: HK({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Rosette lattice', state: { gen: 'hankin', params: HK({ tiling: 'dodeca', size: 14, angle: 62, width: 2, fillet: 0.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Star sweep', state: { gen: 'hankin', params: HK({ tiling: 'hex', size: 16, angle: 52, delta: 0.22, sweep: 32, sweepDir: 0, width: 1.8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const PN = (over) => Object.assign(SP.defaultsFor('panels'), over);
  BUILTIN.push(
    { name: 'Hull panels', state: { gen: 'panels', params: PN({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Fine plating', state: { gen: 'panels', params: PN({ splits: 7, minSize: 10, stop: 0.1, gap: 1.4, chamfer: 0.25, insetChance: 0.15, ventChance: 0.3, slotPitch: 3, rivetChance: 0.6, rivetR: 0.7, seed: 19 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Framed bays', state: { gen: 'panels', params: PN({ splits: 4, minSize: 30, stop: 0.05, gap: 3, chamfer: 0.5, chamferChance: 0.8, insetChance: 0.8, rim: 4, insetGap: 2, ventChance: 0.1, rivetChance: 0.2, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CD = (over) => Object.assign(SP.defaultsFor('conduits'), over);
  BUILTIN.push(
    { name: 'Conduits', state: { gen: 'conduits', params: CD({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Single pipes', state: { gen: 'conduits', params: CD({ pitch: 9, runs: 30, pipes: 1, vary: false, pipeW: 3.2, turn: 0.4, collarEvery: 1.5, collarOut: 1.2, boxSize: 7, seed: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Cable bundles', state: { gen: 'conduits', params: CD({ pitch: 16, runs: 10, pipes: 4, vary: false, pipeW: 1.6, pipeGap: 1, elbow: 0.5, collars: true, collarEvery: 3, collarW: 2.6, collarOut: 1.5, boxes: false, seed: 33 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const HD = (over) => Object.assign(SP.defaultsFor('hud'), over);
  BUILTIN.push(
    { name: 'HUD reticle', state: { gen: 'hud', params: HD({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Dense dial', state: { gen: 'hud', params: HD({ rings: 14, inner: 8, pitch: 4.5, wMin: 0.9, wMax: 2.4, segMax: 10, gapDeg: 5, drop: 0.15, tickChance: 0.4, tickDeg: 3, tickLen: 2, centreDot: 2, cross: false, seed: 27 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Sweep gauges', state: { gen: 'hud', params: HD({ rings: 5, inner: 24, pitch: 11, wMin: 3, wMax: 7, segMax: 4, gapDeg: 14, drop: 0.4, tickChance: 0.2, tickLen: 4, brackets: false, cross: false, centreDot: 10, seed: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const HX = (over) => Object.assign(SP.defaultsFor('hexplate'), over);
  BUILTIN.push(
    { name: 'Hex plating', state: { gen: 'hexplate', params: HX({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Damaged armour', state: { gen: 'hexplate', params: HX({ cell: 12, gap: 1.4, missing: 0.05, missGrad: 0.7, missAngle: 35, insetChance: 0.15, splitChance: 0.35, splitN: 'mix', holeChance: 0.1, seed: 12 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Framed hexes', state: { gen: 'hexplate', params: HX({ cell: 24, gap: 2.4, orient: 'flat', edge: 'whole', round: 1.5, missing: 0, insetChance: 0.9, rim: 3.5, insetGap: 1.8, splitChance: 0, holeChance: 0.1, holeR: 0.4, seed: 2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const RO = (over) => Object.assign(SP.defaultsFor('readout'), over);
  BUILTIN.push(
    { name: 'Readout', state: { gen: 'readout', params: RO({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Data columns', state: { gen: 'readout', params: RO({ columns: 2, rowH: 4.5, rowGap: 2, vary: 0.2, mix: 'text', density: 0.85, gapX: 2.5, seed: 7 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Gauge wall', state: { gen: 'readout', params: RO({ rowH: 9, rowGap: 3, vary: 0.5, mix: 'gauges', density: 0.9, gapX: 4, round: 0.6, seed: 101 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const PL = (over) => Object.assign(SP.defaultsFor('panellines'), over);
  const SM = (over) => Object.assign(SP.defaultsFor('seams'), over);
  const STL = (over) => Object.assign(SP.defaultsFor('steplines'), over);
  const GB = (over) => Object.assign(SP.defaultsFor('greebles'), over);
  const MK = (over) => Object.assign(SP.defaultsFor('markings'), over);
  BUILTIN.push(
    { name: 'Panel lines', state: { gen: 'panellines', params: PL({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Fine scribing', state: { gen: 'panellines', params: PL({ splits: 8, minSize: 9, stop: 0.08, wMajor: 1.2, wMinor: 0.6, jog: 0.4, jogSize: 3, stub: 0.2, double: 0.15, outlineChance: 0.1, hatchChance: 0.1, dotChance: 0.15, seed: 21 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Big plates', state: { gen: 'panellines', params: PL({ splits: 4, minSize: 30, stop: 0.2, wMajor: 2.4, wMinor: 1.2, jog: 0.5, jogSize: 7, double: 0.5, doubleGap: 3.5, outlineChance: 0.4, outlineInset: 5, hatchChance: 0.2, hatchRound: 3, dotChance: 0.5, dotR: 1, seed: 9 }), field: { points: [] }, board: { w: 300, h: 150 } } },
    { name: 'Hull seams', state: { gen: 'seams', params: SM({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Raked plating', state: { gen: 'seams', params: SM({ angle: -12, hMin: 9, hMax: 16, lMin: 25, lMax: 80, bond: 'half', courseW: 1.1, jointW: 0.7, double: 0.3, rivetChance: 0.7, rivetR: 0.5, rivetPitch: 4, rivetInset: 1.8, seed: 3 }), field: { points: [] }, board: { w: 300, h: 150 } } },
    { name: 'Heavy courses', state: { gen: 'seams', params: SM({ hMin: 24, hMax: 44, lMin: 40, lMax: 120, courseW: 2.4, jointW: 1.4, double: 0.4, doubleGap: 3, partial: 0.25, rivetChance: 0.3, rivetR: 0.9, rivetPitch: 7, insetChance: 0.35, insetBy: 4, seed: 14 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Stepped lines', state: { gen: 'steplines', params: STL({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Raceways', state: { gen: 'steplines', params: STL({ pitch: 3.5, fill: 0.55, colW: 10, style: '90', stepChance: 0.35, stepMax: 3, endChance: 0.04, startChance: 0.04, wMin: 0.7, wMax: 1.4, thick: 0.15, pads: false, seed: 17 }), field: { points: [] }, board: { w: 300, h: 150 } } },
    { name: 'Sparse traces', state: { gen: 'steplines', params: STL({ angle: 90, pitch: 8, fill: 0.25, colW: 20, stepChance: 0.3, stepMax: 1, endChance: 0.1, startChance: 0.08, wMin: 1, wMax: 2.6, thick: 0.35, padR: 2.2, seed: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Greebles', state: { gen: 'greebles', params: GB({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Access hatches', state: { gen: 'greebles', params: GB({ cover: 0.18, sizeMin: 12, sizeMax: 40, aspect: 2, gap: 6, cluster: 0.3, mix: 'hatches', lineW: 1.2, dotR: 0.9, round: 2.5, seed: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Vent clusters', state: { gen: 'greebles', params: GB({ cover: 0.3, sizeMin: 6, sizeMax: 24, aspect: 4, grid: 2, gap: 3, cluster: 0.8, mix: 'vents', slotW: 1, slotPitch: 2.4, lineW: 0.8, seed: 27 }), field: { points: [] }, board: { w: 300, h: 150 } } },
    { name: 'Hull markings', state: { gen: 'markings', params: MK({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Warning stripes', state: { gen: 'markings', params: MK({ count: 12, hMin: 5, hMax: 14, lMin: 40, lMax: 160, orient: 'h', mix: 'stripes', lineW: 1.2, dash: 9, seed: 11 }), field: { points: [] }, board: { w: 300, h: 150 } } },
    { name: 'Code blocks', state: { gen: 'markings', params: MK({ count: 30, hMin: 2.5, hMax: 6, lMin: 12, lMax: 50, gap: 4, mix: 'codes', lineW: 0.8, dash: 4, seed: 2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const SF = (over) => Object.assign(SP.defaultsFor('spacefill'), over);
  BUILTIN.push(
    { name: 'Moore loop', state: { gen: 'spacefill', params: SF({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Hilbert tracks', state: { gen: 'spacefill', params: SF({ curve: 'hilbert', order: 4, width: 0.5, corner: 1, tracks: 2, trackGap: 0.34 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Flowsnake runs', state: { gen: 'spacefill', params: SF({ curve: 'gosper', order: 3, width: 0.5, corner: 0.7, breaks: 0.06, minRun: 5, seed: 412, grad: 0.4, gradAngle: 90 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Rectangle loop', state: { gen: 'spacefill', params: SF({ curve: 'gilbertLoop', order: 4, width: 0.42, corner: 1 }), field: { points: [] }, board: { w: 300, h: 150 } } },
  );
  const MZ = (over) => Object.assign(SP.defaultsFor('maze'), over);
  BUILTIN.push(
    { name: 'Maze', state: { gen: 'maze', params: MZ({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Theta maze', state: { gen: 'maze', params: MZ({ grid: 'theta', rows: 10, branch: 0.1, straight: 0.5, width: 0.32, seed: 77 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Maze coral', state: { gen: 'maze', params: MZ({ draw: 'paths', cols: 18, rows: 18, branch: 0.7, straight: 0.1, braid: 0.15, width: 0.42, fillet: 0.8, seed: 9 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const SL = (over) => Object.assign(SP.defaultsFor('streamlines'), over);
  BUILTIN.push(
    { name: 'Streamlines', state: { gen: 'streamlines', params: SL({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Flow drift', state: { gen: 'streamlines', params: SL({ field: 'noise', flow: 1, angle: 30, noise: 0.9, spacing: 5, width: 0.5, taper: 16, test: 0.45, seed: 23 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Magnet lines', state: { gen: 'streamlines', params: SL({ field: 'dipoles', count: 2, spin: 0, flow: 0.1, noise: 0.05, spacing: 5, width: 0.55, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const MG = (over) => Object.assign(SP.defaultsFor('multigrid'), over);
  BUILTIN.push(
    { name: 'Penrose tiles', state: { gen: 'multigrid', params: MG({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Ammann stars', state: { gen: 'multigrid', params: MG({ fold: '8', size: 12, select: 'thin', gap: 1.4, round: 1.6, outline: 'circle', margin: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Twelvefold strapwork', state: { gen: 'multigrid', params: MG({ fold: '12', size: 15, shift: 0.5, draw: 'edges', width: 1.8, fillet: 0.3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Sevenfold scatter', state: { gen: 'multigrid', params: MG({ fold: '7', size: 10, shift: 0.3, scatter: 0.4, select: 'random', fill: 0.7, gap: 1.2, round: 2, seed: 23 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const GU = (over) => Object.assign(SP.defaultsFor('guilloche'), over);
  BUILTIN.push(
    { name: 'Barleycorn', state: { gen: 'guilloche', params: GU({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Rose engine twist', state: { gen: 'guilloche', params: GU({ pattern: 'phased', lobes: 8, amp: 0.55, sharp: 0.5, phaseStep: 0.07, pitch: 4.5, rIn: 10, ampRamp: 0.5, width: 1.3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Basketweave', state: { gen: 'guilloche', params: GU({ pattern: 'crossed', lobes: 16, amp: 0.4, phaseStep: 0.14, pitch: 7, rIn: 14, fit: 'board', margin: 8, width: 1.2, fillet: 0.2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Eccentric dial', state: { gen: 'guilloche', params: GU({ pattern: 'phased', lobes: 6, amp: 0.12, sharp: -0.3, phaseStep: 0.5, pitch: 4.5, rIn: 4, drift: 14, width: 1.4, fillet: 0.25 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CH = (over) => Object.assign(SP.defaultsFor('chladni'), over);
  BUILTIN.push(
    { name: 'Chladni plates', state: { gen: 'chladni', params: CH({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Sand lines', state: { gen: 'chladni', params: CH({ n: 7, m: 2, draw: 'lines', width: 2.4, fillet: 0.3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Drumhead', state: { gen: 'chladni', params: CH({ plate: 'circle', n: 6, m: 4, mix: 0, draw: 'alt', gap: 2.4, margin: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Pinned lattice', state: { gen: 'chladni', params: CH({ plate: 'pinned', n: 4, m: 6, mix: 1, draw: 'plates', gap: 3, fillet: 0.5, edgeRound: 12 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const HZ = (over) => Object.assign(SP.defaultsFor('hitomezashi'), over);
  BUILTIN.push(
    { name: 'Hitomezashi', state: { gen: 'hitomezashi', params: HZ({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Vowel regions', state: { gen: 'hitomezashi', params: HZ({ source: 'word', word: 'HITOMEZASHI', cell: 7.5, gap: 2, round: 1.2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Running stitch', state: { gen: 'hitomezashi', params: HZ({ source: 'pi', cell: 12, draw: 'strands', width: 2.4, stitchGap: 1.4, round: 0.6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Mirrored sashiko', state: { gen: 'hitomezashi', params: HZ({ source: 'mirror', seed: 21, cell: 10, draw: 'cells', gap: 2.6, round: 2.2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Triangle net', state: { gen: 'hitomezashi', params: HZ({ grid: 'triangle', seed: 4, cell: 11, draw: 'strands', width: 2.4, round: 1.2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const HY = (over) => Object.assign(SP.defaultsFor('hyperbolic'), over);
  BUILTIN.push(
    { name: 'Heptagon disc', state: { gen: 'hyperbolic', params: HY({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Circle limit', state: { gen: 'hyperbolic', params: HY({ p: 6, q: 4, draw: 'kaleido', style: 'alt', centre: 'vertex', minEdge: 3, gap: 1.6, round: 0.8, rim: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Pentagon lattice', state: { gen: 'hyperbolic', params: HY({ p: 5, q: 4, draw: 'tiles', style: 'lines', centre: 'edge', rotate: 0, minEdge: 5, width: 1.8, round: 1.2, rim: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Square swarm', state: { gen: 'hyperbolic', params: HY({ p: 4, q: 6, draw: 'tiles', style: 'alt', rotate: 45, minEdge: 5, gap: 2, round: 2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const PX = (over) => Object.assign(SP.defaultsFor('phyllotaxis'), over);
  BUILTIN.push(
    { name: 'Sunflower', state: { gen: 'phyllotaxis', params: PX({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Pine cone', state: { gen: 'phyllotaxis', params: PX({ draw: 'scales', count: 260, size: 0.62, elong: 1.35, taper: 0.3, orient: 'radial', hole: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Seed cells', state: { gen: 'phyllotaxis', params: PX({ draw: 'cells', count: 300, gap: 2, round: 2, hole: 2, margin: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Fibonacci bands', state: { gen: 'phyllotaxis', params: PX({ draw: 'spirals', count: 400, auto: false, step: 13, both: false, width: 0.5, hole: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Parastichy lattice', state: { gen: 'phyllotaxis', params: PX({ draw: 'spirals', count: 700, width: 0.4, hole: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Lucas daisy', state: { gen: 'phyllotaxis', params: PX({ angle: 99.5, count: 520, draw: 'scales', size: 0.6, elong: 1.5, taper: 0.5, orient: 'spiral', auto: false, step: 18, clip: 'board', margin: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const WV = (over) => Object.assign(SP.defaultsFor('weave'), over);
  BUILTIN.push(
    { name: '2/2 twill', state: { gen: 'weave', params: WV({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Herringbone', state: { gen: 'weave', params: WV({ structure: 'herringbone', up: 2, down: 2, block: 8, pitch: 6.5, faces: 'warp' }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Bird\'s-eye diamond', state: { gen: 'weave', params: WV({ structure: 'diamond', up: 2, down: 2, block: 5, pitch: 7.5, width: 0.95, pinch: 0.55 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Rippled basket', state: { gen: 'weave', params: WV({ structure: 'basket', group: 2, pitch: 9, width: 0.85, gap: 1.4, pinch: 0.35, ripple: 3.5, rippleLen: 140 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Satin floats', state: { gen: 'weave', params: WV({ structure: 'satin', shafts: 5, faces: 'weft', pitch: 8, gap: 1.6, pinch: 0.6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const SG = (over) => Object.assign(SP.defaultsFor('seigaiha'), over);
  BUILTIN.push(
    { name: 'Seigaiha waves', state: { gen: 'seigaiha', params: SG({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Deco fans', state: { gen: 'seigaiha', params: SG({ fill: 'ribs', size: 18, rowStep: 0.6, ribs: 16 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Ogee scales', state: { gen: 'seigaiha', params: SG({ fill: 'rows', size: 16, rings: 4, aspect: 1.2, point: 0.3, rowStep: 0.55 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const GR = (over) => Object.assign(SP.defaultsFor('growth'), over);
  BUILTIN.push(
    { name: 'Brain coral', state: { gen: 'growth', params: GR({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Buckled frame', state: { gen: 'growth', params: GR({ start: 'ring', bias: 0.8, swell: 0.5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Coral colonies', state: { gen: 'growth', params: GR({ start: 'scatter', bound: 'ellipse', spacing: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CP = (over) => Object.assign(SP.defaultsFor('packing'), over);
  BUILTIN.push(
    { name: 'Bubble froth', state: { gen: 'packing', params: CP({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Target pack', state: { gen: 'packing', params: CP({ draw: 'concentric', rMax: 34, count: 160, band: 1.4, pitch: 1.4, gap: 2, profile: 'centre', seed: 21 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Nested bubbles', state: { gen: 'packing', params: CP({ draw: 'nested', clip: 'disc', rMax: 40, rMin: 2.5, count: 90, band: 1.4, gap: 1.4, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const MD = (over) => Object.assign(SP.defaultsFor('meander'), over);
  BUILTIN.push(
    { name: 'Greek key frieze', state: { gen: 'meander', params: MD({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Running dog', state: { gen: 'meander', params: MD({ style: 'spiral', link: 'running', curl: 1.5, unit: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Key and spiral courses', state: { gen: 'meander', params: MD({ style: 'mix', rowMode: 'reverse' }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const TY = (over) => Object.assign(SP.defaultsFor('tracery'), over);
  BUILTIN.push(
    { name: 'Intersecting tracery', state: { gen: 'tracery', params: TY({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Reticulated net', state: { gen: 'tracery', params: TY({ style: 'reticulated', lights: 4, arch: 1.15, foils: '3', minR: 5.5, barW: 1.8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Perpendicular panels', state: { gen: 'tracery', params: TY({ style: 'panel', lights: 4, arch: 0.75, transom: 1.25, foils: '5', minR: 6, mullionW: 2.6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const JG = (over) => Object.assign(SP.defaultsFor('jigsaw'), over);
  BUILTIN.push(
    { name: 'Jigsaw puzzle', state: { gen: 'jigsaw', params: JG({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Wandering cuts', state: { gen: 'jigsaw', params: JG({ cols: 7, warp: 0.22, jitter: 6, tab: 17, gap: 1.6, round: 2.5, seed: 21 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Concentric puzzle', state: { gen: 'jigsaw', params: JG({ style: 'rings', rings: 4, outline: 'circle', margin: 6, gap: 1.8, round: 2, seed: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Crazed glass', state: { gen: 'jigsaw', params: JG({ edge: 'wave', cols: 8, warp: 0.3, tab: 12, jitter: 8, gap: 1.4, round: 3, outerRound: 14, seed: 11 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const VN = (over) => Object.assign(SP.defaultsFor('venation'), over);
  BUILTIN.push(
    { name: 'Leaf skeleton', state: { gen: 'venation', params: VN({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Willow herringbone', state: { gen: 'venation', params: VN({ leafW: 0.45, sweep: 1.1, spacing: 5.5, join: false, seed: 42 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Radial veins', state: { gen: 'venation', params: VN({ bound: 'ellipse', root: 'centre', midrib: false, spacing: 6, maxW: 6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Kelp forest', state: { gen: 'venation', params: VN({ bound: 'rect', root: 'edge', roots: 6, rim: 0, sweep: 0.4, join: false, seed: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CA = (over) => Object.assign(SP.defaultsFor('automaton'), over);
  BUILTIN.push(
    { name: 'Rule 30 cladding', state: { gen: 'automaton', params: CA({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Sierpinski lineage', state: { gen: 'automaton', params: CA({ rule: '90', draw: 'lineage', cell: 6.5, width: 2.2, node: 1.5, flow: 'centre' }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Rule 110 barcode', state: { gen: 'automaton', params: CA({ rule: '110', start: 'random', density: 0.45, draw: 'runs', cell: 5, fill: 0.7, round: 1, seed: 19 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Mirrored rule 150', state: { gen: 'automaton', params: CA({ rule: '150', start: 'mirror', density: 0.4, draw: 'tiles', flow: 'centre', cell: 7, fill: 0.82, round: 0.6, seed: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const IR = (over) => Object.assign(SP.defaultsFor('iceray'), over);
  BUILTIN.push(
    { name: 'Cracked ice window', state: { gen: 'iceray', params: IR({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Ice-ray screen', state: { gen: 'iceray', params: IR({ draw: 'sticks', shape: 'circle', symmetry: 'quad', frame: 4, cell: 26, gap: 2.2, round: 1.5, corner: 0.15, seed: 21 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Frost at the centre', state: { gen: 'iceray', params: IR({ centre: 0.65, cell: 42, spread: 0.35, balance: 0.2, corner: 0.4, maxSides: 6, gap: 2, round: 4, frame: 0, seed: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Mirrored pane', state: { gen: 'iceray', params: IR({ symmetry: 'mirror', cell: 34, spread: 0.12, balance: 0.35, corner: 0, maxSides: 4, gap: 3, round: 1, frame: 5, outerRound: 0, seed: 11 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const SPR = (over) => Object.assign(SP.defaultsFor('spirolateral'), over);
  BUILTIN.push(
    { name: 'Spirolateral grid', state: { gen: 'spirolateral', params: SPR({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Odds\' chart', state: { gen: 'spirolateral', params: SPR({ layout: 'table', angle: '90', order: 3, orderMax: 6, cols: 4, rows: 4, width: 1.6, round: 0.25, margin: 6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Hexagonal rosette', state: { gen: 'spirolateral', params: SPR({ layout: 'single', angle: '60', order: 7, reverse: 'none', width: 3, round: 0.6, margin: 10 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Pentagonal sampler', state: { gen: 'spirolateral', params: SPR({ layout: 'random', angle: '72', order: 3, orderMax: 6, reverse: 'none', cols: 3, rows: 3, flip: 'mirror', width: 1.5, round: 0.5, fit: 0.9, seed: 42 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const WP = (over) => Object.assign(SP.defaultsFor('wallpaper'), over);
  BUILTIN.push(
    { name: 'Square kaleidoscope', state: { gen: 'wallpaper', params: WP({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Hex loops', state: { gen: 'wallpaper', params: WP({ group: 'p6m', style: 'loops', cell: 70, strands: 1, nodes: 3, reach: 0.3, width: 2.4, taper: 0, fillet: 1.6, seed: 31 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Glide sprigs', state: { gen: 'wallpaper', params: WP({ group: 'pgg', style: 'sprigs', cell: 50, aspect: 1.2, strands: 2, nodes: 2, reach: 0.35, width: 2.6, taper: 0.5, beads: 1, beadR: 2.4, seed: 208 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const GE = (over) => Object.assign(SP.defaultsFor('gears'), over);
  BUILTIN.push(
    { name: 'Clockwork', state: { gen: 'gears', params: GE({ module: 3, teethMin: 10, teethMax: 34, seed: 11 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Fine train', state: { gen: 'gears', params: GE({ module: 1.8, teethMin: 8, teethMax: 40, count: 150, sprawl: 0.9, gap: 0.8, body: 'solid', axle: 1.2, edges: 'crop', margin: 0, fillet: 0.3, seed: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Gear chain', state: { gen: 'gears', params: GE({ module: 4, teethMin: 12, teethMax: 22, sprawl: 0, spokes: 4, rim: 3.5, axle: 3, gap: 1.2, seed: 37 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const KU = (over) => Object.assign(SP.defaultsFor('kumiko'), over);
  BUILTIN.push(
    { name: 'Asanoha shoji', state: { gen: 'kumiko', params: KU({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Tortoise to hemp', state: { gen: 'kumiko', params: KU({ insA: 'kikko', insB: 'asanoha', arrange: 'fade', mix: 0.5, cell: 26 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Pinwheel rose', state: { gen: 'kumiko', params: KU({ shape: 'circle', insA: 'pinwheel', insB: 'asanoha', arrange: 'radial', mix: 0.35, cell: 36, inner: 0.65, frame: 6, jigumi: 2.4, bar: 1.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CI = (over) => Object.assign(SP.defaultsFor('circuit'), over);
  BUILTIN.push(
    { name: 'Circuit board', state: { gen: 'circuit', params: CI({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Data bus', state: { gen: 'circuit', params: CI({ pitch: 4.5, bus: 6, chips: 0, straight: 0.9, minLen: 8, maxLen: 90, density: 0.5, trace: 1.2, ends: 'pad', corner: 1, seed: 7 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Via field', state: { gen: 'circuit', params: CI({ pitch: 7, bus: 1, chips: 3, straight: 0.65, minLen: 3, maxLen: 18, density: 1, trace: 1.8, pad: 4.6, hole: 1.6, ends: 'via', corner: 0.5, seed: 311 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CM = (over) => Object.assign(SP.defaultsFor('chainmail'), over);
  BUILTIN.push(
    { name: 'Japanese mail', state: { gen: 'chainmail', params: CM({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Moth-eaten links', state: { gen: 'chainmail', params: CM({ weave: 'jp4', size: 20, spacing: 1.1, link: 0.42, flat: 0.45, wire: 1.7, holes: 0.1, seed: 61 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Hauberk', state: { gen: 'chainmail', params: CM({ weave: 'euro', size: 20, spacing: 1, link: 0.6, flat: 0.7, lean: 10, wire: 1.6, gap: 0.9 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CF = (over) => Object.assign(SP.defaultsFor('conformal'), over);
  BUILTIN.push(
    { name: 'Apollonian checker', state: { gen: 'conformal', params: CF({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Log spiral checker', state: { gen: 'conformal', params: CF({ map: 'spiral', divs: 32, spiral: 8, gap: 1.2, round: 0.5, cap: 6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Cassini paving', state: { gen: 'conformal', params: CF({ map: 'cassini', order: 3, spread: 0.6, divs: 28, pattern: 'tiles', gap: 1, round: 0.35, cap: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const KS = (over) => Object.assign(SP.defaultsFor('karesansui'), over);
  BUILTIN.push(
    { name: 'Raked garden', state: { gen: 'karesansui', params: KS({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Rippling stones', state: { gen: 'karesansui', params: KS({ sand: 'ripples', groups: 4, perGroup: 1, rockSize: 8, pitch: 5, width: 2.2, merge: 20, seed: 311 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Wave rake', state: { gen: 'karesansui', params: KS({ groups: 2, perGroup: 3, rockSize: 13, rings: 4, wave: 4, waveLen: 60, angle: 12, frame: 4, seed: 808 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const BB = (over) => Object.assign(SP.defaultsFor('bond'), over);
  BUILTIN.push(
    { name: 'Herringbone floor', state: { gen: 'bond', params: BB({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Basketweave coaster', state: { gen: 'bond', params: BB({ bond: 'basket', length: 30, ratio: 3, angle: 0, gap: 2, round: 2, shape: 'circle', frame: 4, trim: 30 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Weathered Flemish wall', state: { gen: 'bond', params: BB({ bond: 'flemish', length: 32, ratio: 3, angle: 0, gap: 2.2, round: 1.2, wear: 1, missing: 0.05, frame: 5, outerRound: 2, trim: 0, seed: 41 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Pinwheel paving', state: { gen: 'bond', params: BB({ bond: 'pinwheel', length: 30, ratio: 2, angle: 15, gap: 1.6, round: 2.5, trim: 45 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const LJ = (over) => Object.assign(SP.defaultsFor('lissajous'), over);
  BUILTIN.push(
    { name: 'Lissajous table', state: { gen: 'lissajous', params: LJ({ layout: 'table', freqA: 1, freqB: 1, cols: 4, rows: 4, width: 1.6, swell: 0.3, margin: 6, fit: 0.84 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Harmonograph spiral', state: { gen: 'lissajous', params: LJ({ freqA: 1, freqB: 1, phase: 70, loops: 6, decay: 0.2, detune: 0.02, width: 2, swell: 0.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Phase sweep', state: { gen: 'lissajous', params: LJ({ layout: 'sweep', freqA: 1, freqB: 2, phase: 0, cols: 4, rows: 3, width: 1.8, swell: 0.5, margin: 6 }), field: { points: [] }, board: { w: 240, h: 180 } } },
  );
  const AR = (over) => Object.assign(SP.defaultsFor('arctic'), over);
  BUILTIN.push(
    { name: 'Cube heap', state: { gen: 'arctic', params: AR({ kind: 'lozenge', size: 12, show: 'drop', gap: 1.4, round: 1, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Arctic circle', state: { gen: 'arctic', params: AR({ kind: 'aztec', size: 22, gap: 1, round: 0.6, margin: 5, seed: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Heap contours', state: { gen: 'arctic', params: AR({ kind: 'lozenge', style: 'strands', size: 22, depth: 0.9, width: 1.6, seed: 12 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const BZ = (over) => Object.assign(SP.defaultsFor('bzwaves'), over);
  BUILTIN.push(
    { name: 'BZ waves', state: { gen: 'bzwaves', params: BZ({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Spiral pairs', state: { gen: 'bzwaves', params: BZ({ kind: 'pairs', count: 2, wavelength: 11, width: 0.45, seed: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Target rings', state: { gen: 'bzwaves', params: BZ({ kind: 'targets', count: 6, wavelength: 8, width: 0.42, frame: 'circle', seed: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const KG = (over) => Object.assign(SP.defaultsFor('kagome'), over);
  BUILTIN.push(
    { name: 'Kagome basket', state: { gen: 'kagome', params: KG({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Domed sieve', state: { gen: 'kagome', params: KG({ pitch: 16, gap: 1, shape: 'circle', rim: true, warp: 'dome', warpAmt: 0.7, angle: 15, margin: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Mad weave', state: { gen: 'kagome', params: KG({ pitch: 18, gap: 1, shift: 0.4, omit: 0.18, seed: 23, shape: 'hexagon', warp: 'ripple', warpAmt: 0.5, pinch: 0.65 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const KR = (over) => Object.assign(SP.defaultsFor('kirigami'), over);
  BUILTIN.push(
    { name: 'Kirigami sheet', state: { gen: 'kirigami', params: KR({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Opening triangles', state: { gen: 'kirigami', params: KR({ lattice: 'triangle', pitch: 16, grade: 'linear', gradeAngle: 0, open: 0.1, openEnd: 0.95, shape: 'circle', rim: 5, round: 1.2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Flex rings', state: { gen: 'kirigami', params: KR({ pitch: 12, angle: 45, grade: 'rings', waves: 2.2, open: 0.06, openEnd: 0.9, hole: 0.35, kerf: 1, hinge: 1.1, round: 0.8, rim: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const RT = (over) => Object.assign(SP.defaultsFor('reptile'), over);
  BUILTIN.push(
    { name: 'Pinwheel', state: { gen: 'reptile', params: RT({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Chair fractal', state: { gen: 'reptile', params: RT({ tile: 'chair', cell: 22, centre: 0.6, keep: 0.15, gap: 1.6, hier: 0.5, round: 1.2, seed: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Kite lattice', state: { gen: 'reptile', params: RT({ tile: 'kite', draw: 'lines', frame: 3, cell: 18, centre: 0.5, gap: 1.8, hier: 0.3, round: 1.2, seed: 9 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const LC = (over) => Object.assign(SP.defaultsFor('logcabin'), over);
  BUILTIN.push(
    { name: 'Barn raising', state: { gen: 'logcabin', params: LC({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Curvy furrows', state: { gen: 'logcabin', params: LC({ setting: 'furrow', cols: 5, rounds: 4, curve: 0.4, centre: 0.16, gap: 1.3, round: 0.8, core: 'circle', border: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Courthouse windmill', state: { gen: 'logcabin', params: LC({ setting: 'windmill', block: 'courthouse', cols: 4, rounds: 3, centre: 0.24, light: 'thin', gap: 1.4, round: 1, sashing: 2.5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const WH = (over) => Object.assign(SP.defaultsFor('whirls'), over);
  BUILTIN.push(
    { name: 'Pursuit squares', state: { gen: 'whirls', params: WH({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Spidron honeycomb', state: { gen: 'whirls', params: WH({ tiling: 'hex', rule: 'spidron', size: 40, alt: false, width: 1.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Hexagon vortex', state: { gen: 'whirls', params: WH({ tiling: 'n6', frac: 0.08, depth: 60, width: 1.4, core: 'solid' }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Triangle whirl cells', state: { gen: 'whirls', params: WH({ tiling: 'triangle', frac: 0.22, size: 60, draw: 'cells', width: 1.4, round: 1.6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const OG = (over) => Object.assign(SP.defaultsFor('ogee'), over);
  BUILTIN.push(
    { name: 'Ogee trellis', state: { gen: 'ogee', params: OG({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Diamond to onion', state: { gen: 'ogee', params: OG({ cols: 6, bulge: 0.1, sweep: 0.2, rings: 0, motif: 'dot', width: 2, aspect: 1.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Wave lattice rings', state: { gen: 'ogee', params: OG({ profile: 'wave', cols: 4, aspect: 1.25, bulge: 0.16, rings: 3, ringGap: 2, motif: 'none', pattern: 'rows', width: 1.8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const BC = (over) => Object.assign(SP.defaultsFor('chamber'), over);
  BUILTIN.push(
    { name: 'Bubble chamber', state: { gen: 'chamber', params: BC({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Electron spirals', state: { gen: 'chamber', params: BC({ beams: 3, events: 1, mult: 5, leptons: 0.8, spiral: 0.09, field: 1.6, neutrals: 8, deltas: 0.6, width: 1, gap: 1.2, seed: 7 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Beam photograph', state: { gen: 'chamber', params: BC({ beams: 10, angle: 8, events: 0.3, mult: 5, leptons: 0.15, deltas: 0.5, neutrals: 3, crossing: 'cross', field: 0.8, width: 0.9, seed: 141 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const PH = (over) => Object.assign(SP.defaultsFor('physarum'), over);
  BUILTIN.push(
    { name: 'Slime mould', state: { gen: 'physarum', params: PH({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Slime lace', state: { gen: 'physarum', params: PH({ bound: 'ellipse', sensorD: 5, sensorA: 30, turnA: 40, density: 25, steps: 300, minW: 1, maxW: 2.6, thresh: 0.25, loops: true, seed: 42 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Oat-flake network', state: { gen: 'physarum', params: PH({ food: 7, foodStr: 20, nodeW: 14, steps: 700, sensorA: 22.5, decay: 0.15, thresh: 0.4, density: 12, maxW: 3.2, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const ES = (over) => Object.assign(SP.defaultsFor('escher'), over);
  BUILTIN.push(
    { name: 'Escher squares', state: { gen: 'escher', params: ES({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Glide birds', state: { gen: 'escher', params: ES({ lattice: 'sqG', edge: 'mirror', harmonics: 2, amp: 28, size: 42, rotate: 14, border: 'whole', gap: 2.4, eye: 1.8, seed: 2020 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Spun stars', state: { gen: 'escher', params: ES({ lattice: 'hex3', edge: 'free', harmonics: 2, amp: 30, size: 40, border: 'whole', eye: 2.2, seed: 31 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Inlaid hexes', state: { gen: 'escher', params: ES({ lattice: 'hexT', edge: 'S', harmonics: 1, amp: 26, size: 30, border: 'whole', groove: 2.2, grooveW: 1, gap: 1.6, seed: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const SN = (over) => Object.assign(SP.defaultsFor('snowflake'), over);
  BUILTIN.push(
    { name: 'Stellar dendrite', state: { gen: 'snowflake', params: SN({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Fern plate', state: { gen: 'snowflake', params: SN({ beta: 0.5, gamma: 0.003 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Snowfall', state: { gen: 'snowflake', params: SN({ layout: 'scatter', count: 14, vary: 0.7, beta: 0.45, gamma: 0.0015, noise: 0.01, cell: 0.9, seed: 23 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const KL = (over) => Object.assign(SP.defaultsFor('kleinian'), over);
  BUILTIN.push(
    { name: 'Indra\'s pearls', state: { gen: 'kleinian', params: KL({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Pearl chains', state: { gen: 'kleinian', params: KL({ pairs: 3, twist: 20, twist2: 20, skip: 1, width: 1.6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Uneven lace', state: { gen: 'kleinian', params: KL({ spread: 0.66, minR: 0.8, width: 1.6, taper: 0.7, twist: 30, twist2: -30, frame: true }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const KN = (over) => Object.assign(SP.defaultsFor('knit'), over);
  BUILTIN.push(
    { name: 'Aran cables', state: { gen: 'knit', params: KN({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Diamond brocade', state: { gen: 'knit', params: KN({ chart: 'diamond', block: 4, cables: false, gauge: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Wave cables on rib', state: { gen: 'knit', params: KN({ chart: 'rib1', ropeW: 3, cableGap: 3, twist: 12, cross: 'alternate', gauge: 8, rowRatio: 0.7 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const ORI = (over) => Object.assign(SP.defaultsFor('origami'), over);
  BUILTIN.push(
    { name: 'Miura-ori sheet', state: { gen: 'origami', params: ORI({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Bent waterbomb', state: { gen: 'origami', params: ORI({ pattern: 'waterbomb', cellW: 18, cellH: 18, bend: 0.3, mountain: 2.4, valley: 1.1, round: 1 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Bauhaus hypar', state: { gen: 'origami', params: ORI({ pattern: 'hypar', cellH: 9, skew: 0.55, style: 'creases', mountain: 2.6, valley: 1.4, round: 1, rim: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const RL = (over) => Object.assign(SP.defaultsFor('ridgelines'), over);
  BUILTIN.push(
    { name: 'Pulsar joy plot', state: { gen: 'ridgelines', params: RL({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Rolling hills', state: { gen: 'ridgelines', params: RL({ terrain: 'hills', peaks: 6, rows: 36, amp: 42, persp: 0.9, swell: 0.8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Wind dunes', state: { gen: 'ridgelines', params: RL({ terrain: 'dunes', rows: 40, amp: 20, persp: 0.6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const MS = (over) => Object.assign(SP.defaultsFor('tpms'), over);
  BUILTIN.push(
    { name: 'Gyroid infill', state: { gen: 'tpms', params: MS({}), field: { points: [], minIsland: 1 }, board: { w: 200, h: 200 } } },
    { name: 'Gyroid labyrinth', state: { gen: 'tpms', params: MS({ tilt: 0, morph: 0.6, draw: 'channels', gap: 2.4 }), field: { points: [], minIsland: 1 }, board: { w: 200, h: 200 } } },
    { name: 'Tilted diamond skin', state: { gen: 'tpms', params: MS({ surface: 'diamond', cell: 48, slice: 0.35, tilt: 28, rotate: 20, morph: 0, draw: 'double', width: 1.6, gap: 2.2 }), field: { points: [], minIsland: 1 }, board: { w: 200, h: 200 } } },
  );
  const OW = (over) => Object.assign(SP.defaultsFor('orbweb'), over);
  BUILTIN.push(
    { name: 'Orb web', state: { gen: 'orbweb', params: OW({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Notched web', state: { gen: 'orbweb', params: OW({ notch: true, radii: 30, anchors: 6, spacing: 5, sag: 0.16, follow: 1, hubTurns: 3, seed: 42 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Web cluster', state: { gen: 'orbweb', params: OW({ layout: 'scatter', webs: 5, radii: 18, spacing: 5, frameW: 2, sag: 0.05, hubTurns: 1, seed: 7 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const MB = (over) => Object.assign(SP.defaultsFor('mashrabiya'), over);
  BUILTIN.push(
    { name: 'Maymoun screen', state: { gen: 'mashrabiya', params: MB({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Kanaysi balusters', state: { gen: 'mashrabiya', params: MB({ lattice: 'kanaysi', pitch: 14, tieEvery: 4, beads: 2, bead: 4.8, roundness: 1.2, reel: 0.7, swell: 0, ball: 6, frame: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Three-way beadwork', state: { gen: 'mashrabiya', params: MB({ lattice: 'three', pitch: 26, beads: 2, bead: 5, roundness: 1.1, reel: 1, swell: 0, ball: 6.6, neck: 1.3, frame: 3, fillet: 0.7 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const TD = (over) => Object.assign(SP.defaultsFor('tread'), over);
  BUILTIN.push(
    { name: 'Directional tread', state: { gen: 'tread', params: TD({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Lug sole', state: { gen: 'tread', params: TD({ pattern: 'lug', ribs: 3, angle: 28, stagger: 0.5, pitch: 22, pitchVar: 0.1, groove: 6, lateral: 5, round: 2.5, sipes: 0, seed: 12 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Asymmetric pair', state: { gen: 'tread', params: TD({ pattern: 'asymmetric', bands: 2, ribs: 4, angle: 45, stagger: 0, pitch: 13, pitchVar: 0.25, groove: 3.2, lateral: 2.4, zig: 1.6, round: 1, sipes: 1, sipeLen: 0.7, seed: 31 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const IS = (over) => Object.assign(SP.defaultsFor('isostatic'), over);
  BUILTIN.push(
    { name: 'Nervi slab', state: { gen: 'isostatic', params: IS({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Culmann beams', state: { gen: 'isostatic', params: IS({ load: 'beam', bays: 3, spacing: 7, width: 1.8, weight: 0.7, edge: 4, fillet: 0.5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Perforated plate', state: { gen: 'isostatic', params: IS({ load: 'holes', holes: 7, holeR: 15, angle: 30, biaxial: -0.5, spacing: 8, secondary: 1.4, weight: 0.6, seed: 23 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const LB = (over) => Object.assign(SP.defaultsFor('labyrinth'), over);
  BUILTIN.push(
    { name: 'Classical labyrinth', state: { gen: 'labyrinth', params: LB({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Meander plaque', state: { gen: 'labyrinth', params: LB({ seq: 'random', circuits: 11, reach: 0.9, seed: 4, shape: 'board', round: 0.8, centre: 1.2, width: 0.6, fillet: 0.6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Labyrinth path', state: { gen: 'labyrinth', params: LB({ seq: 'classical', circuits: 11, draw: 'path', width: 0.5, centre: 2, axis: 'top', fillet: 0.3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const FI = (over) => Object.assign(SP.defaultsFor('islands'), over);
  BUILTIN.push(
    { name: 'Gosper islands', state: { gen: 'islands', params: FI({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Snowflakes & anti-snowflakes', state: { gen: 'islands', params: FI({ rule: 'koch', lattice: 'square', size: 60, depth: 3, angle: 60, flip: 'alternate', draw: 'islands', wall: 1.2, fillet: 0.25 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Castellated bricks', state: { gen: 'islands', params: FI({ rule: 'pulse', lattice: 'brick', size: 50, depth: 2, width: 0.35, amp: 90, flip: 'random', seed: 21, wall: 1.2, fillet: 0.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const SA = (over) => Object.assign(SP.defaultsFor('stringart'), over);
  BUILTIN.push(
    { name: 'Cardioid hoop', state: { gen: 'stringart', params: SA({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Stitched corners', state: { gen: 'stringart', params: SA({ figure: 'corners', shape: 'rect', stitches: 18, nail: 0, thread: 1.1, frameW: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Petal star', state: { gen: 'stringart', params: SA({ figure: 'star', spokes: 8, stitches: 14, alt: true, thread: 1.1, nail: 1.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Times-table grid', state: { gen: 'stringart', params: SA({ layout: 'grid', cols: 3, rows: 3, pins: 60, mult: 2, mStep: 1, thread: 0.7, frameW: 1.6, nail: 0, fillet: 0.25 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const BG = (over) => Object.assign(SP.defaultsFor('bargello'), over);
  BUILTIN.push(
    { name: 'Flame stitch', state: { gen: 'bargello', params: BG({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Four-way bargello', state: { gen: 'bargello', params: BG({ layout: 'fourway', profile: 'flame', step: 1, rise: 4, alt: 1, col: 5, phase: 0.5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Florentine waves', state: { gen: 'bargello', params: BG({ profile: 'wave', amp: 8, period: 20, every: 1, gap: 1.2, round: 1.4, unit: 2, len: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Stitched arches', state: { gen: 'bargello', params: BG({ profile: 'arch', amp: 7, period: 12, draw: 'stitches', every: 2, col: 5, unit: 2, gap: 1, round: 0.8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const HT = (over) => Object.assign(SP.defaultsFor('hat'), over);
  BUILTIN.push(
    { name: 'Einstein hats', state: { gen: 'hat', params: HT({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Mirrored hats', state: { gen: 'hat', params: HT({ show: 'mirror', size: 28, gap: 1.4, round: 1, rotate: 15, seed: 7 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Hat clusters', state: { gen: 'hat', params: HT({ merge: '1', draw: 'lines', frame: 3, size: 18, gap: 1.8, round: 1.4, seed: 42 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const DI = (over) => Object.assign(SP.defaultsFor('diatom'), over);
  BUILTIN.push(
    { name: 'Diatom rosette', state: { gen: 'diatom', params: DI({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Spider-web valve', state: { gen: 'diatom', params: DI({ layout: 'valve', form: 'wheel', sym: 12, pitch: 8, wall: 1.8, core: 0.22, rim: 4, fringe: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Diatom type slide', state: { gen: 'diatom', params: DI({ layout: 'slide', rows: 3, gap: 4, sym: 6, pitch: 6, wall: 1.5, rim: 2.4, bulge: -0.15, seed: 12 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const ST = (over) => Object.assign(SP.defaultsFor('spiraltile'), over);
  BUILTIN.push(
    { name: 'Spiral vertebrae', state: { gen: 'spiraltile', params: ST({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Four-arm fins', state: { gen: 'spiraltile', params: ST({ tile: 'tri', show: 'alt', wedges: 12, shift: 2, size: 12, bendSpoke: 0.6, gap: 1.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Slid rhomb star', state: { gen: 'spiraltile', params: ST({ tile: 'rhomb', show: 'all', wedges: 12, shift: 1, size: 12, bendSpoke: 0, gap: 1.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const OX = (over) => Object.assign(SP.defaultsFor('oxbow'), over);
  const SU = (over) => Object.assign(SP.defaultsFor('suminagashi'), over);
  BUILTIN.push(
    { name: 'Oxbow floodplain', state: { gen: 'oxbow', params: OX({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Three valleys', state: { gen: 'oxbow', params: OX({ rivers: 3, seed: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Scroll scars', state: { gen: 'oxbow', params: OX({ flow: 'down', scale: 2.4, width: 2.4, taper: 0.6, lakeW: 0.55, fade: 0.8, keep: 80, age: 3000, seed: 21 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Suminagashi', state: { gen: 'suminagashi', params: SU({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Ink nest', state: { gen: 'suminagashi', params: SU({ layout: 'single', rings: 18, size: 4.6, even: 1, comb: 'none', width: 1.6, thin: 0.6, seed: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Swirled ink', state: { gen: 'suminagashi', params: SU({ layout: 'grid', sites: 6, rings: 11, size: 3.4, comb: 'swirl', tines: 3, shift: 45, sharp: 22, width: 1.3, thin: 1, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const AM = (over) => Object.assign(SP.defaultsFor('ammonite'), over);
  BUILTIN.push(
    { name: 'Ammonite', state: { gen: 'ammonite', params: AM({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Goniatite lines', state: { gen: 'ammonite', params: AM({ suture: 'goniatitic', lobes: 3, expansion: 2.1, involution: 0.4, septa: 12, draw: 'lines', gap: 1.2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Ribbed coil', state: { gen: 'ammonite', params: AM({ suture: 'ribs', septa: 34, expansion: 1.8, involution: -0.15, gap: 1, body: 0 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Fossil slab', state: { gen: 'ammonite', params: AM({ layout: 'slab', involution: 0.15, septa: 14, seed: 11 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CT = (over) => Object.assign(SP.defaultsFor('contours'), over);
  BUILTIN.push(
    { name: 'Contour map', state: { gen: 'contours', params: CT({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Volcanic craters', state: { gen: 'contours', params: CT({ terrain: 'crater', peaks: 4, levels: 30, rough: 0.2, seed: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Island chart', state: { gen: 'contours', params: CT({ terrain: 'island', peaks: 5, levels: 16, indexEvery: 4, width: 1.1, frame: true, seed: 33 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Ridged range', state: { gen: 'contours', params: CT({ terrain: 'mountains', peaks: 4, levels: 34, width: 0.75, indexWidth: 2.2, taper: 5, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const QL = (over) => Object.assign(SP.defaultsFor('quilling'), over);
  BUILTIN.push(
    { name: 'Quilled flowers', state: { gen: 'quilling', params: QL({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Quilled medallion', state: { gen: 'quilling', params: QL({ layout: 'medallion', petals: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Coil mosaic', state: { gen: 'quilling', params: QL({ layout: 'mosaic', shape: 'mixed', size: 24, jitter: 1, seed: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Curled eyes', state: { gen: 'quilling', params: QL({ shape: 'marquise', curl: 0.6, petals: 6, width: 0.5, ecc: 0.5, tipsIn: false, seed: 9 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const GD = (over) => Object.assign(SP.defaultsFor('geodome'), over);
  BUILTIN.push(
    { name: 'Geodesic dome', state: { gen: 'geodome', params: GD({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Goldberg ball', state: { gen: 'geodome', params: GD({ mode: 'goldberg', freq: 4, cut: 0.5, proj: 'ortho', width: 2.2, hub: 0, holeDots: 'pent', gap: 1.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Planetarium trihex', state: { gen: 'geodome', params: GD({ mode: 'trihex', freq: 4, top: 'face', cut: 0.75, proj: 'stereo', width: 1.6, hub: 0.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Dome sampler', state: { gen: 'geodome', params: GD({ layout: 'grid', cols: 3, freq: 3, tilt: 18, spin: 20, width: 1.4, hub: 0.6, margin: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const WO = (over) => Object.assign(SP.defaultsFor('wool'), over);
  BUILTIN.push(
    { name: 'Wet wool ring', state: { gen: 'wool', params: WO({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Frame bundles', state: { gen: 'wool', params: WO({ layout: 'frame', anchors: 48, spread: 0.46, slack: 0.1, capture: 9, cohesion: 0.45, width: 1.1, swell: 0.6, maxW: 7, seed: 23 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Thread web', state: { gen: 'wool', params: WO({ layout: 'scatter', anchors: 44, rim: 0, pin: 4.4, slack: 0.1, capture: 8, cohesion: 0.5, width: 1.4, swell: 0.45, seed: 101 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CQ = (over) => Object.assign(SP.defaultsFor('caustics'), over);
  BUILTIN.push(
    { name: 'Pool caustics', state: { gen: 'caustics', params: CQ({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Swell braid', state: { gen: 'caustics', params: CQ({ waves: 4, wavelength: 55, spread: 0.25, direction: 0, fan: 50, focus: 2.1, width: 1.8, taper: 0.85, cuspDots: true, dotR: 1.4, seed: 31 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Lens cells', state: { gen: 'caustics', params: CQ({ waves: 6, wavelength: 45, spread: 0.4, focus: 1.5, draw: 'critical', width: 2.2, frame: true, seed: 112 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const TK = (over) => Object.assign(SP.defaultsFor('triskele'), over);
  BUILTIN.push(
    { name: 'Triskele carpet', state: { gen: 'triskele', params: TK({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Square whirls', state: { gen: 'triskele', params: TK({ lattice: 'square', size: 44, angle: 45, join: 'c', turns: 1, reach: 0.72, lead: 60, hub: 'open', width: 1.6, taper: 0.45, flare: 0.1 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Trumpet spirals', state: { gen: 'triskele', params: TK({ size: 46, turns: 1.1, reach: 0.62, lead: 95, twist: -20, hub: 'eye', width: 2.2, taper: 0.6, flare: 0.45, frame: true }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CR = (over) => Object.assign(SP.defaultsFor('craters'), over);
  BUILTIN.push(
    { name: 'Lunar highlands', state: { gen: 'craters', params: CR({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Fresh mare', state: { gen: 'craters', params: CR({ count: 90, rMax: 44, rMin: 3.5, slope: 2.1, seed: 404, rimW: 2.2, rough: 0.025, age: 0, complex: 'both', complexR: 18, frame: true }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Pitted islands', state: { gen: 'craters', params: CR({ count: 320, rMax: 20, rMin: 2.2, slope: 1.6, seed: 77, rimW: 1.2, rough: 0.08, age: 0.55, erase: 'gap', complex: 'peak', complexR: 11 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const DY = (over) => Object.assign(SP.defaultsFor('doyle'), over);
  BUILTIN.push(
    { name: 'Doyle spiral', state: { gen: 'doyle', params: DY({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Doyle double lace', state: { gen: 'doyle', params: DY({ p: 7, q: 18, layout: 'double', sep: 100, axis: -20, style: 'rings', gap: 0.06, ringW: 0.32, links: 'all', linkW: 0.3, minSize: 2.2 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Doyle chain eyes', state: { gen: 'doyle', params: DY({ p: 5, q: 13, rotate: 30, zoom: 0.4, cx: -40, cy: 35, style: 'eyes', gap: 0.1, ringW: 0.34, links: 'a', linkW: 0.32, minSize: 1.8, frame: true }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const PY = (over) => Object.assign(SP.defaultsFor('paisley'), over);
  BUILTIN.push(
    { name: 'Paisley echoes', state: { gen: 'paisley', params: PY({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Paisley pairs', state: { gen: 'paisley', params: PY({ arrange: 'pairs', cols: 3, aspect: 0.9, orient: 'same', style: 'solid', echoes: 1, curl: 1.25, length: 2.8, lean: 0, band: 1.4, gap: 1.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Paisley shawl', state: { gen: 'paisley', params: PY({ arrange: 'grid', cols: 5, aspect: 1.3, orient: 'random', echoes: 4, band: 1.1, gap: 1.2, curl: 1.4, length: 3.8, lean: 20, seed: 37 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const BLC = (over) => Object.assign(SP.defaultsFor('lace'), over);
  BUILTIN.push(
    { name: 'Torchon trails', state: { gen: 'lace', params: BLC({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Lace medallion', state: { gen: 'lace', params: BLC({ layout: 'medallion', block: 5, pitch: 7, eye: 3.2, knot: 1.4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Spider ground', state: { gen: 'lace', params: BLC({ layout: 'checker', block: 3, pitch: 9, knot: 0, width: 1.8, squeeze: 0.12, body: 2.6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const KWG = (over) => Object.assign(SP.defaultsFor('kawung'), over);
  BUILTIN.push(
    { name: 'Kawung seeds', state: { gen: 'kawung', params: KWG({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Kawung picis', state: { gen: 'kawung', params: KWG({ cols: 7, style: 'dots', fat: 0.55, width: 1.4, inner: 0.9, sweep: 0.3, centre: 'dot', star: 'diamond' }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Kawung lens mix', state: { gen: 'kawung', params: KWG({ cols: 6, style: 'ring', alt: 'solid', arrange: 'orient', fat: 0.7, point: 0.8, centre: 'dot', star: 'dot' }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const LAM = (over) => Object.assign(SP.defaultsFor('lamella'), over);
  BUILTIN.push(
    { name: 'Lamella vault', state: { gen: 'lamella', params: LAM({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Lamella dome', state: { gen: 'lamella', params: LAM({ layout: 'dome', ribs: 30, angle: 42, width: 2.2, stagger: 0.04, frame: 4 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Lamella fish-belly', state: { gen: 'lamella', params: LAM({ cell: 19, angle: 50, rot: 12, width: 2.6, swell: 1.7, stagger: 0.14, bolts: true, gap: 1.6 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const CZ = (over) => Object.assign(SP.defaultsFor('collatz'), over);
  BUILTIN.push(
    { name: 'Collatz seaweed', state: { gen: 'collatz', params: CZ({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Collatz moth', state: { gen: 'collatz', params: CZ({ layout: 'mirror', count: 250, evenTurn: 18, oddTurn: 34, shrink: 0.35 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Collatz rosette', state: { gen: 'collatz', params: CZ({ layout: 'radial', copies: 5, count: 200, tipW: 1.2, maxW: 5 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const TS = (over) => Object.assign(SP.defaultsFor('tsp'), over);
  BUILTIN.push(
    { name: 'TSP vignette', state: { gen: 'tsp', params: TS({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'TSP ripples', state: { gen: 'tsp', params: TS({ tone: 'ripples', scale: 40, contrast: 1.3, dense: 2.5, sparse: 9, bound: 'ellipse', width: 0.9, seed: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'TSP mottled', state: { gen: 'tsp', params: TS({ tone: 'noise', scale: 55, contrast: 0.8, dense: 3.2, sparse: 8, width: 1.4, smooth: 3, seed: 21 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  const SC = (over) => Object.assign(SP.defaultsFor('scroll'), over);
  BUILTIN.push(
    { name: 'Koru scrolls', state: { gen: 'scroll', params: SC({}), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Rinceau vine', state: { gen: 'scroll', params: SC({ layout: 'vine', count: 3, size: 24, curl: 0.5, depth: 2, child: 0.5, buds: 1, angle: 30, width: 3.2, bulb: 2.4, seed: 8 }), field: { points: [] }, board: { w: 200, h: 200 } } },
    { name: 'Fern fronds', state: { gen: 'scroll', params: SC({ layout: 'fronds', count: 6, size: 22, curl: 0.55, depth: 2, child: 0.45, buds: 1.1, angle: 40, width: 3, bulb: 2.2, gap: 1.4, seed: 3 }), field: { points: [] }, board: { w: 200, h: 200 } } },
  );
  // Seamless tiles for lampshades and repeats (board = unwrapped cylinder: circumference × height).
  const TILE = { on: true, wrapX: true, wrapY: true };
  const SHADE = { w: 377, h: 160 }; // Ø120 mm × 160 mm drum
  const TP = (name, gen, params, extra = {}) => ({
    name, group: 'Tiling',
    state: { gen, params: Object.assign(SP.defaultsFor(gen), params), layout: Object.assign(defaultsOf(SP.layoutSchema), extra.layout || {}),
      field: Object.assign({ points: [] }, extra.field || {}), board: extra.board || SHADE, tile: Object.assign({}, TILE, extra.tile || {}), render: extra.render || {} },
  });
  BUILTIN.push(
    TP('Truchet wrap', 'truchet', { pattern: 'random', cols: 28, select: 'all', width: 0.24, seed: 4 }),
    TP('Truchet → grid band', 'truchet', { pattern: 'random', cols: 30, select: 'all', width: 0.3, widthGrad: 0.4, widthAngle: -90, morph: 0.5, morphGrad: 2.5, morphAngle: 90, morphSharp: 4, seed: 12 }, { tile: { wrapY: false } }),
    TP('Truchet bands wrap', 'truchet', { pattern: 'random', cols: 16, select: 'all', width: 0.3, tracks: 2, trackGap: 0.333, vdot: 0.09, vdotWhere: 'free', seed: 26 }),
    TP('Turing wrap', 'turing', { wavelength: 13, seed: 5 }),
    TP('Turing flow wrap', 'turing', { wavelength: 11, aniso: 0.8, seed: 9 }),
    TP('Marble wrap', 'marble', { spacing: 13, warp: 40, warpScale: 110, angle: 90, seed: 3 }),
    TP('Op wave wrap', 'opart', { spacing: 10, angle: 90, waveAmp: 7, waveLen: 75, warp: 10, warpScale: 90 }),
    TP('Voronoi wrap', 'voronoi', { cell: 30, gap: 2.4, round: 5, seed: 4 }),
    TP('Dot fisheye wrap', 'dotgrid', { cols: 34, pitch: 11, depth: 0, gather: 0.55, stretch: 0.6, shrink: 0.15, pull: 0 },
      { field: { points: [{ x: 90, y: 80, radius: 55, strength: 1, falloff: 'smooth' }, { x: 280, y: 60, radius: 45, strength: 0.8, falloff: 'smooth' }] } }),
    TP('Shape tiles wrap', 'shapetiles', { cols: 14, gap: 2.2, seed: 9 }),
    TP('Rotating squares wrap', 'tilegrid', { cols: 30, size: 0.66, rotGrad: 90, rotAngle: 0 }),
    TP('Rhythm wrap', 'tilegrid', { cols: 16, shape: 'bar', aspect: 0.12, size: 0.8, round: 0, rotGrad: 0, rotRandom: 180, rotStep: 45, seed: 31 }),
    TP('Glyph band', 'glyphs', { tilesX: 9, tilesY: 3, sub: 3, tileGap: 9, dotR: 0.4, bridge: 0.55, fillet: 1.5, seed: 8 }),
    TP('Molecule lattice', 'molecule', {}, { layout: { type: 'hex', spacing: 60, scale: 0.42 } }),
  );
  if (SP.pinPresets) BUILTIN.push(...SP.pinPresets);
  const loadUserPresets = () => { try { return JSON.parse(localStorage.getItem('sp.presets') || '[]'); } catch { return []; } };
  const saveUserPresets = (list) => { try { localStorage.setItem('sp.presets', JSON.stringify(list)); } catch {} };
  let activePreset = 'Molecule';

  // ---------------- Canvas ----------------
  const canvas = $('view');
  const ctx = canvas.getContext('2d');
  let dpr = 1, cw = 1, ch = 1;
  const refImg = new Image();
  let refLoaded = false;
  refImg.onload = () => { refLoaded = true; SP.refImage = refImg; if (state.gen === 'halftone' && state.params.source === 'image') invalidate(false); redraw(); };
  refImg.src = 'ref/molecule.png';

  let contours = [], path = null, lastStats = '', scene = null, draftDiv = 300;
  let fieldCanvas = null, fieldDirty = true;

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = window.devicePixelRatio || 1;
    cw = r.width; ch = r.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    if (!view.userMoved) fitView();
    redraw();
  }
  function fitView() {
    const { w, h } = state.board;
    view.zoom = Math.max(0.2, Math.min(cw / (w * 1.18), Math.max(ch * 0.5, ch - 90) / (h * 1.18)));
    view.userMoved = false;
    view.cx = w / 2; view.cy = h / 2;
    redraw();
  }
  const toScreen = (x, y) => [(x - view.cx) * view.zoom + cw / 2, (y - view.cy) * view.zoom + ch / 2];
  const toWorld = (sx, sy) => [(sx - cw / 2) / view.zoom + view.cx, (sy - ch / 2) / view.zoom + view.cy];

  // ---------------- Compute ----------------
  function compute(draft) {
    const t0 = performance.now();
    scene = SP.buildScene(state);
    const field = SP.makeField(scene, state, draft ? { outlineStep: Math.max(state.board.w, state.board.h) / 700 } : {});
    const span = Math.max(state.board.w, state.board.h);
    const h = span / (draft ? draftDiv : 640);
    contours = SP.contour(field, SP.renderDomain(scene, state), h, h * (draft ? 0.12 : 0.03), { iters: 2, fast: draft, minArea: state.field.minIsland || 0 });
    path = new Path2D();
    let nseg = 0;
    for (const c of contours) {
      const s = c.segs;
      path.moveTo(s[0][0][0], s[0][0][1]);
      for (const [, a, b, p] of s) path.bezierCurveTo(a[0], a[1], b[0], b[1], p[0], p[1]);
      path.closePath();
      nseg += s.length;
    }
    const ms = performance.now() - t0;
    // Adaptive draft resolution: keep interactive frames around ~35 ms.
    if (draft) draftDiv = Math.min(360, Math.max(120, draftDiv * Math.min(1.25, Math.max(0.7, Math.sqrt(35 / Math.max(ms, 1))))));
    const shapes = contours.filter((c) => c.area > 0).length;
    lastStats = `${shapes} shapes · ${contours.length} loops · ${nseg} curves · ${scene.instances} ${SP.generators[state.gen].board ? 'sites' : 'motifs'} · ${ms.toFixed(0)} ms${draft ? ' · draft' : ''}`;
    $('stats').textContent = lastStats;
    if (SP.map3d) SP.map3d.patternChanged();
  }

  function buildFieldCanvas() {
    fieldDirty = false;
    const pts = state.field.points;
    if (!pts.length) { fieldCanvas = null; return; }
    const { w, h } = state.board;
    const res = 180;
    const W = Math.round(res * Math.min(1, w / h)) || 1, H = Math.round(res * Math.min(1, h / w)) || 1;
    fieldCanvas = fieldCanvas && fieldCanvas.width === W && fieldCanvas.height === H ? fieldCanvas : Object.assign(document.createElement('canvas'), { width: W, height: H });
    const fc = fieldCanvas.getContext('2d');
    const img = fc.createImageData(W, H);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const v = SP.fieldAt(pts, ((i + 0.5) / W) * w, ((j + 0.5) / H) * h);
        const o = (j * W + i) * 4;
        const a = Math.min(1, Math.abs(v));
        const band = Math.abs(((v * 8) % 1 + 1) % 1 - 0.5) < 0.04 ? 0.35 : 0;
        if (v >= 0) { img.data[o] = 255; img.data[o + 1] = 106; img.data[o + 2] = 61; }
        else { img.data[o] = 70; img.data[o + 1] = 140; img.data[o + 2] = 255; }
        img.data[o + 3] = Math.round((a * 0.45 + band * Math.min(1, a * 4)) * 255);
      }
    fc.putImageData(img, 0, 0);
  }

  // ---------------- Draw ----------------
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const { w, h } = state.board;
    const z = view.zoom;

    ctx.save();
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cw / 2 - view.cx * z), dpr * (ch / 2 - view.cy * z));
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 40 * dpr;
    ctx.shadowOffsetY = 10 * dpr;
    ctx.fillStyle = '#f3f0e9';
    ctx.fillRect(0, 0, w, h);
    ctx.shadowColor = 'transparent';

    const refOn = ui.ref.show && refLoaded;
    if (refOn) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
      ctx.globalAlpha = ui.ref.opacity;
      const rh = (ui.ref.w * refImg.naturalHeight) / refImg.naturalWidth;
      ctx.drawImage(refImg, ui.ref.x - ui.ref.w / 2, ui.ref.y - rh / 2, ui.ref.w, rh);
      ctx.restore();
    }
    if (ui.showField && state.field.points.length) {
      if (fieldDirty) buildFieldCanvas();
      if (fieldCanvas) { ctx.imageSmoothingEnabled = true; ctx.drawImage(fieldCanvas, 0, 0, w, h); }
    }
    if (path && state.tile.on && ui.showRepeats) {
      // Neighbouring repeats, dimmed, so seams can be checked by eye.
      const sx = state.tile.wrapX ? [-1, 0, 1] : [0], sy = state.tile.wrapY ? [-1, 0, 1] : [0];
      for (const j of sy) for (const i of sx) {
        if (!i && !j) continue;
        ctx.save(); ctx.translate(i * w, j * h);
        ctx.fillStyle = 'rgba(243,240,233,0.55)'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(23,23,27,0.45)'; ctx.fill(path, 'evenodd');
        ctx.restore();
      }
    }
    if (path) {
      ctx.fillStyle = refOn ? 'rgba(232, 72, 36, 0.62)' : '#17171b';
      ctx.fill(path, 'evenodd');
    }
    if (state.tile.on) {
      ctx.strokeStyle = 'rgba(255,106,61,0.8)'; ctx.lineWidth = 1.5 / z; ctx.setLineDash([6 / z, 4 / z]);
      ctx.strokeRect(0, 0, w, h); ctx.setLineDash([]);
    }
    // margin guide
    if (state.layout.type !== 'single' && state.layout.margin > 0) {
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 1 / z;
      ctx.setLineDash([4 / z, 4 / z]);
      const m = state.layout.margin;
      ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
      ctx.setLineDash([]);
    }
    ctx.restore();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (ui.showNodes) drawNodes();
    drawPoints();
  }

  function drawNodes() {
    ctx.lineWidth = 1;
    const showHandles = view.zoom > 5;
    for (const c of contours) {
      for (const [p0, a, b, p3] of c.segs) {
        const s0 = toScreen(p0[0], p0[1]);
        if (showHandles) {
          const sa = toScreen(a[0], a[1]), sb = toScreen(b[0], b[1]), s3 = toScreen(p3[0], p3[1]);
          ctx.strokeStyle = 'rgba(60,140,255,0.55)';
          ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(sa[0], sa[1]); ctx.moveTo(s3[0], s3[1]); ctx.lineTo(sb[0], sb[1]); ctx.stroke();
          ctx.fillStyle = 'rgba(60,140,255,0.9)';
          ctx.beginPath(); ctx.arc(sa[0], sa[1], 1.8, 0, 7); ctx.arc(sb[0], sb[1], 1.8, 0, 7); ctx.fill();
        }
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#2f7bff';
        ctx.fillRect(s0[0] - 2.5, s0[1] - 2.5, 5, 5);
        ctx.strokeRect(s0[0] - 2.5, s0[1] - 2.5, 5, 5);
      }
    }
  }

  function drawPoints() {
    const pts = state.field.points;
    pts.forEach((p, i) => {
      const [sx, sy] = toScreen(p.x, p.y);
      const col = p.strength >= 0 ? '255,106,61' : '70,140,255';
      const sel = i === ui.selected;
      const rr = p.radius * view.zoom;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(1, rr));
      g.addColorStop(0, `rgba(${col},${sel ? 0.16 : 0.09})`);
      g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(1, rr), 0, Math.PI * 2); ctx.fill();
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = sel ? 1.5 : 1;
      ctx.strokeStyle = `rgba(${col},${sel ? 0.95 : 0.5})`;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(1, rr), 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      // strength arc
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(${col},0.9)`;
      ctx.beginPath(); ctx.arc(sx, sy, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, Math.abs(p.strength) / 1.5)); ctx.stroke();
      ctx.fillStyle = `rgb(${col})`;
      ctx.strokeStyle = sel ? '#fff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (sel) {
        // radius grip
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(sx + rr, sy, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    });
  }

  // ---------------- Scheduling ----------------
  let raf = 0, dirty = true, draftMode = false, fullTimer = 0;
  function frame() {
    raf = 0;
    if (dirty) { dirty = false; compute(draftMode); }
    draw();
  }
  function redraw() { if (!raf) raf = requestAnimationFrame(frame); }
  function invalidate(draft) {
    if (draft) lastInteract = performance.now();
    dirty = true;
    draftMode = !!draft;
    fieldDirty = true;
    clearTimeout(fullTimer);
    if (draft) fullTimer = setTimeout(() => invalidate(false), 180);
    redraw();
  }

  // ---------------- History ----------------
  const snap = () => JSON.stringify({ gen: state.gen, params: state.params, layout: state.layout, field: state.field, board: state.board, render: state.render, tile: state.tile });
  let hist = [], hi = -1;
  function commit() {
    const s = snap();
    if (hist[hi] === s) return;
    hist = hist.slice(0, hi + 1);
    hist.push(s);
    if (hist.length > 200) hist.shift();
    hi = hist.length - 1;
  }
  function restore(s) {
    const o = JSON.parse(s);
    if (o.gen && !SP.generators[o.gen]) return;
    Object.assign(state, o);
    state.render = Object.assign(defaultsOf(SP.renderSchema), o.render || {});
    state.tile = Object.assign(defaultsOf(SP.tileSchema), o.tile || {});
    if (ui.selected >= state.field.points.length) ui.selected = -1;
    refreshAll();
    invalidate(false);
  }
  const undo = () => { if (hi > 0) restore(hist[--hi]); };
  const redo = () => { if (hi < hist.length - 1) restore(hist[++hi]); };

  // ---------------- Tween ----------------
  let tween = null;
  function tweenTo(target, ms = 700) {
    // target: { params?, layout?, field?, board? } — numeric values glide, others switch instantly.
    const from = clone({ params: state.params, layout: state.layout, field: state.field });
    const to = {
      params: Object.assign({}, state.params, target.params || {}),
      layout: Object.assign({}, state.layout, target.layout || {}),
      field: Object.assign({}, state.field, target.field || {}),
    };
    if (target.field && target.field.points) { state.field.points = clone(target.field.points); ui.selected = -1; }
    if (target.board) Object.assign(state.board, target.board);
    for (const sec of ['params', 'layout', 'field'])
      for (const k in to[sec]) if (typeof to[sec][k] !== 'number' && k !== 'points') state[sec][k] = to[sec][k];
    if (SP.generators[state.gen].noTween) ms = 0;
    const intKeys = new Set(SP.generators[state.gen].schema.filter((x) => x.int).map((x) => x.key));
    const t0 = performance.now();
    if (tween) cancelAnimationFrame(tween);
    const step = () => {
      const t = ms > 0 ? Math.min(1, (performance.now() - t0) / ms) : 1;
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      for (const sec of ['params', 'layout', 'field'])
        for (const k in to[sec]) {
          if (typeof to[sec][k] !== 'number' || typeof from[sec][k] !== 'number') continue;
          const v = from[sec][k] + (to[sec][k] - from[sec][k]) * e;
          state[sec][k] = sec === 'params' && intKeys.has(k) ? Math.round(v) : v;
        }
      refreshControls();
      if (t < 1) { invalidate(true); tween = requestAnimationFrame(step); }
      else { tween = null; for (const sec of ['params', 'layout', 'field']) for (const k in to[sec]) if (k !== 'points') state[sec][k] = to[sec][k]; refreshAll(); invalidate(false); commit(); }
    };
    tween = requestAnimationFrame(step);
  }

  function randomParams() {
    const p = {};
    p.branches = pick([3, 4, 5, 6, 6, 6, 7, 8, 8, 10, 12]);
    p.stroke = rnd(3, 6.2);
    p.branchR = rnd(26, 55);
    p.arms = pick([1, 2, 2, 2, 3]);
    p.spread = p.arms === 1 ? 0 : rnd(60, 165);
    p.armLen = rnd(10, 30);
    p.stemLen = chance(0.2) ? 0 : rnd(6, p.branchR * 0.65);
    p.bend = chance(0.45) ? rnd(-0.8, 0.8) : 0;
    p.twist = chance(0.3) ? rnd(-40, 40) : 0;
    p.alt = chance(0.2) ? rnd(-0.4, 0.4) : 0;
    p.taper = rnd(-0.3, 0.45);
    p.bulb = rnd(1.05, 1.65);
    p.fillet = rnd(0.8, 2.6);
    p.dots = chance(0.85);
    p.dotR = p.stroke * rnd(0.8, 1.4);
    p.dotRing = p.branchR * rnd(0.72, 1.12);
    p.dotPhase = chance(0.8) ? 0.5 : rnd(0, 1);
    p.gap = rnd(2.5, 6);
    p.carve = rnd(0.6, 2);
    p.centerDot = chance(0.3);
    p.centerR = rnd(4, 11);
    return p;
  }
  function randomFromSchema(schema) {
    const p = {};
    for (const sc of schema) {
      if (!sc.key) continue;
      if (sc.rand) { const v = rnd(sc.rand[0], sc.rand[1]); p[sc.key] = sc.int ? Math.round(v) : v; }
      else if (sc.type === 'select' && sc.randomize !== false && chance(0.25)) p[sc.key] = pick(sc.options)[0];
    }
    return p;
  }
  function randomize() {
    activePreset = null; renderPresets();
    const g = SP.generators[state.gen];
    tweenTo({ params: state.gen === 'molecule' ? randomParams() : g.randomize ? g.randomize() : randomFromSchema(g.schema) });
  }
  function mutate() {
    const schema = SP.generators[state.gen].schema;
    const p = {};
    for (const s of schema) {
      if (!s.key || s.int || s.type) continue;
      const span = s.rand ? s.rand[1] - s.rand[0] : s.max - s.min;
      const cur = state.params[s.key];
      if (s.key === 'bend' || s.key === 'twist' || s.key === 'alt') { if (cur === 0 && !chance(0.15)) continue; }
      p[s.key] = Math.min(s.max, Math.max(s.min, cur + (Math.random() - 0.5) * 0.18 * span));
    }
    activePreset = null; renderPresets();
    tweenTo({ params: p }, 450);
  }

  // ---------------- Panel ----------------
  let motifCtl, layoutCtl, fieldCtl, refCtl, expCtl, pointCtl, renderCtl, tileCtl;
  function onParam(sec) {
    return (k, v, final) => {
      state[sec][k] = v;
      if (sec === 'layout' && k === 'type') layoutCtl.refresh();
      invalidate(!final);
      if (final) commit();
    };
  }
  function buildPanel() {
    const gs = $('genSelect');
    gs.innerHTML = '';
    for (const id in SP.generators) gs.appendChild(Object.assign(SP.el('option', null, SP.generators[id].name), { value: id }));
    gs.value = state.gen;
    gs.onchange = () => { state.gen = gs.value; state.params = SP.defaultsFor(state.gen); buildPanel(); invalidate(false); commit(); };
    motifCtl = SP.buildControls($('motifControls'), SP.generators[state.gen].schema, () => state.params, onParam('params'));
    const isBoard = !!SP.generators[state.gen].board;
    layoutCtl = SP.buildControls($('layoutControls'), isBoard ? [] : SP.layoutSchema, () => state.layout, onParam('layout'));
    fieldCtl = SP.buildControls($('fieldControls'), isBoard ? SP.fieldSchema.filter((f) => f.key === 'minFeature' || f.key === 'minIsland') : SP.fieldSchema, () => state.field, onParam('field'));
    tileCtl = SP.buildControls($('tileControls'), SP.tileSchema, () => state.tile, (k, v, final) => {
      state.tile[k] = v; tileCtl.refresh(); invalidate(!final); if (final) commit(); redraw();
    });
    const tileable = !!SP.generators[state.gen].tileable || !SP.generators[state.gen].board;
    $('tileNote').textContent = tileable ? '' : `${SP.generators[state.gen].name} doesn't have a seamless mode — its composition isn't periodic.`;
    renderCtl = SP.buildControls($('renderControls'), SP.renderSchema, () => state.render, (k, v, final) => {
      state.render[k] = v; renderCtl.refresh(); invalidate(!final); if (final) commit();
    });
    refCtl = SP.buildControls($('refControls'), refSchema, () => ui.ref, (k, v) => { ui.ref[k] = v; $('btnRef').classList.toggle('on', ui.ref.show); redraw(); });
    expCtl = SP.buildControls($('exportControls'), exportSchema, () => ui.exp, (k, v) => { ui.exp[k] = v; });
    $('boardW').value = state.board.w; $('boardH').value = state.board.h;
    renderPoints();
    renderPresets();
  }
  function refreshControls() { motifCtl.refresh(); layoutCtl.refresh(); fieldCtl.refresh(); if (renderCtl) renderCtl.refresh(); if (tileCtl) tileCtl.refresh(); }
  function refreshAll() {
    if ($('genSelect').value !== state.gen) return buildPanel();
    refreshControls();
    $('boardW').value = +state.board.w.toFixed(2); $('boardH').value = +state.board.h.toFixed(2);
    renderPoints();
  }

  function renderPoints() {
    const chips = $('pointChips');
    chips.innerHTML = '';
    const pts = state.field.points;
    if (!pts.length) chips.appendChild(SP.el('div', 'empty', 'No points yet — double-click the board to drop one.'));
    pts.forEach((p, i) => {
      const c = SP.el('span', 'chip' + (i === ui.selected ? ' on' : ''), `<span class="swatch" style="background:${p.strength >= 0 ? 'var(--accent)' : '#468cff'}"></span>P${i + 1}<span class="x" title="Delete">✕</span>`);
      c.onclick = (e) => {
        if (e.target.classList.contains('x')) { deletePoint(i); return; }
        ui.selected = i; renderPoints(); redraw();
      };
      chips.appendChild(c);
    });
    const ed = $('pointEditor');
    ed.innerHTML = '';
    pointCtl = null;
    if (ui.selected >= 0 && pts[ui.selected]) {
      const card = SP.el('div', 'point-card');
      ed.appendChild(card);
      pointCtl = SP.buildControls(card, SP.pointSchema, () => state.field.points[ui.selected], (k, v, final) => {
        state.field.points[ui.selected][k] = v;
        if (k === 'strength') renderPointChipsOnly();
        invalidate(!final);
        if (final) commit();
      });
    }
  }
  function renderPointChipsOnly() {
    const sw = $('pointChips').querySelectorAll('.swatch');
    state.field.points.forEach((p, i) => { if (sw[i]) sw[i].style.background = p.strength >= 0 ? 'var(--accent)' : '#468cff'; });
  }
  function addPoint(x, y) {
    const r = Math.max(state.board.w, state.board.h) * 0.4;
    state.field.points.push({ x, y, radius: r, strength: 0.8, falloff: 'smooth' });
    ui.selected = state.field.points.length - 1;
    renderPoints();
    invalidate(false);
    commit();
  }
  function deletePoint(i) {
    state.field.points.splice(i, 1);
    ui.selected = -1;
    renderPoints();
    invalidate(false);
    commit();
  }

  // ---------------- Library (tabs · generators · preset cards) ----------------
  const FAMILIES = [
    { id: 'organic', name: 'Organic', gens: ['turing', 'marble', 'voronoi'] },
    { id: 'geometric', name: 'Geometric', gens: ['molecule', 'carved', 'polyring', 'rays', 'spokes', 'trigrid', 'knots'] },
    { id: 'grids', name: 'Grids', gens: ['dotgrid', 'halftone', 'tilegrid', 'shapetiles', 'quadgrid', 'capsules', 'dashgrid', 'glyphs'] },
    { id: 'lines', name: 'Lines', gens: ['truchet', 'paths', 'opart', 'hatch'] },
    { id: 'scifi', name: 'Sci-Fi', gens: ['panels', 'panellines', 'seams', 'steplines', 'greebles', 'markings', 'conduits', 'hud', 'hexplate', 'readout'] },
    { id: 'explorations', name: 'Explorations', gens: ['knotwork', 'hankin', 'spacefill', 'maze', 'streamlines', 'multigrid', 'guilloche', 'chladni', 'hitomezashi', 'hyperbolic', 'phyllotaxis', 'weave', 'seigaiha', 'growth', 'packing', 'meander', 'tracery', 'jigsaw', 'venation', 'automaton', 'iceray', 'spirolateral', 'wallpaper', 'gears', 'kumiko', 'circuit', 'chainmail', 'scroll', 'conformal', 'karesansui', 'bond', 'lissajous', 'arctic', 'bzwaves', 'kagome', 'kirigami', 'reptile', 'logcabin', 'whirls', 'tsp', 'ogee', 'chamber', 'physarum', 'escher', 'snowflake', 'kleinian', 'knit', 'origami', 'ridgelines', 'tpms', 'orbweb', 'mashrabiya', 'tread', 'isostatic', 'labyrinth', 'islands', 'stringart', 'bargello', 'hat', 'diatom', 'spiraltile', 'oxbow', 'suminagashi', 'ammonite', 'contours', 'quilling', 'geodome', 'wool', 'caustics', 'triskele', 'craters', 'doyle', 'paisley', 'lace', 'kawung', 'lamella', 'collatz'] },
    { id: 'tiling', name: 'Tiling' },
    { id: 'board', name: 'Board' },
    { id: 'saved', name: 'Saved' },
  ];
  const GEN_DESC = {
    turing: 'Reaction–diffusion labyrinths', marble: 'Flowing warped bands', voronoi: 'Rounded cells',
    molecule: 'Rosettes of blended arms and dots', carved: 'Shapes split by curved cuts', polyring: 'Rings of polygons', rays: 'Radial bars and fans',
    dotgrid: 'Dots squeezed by the field', halftone: 'Letters and images as diffusing dots', tilegrid: 'Tiles that rotate, squash and skew', shapetiles: 'Random rounded shape tiles', dashgrid: 'Dots that grow into dashes and crosses', glyphs: 'Dot-matrix glyphs with bridges',
    truchet: 'Smith tiles joined into paths and loops', paths: 'Parallel line bundles', opart: 'Stripes with lens, waves, folds and insets',
    spokes: 'Rings of wedge spokes, slotted and twisted', trigrid: 'Triangle-grid emblems with rotational symmetry', knots: 'Celtic knotwork with over/under weaving',
    quadgrid: 'Squares that drop into wedges and triangles', capsules: 'Dashes that morph into bars and blobs',
    hatch: 'Parallel dashes, breaks and swells in a shape',
    panels: 'Hull plating: split panels with chamfers, inset frames, vents and rivets',
    conduits: 'Pipe bundles routed with elbows, collars and junction boxes',
    hud: 'Heads-up reticles: segmented rings, tick rings, crosshair and brackets',
    hexplate: 'Hex armour with missing, framed, split and pierced plates',
    readout: 'Console strips of block glyphs, bars, gauges and frames',
    panellines: 'Scribed panel lines with jogs, stubs, double seams, hatches and corner dots',
    seams: 'Staggered plate courses as scribed seams, with rivet rows, at any angle',
    steplines: 'Parallel lines that jog between lanes, end on pads and never cross',
    greebles: 'Sparse detail islands: hatches, slot banks, bolt grids, stripes and ladders',
    markings: 'Bands, dashes, chevrons, code blocks, hazard bars, rulers and corner marks',
    knotwork: 'Celtic plaits woven over and under, turned by breaks',
    hankin: 'Islamic star strapwork grown from polygons in contact',
    spacefill: 'Hilbert, Moore, Peano and Gosper curves as one winding band — the Rectangle curve fills any board aspect',
    maze: 'Perfect mazes on square or circular grids, as walls or passages',
    streamlines: 'Evenly spaced flow lines around vortices, sources and noise',
    multigrid: 'Penrose and other n-fold rhombus quasi-tilings from de Bruijn multigrids',
    guilloche: 'Rose-engine engine turning: phased rosette passes, barleycorn and basketweave',
    chladni: 'Chladni figures: plates and sand lines of a vibrating plate',
    hitomezashi: 'Hitomezashi stitch loops and two-colour regions',
    hyperbolic: 'Escher-style {p, q} tilings of the Poincaré disc, shrinking toward the rim',
    phyllotaxis: 'Sunflower seed heads: golden-angle seeds, scales, Voronoi cells and parastichy spirals',
    weave: 'Loom drafts woven into floats: twill, herringbone, diamond, satin and basket',
    seigaiha: 'Seigaiha waves and Deco fans: scales layered row over row',
    growth: 'Differential growth: a loop that buckles into coral meanders',
    packing: 'Circle packing: rings, targets, nests and tangency froth',
    meander: 'Greek keys and running spirals chained into friezes',
    tracery: 'Gothic window tracery: intersecting bars, reticulated nets, panels and foiled roundels',
    jigsaw: 'Jigsaw pieces cut by Bézier tabs, on a grid or in concentric rings',
    venation: 'Leaf veins grown by space colonization, tapering by the pipe model',
    automaton: 'Elementary cellular automata: Wolfram rules as tiles, bars or lineage networks',
    iceray: 'Chinese ice-ray lattice: a window cracked into pieces by Stiny\'s divide-a-polygon rule',
    spirolateral: 'Odds\' spirolaterals: turtle walks of 1, 2, 3 … n steps that turn until they close',
    wallpaper: 'The 17 wallpaper groups as a kaleidoscope: one seeded motif copied by rotations, mirrors and glides',
    gears: 'A train of involute spur gears grown gear by gear, every pair phased to mesh with a clear gap',
    kumiko: 'Japanese kumiko lattice: a triangle jigumi grid with asanoha, kikkō and pinwheel inserts',
    circuit: 'Circuit-board traces: octilinear routing with pads, vias, buses and chip footprints',
    chainmail: 'Interlinked maille rings: Japanese and European weaves with over/under gaps',
    scroll: 'Koru and rinceau scrollwork: magnetic-curve spirals that bud smaller scrolls',
    conformal: 'A tile lattice bent through complex functions: spirals, Apollonian circles, Cassini ovals',
    karesansui: 'Zen rock garden: raked rings round stone groups, lines raked across the gravel',
    bond: 'Brick bonds and paving: herringbone, basketweave, pinwheel, Flemish and English courses',
    lissajous: 'Lissajous figures and damped harmonograph spirals, singly or as a frequency table',
    arctic: 'Random lozenge and domino tilings that freeze into an arctic circle',
    bzwaves: 'Belousov–Zhabotinsky spiral and target waves that fuse where they collide',
    kagome: 'Triaxial basket weave: three strip sets interlaced over and under round hexagonal holes',
    kirigami: 'Auxetic cut sheets: hinged squares or triangles that turn open into graded holes',
    reptile: 'Pinwheel, chair and sphinx rep-tiles split into ever-smaller copies of themselves',
    logcabin: 'Log cabin quilt blocks: nested dark L\'s set as barn raising, furrows, lightning and windmills',
    whirls: 'Pursuit whirls and spidrons: polygons nested inside turning polygons, tile by tile',
    tsp: 'TSP art: one closed, never-crossing line toured through stipple dots that follow a tone map',
    ogee: 'Ogee trellis: a diamond lattice whose edges bend into S-curves, with nested rings and lenses',
    chamber: 'Bubble-chamber tracks: beams that burst into curving sprays, electron spirals, pairs and V⁰ decays',
    physarum: 'Slime-mould transport networks: agents that follow their own trail condense into veins that link food',
    escher: 'Escher\'s trick: square and hex lattices whose edges bend into interlocking tiles by translation, glide and turns',
    snowflake: 'Snow crystals grown on a hex lattice by Reiter\'s vapour model: dendrites, fern plates and Nakaya-style charts',
    kleinian: 'Indra\'s pearls: circles nested without end by a Schottky group of Möbius maps',
    knit: 'Hand-knit stitch charts: knit Vs and purl bumps in rib, moss, brocade and Aran cables',
    origami: 'Origami tessellation crease patterns: Miura-ori, Yoshimura, waterbomb, Kresling and the Bauhaus hypar',
    ridgelines: 'Stacked terrain profiles with hidden lines removed: pulsar joy plots, hills, dunes and ridged noise',
    tpms: 'Slices through gyroid, Schwarz and other minimal surfaces: graded infill walls, cells and channels',
    orbweb: 'Spider orb webs built the way the spider does: frame, radii, hub and a sagging capture spiral',
    mashrabiya: 'Turned-wood lattice screens: bead-and-reel spindles joined at balls, square, diagonal, three-way or balusters',
    tread: 'Tyre treads and lug soles: ribs, V or slanted grooves, pitch-sequenced blocks and sipes',
    isostatic: 'Nervi-style ribs along principal stress lines: slab bays, Culmann beams and plates with holes, as curved coffers',
    labyrinth: 'Unicursal labyrinths from a level sequence: classical, serpentine or random meanders, carved as a finger path',
    islands: 'Fractal islands: lattice edges rewritten again and again — Gosper islands, Koch snowflakes, Minkowski and castellated tiles',
    stringart: 'Curve stitching: straight threads nail to nail whose envelope draws cardioids, parabolas and star petals',
    bargello: 'Bargello flame stitch: stepped stitch columns stacked into flames, waves and four-way mirrored frames',
    hat: 'The aperiodic hat monotile: one shape that tiles the plane but never repeats',
    diatom: 'Diatom shells: plates pierced by ribs, pore rings and cross rows, alone or arranged like a Victorian slide',
    spiraltile: 'One triangle tile in rings, cut in half and slid along until the rings join into spiral arms',
    oxbow: 'Meandering rivers whose bends grow, drift and cut off into oxbow lakes',
    suminagashi: 'Floating-ink marbling: nested drop rings pushed, squeezed and combed by tines',
    ammonite: 'Coiled ammonite shells: log-spiral whorls cut into chambers by frilled suture lines',
    contours: 'Topographic contour maps: index contours, lines that thin out on steep ground, depression ticks and spot heights',
    quilling: 'Paper quilling: rolled coils pinched into teardrops, eyes and squares, as flowers, medallions and mosaics',
    geodome: 'Geodesic domes in plan: a subdivided icosahedron as triangle struts, Goldberg hex cells or trihex',
    wool: 'Frei Otto wet-thread networks: slack threads zip into branching bundles',
    caustics: 'Pool-floor light webs: fold caustics of a wavy water surface, tapering to cusps',
    triskele: 'Celtic spiral carpets: triskeles or tetraskeles on a lattice, every arm joined to a neighbour by an S or C curve',
    craters: 'Cratered surface: power-law impacts where every new rim erases the older rims inside it',
    doyle: 'Doyle spirals: tangent circles growing along log spirals, single or Möbius double',
    paisley: 'Paisley botehs: curling teardrops with nested echo lines, pairs and beads',
    lace: 'Bobbin lace pricking: torchon ground, spiders and cloth diamonds',
    kawung: 'Javanese kawung batik: four ovals round every other grid point, with seeds, dots and star gaps',
    collatz: 'Collatz seaweed: every number\'s path back to 1, turning one way on even steps and the other on odd',
    lamella: 'Zollinger lamella roof: short boards butting into each other\'s middles in a rhombic net or spiral dome',
  };
  const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  ui.tab = lsGet('sp.tab', 'organic');

  const fullState = (pr) => {
    const s = pr.state;
    const gen = s.gen || 'molecule';
    return {
      gen,
      params: Object.assign(SP.defaultsFor(gen), s.params || {}),
      layout: Object.assign(defaultsOf(SP.layoutSchema), s.layout || {}),
      field: Object.assign(defaultsOf(SP.fieldSchema), { points: [] }, s.field || {}),
      board: s.board || { w: 200, h: 200 },
      render: Object.assign(defaultsOf(SP.renderSchema), s.render || {}),
      tile: Object.assign(defaultsOf(SP.tileSchema), s.tile || {}),
    };
  };

  // Thumbnails render in the background, one per idle slot, and pause while the user is interacting.
  const thumbs = new Map();
  let thumbQueue = [], thumbBusy = false, lastInteract = 0;
  function drawThumb(canvas, img) { const c = canvas.getContext('2d'); c.putImageData(img, 0, 0); }
  function renderThumb(pr) {
    const N = 112, st = fullState(pr);
    const sc = SP.buildScene(st), f = SP.makeField(sc, st);
    const B = st.board, span = Math.max(B.w, B.h) * 1.04, s = span / N;
    const img = new ImageData(N, N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        let cov = 0;
        for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
          const x = B.w / 2 + (i + ox - N / 2) * s, y = B.h / 2 + (j + oy - N / 2) * s;
          if (f.eval(x, y) < 0) cov++;
        }
        const t = cov / 4, o = (j * N + i) * 4;
        img.data[o] = 243 + (23 - 243) * t; img.data[o + 1] = 240 + (23 - 240) * t; img.data[o + 2] = 233 + (27 - 233) * t; img.data[o + 3] = 255;
      }
    return img;
  }
  function pumpThumbs() {
    if (thumbBusy || !thumbQueue.length) return;
    thumbBusy = true;
    const step = () => {
      if (performance.now() - lastInteract < 700 || tween) { setTimeout(step, 250); return; }
      const job = thumbQueue.shift();
      if (!job) { thumbBusy = false; return; }
      if (!thumbs.has(job.key)) {
        try { thumbs.set(job.key, renderThumb(job.pr)); } catch (e) { thumbs.set(job.key, null); }
      }
      const img = thumbs.get(job.key);
      document.querySelectorAll(`canvas[data-thumb="${CSS.escape(job.key)}"]`).forEach((cv) => img && drawThumb(cv, img));
      if (window.requestIdleCallback) requestIdleCallback(step, { timeout: 300 }); else setTimeout(step, 16);
    };
    step();
  }
  function thumbCanvas(key, pr) {
    const cv = SP.el('canvas');
    cv.width = cv.height = 112;
    cv.dataset.thumb = key;
    if (thumbs.get(key)) drawThumb(cv, thumbs.get(key));
    else { const c = cv.getContext('2d'); c.fillStyle = '#e9e5dc'; c.fillRect(0, 0, 112, 112); if (!thumbQueue.some((q) => q.key === key)) thumbQueue.push({ key, pr }); }
    return cv;
  }

  function presetCard(pr, deletable) {
    const card = SP.el('div', 'card' + (activePreset === pr.name ? ' on' : ''));
    card.title = pr.name;
    card.appendChild(thumbCanvas('p:' + pr.name, pr));
    if (pr.group === 'Coasters board' && pr.ref) {
      const im = SP.el('img', 'pin'); im.alt = ''; im.onerror = () => im.remove(); im.src = pr.ref.src; card.appendChild(im);
    }
    card.appendChild(SP.el('div', 'label', pr.name));
    if (deletable) {
      const x = SP.el('span', 'x', '✕'); x.title = 'Delete preset';
      x.onclick = (e) => { e.stopPropagation(); saveUserPresets(loadUserPresets().filter((u) => u.name !== pr.name)); renderPresets(); };
      card.appendChild(x);
    }
    card.onclick = () => applyPreset(pr);
    return card;
  }

  function renderPresets() {
    const tabs = $('libTabs'), body = $('libBody');
    const user = loadUserPresets();
    const all = BUILTIN;
    const count = (f) => f.id === 'board' ? all.filter((p) => p.group === 'Coasters board').length : f.id === 'tiling' ? all.filter((p) => p.group === 'Tiling').length : f.id === 'saved' ? user.length
      : all.filter((p) => f.gens.includes(p.state.gen || 'molecule') && p.group !== 'Tiling').length;
    tabs.innerHTML = '';
    for (const f of FAMILIES) {
      const t = SP.el('span', 'tab' + (ui.tab === f.id ? ' on' : ''), `${f.name}<span class="count">${count(f)}</span>`);
      t.onclick = () => { ui.tab = f.id; lsSet('sp.tab', f.id); renderPresets(); };
      tabs.appendChild(t);
    }
    const scroll = body.scrollTop;
    body.innerHTML = '';
    const fam = FAMILIES.find((f) => f.id === ui.tab) || FAMILIES[0];
    if (fam.id === 'board') {
      body.appendChild(SP.el('div', 'gen-desc', 'One preset per pin on your Coasters board (pin shown top-right).'));
      const cards = SP.el('div', 'cards');
      all.filter((p) => p.group === 'Coasters board').forEach((pr) => cards.appendChild(presetCard(pr)));
      body.appendChild(cards);
    } else if (fam.id === 'tiling') {
      body.appendChild(SP.el('div', 'gen-desc', 'Seamless repeats: the left/right (and top/bottom) edges join exactly — ready to wrap round a lampshade. Neighbouring repeats are previewed dimmed.'));
      const cards = SP.el('div', 'cards');
      all.filter((p) => p.group === 'Tiling').forEach((pr) => cards.appendChild(presetCard(pr)));
      body.appendChild(cards);
    } else if (fam.id === 'saved') {
      if (!user.length) body.appendChild(SP.el('div', 'lib-empty', 'Nothing saved yet — use “Save current” below.'));
      const cards = SP.el('div', 'cards');
      user.forEach((pr) => cards.appendChild(presetCard(pr, true)));
      body.appendChild(cards);
    } else {
      for (const g of fam.gens) {
        const gen = SP.generators[g];
        if (!gen) continue;
        const block = SP.el('div', 'gen-block');
        const head = SP.el('div', 'gen-head', `<span class="name${state.gen === g ? ' on' : ''}">${gen.name}</span>`);
        const nb = SP.el('button', null, 'New');
        nb.title = `Start a fresh ${gen.name} with default settings`;
        nb.onclick = () => applyPreset({ name: gen.name, state: { gen: g, params: {}, field: { points: [] } } });
        head.appendChild(nb);
        block.appendChild(head);
        block.appendChild(SP.el('div', 'gen-desc', GEN_DESC[g] || ''));
        const cards = SP.el('div', 'cards');
        // Generator presets first, then the board pins built with this generator.
        const mine = all.filter((p) => (p.state.gen || 'molecule') === g && p.group !== 'Tiling');
        [...mine.filter((p) => !p.group), ...mine.filter((p) => p.group)].forEach((pr) => cards.appendChild(presetCard(pr)));
        block.appendChild(cards);
        body.appendChild(block);
      }
    }
    body.scrollTop = scroll;
    // Prioritise thumbnails for the visible tab.
    const visible = new Set([...body.querySelectorAll('canvas[data-thumb]')].map((c) => c.dataset.thumb));
    thumbQueue.sort((a, b) => visible.has(b.key) - visible.has(a.key));
    pumpThumbs();
    $('motifTitle').textContent = SP.generators[state.gen] ? SP.generators[state.gen].name : 'Motif';
  }
  function applyPreset(pr) {
    if (pr.state && pr.state.gen && !SP.generators[pr.state.gen]) { SP.toast('That preset uses a generator that has been removed'); return; }
    activePreset = pr.name;
    if (pr.ref) {
      if (!refImg.src.endsWith(pr.ref.src)) { refLoaded = false; refImg.src = pr.ref.src; }
      Object.assign(ui.ref, { w: pr.ref.w, x: pr.ref.x, y: pr.ref.y });
      if (refCtl) refCtl.refresh();
    }
    renderPresets();
    const s = clone(pr.state);
    if (s.gen && s.gen !== state.gen) { state.gen = s.gen; state.params = SP.defaultsFor(s.gen); buildPanel(); }
    const target = {
      params: Object.assign(SP.defaultsFor(state.gen), s.params || {}),
      layout: Object.assign(defaultsOf(SP.layoutSchema), s.layout || {}),
      field: Object.assign(defaultsOf(SP.fieldSchema), { points: [] }, s.field || {}),
    };
    if (s.board && (s.board.w !== state.board.w || s.board.h !== state.board.h)) { target.board = s.board; setTimeout(fitView, 0); }
    state.render = Object.assign(defaultsOf(SP.renderSchema), s.render || {});
    state.tile = Object.assign(defaultsOf(SP.tileSchema), s.tile || {});
    if (renderCtl) renderCtl.refresh();
    if (tileCtl) tileCtl.refresh();
    tweenTo(target);
  }

  // ---------------- Export ----------------
  function makeSVG() {
    const sc = SP.buildScene(state);
    const field = SP.makeField(sc, state);
    const t0 = performance.now();
    const cs = SP.contour(field, SP.renderDomain(sc, state), ui.exp.res, ui.exp.tol, { iters: 4, minArea: state.field.minIsland || 0 });
    const svg = SP.buildSVG(cs, { w: state.board.w, h: state.board.h, dp: ui.exp.dp, mode: ui.exp.mode, title: `${state.gen} pattern` });
    const check = SP.validateSVG(svg);
    return { svg, check, ms: performance.now() - t0, loops: cs.length, hUsed: cs.hUsed, overflow: sc.overflow };
  }
  function exportSVG() {
    $('exportInfo').textContent = 'Exporting…';
    setTimeout(() => {
      const { svg, check, ms, hUsed, overflow } = makeSVG();
      const kb = (svg.length / 1024).toFixed(1);
      const notes = [];
      if (hUsed > ui.exp.res * 1.001) notes.push(`⚠ step raised to ${hUsed.toFixed(3)} mm (board too large for requested step)`);
      if (overflow) notes.push('⚠ geometry extends past the board edge');
      $('exportInfo').textContent = `${check.ok ? '✓ valid' : '⚠ check failed'} · ${check.paths} paths · ${check.subpaths} loops · ${check.curves} curves\n${kb} KB · ${ms.toFixed(0)} ms · ${state.board.w}×${state.board.h} mm${notes.length ? '\n' + notes.join('\n') : ''}`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      a.download = `${activePreset ? activePreset.toLowerCase().replace(/\s+/g, '-') : state.gen}-${stamp}.svg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      SP.toast('SVG exported');
    }, 20);
  }

  // ---------------- Interaction ----------------
  let drag = null;
  function hitPoint(sx, sy) {
    const pts = state.field.points;
    if (ui.selected >= 0 && pts[ui.selected]) {
      const p = pts[ui.selected];
      const [px, py] = toScreen(p.x, p.y);
      if (Math.hypot(sx - (px + p.radius * view.zoom), sy - py) < 9) return { i: ui.selected, grip: true };
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const [px, py] = toScreen(pts[i].x, pts[i].y);
      if (Math.hypot(sx - px, sy - py) < 12) return { i, grip: false };
    }
    return null;
  }
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    canvas.setPointerCapture(e.pointerId);
    const hit = hitPoint(sx, sy);
    if (hit) {
      if (ui.selected !== hit.i) { ui.selected = hit.i; renderPoints(); }
      drag = { kind: hit.grip ? 'radius' : 'point', i: hit.i, sx, sy };
    } else if (ui.refMove) {
      drag = { kind: 'ref', sx, sy, ox: ui.ref.x, oy: ui.ref.y };
    } else {
      drag = { kind: 'pan', sx, sy, cx: view.cx, cy: view.cy, moved: false };
      canvas.className = 'grabbing';
    }
    redraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    if (!drag) {
      const hit = hitPoint(sx, sy);
      canvas.className = hit ? 'point' : ui.refMove ? 'grab' : '';
      return;
    }
    if (drag.kind === 'pan') {
      view.cx = drag.cx - (sx - drag.sx) / view.zoom;
      view.cy = drag.cy - (sy - drag.sy) / view.zoom;
      if (Math.hypot(sx - drag.sx, sy - drag.sy) > 3) drag.moved = view.userMoved = true;
      redraw();
    } else if (drag.kind === 'ref') {
      ui.ref.x = drag.ox + (sx - drag.sx) / view.zoom;
      ui.ref.y = drag.oy + (sy - drag.sy) / view.zoom;
      refCtl.refresh();
      redraw();
    } else {
      const p = state.field.points[drag.i];
      const [wx, wy] = toWorld(sx, sy);
      if (drag.kind === 'point') { p.x = wx; p.y = wy; }
      else p.radius = Math.max(2, Math.hypot(wx - p.x, wy - p.y));
      if (pointCtl) pointCtl.refresh();
      invalidate(true);
    }
  });
  const endDrag = () => {
    if (!drag) return;
    if (drag.kind === 'point' || drag.kind === 'radius') { invalidate(false); commit(); }
    if (drag.kind === 'pan' && !drag.moved && ui.selected >= 0) { ui.selected = -1; renderPoints(); redraw(); }
    drag = null;
    canvas.className = '';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('dblclick', (e) => {
    const r = canvas.getBoundingClientRect();
    const [wx, wy] = toWorld(e.clientX - r.left, e.clientY - r.top);
    if (!hitPoint(e.clientX - r.left, e.clientY - r.top)) addPoint(wx, wy);
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    const [wx, wy] = toWorld(sx, sy);
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    view.zoom = Math.min(200, Math.max(0.2, view.zoom * f));
    view.userMoved = true;
    view.cx = wx - (sx - cw / 2) / view.zoom;
    view.cy = wy - (sy - ch / 2) / view.zoom;
    redraw();
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (mod) return;
    const k = e.key.toLowerCase();
    if (k === 'r') randomize();
    else if (k === 'm') mutate();
    else if (k === 'f') fitView();
    else if (k === 'n') toggle('showNodes', $('btnNodes'));
    else if (k === 'v') toggle('showField', $('btnFieldViz'));
    else if ((k === 'delete' || k === 'backspace') && ui.selected >= 0) deletePoint(ui.selected);
    else if (k === 'escape') { ui.selected = -1; renderPoints(); redraw(); }
  });

  function toggle(key, btn) { ui[key] = !ui[key]; btn.classList.toggle('on', ui[key]); redraw(); }

  // ---------------- Wiring ----------------
  const setLib = (show) => { $('app').classList.toggle('lib-hidden', !show); lsSet('sp.lib', show ? '1' : '0'); resize(); };
  $('btnLibToggle').onclick = () => setLib(false);
  $('btnLibShow').onclick = () => setLib(true);
  if (lsGet('sp.lib', '1') === '0') $('app').classList.add('lib-hidden');
  $('btnCyl').onclick = () => {
    const d = +$('cylD').value, hgt = +$('cylH').value;
    if (!(d > 0 && hgt > 0)) return;
    state.board.w = +(Math.PI * d).toFixed(3); state.board.h = hgt;
    Object.assign(state.tile, { on: true, wrapX: true });
    tileCtl.refresh(); fitView(); invalidate(false); commit();
    SP.toast(`Board set to ${state.board.w} × ${hgt} mm (circumference × height)`);
  };
  $('btnRepeats').onclick = () => toggle('showRepeats', $('btnRepeats'));
  $('btnRepeats').classList.toggle('on', ui.showRepeats);
  $('btnRandom').onclick = randomize;
  $('btnMutate').onclick = mutate;
  $('btnUndo').onclick = undo;
  $('btnRedo').onclick = redo;
  $('btnFit').onclick = fitView;
  $('btnNodes').onclick = () => toggle('showNodes', $('btnNodes'));
  $('btnFieldViz').onclick = () => toggle('showField', $('btnFieldViz'));
  $('btnRef').onclick = () => { ui.ref.show = !ui.ref.show; $('btnRef').classList.toggle('on', ui.ref.show); refCtl.refresh(); redraw(); };
  $('btnAddPoint').onclick = () => addPoint(state.board.w * (0.3 + Math.random() * 0.4), state.board.h * (0.3 + Math.random() * 0.4));
  $('btnClearPoints').onclick = () => { state.field.points = []; ui.selected = -1; renderPoints(); invalidate(false); commit(); };
  $('btnRefMove').onclick = () => toggle('refMove', $('btnRefMove'));
  $('btnExport').onclick = exportSVG;
  $('btnCopy').onclick = async () => {
    const { svg, check } = makeSVG();
    try { await navigator.clipboard.writeText(svg); SP.toast(`Copied SVG · ${check.subpaths} loops`); } catch { SP.toast('Clipboard unavailable'); }
  };
  const boardChange = () => {
    const w = Math.max(10, +$('boardW').value || 200), h = Math.max(10, +$('boardH').value || 200);
    state.board.w = w; state.board.h = h;
    fitView(); invalidate(false); commit();
  };
  $('boardW').onchange = boardChange;
  $('boardH').onchange = boardChange;
  $('btnSavePreset').onclick = () => {
    const name = prompt('Preset name', `My pattern ${loadUserPresets().length + 1}`);
    if (!name) return;
    const list = loadUserPresets().filter((p) => p.name !== name);
    list.push({ name, state: JSON.parse(snap()) });
    saveUserPresets(list);
    activePreset = name;
    renderPresets();
    SP.toast('Preset saved');
  };
  $('btnExportJson').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(JSON.parse(snap()), null, 2)], { type: 'application/json' }));
    a.download = 'pattern.json';
    a.click();
  };
  $('inJson').onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((t) => { try { const o = JSON.parse(t); applyPreset({ name: f.name.replace(/\.json$/, ''), state: o.state || o }); } catch { SP.toast('Invalid JSON'); } });
    e.target.value = '';
  };
  $('inRef').onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      refLoaded = false;
      refImg.src = rd.result;
      Object.assign(ui.ref, { show: true, w: state.board.w, x: state.board.w / 2, y: state.board.h / 2 });
      refCtl.refresh();
    };
    rd.readAsDataURL(f);
    e.target.value = '';
  };

  window.addEventListener('resize', () => { resize(); });
  buildPanel();
  resize();
  fitView();
  invalidate(false);
  commit();

  // Debug / self-check hooks.
  SP.app = { state, ui, view, makeSVG, invalidate, commit, fitView, refreshAll, get contours() { return contours; }, get path() { return path; }, get presetName() { return activePreset; } };
  if (SP.map3d) SP.map3d.init();
})();
