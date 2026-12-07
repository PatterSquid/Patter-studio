/* Squid: his own PatterSquid icon (assets/studio-squid.png, embedded as STUDIO_SQUID) rigged as a cartoon puppet.
   The real picture is laid on a fine mesh and bent on the graphics card: squash and stretch from the feet, the head
   leaning on the neck, the tentacles rippling, splaying in a fright or drooping, an outer tentacle lifted to wave, the
   eyes growing or shrinking, eyelids (painted from the skin above each eye), wet sheen, and the light of the scene on
   it (ambient tint and a rim light from one side). Nothing is redrawn: it is always his icon.
   draw(g, x, y, h, pose): (x, y) where his feet touch the ground, h his height in pixels.
   pose: { sq, lean, rot, wave, waveF, splay, droop, armL, armR, eye, lidL, lidR, amb: [r, g, b], rim: [r, g, b],
           rimDir: [dx, dy], rimAmt, wet, t, flip }
   point(name, x, y, h, pose): where a part of him is on screen (head top, eyes, arm tips) after the bending. */
const Squid = (() => {
  const IW = 302, IH = 401, FX = 151, FY = 396, BOX = [-240, -200, 542, 620], EYES = [[105, 135, 23], [193, 135, 23]];
  let gl = null, cv = null, P = null, tex = null, nIdx = 0, img = null, readyP = null, failed = false, imgA = null, texA = null, SKIN = { L: [247, 242, 236], R: [231, 223, 212] }, EDGE = { L: [], R: [] }, ROOTC = { L: [], R: [] };
  const sst = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  /* His two outer tentacles are taken off the picture and drawn as bendy arms, so he can hold things. They come off
     along a smooth line from his neck down to the next tentacle (cutX, on the picture's left; the right is its mirror
     image), which leaves him a clean side for an arm to grow from. */
  const CUT0 = 196, CUT1 = 250, cutX = y => { const t = (y - CUT0) / 56; return 88 - 0.5 * t + 15.8 * t * (1 - t); };
  function ready() { return readyP || (readyP = (async () => { if (typeof STUDIO_SQUID === 'undefined') return null; const raw = await createImageBitmap(await (await fetch(STUDIO_SQUID)).blob());
    const mk = () => typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(IW, IH) : Object.assign(document.createElement('canvas'), { width: IW, height: IH });
    const c = mk(), x = c.getContext('2d'); x.drawImage(raw, 0, 0); const im = x.getImageData(0, 0, IW, IH), d = im.data;
    // his whole outline is kept for the rim light: a side that had a tentacle against it is not an edge to be lit
    const ca = mk(), xa = ca.getContext('2d'), ia = xa.createImageData(IW, IH); for (let i = 0; i < IW * IH; i++) { ia.data[i * 4] = ia.data[i * 4 + 1] = ia.data[i * 4 + 2] = 255; ia.data[i * 4 + 3] = d[i * 4 + 3]; } xa.putImageData(ia, 0, 0);
    const avg = (x0, y0, r) => { let R = 0, G = 0, B = 0, k = 0; for (let yy = Math.round(y0) - r; yy <= Math.round(y0) + r; yy++) for (let xx = Math.round(x0) - r; xx <= Math.round(x0) + r; xx++) { const o = (yy * IW + xx) * 4; if (d[o + 3] > 250) { R += d[o]; G += d[o + 1]; B += d[o + 2]; k++; } } return k ? [R / k, G / k, B / k] : [236, 229, 218]; };
    SKIN = { L: avg(97, 210, 4), R: avg(207, 226, 4) };
    // the dark crease that lay under each tentacle's root is painted out with the skin beside it: there is no tentacle there now, and it showed as a nick in his side
    for (let yy = 222; yy <= 241; yy++) for (const sd of [-1, 1]) { const cx = sd < 0 ? cutX(yy) : 301 - cutX(yy), at = dd => (yy * IW + Math.round(cx - sd * dd)) * 4, ref = [0, 1, 2].map(k => (d[at(8) + k] + d[at(9) + k] + d[at(10) + k]) / 3), ed = sst(222, 225, yy) * (1 - sst(238, 241, yy));
      for (let dd = -1; dd <= 8; dd++) { const o = at(dd), w = ed * (1 - sst(3.5, 7.5, dd)); for (let k = 0; k < 3; k++) d[o + k] += (ref[k] - d[o + k]) * w; } }
    // the colours just inside each cut, top to bottom: an arm's root is painted in them, so no line shows where it joins
    ['L', 'R'].forEach(sd => { ROOTC[sd] = []; for (let k = 0; k <= 9; k++) { const y = CUT0 + k * 6, cx = cutX(y) + 3.5; ROOTC[sd].push(avg(sd === 'L' ? cx : 301 - cx, y, 1)); } const R0 = ROOTC[sd]; ROOTC[sd] = R0.map((c, i) => { const a = R0[Math.max(0, i - 1)], b = R0[Math.min(R0.length - 1, i + 1)]; return [0, 1, 2].map(k => (a[k] + 2 * c[k] + b[k]) / 4); }); });
    for (let yy = CUT0; yy < 322; yy++) for (let xx = 0; xx < IW; xx++) { const xm = xx < 151 ? xx : 301 - xx; let m = 1;
      if (yy < CUT1) m = Math.max(0, Math.min(1, xm - cutX(yy) + 0.5)); else if (xx < 151 ? (yy < CUT1 + (88.1 - xx) * 0.55 || xx < 36) : (yy < 300 && xx >= 212 && yy < CUT1 + (xx - 212.9) * 0.55)) m = 0;
      if (m < 1) d[(yy * IW + xx) * 4 + 3] *= m; }
    // his side as a line of points down each flank (what is left of him after the cut): where an arm crosses it is where the two are joined
    ['L', 'R'].forEach(sd => { const E = []; for (let yy = 8; yy <= 396; yy++) { let e = -1; if (sd === 'L') { for (let xx = 0; xx < IW; xx++) if (d[(yy * IW + xx) * 4 + 3] > 128) { e = xx; break; } } else for (let xx = IW - 1; xx >= 0; xx--) if (d[(yy * IW + xx) * 4 + 3] > 128) { e = xx + 1; break; } E.push(e); }
      const out = []; for (let i = 2; i < E.length - 2; i += 3) { let sum = 0, k = 0; for (let j = -2; j <= 2; j++) if (E[i + j] >= 0) { sum += E[i + j]; k++; } if (k) out.push([sum / k, 8 + i]); } EDGE[sd] = out; });
    x.putImageData(im, 0, 0); img = c; imgA = ca; return img; })().catch(() => null)); }
  const VS = `#version 300 es
in vec2 aP; out vec2 vUv; out vec2 vP;
uniform vec4 uBox; uniform float uT, uSq, uLean, uWave, uWaveF, uSplay, uDroop, uArmL, uArmR, uEye;
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec2 deform(vec2 p){ vec2 o = p; float tw = smoothstep(185., 400., o.y);
  p.x += uWave * pow(tw, 1.3) * sin(uT * uWaveF - o.y / 50. + o.x / 31.) * 13.;
  p.y += uWave * pow(tw, 1.3) * sin(uT * uWaveF * .8 + o.x / 27.) * 4.;
  p.x += (o.x - 151.) * uSplay * tw * .5; p.y -= uSplay * 55. * tw * tw;
  p.x -= (o.x - 151.) * uDroop * tw * .22; p.y += uDroop * 16. * tw;
  float wl = smoothstep(100., 60., o.x) * smoothstep(222., 248., o.y) * smoothstep(335., 305., o.y); vec2 rl = vec2(88., 252.); p = rl + rot(uArmL * wl) * (p - rl);
  float wr = smoothstep(205., 245., o.x) * smoothstep(222., 245., o.y) * smoothstep(305., 280., o.y); vec2 rr = vec2(220., 246.); p = rr + rot(-uArmR * wr) * (p - rr);
  for (int k = 0; k < 2; k++){ vec2 c = k == 0 ? vec2(105., 135.) : vec2(193., 135.); float f = smoothstep(46., 20., length(o - c)); p = c + (p - c) * mix(1., uEye, f); }
  float hw = smoothstep(225., 130., o.y); vec2 nk = vec2(151., 215.); p = nk + rot(uLean * hw) * (p - nk);
  vec2 ft = vec2(151., 396.); p = ft + (p - ft) * vec2(1. / sqrt(uSq), uSq);
  return p; }
void main(){ vec2 p = deform(aP); vec2 c = (p - uBox.xy) / (uBox.zw - uBox.xy); gl_Position = vec4(c.x * 2. - 1., 1. - c.y * 2., 0., 1.); vUv = aP / vec2(302., 401.); vP = aP; }`;
  const FS = `#version 300 es
precision highp float; in vec2 vUv; in vec2 vP; out vec4 o;
uniform sampler2D uTex, uTexA; uniform float uLidL, uLidR, uLidTilt, uRimAmt, uWet, uT; uniform vec3 uAmb, uRim; uniform vec2 uRimDir;
void main(){ vec4 c = texture(uTex, vUv); if (c.a < .004) discard;
  for (int k = 0; k < 2; k++){ vec2 e = k == 0 ? vec2(105., 135.) : vec2(193., 135.); float lid = k == 0 ? uLidL : uLidR; float r = 25.5;
    if (lid > .001 && length(vP - e) < r){ float edge = e.y - r + 2. * r * lid + uLidTilt * (vP.x - e.x) * (k == 0 ? 1. : -1.) * step(.001, lid); vec4 sk = texture(uTex, (e + vec2((vP.x - e.x) * .5, -r - 7.)) / vec2(302., 401.));
      if (vP.y < edge) c = vec4(sk.rgb, 1.) * c.a; else if (vP.y < edge + 2.2 + 2. * abs(uLidTilt)) c = vec4(.12, .11, .13, 1.) * c.a; } }
  vec3 col = c.rgb * uAmb;
  float a2 = texture(uTexA, vUv + uRimDir * vec2(6. / 302., 6. / 401.)).a; col += uRim * clamp(c.a - a2, 0., 1.) * uRimAmt * c.a;
  if (uWet > 0.){ col *= mix(vec3(1.), vec3(.82, .86, .95), uWet); float l = dot(c.rgb, vec3(.33)) / max(c.a, .01); col += vec3(.8, .88, 1.) * smoothstep(.86, .97, l) * .35 * uWet * c.a; }
  o = vec4(col, c.a); }`;
  function init() { if (gl || failed) return gl; try { cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(64, 64) : document.createElement('canvas'); gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true, preserveDrawingBuffer: true }); } catch (e) { gl = null; }
    if (!gl) { failed = true; return null; }
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const U = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); U[a.name] = gl.getUniformLocation(p, a.name); } P = { p, U };
    // the mesh: a fine grid over the picture
    const NX = 48, NY = 64, v = [], idx = []; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) v.push(i / NX * IW, j / NY * IH);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, b, c, b, d, c); } nIdx = idx.length;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    return gl; }
  function texUp() { if (tex || !img) return tex; const up = src => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    tex = up(img); texA = up(imgA); return tex; }
  const D = { sq: 1, lean: 0, wave: 0.6, waveF: 2.2, splay: 0, droop: 0, armL: 0, armR: 0, eye: 1, lidL: 0, lidR: 0, lidTilt: 0, amb: [1, 1, 1], rim: [1, 0.7, 0.4], rimDir: [-1, -0.4], rimAmt: 0, wet: 0, t: 0 };
  // The same bending on the CPU, for placing hats, drips and props on him
  function deform(px, py, q) { let x = px, y = py; const ox = px, oy = py, ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, rot = (cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy; x = cx + dx * c - dy * s; y = cy + dx * s + dy * c; };
    const tw = ss(185, 400, oy); x += q.wave * Math.pow(tw, 1.3) * Math.sin(q.t * q.waveF - oy / 50 + ox / 31) * 13; y += q.wave * Math.pow(tw, 1.3) * Math.sin(q.t * q.waveF * 0.8 + ox / 27) * 4;
    x += (ox - 151) * q.splay * tw * 0.5; y -= q.splay * 55 * tw * tw; x -= (ox - 151) * q.droop * tw * 0.22; y += q.droop * 16 * tw;
    rot(88, 252, q.armL * ss(100, 60, ox) * ss(222, 248, oy) * ss(335, 305, oy)); rot(220, 246, -q.armR * ss(205, 245, ox) * ss(222, 245, oy) * ss(305, 280, oy));
    [[105, 135], [193, 135]].forEach(([cx, cy]) => { const f = ss(46, 20, Math.hypot(ox - cx, oy - cy)), m = 1 + (q.eye - 1) * f; x = cx + (x - cx) * m; y = cy + (y - cy) * m; });
    rot(151, 215, q.lean * ss(225, 130, oy)); x = 151 + (x - 151) / Math.sqrt(q.sq); y = 396 + (y - 396) * q.sq; return [x, y]; }
  // The bendy arm: from its root on the body, a tapered curve set by an angle, a length and a curl
  // side 1 is his right (the picture's right), side -1 his left, mirrored: armA, armCurl, armLen or armLA, armLCurl, armLLen
  const ARM0 = [201, 229], ARM0L = [101, 229];   // each arm's root, a little way inside his side
  function armPts(q, side = 1) { const L0 = side > 0 ? ARM0 : ARM0L, r = deform(L0[0], L0[1], q), n = 18, A = side > 0 ? q.armA : q.armLA, C = side > 0 ? q.armCurl : q.armLCurl, L = (side > 0 ? q.armLen : q.armLLen) || 112, pts = [r]; let a = A == null ? 0.42 : A, x = r[0], y = r[1];
    for (let i = 1; i <= n; i++) { const u = i / n; a += (C == null ? 1.1 : C) / n * (0.4 + 1.2 * u) + Math.sin(q.t * 2.1 + u * 4 + (side < 0 ? 2 : 0)) * 0.012 * (q.wave || 0); x += side * Math.cos(a) * L / n; y += Math.sin(a) * L / n; pts.push([x, y]); } return pts; }
  // the arm as a shape: its middle line, its two sides (Lf, Rt), which way each point of Lf faces (NL), and its rounded tip
  function armShape(q, side) { const P = armPts(q, side), n = P.length, Lf = [], Rt = [], NL = [];
    for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, u = i / (n - 1), w = (12 + 2 * Math.max(0, 1 - u / 0.35)) * (1 - 0.72 * Math.pow(u, 1.2)); NL.push([-dy / l, dx / l]); Lf.push([P[i][0] - dy / l * w, P[i][1] + dx / l * w]); Rt.push([P[i][0] + dy / l * w, P[i][1] - dx / l * w]); }
    const tp = P[n - 1], tc = [tp[0] + (tp[0] - P[n - 2][0]) * 0.8, tp[1] + (tp[1] - P[n - 2][1]) * 0.8], a = Lf[n - 1], b = Rt[n - 1], tip = []; for (let k = 1; k < 6; k++) { const f = k / 6, g1 = (1 - f) * (1 - f), g2 = 2 * f * (1 - f), g3 = f * f; tip.push([a[0] * g1 + tc[0] * g2 + b[0] * g3, a[1] * g1 + tc[1] * g2 + b[1] * g3]); }
    return { P, Lf, Rt, NL, tip, tc }; }
  // his side (a line of points, top to bottom) at a height: [x, place along the line]
  function edgeAt(L, y) { const n = L.length; if (n < 2 || y < L[0][1] || y > L[n - 1][1]) return null; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L[m][1] <= y) a = m; else b = m; } const f = (y - L[a][1]) / ((L[b][1] - L[a][1]) || 1); return [L[a][0] + (L[b][0] - L[a][0]) * f, a + f]; }
  // along a line of points from place j, r pixels on towards its end (sg 1) or its start (-1): the point, the way it was going, its place
  function walk(L, j, sg, r) { const n = L.length, a0 = Math.max(0, Math.min(n - 2, Math.floor(j))), f0 = j - a0; let p = [L[a0][0] + (L[a0 + 1][0] - L[a0][0]) * f0, L[a0][1] + (L[a0 + 1][1] - L[a0][1]) * f0], u = j, t = null;
    for (let k = 0; k < 400 && r > 0; k++) { const nx = sg > 0 ? Math.floor(u + 1e-7) + 1 : Math.ceil(u - 1e-7) - 1; if (nx < 0 || nx > n - 1) break; const b = L[nx], dx = b[0] - p[0], dy = b[1] - p[1], l = Math.hypot(dx, dy); if (l > 1e-6) t = [dx / l, dy / l]; if (l >= r) { p = [p[0] + dx / l * r, p[1] + dy / l * r]; u += (nx - u) * (r / l); r = 0; break; } r -= l; p = b; u = nx; }
    if (!t) { const b = L[Math.max(0, Math.min(n - 1, a0 + (sg > 0 ? 1 : 0)))], a = L[Math.max(0, Math.min(n - 1, a0 + (sg > 0 ? 0 : 1)))], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } return { p, t, u }; }
  /* Where one side of an arm (E, facing N) comes out of his body (his flank, De), the corner between the two is rounded
     off, as a limb grows out of a body: a curve from a point back along his flank (ab) to a point on along the arm (ea).
     An open corner gets a wide curve, a tight one (an arm lifted against his neck) hardly any, and a side that leaves
     him far from the shoulder (a hand passing his head) none. Null: this side is all inside him, or needs no curve. */
  const JR0 = 22, JMAX = 7;
  // a line of points at any place along it, and the way it runs there (taken across a stretch, so it turns smoothly as the place moves)
  const ptAt = (L, u) => { const a = Math.max(0, Math.min(L.length - 2, Math.floor(u))), f = Math.max(0, Math.min(1, u - a)); return [L[a][0] + (L[a + 1][0] - L[a][0]) * f, L[a][1] + (L[a + 1][1] - L[a][1]) * f]; }, dirAt = (L, u, h) => { const a = ptAt(L, Math.max(0, u - h)), b = ptAt(L, Math.min(L.length - 1, u + h)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  function joinOf(E, N, De, side) { const ins = p => { const e = edgeAt(De, p[1]); return !!e && (side < 0 ? p[0] > e[0] : p[0] < e[0]); }, mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; let c = -1, X = null;
    if (!ins(E[0])) { const e = edgeAt(De, E[0][1]); if (!e) return null; c = 0; X = [e[0], E[0][1]]; }
    else for (let i = 0; i < JMAX && i < E.length - 1; i++) if (!ins(E[i + 1])) { let lo = 0, hi = 1; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; ins(mix(E[i], E[i + 1], m)) ? lo = m : hi = m; } c = i + hi; X = mix(E[i], E[i + 1], hi); break; }
    if (c < 0) return null; const e = edgeAt(De, X[1]); if (!e) return null;
    const i0 = Math.min(E.length - 2, Math.floor(c)), ta = dirAt(E, c, 0.75), tb = dirAt(De, e[1], 2);
    // which way back along his flank: away from where the arm is going when it starts outside him, else to the side this edge faces
    const sg = c === 0 ? (tb[0] * ta[0] + tb[1] * ta[1] > 0 ? -1 : 1) : (tb[0] * N[i0][0] + tb[1] * N[i0][1] > 0 ? 1 : -1), th = Math.acos(Math.max(-1, Math.min(1, sg * (tb[0] * ta[0] + tb[1] * ta[1])))), r = JR0 * sst(0.2, 1.9, th) * (1 - sst(JMAX - 2.5, JMAX, c));
    if (r < 1.5) return null; const A = walk(E, c, 1, r), Bk = walk(De, e[1], sg, r * 1.15), hb = 0.55 * r * 1.15 * sg, ha = 0.55 * r, At = dirAt(E, A.u, 0.75), Bt = dirAt(De, Bk.u, 2);
    return { ab: Bk.p, c1: [Bk.p[0] - Bt[0] * hb, Bk.p[1] - Bt[1] * hb], c2: [A.p[0] - At[0] * ha, A.p[1] - At[1] * ha], ea: A.p, from: Math.min(E.length - 1, Math.floor(A.u + 1e-7) + 1), c, sg, th, r }; }
  const bez = (a, b, c, d, n = 10) => { const o = []; for (let k = 1; k <= n; k++) { const f = k / n, g = 1 - f, w0 = g * g * g, w1 = 3 * g * g * f, w2 = 3 * g * f * f, w3 = f * f * f; o.push([a[0] * w0 + b[0] * w1 + c[0] * w2 + d[0] * w3, a[1] * w0 + b[1] * w1 + c[1] * w2 + d[1] * w3]); } return o; };
  const flank = (q, k2) => (q._de || (q._de = {}))[k2] || (q._de[k2] = EDGE[k2].map(p => deform(p[0], p[1], q))), shapeOf = (q, side) => { const key = side > 0 ? 'R' : 'L'; return (q._arm || (q._arm = {}))[key] || (q._arm[key] = armShape(q, side)); };
  // the arm and the curves that join it to him, as one outline (it starts from a point well inside him)
  function backPoly(q, side) { const key = side > 0 ? 'R' : 'L'; if (q._bp && q._bp[key]) return q._bp[key]; const { Lf, Rt, NL, tip } = shapeOf(q, side), n = Lf.length, De = flank(q, key), JL = joinOf(Lf, NL, De, side), JR = joinOf(Rt, NL.map(v => [-v[0], -v[1]]), De, side), L0 = side > 0 ? ARM0 : ARM0L, poly = [deform(L0[0] - side * 24, L0[1], q)];
    if (JL) { poly.push(JL.ab, ...bez(JL.ab, JL.c1, JL.c2, JL.ea)); for (let i = JL.from; i < n; i++) poly.push(Lf[i]); } else for (let i = 0; i < n; i++) poly.push(Lf[i]);
    poly.push(...tip); if (JR) { for (let i = n - 1; i >= JR.from; i--) poly.push(Rt[i]); poly.push(JR.ea, ...bez(JR.ea, JR.c2, JR.c1, JR.ab)); } else for (let i = n - 1; i >= 0; i--) poly.push(Rt[i]);
    (q._bp || (q._bp = {}))[key] = poly; return poly; }
  /* An arm is drawn twice. Behind his body: the arm with the curves that join it to him, in the colours of his own side
     there, so from outside arm and body are one shape and no line shows where they meet. In front of his body: the arm
     again (it crosses his face with the bottle), coming in from nothing at its root, its ink lines growing from nothing
     as a pen line does, so nothing is stuck on him. Both have the lit edge his body has. */
  function drawArm(g, q, side = 1, back = false) { const key = side > 0 ? 'R' : 'L', { P, Lf, Rt, NL, tip, tc } = shapeOf(q, side), n = P.length;
    // the body's own colour, in the scene's light and as wet as he is (the same sums as the body's shader)
    const amb = q.amb || [1, 1, 1], wet = q.wet || 0, wm = [1 - 0.18 * wet, 1 - 0.14 * wet, 1 - 0.05 * wet], sk = SKIN[key];
    const col = (r, gg, b, al) => { const l = (r + gg + b) / 765, t = Math.max(0, Math.min(1, (l - 0.86) / 0.11)), hl = t * t * (3 - 2 * t) * 0.35 * wet * 255, c = [r * amb[0] * wm[0] + 0.8 * hl, gg * amb[1] * wm[1] + 0.88 * hl, b * amb[2] * wm[2] + hl].map(v => Math.round(Math.min(255, v))); return al == null ? `rgb(${c})` : `rgba(${c},${al})`; };
    const trace = pts => { g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
    // the lit edge: the shape less itself moved along the light, which is how the body's shader finds its own
    const rimC = q.rimAmt > 0 && q.rim ? q.rim.map((v, i) => Math.round(Math.min(255, v * q.rimAmt * 255 * wm[i]))) : null, RS = [-(q.rimDir || [0, 0])[0] * 6, -(q.rimDir || [0, 0])[1] * 6];
    const rim = (clip, pts, style, hull) => { if (!rimC) return; let ar = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; ar += a[0] * b[1] - b[0] * a[1]; }
      g.save(); g.beginPath(); trace(clip); g.clip(); if (hull) { g.beginPath(); g.rect(-2000, -2000, 5000, 5000); trace(hull); g.clip('evenodd'); } g.beginPath(); for (let i = 1; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], cr = (b[0] - a[0]) * RS[1] - (b[1] - a[1]) * RS[0]; if (cr * ar <= 0) continue;   /* not the two lines to its first point, which is inside him */ g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(b[0] + RS[0], b[1] + RS[1]); g.lineTo(a[0] + RS[0], a[1] + RS[1]); g.closePath(); }
      g.globalCompositeOperation = 'lighter'; g.fillStyle = style; g.fill(); g.restore(); };
    if (back) { const poly = backPoly(q, side);
      const cx0 = side > 0 ? 301 - cutX(CUT0) : cutX(CUT0), cx1 = side > 0 ? 301 - cutX(CUT0 + 54) : cutX(CUT0 + 54), g0 = deform(cx0, CUT0, q), g1 = deform(cx1, CUT0 + 54, q), gr = g.createLinearGradient(g0[0], g0[1], g1[0], g1[1]); ROOTC[key].forEach((c, i) => gr.addColorStop(i / 9, col(c[0], c[1], c[2])));
      g.beginPath(); trace(poly); g.fillStyle = gr; g.fill(); if (rimC) rim(poly, poly, `rgb(${rimC})`); return; }
    const K = 6, grad = (c0, c1) => { const gr = g.createLinearGradient(P[0][0], P[0][1], P[K][0], P[K][1]); gr.addColorStop(0, c0); gr.addColorStop(0.36, c0); gr.addColorStop(1, c1); return gr; }, fadeIn = (r, gg, b) => grad(col(r, gg, b, 0), col(r, gg, b, 1)), tube = Lf.concat(tip, Rt.slice().reverse());
    g.beginPath(); trace(tube); g.fillStyle = fadeIn(sk[0], sk[1], sk[2]); g.fill();
    // the half turned from the light is in shade and the other carries a highlight; as the arm swings round, one fades to the other
    const LD = Math.hypot(RS[0], RS[1]) > 0.01 ? [-RS[0] / Math.hypot(RS[0], RS[1]), -RS[1] / Math.hypot(RS[0], RS[1])] : [-0.86, -0.51]; let fx = 0, fy = 0; for (let i = 2; i <= 9; i++) { fx += NL[i][0]; fy += NL[i][1]; } const fl = Math.hypot(fx, fy) || 1, lit = sst(-0.35, 0.35, (fx * LD[0] + fy * LD[1]) / fl);
    g.save(); g.beginPath(); trace(tube); g.clip(); [[Rt, lit], [Lf, 1 - lit]].forEach(([E, am]) => { if (am < 0.02) return; const m = 1 - 0.16 * am; g.fillStyle = grad(col(sk[0] * m, sk[1] * m, sk[2] * m, 0), col(sk[0] * m, sk[1] * m, sk[2] * m, 1)); g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (let i = 0; i < n; i++) g.lineTo(P[i][0], P[i][1]); for (let i = n - 1; i >= 0; i--) g.lineTo(E[i][0], E[i][1]); g.closePath(); g.fill(); });
    [[Lf, lit], [Rt, 1 - lit]].forEach(([E, am]) => { if (am < 0.02) return; const hg = g.createLinearGradient(P[3][0], P[3][1], P[8][0], P[8][1]); hg.addColorStop(0, 'rgba(255,255,255,0)'); hg.addColorStop(1, `rgba(255,255,255,${(0.55 * am).toFixed(3)})`); g.strokeStyle = hg; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); for (let i = 3, f = 1; i < n - 4; i++) { const p = E[i], c = P[i]; const xx = c[0] + (p[0] - c[0]) * 0.6, yy = c[1] + (p[1] - c[1]) * 0.6; f ? g.moveTo(xx, yy) : g.lineTo(xx, yy); f = 0; } g.stroke(); }); g.restore();
    if (rimC) rim(tube, backPoly(q, side), grad(`rgba(${rimC},0)`, `rgba(${rimC},1)`), flank(q, 'L').concat(flank(q, 'R').slice().reverse()));
    [0.62, 0.8].forEach(f => { const i = Math.round(f * (n - 1)), c = P[i], rp = Rt[i], so = 0.55 * (2 * lit - 1), sx = c[0] + (rp[0] - c[0]) * so, sy = c[1] + (rp[1] - c[1]) * so;   /* the suckers are on its underside, the side in shade */ g.fillStyle = col(90, 86, 92); g.beginPath(); g.arc(sx, sy, 3.2, 0, Math.PI * 2); g.fill(); g.fillStyle = col(238, 232, 222); g.beginPath(); g.arc(sx - 0.6, sy - 0.6, 1.4, 0, Math.PI * 2); g.fill(); });
    if (q.armInk !== false) { const IA = 3, IB = 10, IW2 = 1.3, INKC = 'rgba(21,18,26,0.9)', ig = g.createLinearGradient(P[IA][0], P[IA][1], P[IB][0], P[IB][1]); ig.addColorStop(0, 'rgba(21,18,26,0.15)'); ig.addColorStop(1, INKC);   // the line starts as a hair near his body and is at its weight by the forearm
      g.fillStyle = ig; [[Lf, 1], [Rt, -1]].forEach(([E, sgn]) => { const o = [], inn = []; for (let i = IA; i <= IB; i++) { const hw = IW2 * sst(IA, IB, i), nx = NL[i][0] * sgn, ny = NL[i][1] * sgn; o.push([E[i][0] + nx * hw, E[i][1] + ny * hw]); inn.push([E[i][0] - nx * hw, E[i][1] - ny * hw]); } g.beginPath(); trace(o.concat(inn.reverse())); g.fill(); });
      g.beginPath(); g.moveTo(Lf[IB][0], Lf[IB][1]); for (let i = IB + 1; i < n; i++) g.lineTo(Lf[i][0], Lf[i][1]); g.quadraticCurveTo(tc[0], tc[1], Rt[n - 1][0], Rt[n - 1][1]); for (let i = n - 1; i >= IB; i--) g.lineTo(Rt[i][0], Rt[i][1]); g.lineWidth = IW2 * 2; g.strokeStyle = INKC; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); } }
  const PTS = { hand: null, handL: null, top: [151, 8], crown: [151, 30], eyeL: [105, 135], eyeR: [193, 135], mouth: [151, 205], armL: [16, 292], armR: [292, 262], belly: [151, 230] };
  function point(name, x, y, h, pose = {}) { const q = Object.assign({}, D, pose), k = h / IH, p = name === 'hand' ? armPts(q).slice(-3)[0] : name === 'handL' ? armPts(q, -1).slice(-3)[0] : deform(...(Array.isArray(name) ? name : PTS[name] || PTS.top), q); let dx = (p[0] - FX) * k * (pose.flip ? -1 : 1), dy = (p[1] - FY) * k; const r = pose.rot || 0; return [x + dx * Math.cos(r) - dy * Math.sin(r), y + dx * Math.sin(r) + dy * Math.cos(r)]; }
  // Head angle (for hats): from the crown towards the top
  function headAngle(pose = {}) { const q = Object.assign({}, D, pose), a = deform(151, 120, q), b = deform(151, 8, q); return Math.atan2(b[0] - a[0], -(b[1] - a[1])) * (pose.flip ? -1 : 1) + (pose.rot || 0); }
  function draw(g, x, y, h, pose = {}) {
    if (!img || !init()) return false; texUp(); const q = Object.assign({}, D, pose), k = h / IH, bw = BOX[2] - BOX[0], bh = BOX[3] - BOX[1];
    const res = Math.max(128, Math.min(2048, Math.ceil(bw * k * (pose.res || 1)))), rh = Math.round(res * bh / bw); if (cv.width !== res || cv.height !== rh) { cv.width = res; cv.height = rh; }
    gl.viewport(0, 0, res, rh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(P.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const U = P.U, f1 = (n, v) => U[n] != null && gl.uniform1f(U[n], v);
    gl.uniform4f(U.uBox, BOX[0], BOX[1], BOX[2], BOX[3]); ['uT:t', 'uSq:sq', 'uLean:lean', 'uWave:wave', 'uWaveF:waveF', 'uSplay:splay', 'uDroop:droop', 'uArmL:armL', 'uArmR:armR', 'uEye:eye', 'uLidL:lidL', 'uLidR:lidR', 'uLidTilt:lidTilt', 'uRimAmt:rimAmt', 'uWet:wet'].forEach(s => { const [u, n] = s.split(':'); f1(u, q[n]); });
    gl.uniform3fv(U.uAmb, q.amb); gl.uniform3fv(U.uRim, q.rim); gl.uniform2fv(U.uRimDir, q.rimDir); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texA); gl.uniform1i(U.uTexA, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U.uTex, 0);
    gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
    g.save(); g.translate(x, y); if (q.rot) g.rotate(q.rot); if (q.flip) g.scale(-1, 1); g.save(); g.scale(k, k); g.translate(-FX, -FY); drawArm(g, q, -1, true); drawArm(g, q, 1, true); g.restore();
    g.drawImage(cv, (BOX[0] - FX) * k, (BOX[1] - FY) * k, bw * k, bh * k); g.scale(k, k); g.translate(-FX, -FY); drawArm(g, q, -1); if (pose.postArmL) pose.postArmL(g); if (pose.preArm) pose.preArm(g); drawArm(g, q); if (pose.postArm) pose.postArm(g); g.restore(); return true; }
  function hand(pose = {}, side = 1) { const q = Object.assign({}, D, pose), P = armPts(q, side), a = P[P.length - 3], b = P[P.length - 1]; return { x: a[0], y: a[1], a: Math.atan2(b[1] - a[1], b[0] - a[0]), tip: b }; }
  return { ready, draw, point, headAngle, hand, IW, IH, _back: (pose, side) => backPoly(Object.assign({}, D, pose), side), _in: (pose, side, pts) => { const q = Object.assign({}, D, pose), De = flank(q, side > 0 ? 'R' : 'L'); return pts.map(p => { const e = edgeAt(De, p[1]); return !!e && (side < 0 ? p[0] > e[0] + 0.5 : p[0] < e[0] - 0.5); }); }, _joins: (pose, side) => { const q = Object.assign({}, D, pose), key = side > 0 ? 'R' : 'L', S = shapeOf(q, side), De = flank(q, key); return [joinOf(S.Lf, S.NL, De, side), joinOf(S.Rt, S.NL.map(v => [-v[0], -v[1]]), De, side)]; }, _root: (pose, side) => deform(...(side > 0 ? ARM0 : ARM0L), Object.assign({}, D, pose)) };
})();
