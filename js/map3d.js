// 3D mapping: load a STEP body, project the current pattern onto one side of it, and get STEP back —
// either the body with the pattern cut out, or body + inlay as two parts for multi-colour printing.
//
// The browser only previews (WebGL2: the body with the pattern projected as a texture). The real CAD work is
// done by step3d.py behind serve.py (/api/3d/*), which sends back the finished solids as meshes to look at
// and keeps the STEP files ready to download.
(function () {
  const SP = (window.SP = window.SP || {});
  const $ = (id) => document.getElementById(id);

  const DEF = { dir: '-z', region: 'face', margin: 2, mode: 'inlay', through: false, depth: 0.6, invert: false, scale: 1, rot: 0, ox: 0, oy: 0, tol: 0.01 };
  const M = { p: Object.assign({}, DEF), info: null, id: null, name: '', base: null, result: null, show: false, busy: false, ready: false, texDirty: true };
  const cam = { yaw: 0.55, pitch: 0.4, dist: 300, target: [0, 0, 0] };
  const FOV = 0.6;

  const schema = [
    { key: 'dir', label: 'Pattern side', type: 'select', def: '-z',
      tip: 'Which side of the body the pattern is projected onto. The pattern is pushed straight into the body from that side.',
      options: [['+z', 'Top (+Z)'], ['-z', 'Bottom (−Z)'], ['+y', 'Back (+Y)'], ['-y', 'Front (−Y)'], ['+x', 'Right (+X)'], ['-x', 'Left (−X)']] },
    { key: 'region', label: 'Area', type: 'select', def: 'face',
      tip: 'Largest flat face: the pattern stays on the biggest flat face of that side (a phone case back), with an edge margin. Most reliable.\n\nWhole side: the pattern goes onto everything facing that way and follows curved surfaces at a constant depth.',
      options: [['face', 'Largest flat face'], ['all', 'Whole side (follows surface)']] },
    { key: 'margin', label: 'Edge margin (mm)', min: 0, max: 15, step: 0.1, def: 2, show: (p) => p.region === 'face',
      tip: 'Keeps the pattern this far from the edges and holes of the flat face.' },
    { key: 'mode', label: 'Result', type: 'select', def: 'inlay',
      tip: 'Inlay: two parts, the body with pockets and the inlay that fills them exactly. Load both in the slicer as one object and give each a filament.\n\nCut-out: one part, the body with the pattern removed.',
      options: [['inlay', 'Inlay — body + inlay parts'], ['cut', 'Cut-out']] },
    { key: 'through', label: 'Cut right through', type: 'bool', def: false, show: (p) => p.mode === 'cut' },
    { key: 'depth', label: 'Depth (mm)', min: 0.1, max: 5, step: 0.05, def: 0.6, show: (p) => !(p.mode === 'cut' && p.through),
      tip: 'How deep the pattern goes. For an inlay on a top or bottom surface, 0.6–0.8 mm (3–4 layers) stops the body colour showing through. Keep it below the wall thickness.' },
    { key: 'invert', label: 'Swap pattern and background', type: 'bool', def: false, show: (p) => p.region === 'face' },
    { group: 'Placement' },
    { key: 'scale', label: 'Scale', min: 0.1, max: 4, step: 0.01, def: 1 },
    { key: 'rot', label: 'Rotate (°)', min: -180, max: 180, step: 1, def: 0 },
    { key: 'ox', label: 'Shift X (mm)', min: -150, max: 150, step: 0.1, def: 0 },
    { key: 'oy', label: 'Shift Y (mm)', min: -150, max: 150, step: 0.1, def: 0 },
    { group: 'Quality' },
    { key: 'tol', label: 'Curve tolerance (mm)', min: 0.004, max: 0.05, step: 0.001, def: 0.01,
      tip: 'How closely the STEP curves follow the pattern outline. Looser = fewer, longer curves: lighter file and a faster build.' },
  ];

  // ------------------------------------------------------------------ geometry helpers
  const dirInfo = () => (M.info ? M.info.dirs[M.p.dir] : null);
  const hasFace = () => !!(dirInfo() && dirInfo().face);
  const useFace = () => M.p.region === 'face' && hasFace();
  // Rectangle the pattern is centred on, in plane coords [u0, u1, v0, v1].
  function regionExt() {
    const d = dirInfo();
    return useFace() ? d.face.ext : d.ext.slice(0, 4);
  }
  const tiling = () => {
    const t = SP.app.state.tile;
    return { x: !!(t.on && t.wrapX), y: !!(t.on && t.wrapY) };
  };

  // ------------------------------------------------------------------ WebGL
  let gl, prog, uni = {}, canvas, tex, texCanvas, raf = 0;
  const VS = `#version 300 es
in vec3 aPos; in vec3 aNor; uniform mat4 uMVP; out vec3 vP; out vec3 vN;
void main() { vP = aPos; vN = aNor; gl_Position = uMVP * vec4(aPos, 1.0); }`;
  const FS = `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; out vec4 o;
uniform vec3 uEye, uBase, uAccent, uN, uU, uUp;
uniform sampler2D uTex;
uniform float uPreview, uInvS, uFaceT, uUseFace, uInvert, uMargin;
uniform vec2 uOrigin, uOff, uPc, uBoard, uRot, uWrap;
uniform vec4 uExt;
void main() {
  vec3 Ng = normalize(vN), V = normalize(uEye - vP);
  vec3 N = dot(Ng, V) < 0.0 ? -Ng : Ng;
  vec3 col = uBase;
  if (uPreview > 0.5) {
    bool on = dot(Ng, uN) > 0.25 && (uUseFace < 0.5 || abs(dot(vP, uN) - uFaceT) < 0.02);
    if (on) {
      vec2 ab = vec2(dot(vP, uU), dot(vP, uUp));
      vec2 q = vec2(ab.x - uOrigin.x, uOrigin.y - ab.y) - uOff;
      vec2 p = vec2(uRot.x * q.x + uRot.y * q.y, uRot.x * q.y - uRot.y * q.x) * uInvS + uPc;
      vec2 uv = p / uBoard;
      bool inside = (uWrap.x > 0.5 || (uv.x >= 0.0 && uv.x <= 1.0)) && (uWrap.y > 0.5 || (uv.y >= 0.0 && uv.y <= 1.0));
      float m = inside ? texture(uTex, uv).r : 0.0;
      if (uUseFace > 0.5) {
        if (uInvert > 0.5) m = 1.0 - m;
        float e = min(min(ab.x - uExt.x, uExt.y - ab.x), min(ab.y - uExt.z, uExt.w - ab.y));
        m *= step(uMargin, e);
      }
      col = mix(col, uAccent, m);
    }
  }
  float l = 0.4 + 0.5 * max(dot(N, V), 0.0) + 0.14 * abs(dot(N, normalize(vec3(0.3, 0.5, 0.8))));
  o = vec4(col * l, 1.0);
}`;

  function initGL() {
    canvas = $('view3d');
    gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false });
    if (!gl) return false;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(prog, 0, 'aPos'); gl.bindAttribLocation(prog, 1, 'aNor');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(prog, i).name; uni[name] = gl.getUniformLocation(prog, name); }
    tex = gl.createTexture();
    texCanvas = document.createElement('canvas');
    gl.enable(gl.DEPTH_TEST);
    return true;
  }

  function b64(s, T) {
    const bin = atob(s), n = bin.length, u = new Uint8Array(n);
    for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return new T(u.buffer);
  }
  function makeMesh(m) {
    if (!m || !m.tris) return null;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = (data, loc) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
      return b;
    };
    const bufs = [buf(b64(m.pos, Float32Array), 0), buf(b64(m.nor, Float32Array), 1)];
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b64(m.idx, Uint32Array), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: m.tris * 3, bufs: [...bufs, ib] };
  }
  function freeMesh(m) {
    if (!m) return;
    m.bufs.forEach((b) => gl.deleteBuffer(b));
    gl.deleteVertexArray(m.vao);
  }

  // Pattern as a texture: white where the pattern is, one board per texture (repeats in the shader).
  function updateTexture() {
    const app = SP.app, B = app.state.board, path = app.path;
    const k = Math.min(2048 / Math.max(B.w, B.h), 40);
    const w = Math.max(2, Math.round(B.w * k)), h = Math.max(2, Math.round(B.h * k));
    texCanvas.width = w; texCanvas.height = h;
    const c = texCanvas.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    if (path) { c.setTransform(w / B.w, 0, 0, h / B.h, 0, 0); c.fillStyle = '#fff'; c.fill(path, 'evenodd'); c.setTransform(1, 0, 0, 1, 0, 0); }
    const T = tiling();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texCanvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, T.x ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, T.y ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    M.texDirty = false;
  }

  // Minimal column-major matrices.
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  function lookAt(eye, at, up) {
    const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
  }
  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
  }
  function mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }
  // Camera orbits in the frame of the chosen side: yaw 0 / pitch 0 looks straight at the patterned face.
  function camBasis() {
    const d = dirInfo() || { n: [0, 0, 1], u: [1, 0, 0], up: [0, 1, 0] };
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const off = [0, 1, 2].map((i) => cp * sy * d.u[i] + sp * d.up[i] + cp * cy * d.n[i]);
    const eye = [0, 1, 2].map((i) => cam.target[i] + off[i] * cam.dist);
    return { eye, up: d.up };
  }
  function resetCamera() {
    if (!M.info) return;
    const [a, b] = M.info.bbox;
    cam.target = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    // Fit the bounding sphere in the narrower of the two view angles.
    resize3d();
    const R = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2, half = FOV / 2;
    const halfX = Math.atan(Math.tan(half) * Math.min(1, canvas.width / canvas.height));
    cam.dist = (R / Math.sin(halfX)) * 1.02;
    cam.yaw = 0.5; cam.pitch = 0.32;
  }

  function resize3d() {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  function render() {
    raf = 0;
    if (!gl || !M.show) return;
    resize3d();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!M.info) return;
    if (M.texDirty) updateTexture();
    const { eye, up } = camBasis();
    const mvp = mul(perspective(FOV, canvas.width / canvas.height, cam.dist * 0.02, cam.dist * 20), lookAt(eye, cam.target, up));
    gl.useProgram(prog);
    gl.uniformMatrix4fv(uni.uMVP, false, new Float32Array(mvp));
    gl.uniform3fv(uni.uEye, eye);
    const p = M.p, d = dirInfo(), B = SP.app.state.board, T = tiling(), ext = regionExt(), r = (p.rot * Math.PI) / 180;
    gl.uniform3fv(uni.uN, d.n); gl.uniform3fv(uni.uU, d.u); gl.uniform3fv(uni.uUp, d.up);
    gl.uniform2f(uni.uOrigin, (ext[0] + ext[1]) / 2, (ext[2] + ext[3]) / 2);
    gl.uniform2f(uni.uOff, p.ox, p.oy);
    gl.uniform2f(uni.uPc, B.w / 2, B.h / 2);
    gl.uniform2f(uni.uBoard, B.w, B.h);
    gl.uniform2f(uni.uRot, Math.cos(r), Math.sin(r));
    gl.uniform1f(uni.uInvS, 1 / p.scale);
    gl.uniform2f(uni.uWrap, T.x ? 1 : 0, T.y ? 1 : 0);
    gl.uniform1f(uni.uUseFace, useFace() ? 1 : 0);
    gl.uniform1f(uni.uFaceT, useFace() ? d.face.t : 0);
    gl.uniform4fv(uni.uExt, ext);
    gl.uniform1f(uni.uMargin, p.margin);
    gl.uniform1f(uni.uInvert, p.invert ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(uni.uTex, 0);
    const BODY = [0.80, 0.80, 0.78], ACCENT = [1.0, 0.42, 0.24], HOLE = [0.09, 0.09, 0.11];
    const drawMesh = (m, base, preview, accent) => {
      if (!m) return;
      gl.uniform3fv(uni.uBase, base); gl.uniform3fv(uni.uAccent, accent || ACCENT); gl.uniform1f(uni.uPreview, preview ? 1 : 0);
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    };
    if (M.result) { drawMesh(M.result.body, BODY, false); drawMesh(M.result.inlay, ACCENT, false); }
    else drawMesh(M.base, BODY, true, p.mode === 'cut' ? HOLE : ACCENT);
    gl.bindVertexArray(null);
  }
  const redraw = () => { if (M.show && !raf) raf = requestAnimationFrame(render); };

  function bindCamera() {
    let drag = null;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, pan: e.button !== 0 || e.shiftKey };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.pan) {
        const { eye, up } = camBasis();
        const z = norm(sub(eye, cam.target)), x = norm(cross(up, z)), y = cross(z, x);
        const k = (cam.dist * 2 * Math.tan(FOV / 2)) / canvas.getBoundingClientRect().height;
        for (let i = 0; i < 3; i++) cam.target[i] += (-dx * x[i] + dy * y[i]) * k;
      } else {
        cam.yaw -= dx * 0.008;
        cam.pitch = Math.max(-1.55, Math.min(1.55, cam.pitch + dy * 0.008));
      }
      redraw();
    });
    const end = () => { drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist *= Math.exp(e.deltaY * 0.0015); redraw(); }, { passive: false });
    canvas.addEventListener('dblclick', () => { resetCamera(); redraw(); });
  }

  // ------------------------------------------------------------------ UI
  let ctl;
  const status = (t) => { $('m3Status').textContent = t || ''; };
  function setShow(on) {
    M.show = on;
    $('stage').classList.toggle('show3d', on);
    $('btn3D').classList.toggle('on', on);
    $('btnTop3D').classList.toggle('on', on);
    $('hint').textContent = on
      ? 'Drag to orbit · shift-drag or right-drag to pan · scroll to zoom · double-click to reset the view'
      : 'Double-click to drop a field point · drag to move · drag empty space to pan · scroll to zoom';
    if (on) { M.texDirty = true; redraw(); }
  }
  function dropResult() {
    if (!M.result) return;
    freeMesh(M.result.body); freeMesh(M.result.inlay);
    M.result = null;
    $('m3Downloads').innerHTML = '';
    status('Settings changed — build again to update the STEP.');
  }
  function describe() {
    const i = M.info, d = dirInfo(), e = d.ext;
    const size = `${(i.bbox[1][0] - i.bbox[0][0]).toFixed(1)} × ${(i.bbox[1][1] - i.bbox[0][1]).toFixed(1)} × ${(i.bbox[1][2] - i.bbox[0][2]).toFixed(1)} mm`;
    let t = `${M.name}\n${i.solids} solid${i.solids > 1 ? 's' : ''} · ${size}`;
    const r = regionExt();
    if (M.p.region === 'face' && !d.face) t += '\n⚠ no flat face on this side — use "Whole side" or another side';
    else t += `\ntarget ${(r[1] - r[0]).toFixed(1)} × ${(r[3] - r[2]).toFixed(1)} mm${useFace() ? ' flat face' : ''} · ${(e[5] - e[4]).toFixed(1)} mm deep`;
    const T = tiling();
    t += T.x || T.y ? `\npattern tiles ${T.x && T.y ? 'in both directions' : T.x ? 'left ↔ right' : 'top ↕ bottom'}` : '\npattern placed once (turn on Seamless tile to repeat it)';
    $('m3Info').textContent = t;
  }
  function onParam(k, v, final) {
    M.p[k] = v;
    if (k === 'dir' || k === 'region' || k === 'mode' || k === 'through') { ctl.refresh(); describe(); }
    dropResult();
    redraw();
  }

  // POST to the local server; a clear message if it is an old serve.py without the 3D routes, or not running.
  async function api(path, opts) {
    let r;
    try { r = await fetch(path, opts); } catch (e) { throw new Error('Cannot reach the local server — is serve.py running?'); }
    try { return await r.json(); } catch (e) { throw new Error('This server has no 3D mapping API — restart serve.py to pick it up'); }
  }

  async function loadFile(file) {
    if (!file || M.busy) return;
    M.busy = true;
    $('m3Info').textContent = `Reading ${file.name}…`;
    try {
      const res = await api('/api/3d/load', { method: 'POST', body: file });
      if (!res.ok) throw new Error(res.error);
      if (M.result) dropResult();
      freeMesh(M.base);
      M.info = res; M.id = res.id; M.name = file.name; M.base = makeMesh(res.mesh);
      // Start on the side with the biggest flat face (the back of a case, the top of a lid).
      let best = null;
      for (const k in res.dirs) { const f = res.dirs[k].face; if (f && (!best || f.area > res.dirs[best].face.area)) best = k; }
      M.p.dir = best || '+z';
      M.p.region = best ? 'face' : 'all';
      $('m3Body').hidden = false;
      ctl.refresh(); describe(); status('');
      resetCamera(); setShow(true);
    } catch (e) {
      $('m3Info').textContent = `⚠ ${e.message || e}`;
    }
    M.busy = false;
  }

  // Pattern outline for the part of the plane the target covers, as flat Bézier loops in pattern coords.
  function tracePattern() {
    const app = SP.app, st = app.state, p = M.p, B = st.board, T = tiling();
    const ext = regionExt(), origin = [(ext[0] + ext[1]) / 2, (ext[2] + ext[3]) / 2];
    const sc = SP.buildScene(st);
    const tiled = T.x || T.y;
    const field = SP.makeField(sc, st, tiled ? { repeat: true } : {});
    // Target rectangle (plus a little) mapped back into pattern coords.
    const r = (p.rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), pad = 2;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const a of [ext[0] - pad, ext[1] + pad]) for (const b of [ext[2] - pad, ext[3] + pad]) {
      const qx = a - origin[0] - p.ox, qy = origin[1] - b - p.oy;
      const px = (c * qx + s * qy) / p.scale + B.w / 2, py = (c * qy - s * qx) / p.scale + B.h / 2;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    const base = tiled ? { x0: -1, y0: -1, x1: B.w + 1, y1: B.h + 1 } : SP.renderDomain(sc, st);
    const dom = {
      x0: T.x ? x0 : Math.max(x0, base.x0), x1: T.x ? x1 : Math.min(x1, base.x1),
      y0: T.y ? y0 : Math.max(y0, base.y0), y1: T.y ? y1 : Math.min(y1, base.y1),
    };
    if (!(dom.x1 > dom.x0 && dom.y1 > dom.y0)) throw new Error('The pattern misses the target — check scale and shift');
    // Cut the field off square at that rectangle (the same exact cut a seamless tile gets at its edge) and trace
    // a little beyond it. Letting the tracer close shapes at its own border instead gives mangled outlines.
    const res = 0.1 / p.scale, inner = field.eval, e = Math.max(1, res * 8);
    field.eval = (x, y) => Math.max(inner(x, y), dom.x0 - x, x - dom.x1, dom.y0 - y, y - dom.y1);
    const cs = SP.contour(field, { x0: dom.x0 - e, y0: dom.y0 - e, x1: dom.x1 + e, y1: dom.y1 + e }, res, p.tol / p.scale, { iters: 4, minArea: st.field.minIsland || 0 });
    const flat = (segs) => {
      const o = [segs[0][0][0], segs[0][0][1]];
      for (const [, a, b, q] of segs) o.push(a[0], a[1], b[0], b[1], q[0], q[1]);
      return o.map((v) => +v.toFixed(5));
    };
    const shapes = SP.groupShapes(cs).map((g) => ({ outer: flat(g.outer.segs), holes: g.holes.map((h) => flat(h.segs)) }));
    return { shapes, origin, xf: { s: p.scale, rot: p.rot, ox: p.ox, oy: p.oy, pcx: B.w / 2, pcy: B.h / 2 } };
  }

  const slug = (s) => String(s).toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'part';
  async function build() {
    if (!M.info || M.busy) return;
    if (M.p.region === 'face' && !hasFace()) { status('⚠ No flat face on this side — use "Whole side" or another side.'); return; }
    M.busy = true;
    $('btnM3Build').disabled = true;
    const t0 = performance.now();
    try {
      status('Tracing the pattern…');
      await new Promise((r) => setTimeout(r, 30));
      const tr = tracePattern();
      if (!tr.shapes.length) throw new Error('The pattern has no shapes over the target — check scale and shift');
      status(`Cutting ${tr.shapes.length} shapes into the body…\nA dense pattern can take a minute.`);
      const p = M.p;
      const req = Object.assign(tr, { id: M.id, dir: p.dir, region: p.region, mode: p.mode, margin: p.margin, depth: p.depth, through: p.through, invert: p.invert });
      const res = await api('/api/3d/build', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) });
      if (!res.ok) throw new Error(res.error);
      if (M.result) dropResult();
      M.result = { job: res.job, body: makeMesh(res.meshes.body), inlay: makeMesh(res.meshes.inlay) };
      const s = res.stats, sec = ((performance.now() - t0) / 1000).toFixed(1);
      const lines = [];
      if (res.mode === 'inlay') lines.push(`✓ body ${s.bodySolids} solid${s.bodySolids > 1 ? 's' : ''} · inlay ${s.inlaySolids} piece${s.inlaySolids > 1 ? 's' : ''}`, `inlay ${s.inlayVolume.toFixed(1)} mm³ · body ${s.bodyVolume.toFixed(0)} mm³`);
      else lines.push(`✓ body ${s.bodySolids} solid${s.bodySolids > 1 ? 's' : ''} · ${(s.origVolume - s.bodyVolume).toFixed(1)} mm³ removed`);
      lines.push(`${s.shapes} pattern shapes · ${sec} s`);
      for (const w of res.warn || []) lines.push('⚠ ' + w);
      status(lines.join('\n'));
      const stem = `${slug(M.name)}-${slug(SP.app.presetName || SP.app.state.gen)}`;
      const dl = $('m3Downloads');
      dl.innerHTML = '';
      const link = (file, label, primary) => {
        const a = SP.el('a', 'file-btn' + (primary ? ' primary' : ''), label);
        a.href = `/api/3d/file/${res.job}/${file}.step`;
        a.download = `${stem}-${file === 'combined' ? 'body+inlay' : file === 'body' && res.mode === 'cut' ? 'cut' : file}.step`;
        dl.appendChild(a);
      };
      if (res.files.combined) { link('combined', 'Download STEP (body + inlay)', true); link('body', 'Body only'); link('inlay', 'Inlay only'); }
      else link('body', 'Download STEP', true);
      setShow(true);
      redraw();
    } catch (e) {
      status(`⚠ ${e.message || e}`);
    }
    M.busy = false;
    $('btnM3Build').disabled = false;
  }

  SP.map3d = {
    state: M, cam,
    // Called by app.js after every recompute of the 2D pattern.
    patternChanged() {
      if (!M.ready) return;
      M.texDirty = true;
      if (M.info) { dropResult(); describe(); }
      redraw();
    },
    init() {
      try {
        if (!initGL()) throw new Error('no WebGL2');
      } catch (e) {
        $('m3Info').textContent = '3D mapping needs WebGL2, which this browser does not offer.';
        return;
      }
      bindCamera();
      ctl = SP.buildControls($('m3Controls'), schema, () => M.p, onParam);
      $('inStep').onchange = (e) => { loadFile(e.target.files[0]); e.target.value = ''; };
      $('btn3D').onclick = () => setShow(!M.show);
      // Toolbar shortcut: jump to the section; with no body loaded yet, go straight to the file picker.
      $('btnTop3D').onclick = () => {
        $('m3Sec').open = true;
        $('m3Sec').scrollIntoView({ block: 'start', behavior: 'smooth' });
        if (M.info) setShow(!M.show); else $('inStep').click();
      };
      $('btnM3Build').onclick = build;
      $('btnM3Reset').onclick = () => { Object.assign(M.p, { scale: 1, rot: 0, ox: 0, oy: 0 }); ctl.refresh(); dropResult(); redraw(); };
      $('btnM3Board').onclick = () => {
        if (!M.info) return;
        const r = regionExt(), st = SP.app.state;
        st.board.w = +(r[1] - r[0]).toFixed(2); st.board.h = +(r[3] - r[2]).toFixed(2);
        Object.assign(M.p, { scale: 1, rot: 0, ox: 0, oy: 0 });
        ctl.refresh(); SP.app.fitView(); SP.app.invalidate(false); SP.app.commit(); SP.app.refreshAll();
        SP.toast(`Board set to ${st.board.w} × ${st.board.h} mm — the pattern now maps 1:1 onto the target`);
      };
      // Drop a STEP file anywhere on the stage.
      const stage = $('stage');
      stage.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
      stage.addEventListener('drop', (e) => {
        const f = [...e.dataTransfer.files].find((x) => /\.(step|stp)$/i.test(x.name));
        if (f) { e.preventDefault(); loadFile(f); }
      });
      window.addEventListener('resize', redraw);
      new ResizeObserver(redraw).observe(stage);
      M.ready = true;
    },
    build, loadFile, redraw,
  };
})();
