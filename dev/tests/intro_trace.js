/* The intro's motion followed 240 times a second, in node (no browser): node tests/intro_trace.js [src/intro_scenes.js]
   Every moving value of where he is, the camera and his face is checked for a jump: a step far bigger than the steps
   either side of it. Also complains about key lists whose times run backwards. The hits he takes (boot, road, flop,
   water, the spew letting go) are meant to be sudden and are listed apart. */
const fs = require('fs'), path = require('path'); let src = fs.readFileSync(process.argv[2] || path.join(__dirname, '../src/intro_scenes.js'), 'utf8');
src = src.replace('const key = (t, K, e) => { const n = K.length;', 'const key = (t, K, e) => { const n = K.length; for (let q = 1; q < n; q++) if (!(K[q][0] > K[q - 1][0])) globalThis.__bad.add(JSON.stringify(K.map(k => +k[0].toFixed(3))));');
src = src.replace('const key = (t, K, e = ease) => {', 'const key = (t, K, e = ease) => { for (let q = 1; q < K.length; q++) if (!(K[q][0] > K[q - 1][0])) globalThis.__bad.add(JSON.stringify(K.map(k => +k[0].toFixed(3))));').replace('return { ready, swally, B, PW, PH, TITLE, useLabel };', 'return { ready, swally, B, PW, PH, TITLE, useLabel, _where: where, _pose: pose };');   // the published build: hooks put in here
globalThis.__bad = new Set(); globalThis.Squid = { hand: () => ({ x: 0, y: 0, tip: [0, 0] }), point: () => [0, 0], headAngle: () => 0 };
const S = new Function(src + '; return IntroScenes;')(), B = S.B, HZ = 240, N = Math.ceil((B.end + 1) * HZ);
if (!S._where) { console.log('this build has no test hooks'); process.exit(0); }
const ch = {}, put = (k, i, v) => { (ch[k] || (ch[k] = new Float64Array(N)))[i] = v; };
for (let i = 0; i < N; i++) { const t = i / HZ, W = S._where(t), P = S._pose(t);
  put('x', i, W.cx); put('y', i, W.cy); put('turn', i, W.rot * 150); put('height', i, W.h); put('stretch', i, (W.ss ? W.ss.s : 1) * 150); put('camera x', i, W.cam.x); put('camera y', i, W.cam.y); put('camera zoom', i, W.cam.z * 400);
  for (const k of ['eye', 'lidL', 'lidR', 'lidTilt', 'splay', 'wave', 'lean', 'armA', 'armCurl', 'armLA', 'armLCurl', 'sq']) put(k, i, (P[k] == null ? 0 : P[k]) * 100);
  put('armLen', i, P.armLen || 112); put('wet', i, (P.wet || 0) * 100); put('droop', i, (P.droop || 0) * 100); put('finger', i, (P.finger || 0) * 100); put('tint', i, P.amb[0] * 100 + P.amb[1] * 50); }
const HITS = [['boot', B.kick], ['off the boot', B.fly], ['road', B.land], ['stops', B.stop], ['flop', B.flop + 0.14], ['water', B.splash], ['spew', B.spew]], near = t => HITS.find(h => Math.abs(t - h[1]) < 0.05);
const jumps = [], meant = [];
for (const k in ch) { const v = ch[k]; for (let i = 3; i < N - 3; i++) { const d = Math.abs(v[i] - v[i - 1]), a = Math.max(Math.abs(v[i - 2] - v[i - 3]), Math.abs(v[i + 2] - v[i + 1])); if (d > 1.2 && d > 5 * a + 0.6) { const t = i / HZ, h = near(t); (h ? meant : jumps).push([k, +t.toFixed(3), +d.toFixed(1), h ? h[0] : '']); } } }
console.log('length', B.end.toFixed(3), '| key lists out of order:', globalThis.__bad.size ? [...globalThis.__bad] : 'none');
console.log('jumps:', jumps.length ? jumps.map(j => `${j[0]} at ${j[1]} (${j[2]})`).join('; ') : 'none');
console.log('sudden on purpose:', meant.map(j => `${j[0]} at ${j[3]} ${j[1]}`).join('; ') || 'none');
