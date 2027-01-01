/* Studio: your room picture brought to life for the bits where you talk to camera. Rain runs down the window, the lamps
   glow and flicker, lights come and go in the flats outside, cars pass, plants sway and a storm can light the room up.
   Your avatar (a video from Character Animator or anything else) sits in the room, lit to match it. Picture frames on the
   wall can show photos, headlines or clips from the other tabs. Everything is a pure function of time and repeats exactly
   every loop, so a clip of any length loops seamlessly. */
const Studio = (() => {
  const { cl, lerp, rng } = E;
  const TAU = Math.PI * 2;
  const inWorker = typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope;
  const keyOpts = { key: 'auto', tol: 0.5, fps: 30 };
  const mk = (w, h) => { w = Math.min(8192, Math.max(1, Math.ceil(w) || 1)); h = Math.min(8192, Math.max(1, Math.ceil(h) || 1)); if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const hash = s => { let h = 2166136261; s = String(s || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const sm = x => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); };
  const fract = x => x - Math.floor(x);
  const r2 = v => Math.round(v * 100) / 100, r4 = v => Math.round(v * 10000) / 10000;
  const nid = p => p + Math.random().toString(36).slice(2, 8);
  // Smooth wobble that repeats exactly every loop: only whole numbers of cycles per loop
  const wob = (t, L, seed, ks) => { const r = rng(seed); let s = 0, n = 0; for (const k of ks) { const w = 1 / Math.sqrt(k); s += Math.sin(TAU * k * t / L + r() * TAU) * w; n += w; } return s / n; };
  const pmod = (x, m) => ((x % m) + m) % m;

  /* ---------- Settings ---------- */
  const WEATHER = [['dry', 'Dry night'], ['drizzle', 'Drizzle'], ['rain', 'Rain'], ['downpour', 'Downpour'], ['storm', 'Thunderstorm'], ['snow', 'Snow']];
  const WX = {
    dry: { distant: 0, beads: 0, runners: 0, light: 0, snow: 0, fog: 0 },
    drizzle: { distant: 0.35, beads: 0.55, runners: 0.25, light: 0, snow: 0, fog: 0.4 },
    rain: { distant: 0.75, beads: 1, runners: 0.7, light: 0, snow: 0, fog: 0.6 },
    downpour: { distant: 1.25, beads: 1.3, runners: 1.4, light: 0, snow: 0, fog: 0.85 },
    storm: { distant: 1.35, beads: 1.3, runners: 1.4, light: 1, snow: 0, fog: 0.85 },
    snow: { distant: 0, beads: 0.08, runners: 0, light: 0, snow: 1, fog: 0.5 },
  };
  const STINGS = [['thunder', 'Thunder and lightning'], ['lightning', 'Lightning flash'], ['flicker', 'Lights flicker'], ['lightsoff', 'Lights off'], ['blackout', 'Blackout']];
  /* His studio is built in: the picture and everything marked in it come with the app, so the tab opens already animated */
  const BUILTIN = 'studio-builtin', hasBuiltin = typeof STUDIO_ROOM !== 'undefined';
  const builtinMarks = () => JSON.parse(JSON.stringify(hasBuiltin ? STUDIO_MARKS : { glass: null, front: [], lamps: [], frames: [], plants: [], street: [], lit: [], road: [] }));
  let readyP = null;
  const LOGO = 'pattersquid-logo', PLATE = 'studio-plate';
  const ready = () => readyP || (readyP = hasBuiltin && typeof Layers !== 'undefined' ? Promise.all([Layers.setAsset(BUILTIN, STUDIO_ROOM), typeof STUDIO_LOGO !== 'undefined' ? Layers.setAsset(LOGO, STUDIO_LOGO) : null, typeof STUDIO_PLATE !== 'undefined' ? Layers.setAsset(PLATE, STUDIO_PLATE) : null, typeof STUDIO_SQUID !== 'undefined' ? Layers.setAsset('studio-squid', STUDIO_SQUID) : null]).catch(() => null) : Promise.resolve());
  /* Where a frame's time goes (tests/studio_parts.py): with DBG.on each part is timed, the canvas made to finish its
     painting at the part's end (a canvas only paints when it is read). Off, a mark is one test. */
  const DBG = {}; const mark = (name, ctx) => { if (!DBG.on) return; if (ctx) try { ctx.getImageData(0, 0, 1, 1); } catch (e) { } const n = performance.now(); if (name) DBG.acc[name] = (DBG.acc[name] || 0) + n - DBG.last; DBG.last = n; };
  const Ev = typeof StudioEvents !== 'undefined' ? StudioEvents : null;
  const Dc = typeof StudioDecor !== 'undefined' ? StudioDecor : null;
  // Older settings with no room picture use the built-in studio
  // and his own studio always uses the marks that come with the app (so fixes to them reach him), unless he has marked it himself
  const eff = cfg => { if (!cfg || !hasBuiltin) return cfg; if (!cfg.room) return Object.assign({}, cfg, { room: { asset: BUILTIN, name: 'Your studio' }, marks: cfg.marksOwn && cfg.marks && cfg.marks.glass ? cfg.marks : STUDIO_MARKS });
    return cfg.room.asset === BUILTIN && !cfg.marksOwn ? Object.assign({}, cfg, { marks: STUDIO_MARKS }) : cfg; };
  function defaults() {
    return { room: hasBuiltin ? { asset: BUILTIN, name: 'Your studio' } : null, marks: builtinMarks(), weather: 'rain', rain: 0.9, lightning: 1, lamps: 1, flicker: 0.5, outside: true, sway: true, clouds: true, drift: 'gentle', loop: 30, len: 0,
      neon: { on: true, x: 0.70, y: 0.651, s: 1, text: false, style: 'logo', q: SIGN_Q.map(p => p.slice()) }, avatar: null, stings: [], shows: [], events: [], tower: 'standing', sound: { on: true, vol: 0.8, thunder: true, cars: true }, mark: false, pics: [] };
  }
  const loopOf = cfg => cl(+cfg.loop || 20, 4, 120);
  // The avatar is a video (Media) or his character (kind 'char': the Character tab's puppet, voice and script)
  const charCfg = () => (hooks.char && hooks.char()) || null;
  function avInfo(A) {
    if (!A) return null;
    if (A.kind === 'char') { if (typeof Character === 'undefined' || typeof Puppet === 'undefined') return null; const cc = charCfg(), rig = cc && cc.puppet ? Puppet.get(cc.puppet) : null; if (!rig) return null; return { dur: Character.duration(cc), w: rig.W, h: rig.H, fw: rig.W, fh: rig.H, box: rig.bounds.map(Math.round), char: cc }; }
    return typeof Media !== 'undefined' ? Media.info(A.id) : null;
  }
  function duration(cfg) {
    const L = loopOf(cfg); if (+cfg.len > 0) return cl(+cfg.len, 1, 1800);
    const A = cfg.avatar, inf = avInfo(A);
    // with you (or your character) in it, it runs to the end of your take or of the last bar on the timeline, whichever is later
    const bars = ['events', 'stings', 'shows'].flatMap(k => Array.isArray(cfg[k]) ? cfg[k] : []).reduce((m, b) => { const e = (+(b && b.start) || 0) + (+(b && b.dur) || 0); return isFinite(e) ? Math.max(m, e) : m; }, 0);
    if (inf) return Math.max(1, inf.dur - (+A.inPt || 0), Math.min(1800, bars));
    return L;
  }

  /* ---------- Where the room sits on screen. The picture always fills the frame; a vertical frame follows you (or the
     middle of the room), and an optional slow drift keeps the shot breathing. ---------- */
  const roomBmp = cfg => { cfg = eff(cfg); if (!cfg.room || typeof Layers === 'undefined') return null; const a = Layers.assets[cfg.room.asset]; if (!a && cfg.room.asset === BUILTIN) ready(); return a && a.bmp ? a.bmp : null; };
  function view(cfg, W, H, t) {
    const bmp = roomBmp(cfg), iw = bmp ? bmp.width : 1920, ih = bmp ? bmp.height : 1080, L = loopOf(cfg);
    const dr = cfg.mark ? 0 : cfg.drift === 'more' ? 1 : cfg.drift === 'off' ? 0 : 0.5;
    let s = Math.max(W / iw, H / ih) * (1 + 0.035 * dr);
    const s0 = s * (1 + 0.012 * dr), z = dr ? 1 + 0.012 * dr * (0.5 - 0.5 * Math.cos(TAU * t / L)) : 1; s *= z;
    const A = cfg.avatar, fx = H > W ? vFocus(cfg, A) : 0.5, fy = 0.5;
    let ox = W / 2 - fx * iw * s, oy = H / 2 - fy * ih * s;
    if (dr) { ox += wob(t, L, 11, [1, 2]) * 9 * dr * s; oy += wob(t, L, 12, [1, 3]) * 5 * dr * s; }
    ox = cl(ox, W - iw * s, 0); oy = cl(oy, H - ih * s, 0);
    return { s, s0, ox, oy, iw, ih };
  }
  const P = (m, v) => [m[0] * v.iw, m[1] * v.ih];
  // Where a vertical (9:16) frame looks: at you, at the window (so whatever happens outside is in shot), or the middle.
  // Automatic follows you when the avatar is in, the window when something is happening outside, otherwise the middle.
  function vFocus(cfg, A) { const G = eff(cfg).marks && eff(cfg).marks.glass, gx = G ? G.reduce((s2, p) => s2 + p[0], 0) / G.length : 0.5, f = cfg.vfocus || 'auto';
    if (f === 'you' && A) return cl(+A.x, 0, 1); if (f === 'window') return cl(gx, 0, 1); if (f === 'middle') return cl(+cfg.focus || 0.5, 0, 1);
    return A ? cl(+A.x, 0, 1) : (cfg.events || []).length ? cl(gx, 0, 1) : cl(+cfg.focus || 0.5, 0, 1); }
  // The room picture resized once to the size it is shown at, so each frame only nudges it a little (big resizes are slow)
  const bigCache = new Map(), bmpIds = new WeakMap(); let bmpN = 0;
  function bigRoom(bmp, s) { const k = Math.min(1.6, Math.ceil(s * 20) / 20); if (!bmpIds.has(bmp)) bmpIds.set(bmp, ++bmpN); const key = bmpIds.get(bmp) + ':' + k; let B = bigCache.get(key); if (B) return B;
    const c = mk(bmp.width * k, bmp.height * k), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); B = { c, k: c.width / bmp.width }; if (bigCache.size > 6) bigCache.delete(bigCache.keys().next().value); bigCache.set(key, B); return B; }
  // Draw part of the room (in picture pixels) from the resized copy
  const roomPart = (ctx, B, sx, sy, sw, sh, dx, dy, dw, dh) => ctx.drawImage(B.c, sx * B.k, sy * B.k, sw * B.k, sh * B.k, dx, dy, dw, dh);

  /* ---------- Little pictures drawn once: glows and water drops ---------- */
  const SPR = {};
  function glowSprite(col) { const k = 'g' + col; if (SPR[k]) return SPR[k]; const c = mk(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, col); gr.addColorStop(0.18, col.replace(/[\d.]+\)$/, m => String(+m.slice(0, -1) * 0.55) + ')')); gr.addColorStop(0.5, col.replace(/[\d.]+\)$/, m => String(+m.slice(0, -1) * 0.14) + ')')); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return (SPR[k] = c); }
  // A bead of water: mostly see-through, a dark rim underneath, a bright catch light on top and a soft caustic below
  function beadSprite() { if (SPR.bead) return SPR.bead; const c = mk(64, 64), g = c.getContext('2d');
    // Lit from the window below and behind: a faint dark edge along the top, a bright soft crescent at the bottom
    let gr = g.createRadialGradient(32, 36, 6, 32, 32, 30); gr.addColorStop(0, 'rgba(200,215,250,0.07)'); gr.addColorStop(0.8, 'rgba(150,170,215,0.05)'); gr.addColorStop(0.95, 'rgba(12,16,30,0.22)'); gr.addColorStop(1, 'rgba(12,16,30,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(32, 32, 30, 0, TAU); g.fill();
    gr = g.createRadialGradient(32, 44, 2, 32, 44, 16); gr.addColorStop(0, 'rgba(215,228,255,0.32)'); gr.addColorStop(1, 'rgba(215,228,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(32, 44, 16, 0, TAU); g.fill();
    gr = g.createRadialGradient(25, 22, 0, 25, 22, 5); gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(25, 22, 5, 0, TAU); g.fill();
    return (SPR.bead = c); }

  /* ---------- Per room: a soft copy of the view out of the window (what a drop of water bends) ---------- */
  const roomCache = new Map();
  function roomBits(cfg, v, bmp) {
    bmp = bmp || roomBmp(cfg); const G = cfg.marks && cfg.marks.glass; if (!bmp || !G) return null;
    if (!bmpIds.has(bmp)) bmpIds.set(bmp, ++bmpN); const key = cfg.room.asset + ':' + bmpIds.get(bmp) + JSON.stringify(G); let R = roomCache.get(key); if (R) return R;
    const pts = G.map(m => P(m, v)), x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), y0 = Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]));
    const w = Math.max(8, x1 - x0), h = Math.max(8, y1 - y0), half = mk(w / 2, h / 2), hg = half.getContext('2d'); hg.imageSmoothingQuality = 'high'; hg.drawImage(bmp, x0, y0, w, h, 0, 0, half.width, half.height);
    // Misted: a blurred copy laid lightly over the view makes wet glass, and makes the drops (which stay sharp) stand out
    const tiny = mk(w * 0.09, h * 0.09); tiny.getContext('2d').drawImage(half, 0, 0, tiny.width, tiny.height); const mist = mk(w / 2, h / 2), mg = mist.getContext('2d'); mg.imageSmoothingQuality = 'high'; mg.drawImage(tiny, 0, 0, mist.width, mist.height);
    R = { x0, y0, w, h, soft: half, mist, k: half.width / w, sky: skyMask(bmp, x0, y0, w, h, pts) }; if (roomCache.size > 6) roomCache.clear(); roomCache.set(key, R); return R;
  }
  /* The open sky out of the window: for each column, from the top down until the buildings start. Clouds only drift there */
  function skyMask(bmp, x0, y0, w, h, G) {
    const W = Math.round(w), Hh = Math.round(h), c = mk(W, Hh), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, x0, y0, w, h, 0, 0, W, Hh); const d = g.getImageData(0, 0, W, Hh).data;
    const skyish = (x, y) => { const k = (y * W + x) * 4, r = d[k], gg = d[k + 1], b = d[k + 2], lum = r * 0.3 + gg * 0.59 + b * 0.11; return b >= r + 6 && lum > 40 && lum < 235; };
    const line = new Float32Array(W);
    // Start under the top edge of the glass (the blind hangs above it)
    const topAt = x => { const f = (x + x0 - G[0][0]) / Math.max(1, G[1][0] - G[0][0]); return Math.max(0, Math.round(lerp(G[0][1], G[1][1], cl(f, 0, 1)) - y0 + 6)); };
    for (let x = 0; x < W; x++) { let y = topAt(x); while (y < Hh && !skyish(x, y)) y++; let miss = 0, last = y; for (; y < Hh; y++) { if (skyish(x, y)) { miss = 0; last = y; } else if (++miss > 8) break; } line[x] = last; }
    // Smooth the skyline a little and keep it off the rooftops
    const sm2 = new Float32Array(W); for (let x = 0; x < W; x++) { let m = 1e9; for (let k = -3; k <= 3; k++) { const v = line[Math.min(W - 1, Math.max(0, x + k))]; if (v < m) m = v; } sm2[x] = m - 4; }
    const out = mk(W / 2, Hh / 2), og = out.getContext('2d'), id = og.createImageData(out.width, out.height), o = id.data, f = 14;
    for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) { const sy = y * 2, edge = sm2[Math.min(W - 1, x * 2)], a = cl((edge - sy) / f, 0, 1); o[(y * out.width + x) * 4 + 3] = Math.round(255 * a * a * (3 - 2 * a)); }
    og.putImageData(id, 0, 0); out.line = sm2; return out;
  }
  /* Snow lying outside: caps along every rooftop on the skyline, a dusting on ledges (where it is lighter just above a dark
     line), and the ground and low roofs marked in the room covered over, thinner on paths and roads. Worked out once. */
  function snowCover(bmp, R, G, ground) {
    if (R.snowCv) return R.snowCv; const W = Math.round(R.w), Hh = Math.round(R.h), c = mk(W, Hh), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, R.x0, R.y0, R.w, R.h, 0, 0, W, Hh);
    const d = g.getImageData(0, 0, W, Hh).data, lum = new Float32Array(W * Hh), warm = new Uint8Array(W * Hh);
    for (let i = 0; i < W * Hh; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; lum[i] = r * 0.3 + gg * 0.59 + b * 0.11; warm[i] = r > 130 && r > b + 25 ? 1 : 0; }
    const line = R.sky && R.sky.line, sn = new Float32Array(W * Hh), rr = rng(4242);
    if (line) for (let x = 0; x < W; x++) { const t = Math.round(line[x] + 5); for (let k = 0; k < 4; k++) { const y = t + k; if (y >= 0 && y < Hh) sn[y * W + x] = Math.max(sn[y * W + x], 1 - k * 0.17); } }
    for (let y = 2; y < Hh - 2; y++) { const skyY = y; for (let x = 1; x < W - 1; x++) { if (line && skyY <= line[x] + 8) continue; const i = y * W + x, gy = lum[i + W] - lum[i - W], gx = lum[i + 1] - lum[i - 1]; if (gy < -14 && Math.abs(gx) < 10) sn[i] = Math.max(sn[i], 0.55); } }
    // The marked ground
    // The marked ground, with soft edges: grass takes the most, dark things (trees, posts, fences) poke through, paths and the
    // road stay slushy
    if (ground && ground.length) { const gc = mk(W, Hh), gg2 = gc.getContext('2d', { willReadFrequently: true }); gg2.filter = 'blur(12px)'; gg2.fillStyle = '#fff'; ground.forEach(poly => { pathOf(gg2, poly.map(p => [p[0] - R.x0, p[1] - R.y0])); gg2.fill(); }); const gd = gg2.getImageData(0, 0, W, Hh).data;
      for (let i = 0; i < W * Hh; i++) { const m = gd[i * 4 + 3] / 255; if (m <= 0.01) continue; const L0 = lum[i], k = L0 < 16 ? 0.25 : L0 < 24 ? lerp(0.25, 0.8, (L0 - 16) / 8) : L0 < 42 ? 0.8 : L0 < 60 ? lerp(0.8, 0.4, (L0 - 42) / 18) : 0.35; const x = i % W, y = (i - x) / W, nz = 0.82 + 0.18 * Math.sin(x * 0.09 + Math.sin(y * 0.13) * 2) * Math.sin(y * 0.11 + x * 0.02); sn[i] = Math.max(sn[i], k * nz * m * 0.85); } }
    const out = c.getContext('2d').createImageData(W, Hh), o = out.data;
    // The snow keeps a little of the light and shade of what it lies on
    for (let i = 0; i < W * Hh; i++) { if (warm[i]) continue; const a = sn[i]; if (a <= 0) continue; const sh = cl(0.62 + lum[i] / 180, 0.62, 0.95); o[i * 4] = 205 * sh; o[i * 4 + 1] = 214 * sh; o[i * 4 + 2] = 236 * sh; o[i * 4 + 3] = Math.round(255 * Math.min(1, a)); }
    g.putImageData(out, 0, 0); const soft = mk(W, Hh), sg = soft.getContext('2d'); sg.filter = 'blur(0.8px)'; sg.drawImage(c, 0, 0); return (R.snowCv = soft);
  }
  // Soft cloud shapes that tile side to side, made once
  function cloudTex(seed, dark) { const k = 'cl' + seed + dark; if (SPR[k]) return SPR[k]; const W = 512, Hh = 192, c = mk(W, Hh), g = c.getContext('2d'), id = g.createImageData(W, Hh), d = id.data, r = rng(seed);
    const lat = []; for (let o = 0; o < 5; o++) { const nx = 4 << o, ny = Math.max(2, Math.round((4 << o) * Hh / W * 1.6)), L2 = []; for (let i = 0; i < nx * ny; i++) L2.push(r()); lat.push({ nx, ny, L2 }); }
    // the five layers of smooth noise are summed a row at a time (the same sums as before, without half a million small function calls: it was 70 ms the first time his studio was drawn)
    const acc = new Float64Array(W * Hh), IX = new Int32Array(W), IX1 = new Int32Array(W), SX = new Float64Array(W); let a = 0.55, tot = 0;
    for (let o = 0; o < 5; o++) { const { nx, ny, L2 } = lat[o];
      for (let x = 0; x < W; x++) { const fx = x / W * nx, ix = Math.floor(fx), tx = fx - ix; IX[x] = (ix % nx + nx) % nx; IX1[x] = ((ix + 1) % nx + nx) % nx; SX[x] = tx * tx * (3 - 2 * tx); }
      for (let y = 0; y < Hh; y++) { const fy = y / Hh * ny, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty), r0 = ((iy % ny + ny) % ny) * nx, r1 = (((iy + 1) % ny + ny) % ny) * nx, row = y * W;
        for (let x = 0; x < W; x++) { const sx = SX[x]; acc[row + x] += lerp(lerp(L2[r0 + IX[x]], L2[r0 + IX1[x]], sx), lerp(L2[r1 + IX[x]], L2[r1 + IX1[x]], sx), sy) * a; } }
      tot += a; a *= 0.5; }
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const n = acc[y * W + x] / tot;
      const m = sm((n - (dark ? 0.5 : 0.56)) / 0.22), q = (y * W + x) * 4; if (dark) { d[q] = 34; d[q + 1] = 40; d[q + 2] = 62; } else { d[q] = 176; d[q + 1] = 186; d[q + 2] = 212; } d[q + 3] = Math.round(255 * m * (dark ? 0.9 : 0.75)); }
    g.putImageData(id, 0, 0); return (SPR[k] = c); }
  // Clouds drifting slowly across the sky; each layer moves a whole tile per loop so the loop is seamless
  const cloudBuf = {};
  function clouds(ctx, R, tl, L, fl, v) {
    // at the size the window shows on screen (soft clouds need no more), never above half the picture's own size
    const k = Math.min(0.5, Math.max(0.1, ((v && (v.px || v.s)) || 0.5) * (v && v.moving ? 0.5 : 0.75)));   // (playing: two thirds of that; they are soft shapes, and they are painted every frame)
    if (!R.sky) return; const w = Math.max(2, Math.round(R.w * k)), h = Math.max(2, Math.round(R.h * k));
    // only as far down as there is any sky (below the lowest point of the skyline the clouds are cut away anyway)
    if (R.skyH == null) { let m = 0; const ln = R.sky.line; if (ln) for (let i = 0; i < ln.length; i++) if (ln[i] > m) m = ln[i]; R.skyH = ln ? cl((m + 12) / Math.max(1, Math.round(R.h)), 0.05, 1) : 1; }
    const hc = v && v.moving ? Math.max(2, Math.min(h, Math.ceil(h * R.skyH))) : h; let c = cloudBuf.c;   /* (playing only: cut short, the resize's arithmetic lands a hair differently on a row now and then, one level in a few pixels, and an export should be to the pixel what it was) */ if (!c || c.width !== w || c.height !== hc) c = cloudBuf.c = mk(w, hc); const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, hc);
    const layer = (tex, tw, th, y, tiles, a) => { const off = (tl / L) * tw * tiles; g.globalAlpha = a; for (let x = -tw + (off % tw); x < w; x += tw) g.drawImage(tex, x, y, tw, th); };
    layer(cloudTex(7, true), w * 1.4, h * 0.75, h * 0.02, 1, 0.42);
    layer(cloudTex(19, false), w * 1.1, h * 0.6, h * 0.08, 2, 0.16 + 0.5 * cl(fl.e, 0, 1));
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(R.sky, 0, 0, w, h);
    g.globalCompositeOperation = 'source-over'; ctx.drawImage(c, 0, 0, w, hc, R.x0, R.y0, R.w, R.h * hc / h);
  }
  // A point on the glass from (0..1, 0..1) across and down it; the glass may be a slanted four sided shape
  const onGlass = (Q, a, b) => { const top = [lerp(Q[0][0], Q[1][0], a), lerp(Q[0][1], Q[1][1], a)], bot = [lerp(Q[3][0], Q[2][0], a), lerp(Q[3][1], Q[2][1], a)]; return [lerp(top[0], bot[0], b), lerp(top[1], bot[1], b)]; };
  const pathOf = (ctx, pts) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); };

  /* ---------- The flats across the road, for the things that happen to them (studio_events.js). His studio comes with the
     big block marked, a picture of the view without it (so it can come down), and the block next to it. ---------- */
  const towerMarks = cfg => { const M = cfg.marks || {}, b = hasBuiltin && cfg.room && cfg.room.asset === BUILTIN; return { t1: M.tower || (b ? STUDIO_MARKS.tower : null), t2: M.tower2 || (b ? STUDIO_MARKS.tower2 : null), spots: M.spots || (b ? STUDIO_MARKS.spots : null) }; };
  function towerGeo(m, v) { if (!m || !m.p) return null; const p = m.p.map(q => P(q, v)), xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    return { p, x0: Math.min(...xs), x1: Math.max(...xs), top: (m.top || Math.min(...ys) / v.ih) * v.ih, base: (m.base || Math.max(...ys) / v.ih) * v.ih, roof: m.roof ? P(m.roof, v) : null, grid: m.grid ? { x0: m.grid.x0 * v.iw, x1: m.grid.x1 * v.iw, y0: m.grid.y0 * v.ih, y1: m.grid.y1 * v.ih, cols: m.grid.cols, rows: m.grid.rows } : null }; }
  // In a room of his own with nothing marked, a block in the middle of the window stands in
  function guessTower(Q) { const x0 = lerp(Q[3][0], Q[2][0], 0.55), x1 = lerp(Q[3][0], Q[2][0], 0.72), top = lerp(Q[0][1], Q[3][1], 0.3), base = lerp(Q[0][1], Q[3][1], 0.92); return { p: [[x0, top], [x1, top], [x1, base], [x0, base]], x0, x1, top, base, roof: [(x0 + x1) / 2, top], grid: { x0: x0 + 6, x1: x1 - 6, y0: top + 8, y1: base - 12, cols: 9, rows: 12 } }; }
  // The block cut out of the room, and the room with it taken away, made once
  const kitCache = new Map();
  function towerKit(cfg, bmp) {
    const tm = towerMarks(cfg).t1, pa = typeof Layers !== 'undefined' && Layers.assets[PLATE]; if (!tm || !tm.plate || !pa || !pa.bmp || !bmp || cfg.room.asset !== BUILTIN) return null;
    if (!bmpIds.has(bmp)) bmpIds.set(bmp, ++bmpN); const key = bmpIds.get(bmp) + JSON.stringify(tm.p); let K = kitCache.get(key); if (K) return K;
    const W = bmp.width, Hh = bmp.height, pts = tm.p.map(q => [q[0] * W, q[1] * Hh]), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), k = Hh / 1080;
    const bx0 = Math.floor(Math.min(...xs) - 10 * k), by0 = Math.floor(Math.min(...ys) - 22 * k), bx1 = Math.ceil(Math.max(...xs) + 10 * k), by1 = Math.ceil(Math.max(...ys) + 4 * k), bw = bx1 - bx0, bh = by1 - by0, roofY = (tm.top || 0) * Hh + 4 * k;
    const plate = mk(bw, bh), pg = plate.getContext('2d', { willReadFrequently: true }); pg.drawImage(pa.bmp, tm.plate.x * W - bx0, tm.plate.y * Hh - by0, tm.plate.w * W, tm.plate.h * Hh);
    const room = mk(bw, bh), rg = room.getContext('2d', { willReadFrequently: true }); rg.drawImage(bmp, bx0, by0, bw, bh, 0, 0, bw, bh);
    // Where the block is: its outline, plus anything sticking up off the roof (aerials, rails) found where the room differs from the view behind
    const m = mk(bw, bh), mg = m.getContext('2d', { willReadFrequently: true }); mg.fillStyle = '#fff'; pathOf(mg, pts.map(q => [q[0] - bx0, q[1] - by0])); mg.fill();
    const md = mg.getImageData(0, 0, bw, bh), rd = rg.getImageData(0, 0, bw, bh).data, pd = pg.getImageData(0, 0, bw, bh).data;
    for (let y = 0; y < bh; y++) { if (y + by0 > roofY) break; for (let x = 0; x < bw; x++) { const i = (y * bw + x) * 4, d = Math.abs(rd[i] - pd[i]) + Math.abs(rd[i + 1] - pd[i + 1]) + Math.abs(rd[i + 2] - pd[i + 2]); if (d > 30) md.data[i + 3] = 255; } }
    mg.putImageData(md, 0, 0);
    const c = mk(bw, bh), cg = c.getContext('2d'); cg.drawImage(room, 0, 0); cg.globalCompositeOperation = 'destination-in'; cg.drawImage(m, 0, 0);
    // The room without it: the view behind laid in over the block and a little round it
    const soft = mk(bw, bh), sg = soft.getContext('2d'); sg.filter = 'blur(' + (2.5 * k).toFixed(1) + 'px)'; for (let i = 0; i < 4; i++) sg.drawImage(m, 0, 0);
    plate.getContext('2d').globalCompositeOperation = 'destination-in'; plate.getContext('2d').drawImage(soft, 0, 0);
    const gone = mk(W, Hh), gg = gone.getContext('2d'); gg.drawImage(bmp, 0, 0); gg.drawImage(plate, bx0, by0);
    K = { gone, c, x: bx0, y: by0, w: bw, h: bh }; if (kitCache.size > 2) kitCache.clear(); kitCache.set(key, K); return K;
  }
  // The view with every light out there switched off (a power cut), made once from whatever the room picture is
  function lightsOut(bmp, R) {
    if (R.outCv) return R.outCv; const W = Math.round(R.w), Hh = Math.round(R.h), c = mk(W, Hh), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, R.x0, R.y0, R.w, R.h, 0, 0, W, Hh);
    const id = g.getImageData(0, 0, W, Hh), d = id.data, lit = new Uint8Array(W * Hh);
    for (let i = 0; i < W * Hh; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], l = r * 0.3 + gg * 0.59 + b * 0.11; if ((r > b + 10 && l > 44) || l > 120) lit[i] = 1; }
    // Grow each light a little so its halo goes too
    const big = new Uint8Array(W * Hh); for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (lit[i] || lit[i - 1] || lit[i + 1] || lit[i - W] || lit[i + W]) big[i] = 1; }
    const holes = mk(W, Hh), hg = holes.getContext('2d', { willReadFrequently: true }), hd = hg.createImageData(W, Hh); for (let i = 0; i < W * Hh; i++) { if (big[i]) continue; hd.data[i * 4] = d[i * 4]; hd.data[i * 4 + 1] = d[i * 4 + 1]; hd.data[i * 4 + 2] = d[i * 4 + 2]; hd.data[i * 4 + 3] = 255; } hg.putImageData(hd, 0, 0);
    const fill = mk(W, Hh), fg = fill.getContext('2d', { willReadFrequently: true }); fg.filter = 'blur(5px)'; fg.drawImage(holes, 0, 0); const fd = fg.getImageData(0, 0, W, Hh).data;
    const out = g.createImageData(W, Hh); for (let i = 0; i < W * Hh; i++) { if (!big[i]) continue; const a = fd[i * 4 + 3] / 255 || 1; out.data[i * 4] = Math.min(255, fd[i * 4] / a * 0.85); out.data[i * 4 + 1] = Math.min(255, fd[i * 4 + 1] / a * 0.85); out.data[i * 4 + 2] = Math.min(255, fd[i * 4 + 2] / a * 0.9); out.data[i * 4 + 3] = 255; }
    g.clearRect(0, 0, W, Hh); g.putImageData(out, 0, 0); const gpu = mk(W, Hh); gpu.getContext('2d').drawImage(c, 0, 0); return (R.outCv = gpu);   // drawn every frame: a copy that lives on the graphics chip, not the one made for reading pixels
  }
  // Light from outside thrown into the room through the window, in a colour
  /* Light from outside thrown into the room through the window: a wide soft glow from the window (one gradient), and the
     window's shape across the floor (only the strip of floor it falls on is painted). Lightning keeps its own blue colours;
     everything else going on outside is mixed into one colour and laid on in one go. */
  /* While the preview plays a light is kept as a picture (the speed programme): the glow and the window's shape on the
     floor, in its colour, at the frame's own pixels, laid on with one copy at the strength wanted (0.7 ms; painting the
     glow afresh was 2.9 ms a light a frame, the plane's fire and a lightning flash together 5.8). The picture is made
     for where the camera stands at the start of the loop; the camera strays a few pixels from there, which a glow half
     the room wide does not show. Up to four colours are kept. */
  const LMAP = new Map(), LM_E = 1.5; let lmN = 0;
  function lightMap(v, Q, cols, a, tint) {
    const I = v.maps, key = cols.join(';') + '|' + a.join(',') + '|' + (tint ? tint.join(',') : '') + '|' + I.dev; let E = LMAP.get(key); if (E) { E.used = ++lmN; return E.c; }
    if (LMAP.size >= 4) { let old = null; LMAP.forEach((x, k) => { if (!old || x.used < LMAP.get(old).used) old = k; }); E = LMAP.get(old); LMAP.delete(old); }
    const c = E && E.c.width === I.cw && E.c.height === I.ch ? E.c : mk(I.cw, I.ch), g = c.getContext('2d'), v0 = I.v0(), T = I.T0; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height);
    g.setTransform(T.a * v0.s, 0, 0, T.d * v0.s, T.a * v0.ox + T.e, T.d * v0.oy + T.f); roomLight(g, Q, { iw: v.iw, ih: v.ih }, cols, a, LM_E, 0.5 * LM_E, tint); LMAP.set(key, { c, used: ++lmN }); return c;
  }
  function roomLight(ctx, Q, v, cols, a, e, floorA, tint) {
    if (v.maps && v.maps.ctx === ctx) { const c = lightMap(v, Q, cols, a, tint); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = cl(e / LM_E, 0, 1); ctx.drawImage(c, 0, 0); ctx.restore(); return; }
    const cx = (Q[0][0] + Q[1][0] + Q[2][0] + Q[3][0]) / 4, cy = (Q[0][1] + Q[1][1] + Q[2][1] + Q[3][1]) / 4;
    ctx.save(); ctx.globalCompositeOperation = 'screen'; const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, v.iw * 0.85); [0, 0.4, 1].forEach((o, i) => g.addColorStop(o, `rgba(${cols[i].map(Math.round).join(',')},${cl(a[i] * e, 0, 1)})`)); ctx.fillStyle = g; ctx.fillRect(0, 0, v.iw, v.ih);
    let fl = floorLight(Q, v); const k = fl.width / v.iw, y0 = Math.floor(v.ih * 0.74 * k) / k;
    if (tint) { const tb = buf('tint', fl.width, fl.height), tg = tb.getContext('2d'); tg.globalCompositeOperation = 'copy'; tg.drawImage(fl, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = `rgb(${tint.map(Math.round).join(',')})`; tg.fillRect(0, 0, tb.width, tb.height); fl = tb; }
    ctx.globalAlpha = floorA; ctx.drawImage(fl, 0, y0 * k, fl.width, fl.height - y0 * k, 0, y0, v.iw, v.ih - y0); ctx.restore(); }
  function windowGlow(ctx, Q, v, rgb, e) { if (e <= 0.015) return; roomLight(ctx, Q, v, [rgb, rgb, rgb], [0.32, 0.14, 0.05], e, cl(0.5 * e, 0, 1), rgb); }

  /* ---------- Storms: when the lightning goes, from the weather and from any thunder bars on the timeline ---------- */
  function flashTimes(cfg) {
    const L = loopOf(cfg), w = WX[cfg.weather] || WX.rain, n = Math.round(w.light * cl(+cfg.lightning, 0, 3) * L / 9), r = rng(hash('fl' + L + n)), out = [];
    for (let i = 0; i < n; i++) out.push({ t: (i + 0.15 + r() * 0.6) * L / n, big: r() < 0.45, seed: Math.floor(r() * 1e6) });
    return out;
  }
  // How bright the lightning is right now (0 to about 1.3): a double flash with a quick tail, repeating every loop
  function flashAt(cfg, t) {
    const L = loopOf(cfg); let e = 0, best = null;
    const one = (dt, big, seed) => { if (dt < 0 || dt > 1.2) return 0; const r = rng(seed), a = Math.exp(-dt * 28) + 0.75 * Math.exp(-Math.abs(dt - 0.16 - r() * 0.08) * 34) + (big ? 0.5 * Math.exp(-Math.abs(dt - 0.42) * 22) : 0); return a * (big ? 1.25 : 0.8); };
    flashTimes(cfg).forEach(f => { const dt = pmod(t - f.t, L), v = one(dt, f.big, f.seed); if (v > e) { e = v; best = { f, dt }; } });
    (cfg.stings || []).forEach(s => { if (s.k !== 'thunder' && s.k !== 'lightning') return; const v = one(t - s.start, true, hash(s.id)) * cl(+s.pow || 1, 0.2, 2); if (v > e) { e = v; best = { f: { big: true, seed: hash(s.id) }, dt: t - s.start }; } });
    return { e: cl(e, 0, 1.5), best };
  }
  // How bright the lamps are (1 normal, 0 off) from flicker and the stings
  function lampLevel(cfg, t, i) {
    const L = loopOf(cfg), fl = cl(+cfg.flicker, 0, 1); let f = 1 + fl * (0.035 * wob(t, L, 40 + i, [37, 53, 71, 97]) + 0.02 * wob(t, L, 60 + i, [3, 5]));
    // A bulb now and then catches and dips
    if (fl > 0.2) { const r = rng(900 + i), n = Math.round(fl * L / 12); for (let k = 0; k < n; k++) { const tk = r() * L, dt = pmod(t - tk, L); if (dt < 0.35) f -= (0.25 + r() * 0.25) * fl * Math.abs(Math.sin(dt * 55 + k)) * (1 - dt / 0.35); } }
    let room = 1;
    (cfg.stings || []).forEach(s => { const st = +s.start || 0, d = Math.max(0.2, +s.dur || 1), u = t - st; if (u < 0 || u > d + 0.6) return;
      if (s.k === 'flicker') { if (u < d) f *= 0.45 + 0.55 * (Math.sin(u * 47 + hash(s.id) % 7) > 0.15 ? 1 : 0.15 + 0.3 * Math.abs(Math.sin(u * 13))); }
      if (s.k === 'lightsoff' || s.k === 'blackout') { const off = u < 0.12 ? 1 - u / 0.12 : u < d ? 0 : u < d + 0.6 ? (Math.sin((u - d) * 60) > 0 ? sm((u - d) / 0.6) : 0.1) : 1; f *= lerp(0.08, 1, off); if (s.k === 'blackout') room = Math.min(room, lerp(0.25, 1, off)); }
      if (s.k === 'thunder' && u < 0.9) f *= 1 - 0.35 * Math.max(0, Math.sin(u / 0.9 * Math.PI)) * (Math.sin(u * 40) > 0 ? 1 : 0.5); });
    return { f: Math.max(0, f), room };
  }

  const lampsAt = (cfg, M, t, EL) => { const off = EL ? EL.lampsOff : 0, lamps = (M.lamps || []).map((m, i) => { const x = lampLevel(cfg, t, i); return off ? { f: x.f * lerp(1, 0.05, off), room: x.room } : x; }); return { lamps, room: Math.min(lamps.reduce((a, x) => Math.min(a, x.room), lampLevel(cfg, t, 99).room), EL ? lerp(1, 0.3, EL.roomOff) : 1) }; };

  /* ---------- The still part of the picture, kept while the preview plays (November 2026, the speed programme) ----------

     Most of a frame's time went on things that hardly change from one frame to the next: the room itself (the camera
     drifts a fraction of a pixel a frame, but that fraction means the whole picture is resized every frame: 2.5 ms),
     the snow lying, the plants (a pixel or two a second), the sign, the lamps' glow.
     While the preview plays the camera is held for a twelfth of a second at a time (it moves under a fifth of a pixel a
     step: nothing the eye can pick out) and those things are painted once a step into a picture of their own, in the
     frame's own pixels, which a frame lays down with a plain copy (0.3 ms). The next step's picture is painted ahead, a
     part a frame (the room, the snow, the rest, the wet glass), so no frame carries the whole of it. Everything is still a pure function of
     time (the step is the time rounded down). Paused frames and exports are drawn exactly as before, every frame at
     its own moment.

     What moves faster is still drawn every frame on top: the clouds (they cross the window in twenty seconds: held for
     a twelfth of a second they would be seen to step), lights and cars outside, rain, snow falling, whatever is
     happening to the flats, the drops landing and running on the glass, the frames on the wall, him. ---------- */
  const QH = 12, BOT = [], STEPT = { t: -1 }; let botN = 0;   // STEPT: the moment of the playing picture before this one (how far apart the pictures are)
  const sigOf = cfg => [cfg.weather, cfg.rain, cfg.lightning, cfg.lamps, cfg.flicker, cfg.sway, cfg.clouds, cfg.drift, cfg.loop, cfg.vfocus, cfg.focus, cfg.tower, cfg.decor, cfg.mark, cfg.marksOwn, cfg.room && cfg.room.asset, typeof Layers !== 'undefined' && Layers.assets[LOGO] && Layers.assets[LOGO].bmp ? 1 : 0].join('|') + JSON.stringify([cfg.neon, cfg.stings, cfg.events, cfg.avatar && [cfg.avatar.x, cfg.avatar.kind], cfg.marksOwn ? cfg.marks : 0]);
  // The room, its light and the camera at the start of a step
  function stillAt(cfg, bmp, W, H, base, tq) {
    const v = view(cfg, W, H, tq), M = cfg.marks || {}; v.px = v.s * base; v.px0 = v.s0 * base; v.fast = v.moving = true;
    const evs = Ev && (cfg.events || []).length, evOn = Ev && (evs || (cfg.tower && cfg.tower !== 'standing')), Pz = evOn ? Ev.pose(cfg, tq) : null, kit = Pz && (Pz.gone || Pz.draw) ? towerKit(cfg, bmp) : null;
    v.pic = Pz && Pz.gone && kit ? kit.gone : bmp; v.B = bigRoom(v.pic, v.s0 * base * 1.01);
    const L = lampsAt(cfg, M, tq, evs ? Ev.light(cfg, tq) : null);
    const EL = evs ? Ev.light(cfg, tq) : null;
    return { v, M, lamps: L.lamps, room: L.room, pw: EL ? 1 - cl(EL.roomOff, 0, 1) * 0.8 : 1, tq };
  }
  function stillPart(E, cfg, T0) {
    const g = E.g, S = E.S, v = S.v, M = S.M, L = loopOf(cfg), w = WX[cfg.weather] || WX.rain; g.setTransform(T0.a * v.s, 0, 0, T0.d * v.s, T0.a * v.ox + T0.e, T0.d * v.oy + T0.f); g.globalAlpha = 1; g.imageSmoothingQuality = 'low';
    if (E.step === 0) g.drawImage(v.B.c, 0, 0, v.iw, v.ih);   // (the room covers the frame, so what was kept here before is painted over)
    else if (E.step === 1) { const R = w.snow && M.glass ? roomBits(cfg, v, v.pic) : null; if (R) { g.save(); pathOf(g, M.glass.map(m => P(m, v))); g.clip(); snowLying(g, cfg, M, v, R, cl(+cfg.rain, 0, 2), 1); g.restore(); } }
    else if (E.step === 2) { if (cfg.sway !== false) drawPlants(g, v.B, M, v, S.tq, L); if (cfg.neon !== false && !(cfg.neon && cfg.neon.on === false)) drawNeon(g, cfg, v, S.tq, L, S.room); drawLight(g, cfg, M, v, S.tq, S.lamps, { e: 0 }, S.room, false);
      const dth = Dc && M.glass ? Dc.themeOf(cfg) : null, wa = dth && Dc.wash(dth); if (wa) windowGlow(g, M.glass.map(m => P(m, v)), v, wa.slice(0, 3), wa[3] * S.pw); }   // (the steady tint the decorations' bulbs give the room)
    else { /* The wet glass, a picture of its own (it lies over the rain and whatever is happening outside): the mist, and
              every bead that sits still all through this step. The beads landing or drying, and the runners, are drawn on
              top each frame. */
      const R = M.glass ? roomBits(cfg, v, v.pic) : null, amt = cl(+cfg.rain, 0, 2); E.top = null;
      if (R && amt > 0 && (w.beads || w.runners || w.snow)) { const ax = T0.a * v.s, ay = T0.d * v.s, x = Math.floor(ax * R.x0 + T0.a * v.ox + T0.e) - 2, y = Math.floor(ay * R.y0 + T0.d * v.oy + T0.f) - 2, tw = Math.ceil(ax * R.w) + 6, th = Math.ceil(ay * R.h) + 6;
        if (!E.tc || E.tc.width !== tw || E.tc.height !== th) { E.tc = mk(tw, th); E.tg = E.tc.getContext('2d', { willReadFrequently: true }); } const tg = E.tg; tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalAlpha = 1; tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, tw, th); tg.setTransform(ax, 0, 0, ay, T0.a * v.ox + T0.e - x, T0.d * v.oy + T0.f - y); tg.imageSmoothingQuality = 'low';
        mistOn(tg, R, w, amt); if (w.beads) glass(tg, M.glass.map(m => P(m, v)), R, 0, L, w, amt, v, 1, S.tq, 1 / QH); try { tg.getImageData(0, 0, 1, 1); } catch (e) { } E.top = { c: E.tc, x, y, tq: S.tq }; }
      // and the decorations' own lights (bulbs, candles, pumpkin faces: they breathe slowly), which are added on over the room
      const dth = Dc && M.glass ? Dc.themeOf(cfg) : null; E.dl = null;
      if (dth) { if (!E.dc || E.dc.width !== E.c.width || E.dc.height !== E.c.height) { E.dc = mk(E.c.width, E.c.height); E.dg = E.dc.getContext('2d', { willReadFrequently: true }); } const dg = E.dg; dg.setTransform(1, 0, 0, 1, 0, 0); dg.globalAlpha = 1; dg.globalCompositeOperation = 'source-over'; dg.clearRect(0, 0, E.dc.width, E.dc.height); dg.setTransform(T0.a * v.s, 0, 0, T0.d * v.s, T0.a * v.ox + T0.e, T0.d * v.oy + T0.f);
        Dc.lightPass(dg, dth, { Q: M.glass.map(m => P(m, v)), v, M, builtin: !!(hasBuiltin && cfg.room && cfg.room.asset === BUILTIN && !cfg.marksOwn), t: S.tq, L }, S.room, 1); dg.globalCompositeOperation = 'source-over'; dg.globalAlpha = 1; try { dg.getImageData(0, 0, 1, 1); } catch (e) { } E.dl = E.dc;
        const bx = Dc.lightsBox(dth, { Q: M.glass.map(m => P(m, v)), v, M, builtin: !!(hasBuiltin && cfg.room && cfg.room.asset === BUILTIN && !cfg.marksOwn) }), dm = dg.getTransform(), X0 = Math.max(0, Math.floor(dm.a * bx[0] + dm.e)), Y0 = Math.max(0, Math.floor(dm.d * bx[1] + dm.f)); E.dlBox = [X0, Y0, Math.max(1, Math.min(E.dc.width, Math.ceil(dm.a * bx[2] + dm.e)) - X0), Math.max(1, Math.min(E.dc.height, Math.ceil(dm.d * bx[3] + dm.f)) - Y0)]; } }
    E.step++; try { g.getImageData(0, 0, 1, 1); } catch (e) { }   // a canvas only paints when it is read: read now, or all three parts would be painted in the frame that first lays the picture down
  }
  // The kept picture for this step (made now if it is not there), and a part of the next one's
  function stillFor(ctx, cfg, bmp, sig, W, H, T0, base, tq, ahead, left) {
    const cw = ctx.canvas.width, ch = ctx.canvas.height, idx = Math.round(tq * QH), dev = cw + 'x' + ch + ':' + [T0.a, T0.d, T0.e, T0.f].map(x => Math.round(x * 1e4)).join(',') + ':' + sig;
    const want = (i, all, keep) => { const S = stillAt(cfg, bmp, W, H, base, i / QH); if (!bmpIds.has(S.v.pic)) bmpIds.set(S.v.pic, ++bmpN); const key = [i, bmpIds.get(S.v.pic), S.v.B.k, S.v.B.c.width, dev].join('|'); let E = BOT.find(e => e.key === key);
      if (!E) { if (BOT.length < 3) BOT.push(E = { used: 0 }); else E = BOT.reduce((a, b) => (b !== keep && (a === keep || b.used < a.used) ? b : a)); if (!E.c || E.c.width !== cw || E.c.height !== ch) { E.c = mk(cw, ch); E.g = E.c.getContext('2d', { willReadFrequently: true }); } E.key = key; E.step = 0; E.idx = i; E.dev = dev; }
      E.S = S; let n = all; while (n-- > 0 && E.step < 4) stillPart(E, cfg, T0); return E; };
    const E = want(idx, 4, null); E.used = ++botN; mark('still part: made', null);
    const nx = E.nx && E.nx.idx === idx + 1 && E.nx.dev === dev ? E.nx : null;
    if (ahead && left >= 0) ahead = Math.ceil((4 - (nx ? nx.step : 0)) / (left + 1));   // left: how many more pictures there will be before the step comes
    if (ahead && !(nx && nx.step === 4)) { E.nx = want(idx + 1, ahead, E); E.nx.used = botN; mark('still part: the next, made ahead', null); }
    return E;
  }

  /* ---------- Getting ready ahead (the speed programme) ----------
     The first time something happens outside, the pictures it needs were made there and then: the block cut out of
     the room and the view behind it, the smoke and flames, the pile of rubble. The plane's first run through stopped
     for a twentieth of a second at the hit and again as the block came down. While the preview is resting (paused, with
     nothing drawn for a quarter of a second) each outside event in the clip is drawn once at sixteen moments along its
     length, out of sight and without him, in the browser's idle time, so everything is made before Play. Nothing is
     done while playing or dragging, and nothing in the helpers. ---------- */
  const WARM = { done: new Set(), q: [], sig: '', sched: false, last: null, c: null };
  function warmNote(ctx, cfg, W, H, T0) {
    if (inWorker || typeof requestIdleCallback !== 'function' || DBG.on || DBG.noWarm || !ctx.canvas || !Ev) return;
    const Lw = WARM.last = { cw: ctx.canvas.width, ch: ctx.canvas.height, T: [T0.a, T0.b, T0.c, T0.d, T0.e, T0.f], W, H, cfg, at: performance.now() };
    const evs = (cfg.events || []).filter(e => e && Ev.LEN[e.k]), base = [cfg.tower || 'standing', (WX[cfg.weather] || WX.rain).snow ? 's' : '', cfg.room && cfg.room.asset, Lw.cw + 'x' + Lw.ch, Lw.T.map(x => Math.round(x * 1e3)).join(',')].join('|'), sig = base + JSON.stringify(evs);
    if (sig !== WARM.sig) { WARM.sig = sig; WARM.q = []; const add = (key, ts) => { if (!WARM.done.has(key)) ts.forEach((t, i) => WARM.q.push({ t, key: i === ts.length - 1 ? key : null })); };
      if (cfg.tower && cfg.tower !== 'standing') add('tower|' + base, [0]);
      evs.forEach(e => { const st = +e.start || 0, d = Ev.durOf(e), ts = []; for (let i = 0; i < 16; i++) ts.push(st + d * (0.01 + i * 0.065)); ts.push(st + d + 0.3); add(e.k + '|' + base, ts); }); }
    if (WARM.q.length && !WARM.sched) { WARM.sched = true; requestIdleCallback(warmRun, { timeout: 1500 }); }
  }
  function warmRun() {
    WARM.sched = false; const Lw = WARM.last; if (!Lw || !WARM.q.length) { WARM.c = null; return; }
    if (performance.now() - Lw.at < 250) { setTimeout(() => { if (!WARM.sched && WARM.q.length) { WARM.sched = true; requestIdleCallback(warmRun, { timeout: 1500 }); } }, 300); return; }   // the preview is busy: later
    const it = WARM.q.shift(); if (!WARM.c || WARM.c.width !== Lw.cw || WARM.c.height !== Lw.ch) { WARM.c = mk(Lw.cw, Lw.ch); WARM.g = WARM.c.getContext('2d', { willReadFrequently: true }); }
    const g = WARM.g; try { g.setTransform(Lw.T[0], Lw.T[1], Lw.T[2], Lw.T[3], Lw.T[4], Lw.T[5]); drawAt(g, it.t, it.t, Object.assign({}, Lw.cfg, { avatar: null }), { preview: true, paused: false, dry: true }, Lw.W, Lw.H); g.getImageData(0, 0, 1, 1); } catch (e) { }
    if (it.key) WARM.done.add(it.key); if (WARM.done.size > 200) WARM.done.clear();
    if (WARM.q.length) { WARM.sched = true; requestIdleCallback(warmRun, { timeout: 1500 }); } else WARM.c = null;
  }

  /* ---------- Drawing ---------- */
  function draw(ctx, t, cfg, look, W, H) { drawAt(ctx, t, t + (cfg.avatar ? +cfg.avatar.inPt || 0 : 0), cfg, look, W, H); }
  function drawAt(ctx, t, tAv, cfg, look, W, H) {
    cfg = eff(cfg);
    const bmp = roomBmp(cfg); ctx.save();
    if (!bmp) { ctx.fillStyle = '#0d1424'; ctx.fillRect(0, 0, W, H); if (look && look.preview) emptyCard(ctx, W, H); drawAvatarAlone(ctx, cfg, tAv, W, H); ctx.restore(); return; }
    // While the preview plays the camera is held for a twelfth of a second at a time (see the still part, above)
    const moving = !!(look && look.preview && (!look.paused || look.scrub)), tv = moving ? Math.floor(t * QH + 1e-6) / QH : t;   // (while the scrubber is dragged too: the frame it is let go on is drawn in full)
    const v = view(cfg, W, H, tv), M = cfg.marks || {}, L = loopOf(cfg), w = WX[cfg.weather] || WX.rain, tl = pmod(t, L);
    const T0 = ctx.getTransform ? ctx.getTransform() : null, base = T0 ? Math.hypot(T0.a, T0.b) || 1 : 1; ctx.transform(v.s, 0, 0, v.s, v.ox, v.oy); ctx.imageSmoothingQuality = 'low'; v.px = v.s * base; v.px0 = v.s0 * base; v.fast = !!(look && look.preview); v.moving = moving;
    // What is going on outside: the state of the flats (the room picture loses the block once it is cut out and moved) and
    // the light it throws in
    const evOn = Ev && ((cfg.events || []).length || (cfg.tower && cfg.tower !== 'standing')), Pz = evOn ? Ev.pose(cfg, t) : null, kit = Pz && (Pz.gone || Pz.draw) ? towerKit(cfg, bmp) : null;
    v.Pz = Pz; v.kit = kit; v.pic = Pz && Pz.gone && kit ? kit.gone : bmp; v.EL = Ev && (cfg.events || []).length ? Ev.light(cfg, t) : null;
    mark(null, ctx); const B = bigRoom(v.pic, v.s0 * base * 1.01); v.B = B;
    const kept = moving && !look.thumb && !look.dry;   // not for the timeline's little pictures, nor for getting ready ahead (below)
    v.him = kept && cfg.avatar ? himPlan(cfg, v, tAv) : null; if (kept) HIM.frame++;
    /* The next step of the still part is painted ahead, a share with each picture: when he is made afresh only every
       other frame, two parts on the frames that only lay him on and none on the others; otherwise as many parts as it
       takes to be done by the time the step comes (one a picture at sixty pictures a second, two at thirty: a part
       a picture there left half of it to be painted in the step's own first picture, which came late). */
    const dtp = kept ? t - STEPT.t : 0; if (kept) STEPT.t = t;
    const alt = v.him && HIM.frame - HIM.kept <= 2, parts = alt ? (v.him.reuse ? 2 : 0) : 1, left = !alt && dtp > 0.004 && dtp < 0.25 ? Math.max(0, Math.floor((tv + 1 / QH - t - 1e-6) / dtp)) : -1;
    const still = kept && !DBG.noStill && T0 && Math.abs(T0.b) < 1e-6 && Math.abs(T0.c) < 1e-6 && T0.a > 0 && T0.d > 0 && ctx.canvas && ctx.canvas.width * ctx.canvas.height <= 2600000 ? stillFor(ctx, cfg, bmp, sigOf(cfg), W, H, T0, base, tv, look.scrub ? 0 : parts, left) : null;
    if (look && look.preview && !look.thumb && !look.dry && T0) warmNote(ctx, cfg, W, H, T0);
    if (still) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(still.c, 0, 0); ctx.restore(); v.kept = true; v.top = still.top; v.maps = { ctx, cw: ctx.canvas.width, ch: ctx.canvas.height, T0, dev: still.dev, v0: () => view(cfg, W, H, 0) }; mark('still part: laid down', ctx); }
    else { ctx.drawImage(B.c, 0, 0, v.iw, v.ih); mark('room', ctx); }
    let fl = flashAt(cfg, t); if (v.EL && v.EL.flash > fl.e) fl = { e: v.EL.flash, best: null };
    const { lamps, room } = lampsAt(cfg, M, t, v.EL);
    if (M.glass) drawWindow(ctx, cfg, M, v, t, tl, L, w, fl);
    if (!still && cfg.sway !== false) drawPlants(ctx, v.B, M, v, t, L); mark('plants', ctx);
    drawShows(ctx, cfg, M, v, t, look); mark('frames', ctx);
    if (!still && cfg.neon !== false && !(cfg.neon && cfg.neon.on === false)) drawNeon(ctx, cfg, v, t, L, room); mark('sign', ctx);
    // Decorations for the time of year: the still parts before the lamps light the room, the bulbs and candles after
    const dth = Dc && M.glass ? Dc.themeOf(cfg) : null, DX = dth ? { Q: M.glass.map(m => P(m, v)), v, M, builtin: !!(hasBuiltin && cfg.room && cfg.room.asset === BUILTIN && !cfg.marksOwn), t, L } : null;
    if (dth) Dc.roomPass(ctx, dth, DX); mark('decorations', ctx);
    if (!still) drawLight(ctx, cfg, M, v, t, lamps, fl, room, false); mark('lamps', ctx);
    if (dth) { const pw = v.EL ? 1 - cl(v.EL.roomOff, 0, 1) * 0.8 : 1; if (pw > 0.05) { if (still && still.dl) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = pw; const b = still.dlBox; ctx.drawImage(still.dl, b[0], b[1], b[2], b[3], b[0], b[1], b[2], b[3]); ctx.restore(); } ctx.save(); ctx.globalAlpha = pw; Dc.lightPass(ctx, dth, DX, room, still && still.dl ? 2 : 0); ctx.restore(); }
      const wa = Dc.wash(dth); if (wa && !still) windowGlow(ctx, DX.Q, v, wa.slice(0, 3), wa[3] * pw); const fw = Dc.flash(dth, t, L); if (fw) windowGlow(ctx, DX.Q, v, fw.rgb, fw.e); mark('decoration lights', ctx); }
    const asChar = cfg.avatar && cfg.avatar.kind === 'char';
    if (asChar) { drawLight(ctx, cfg, M, v, t, lamps, fl, room, true); mark('room light', ctx); drawAvatar(ctx, cfg, v, tAv, lamps, fl, room, M); }
    else { drawAvatar(ctx, cfg, v, tAv, lamps, fl, room, M); drawLight(ctx, cfg, M, v, t, lamps, fl, room, true); mark('room light', ctx); }
    if (look && look.preview && cfg.mark) guides(ctx, M, v);
    ctx.restore();
  }
  function emptyCard(ctx, W, H) { const u = Math.min(W, H) / 1080; ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.setLineDash([18 * u, 14 * u]); ctx.lineWidth = 4 * u; ctx.strokeRect(30 * u, 30 * u, W - 60 * u, H - 60 * u); ctx.setLineDash([]); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 ${Math.round(84 * u)}px Anton, Impact, sans-serif`; ctx.fillText('YOUR STUDIO', W / 2, H * 0.42); ctx.font = `500 ${Math.round(40 * u)}px Lora, Georgia, serif`; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText('Add a picture of your room on the left', W / 2, H * 0.53); ctx.restore(); }

  /* The window: the world outside first (lights in the flats, street lamps, cars, lightning, rain or snow falling), then the
     water on the glass in front of it, then anything standing in front of the glass is put back on top */
  // Something on the sill in front of the glass, cut out of the room picture once with a soft edge, so it sits cleanly over
  // the rain or snow without a hard box round it
  const frontCache = new Map();
  function frontPiece(v, f) {
    if (!f.p || f.p.length < 3) return null; const B = v.B, key = JSON.stringify(f.p) + ':' + B.k + ':' + B.c.width; let F = frontCache.get(key); if (F) return F;
    const pts = f.p.map(m => P(m, v)), x0 = Math.max(0, Math.min(...pts.map(p => p[0])) - 3), y0 = Math.max(0, Math.min(...pts.map(p => p[1])) - 3), x1 = Math.min(v.iw, Math.max(...pts.map(p => p[0])) + 3), y1 = Math.min(v.ih, Math.max(...pts.map(p => p[1])) + 3); if (x1 <= x0 || y1 <= y0) return null;
    const k = B.k, c = mk((x1 - x0) * k, (y1 - y0) * k), g = c.getContext('2d'); g.drawImage(B.c, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, 0, 0, c.width, c.height);
    const m = mk(c.width, c.height), mg = m.getContext('2d'); mg.filter = 'blur(' + (1.1 * k).toFixed(2) + 'px)'; mg.fillStyle = '#fff'; pathOf(mg, pts.map(p => [(p[0] - x0) * k, (p[1] - y0) * k])); mg.fill();
    g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); F = { c, x0, y0, w: x1 - x0, h: y1 - y0 }; if (frontCache.size > 20) frontCache.clear(); frontCache.set(key, F); return F;
  }
  function drawWindow(ctx, cfg, M, v, t, tl, L, w, fl) {
    const Q = M.glass.map(m => P(m, v)), R = roomBits(cfg, v, v.pic); if (!R) return; const amt = cl(+cfg.rain, 0, 2), fall = amt * (v.EL ? v.EL.rainK : 1);
    let X = null; if (v.Pz) { const tm = towerMarks(cfg), T = towerGeo(tm.t1, v) || guessTower(Q), R0 = w.snow && v.kit && v.pic !== roomBmp(cfg) ? roomBits(cfg, v, roomBmp(cfg)) : null; X = { snowT: R0 ? { c: snowCover(roomBmp(cfg), R0, Q, []), R: R0, a: cl(0.55 + 0.35 * Math.max(0.3, amt), 0, 1) } : null, snowy: !!w.snow, ctx, cfg, t, v, S: v.iw / 1920, L, Q, R, T, T2: towerGeo(tm.t2, v) || T, kit: v.kit, pose: v.Pz, squid: typeof Layers !== 'undefined' && Layers.assets['studio-squid'] ? Layers.assets['studio-squid'].bmp : null, road: (M.road || []).map(m => P(m, v)), spots: tm.spots }; v.tbox = (v.Pz.gone || v.Pz.draw) ? [T.x0 - 3, T.top - 40, T.x1 + 3, T.base + 3] : null; } else v.tbox = null;
    ctx.save(); pathOf(ctx, Q); ctx.clip();
    mark('window', ctx); if (cfg.clouds !== false) clouds(ctx, R, tl, L, fl, v); mark('clouds', ctx);
    if (w.snow) snowLying(ctx, cfg, M, v, R, amt, v.kept ? 2 : 0);
    mark('snow lying', ctx); if (cfg.outside !== false) outside(ctx, cfg, M, v, t, L, fl); mark('lights outside', ctx);
    { const dth = Dc && Dc.themeOf(cfg); if (dth) Dc.outsidePass(ctx, dth, { t, L, R, Q }); }
    // A power cut: every light out there goes off
    if (v.EL && v.EL.out > 0.01) { ctx.save(); ctx.globalAlpha = cl(v.EL.out, 0, 1); ctx.drawImage(lightsOut(v.pic, R), R.x0, R.y0, R.w, R.h); ctx.fillStyle = 'rgba(4,6,16,0.22)'; ctx.fillRect(R.x0, R.y0, R.w, R.h); ctx.restore(); }
    mark('decorations outside', ctx); if (X) Ev.world(X); mark('events', ctx);
    if (fl.e > 0.01) sky(ctx, Q, R, fl, v); mark('lightning', ctx);
    if (w.distant * fall > 0) distantRain(ctx, R, tl, L, w.distant * fall, v); mark('rain falling', ctx);
    if (w.snow && fall > 0.01) snow(ctx, R, tl, L, w.snow * Math.max(0.3, amt) * Math.min(1, fall / Math.max(0.01, amt)), v); mark('snow falling', ctx);
    if (X) Ev.near(X); mark('events', ctx);
    if (!v.top) mistOn(ctx, R, w, amt); mark('mist', ctx);
    if (v.top) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(v.top.c, v.top.x, v.top.y); ctx.restore(); mark('wet glass: laid down', ctx); }
    if ((w.beads || w.runners) && amt > 0) glass(ctx, Q, R, tl, L, w, amt, v, v.top ? 2 : 0, v.top ? v.top.tq : 0, 1 / QH); mark('drops on the glass', ctx);
    if (X) Ev.onGlass(X); mark('events', ctx);
    if (w.snow) { if (v.moving) sillSnowKept(ctx, Q, R, v, amt); else sillSnow(ctx, Q, R, v, amt); }
    ctx.restore();
    // Things on the sill (a plant, a mug) stay in front of the glass
    const bmp = roomBmp(cfg);
    (M.front || []).forEach(f => { const F = frontPiece(v, f); if (F) ctx.drawImage(F.c, F.x0, F.y0, F.w, F.h); }); mark('window', ctx);
  }
  // Snow gathered against the bottom of the glass: soft, heavier in the corners, with a faint frosting above it
  function sillSnow(ctx, Q, R, v, amt) { const S = v.iw / 1672, b1 = onGlass(Q, 0, 1), b0 = onGlass(Q, 1, 1), hh = R.h * 0.07 * Math.max(0.6, amt);
      const fr = ctx.createLinearGradient(0, b1[1] - hh * 2.2, 0, b1[1]); fr.addColorStop(0, 'rgba(200,210,235,0)'); fr.addColorStop(1, 'rgba(200,210,235,0.16)'); ctx.fillStyle = fr; ctx.fillRect(R.x0, b1[1] - hh * 2.2, R.w, hh * 2.2 + 4);
      const pts = []; for (let i = 0; i <= 48; i++) { const a = i / 48, p = onGlass(Q, a, 1), corner = Math.max(sm((0.12 - a) / 0.12), sm((a - 0.88) / 0.12)), hgt = (3.5 + 1.6 * Math.sin(a * 11 + 1) + 1.1 * Math.sin(a * 29) + corner * 16) * S * Math.max(0.6, amt); pts.push([p[0], p[1] - hgt]); }
      ctx.save(); ctx.filter = 'blur(' + (1.2 * (v.px || v.s)).toFixed(2) + 'px)'; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.lineTo(b0[0], b0[1] + 6); ctx.lineTo(b1[0], b1[1] + 6); ctx.closePath();
      const gr = ctx.createLinearGradient(0, b1[1] - 20 * S, 0, b1[1]); gr.addColorStop(0, 'rgba(196,206,232,0.85)'); gr.addColorStop(1, 'rgba(120,132,165,0.9)'); ctx.fillStyle = gr; ctx.fill(); ctx.restore(); }
  /* Playing, it is laid on from a picture made once (it never moves, and softening its edge afresh every frame was
     0.7 ms): the strip along the bottom of the glass, at the size the room is at its closest */
  const sillCache = new Map();
  function sillSnowKept(ctx, Q, R, v, amt) {
    const S = v.iw / 1672, px = v.px0 || v.px || v.s, b1 = onGlass(Q, 0, 1), b0 = onGlass(Q, 1, 1), up = Math.max(R.h * 0.07 * Math.max(0.6, amt) * 2.2, 26 * S * Math.max(0.6, amt)) + 8, x = R.x0 - 6, y = Math.min(b0[1], b1[1]) - up, w = R.w + 12, h = Math.max(b0[1], b1[1]) + 12 - y;
    const key = [Q.map(p => p.map(Math.round).join(',')).join(';'), Math.round(R.x0), Math.round(R.w), Math.round(R.h), amt.toFixed(3), Math.round(px * 50), v.iw].join('|'); let c = sillCache.get(key);
    if (!c) { if (sillCache.size > 4) sillCache.clear(); c = mk(w * px, h * px); const g = c.getContext('2d'); g.setTransform(px, 0, 0, px, -x * px, -y * px); sillSnow(g, Q, R, { iw: v.iw, px, s: px }, amt); sillCache.set(key, c); }
    ctx.drawImage(c, x, y, c.width / px, c.height / px);
  }
  // Mist on the glass and fog low down outside, made once for the weather and laid on in one go
  function mistOn(ctx, R, w, amt) { const mfa = (w.beads || w.snow) && amt > 0 ? cl(0.22 * w.fog * (0.5 + amt * 0.5), 0, 0.5) : 0; if (!(mfa || w.fog)) return; const key = mfa.toFixed(3) + ':' + w.fog; R.mf = R.mf || {}; let c = R.mf[key];
    if (!c) { if (Object.keys(R.mf).length > 6) R.mf = {}; c = R.mf[key] = mk(R.mist.width, R.mist.height); const g = c.getContext('2d'); if (mfa) { g.globalAlpha = mfa; g.drawImage(R.mist, 0, 0); g.globalAlpha = 1; } if (w.fog) { const gr = g.createLinearGradient(0, c.height * 0.55, 0, c.height); gr.addColorStop(0, 'rgba(150,165,200,0)'); gr.addColorStop(1, `rgba(150,165,200,${0.07 * w.fog})`); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); } }
    ctx.drawImage(c, R.x0, R.y0, R.w, R.h); }
  // Snow lying on the roofs, ledges and ground out there, and the cold cast it gives the view
  // (part: 0 both; 1 the snow alone, which the kept still part holds; 2 the cold cast alone, laid over the clouds each frame)
  function snowLying(ctx, cfg, M, v, R, amt, part) { ctx.save(); if (part !== 2) { const sc = snowCover(v.pic, R, M.glass.map(m => P(m, v)), (M.ground || (hasBuiltin && cfg.room && cfg.room.asset === BUILTIN ? STUDIO_MARKS.ground : null) || []).map(poly => poly.map(m => P(m, v)))); ctx.globalAlpha = cl(0.55 + 0.35 * Math.max(0.3, amt), 0, 1); ctx.drawImage(sc, R.x0, R.y0, R.w, R.h); }
    if (part !== 1) { ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(70,80,105,0.18)'; ctx.fillRect(R.x0, R.y0, R.w, R.h); } ctx.restore(); }
  function outside(ctx, cfg, M, v, t, L, fl) {
    // Flats: a few lights go off for a while and come back, the odd telly flickers blue
    const tb = v.tbox, pc = v.EL ? 1 - cl(v.EL.out, 0, 1) : 1;
    (M.lit || []).forEach((m, i) => { const r = rng(1000 + i), kind = r(), x = m[0] * v.iw, y = m[1] * v.ih, w2 = m[2] * v.iw, h2 = m[3] * v.ih; if (tb && x > tb[0] && x < tb[2] && y > tb[1] && y < tb[3]) return;
      if (kind < 0.22) { const a = r() * L, d = L * (0.2 + r() * 0.35), on = pmod(t - a, L) > d; if (!on) { ctx.fillStyle = m[4] || 'rgba(40,40,52,0.92)'; ctx.fillRect(x - 0.6, y - 0.6, w2 + 1.2, h2 + 1.2); } }
      else if (kind < 0.27) { const q = 0.5 + 0.5 * Math.sin(t * (7 + r() * 5) + Math.sin(t * 2.3 + i) * 3); ctx.fillStyle = `rgba(110,150,255,${0.25 + 0.35 * q})`; ctx.fillRect(x, y, w2, h2); } });
    // Street lamps shimmer in the wet
    const gs = glowSprite('rgba(255,190,110,0.9)');
    (M.street || []).forEach((m, i) => { const x = m[0] * v.iw, y = m[1] * v.ih, rr = (m[2] || 0.012) * v.iw, q = 0.75 + 0.18 * wob(t, L, 300 + i, [5, 9, 14]); if (pc <= 0.01) return; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 * q * pc; ctx.drawImage(gs, x - rr * 2.4, y - rr * 2.4, rr * 4.8, rr * 4.8); ctx.globalAlpha = 0.18 * q * pc; ctx.drawImage(gs, x - rr * 0.6, y - rr * 0.2, rr * 1.2, rr * 7); ctx.restore(); });
    // Cars along the road: headlights coming, red lights going
    const road = (M.road || []).map(m => P(m, v)); if (road.length >= 2) {
      const lens = [0]; for (let i = 1; i < road.length; i++) lens.push(lens[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1])); const tot = lens[lens.length - 1] || 1;
      const at = d => { d = cl(d, 0, tot); let i = 1; while (i < lens.length - 1 && lens[i] < d) i++; const f = (d - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]); return [lerp(road[i - 1][0], road[i][0], f), lerp(road[i - 1][1], road[i][1], f)]; };
      const n = Math.max(1, Math.round(L / 15)), r = rng(77), wl = glowSprite('rgba(255,245,215,0.95)'), rl = glowSprite('rgba(255,60,40,0.9)');
      for (let k = 0; k < n; k++) { const st = (k + r() * 0.6) * L / n, dur = 4 + r() * 3, dir = r() < 0.5 ? 1 : -1, u = pmod(t - st, L) / dur; if (u >= 1) continue;
        const d = dir > 0 ? u * tot : (1 - u) * tot, p = at(d), q = at(d + dir * 3), ang = Math.atan2(q[1] - p[1], q[0] - p[0]), fade = sm(u / 0.08) * sm((1 - u) / 0.08), sz = v.iw * 0.0045;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade;
        const spr = dir > 0 ? wl : rl; [-1, 1].forEach(sd => { const ox = Math.cos(ang + Math.PI / 2) * sz * 0.8 * sd, oy = Math.sin(ang + Math.PI / 2) * sz * 0.8 * sd; ctx.drawImage(spr, p[0] + ox - sz * 1.6, p[1] + oy - sz * 1.6, sz * 3.2, sz * 3.2); });
        if (dir > 0) { ctx.globalAlpha = fade * 0.35; ctx.drawImage(wl, p[0] + Math.cos(ang) * sz * 4 - sz * 4, p[1] + Math.sin(ang) * sz * 4 - sz * 2, sz * 8, sz * 4); }
        ctx.globalAlpha = fade * 0.25; ctx.drawImage(spr, p[0] - sz, p[1] + sz * 0.5, sz * 2, sz * 4); ctx.restore(); } }
  }
  // Lightning: the whole sky lights up, sometimes with a fork across the top of it
  function sky(ctx, Q, R, fl, v) {
    const e = fl.e; ctx.save(); ctx.globalCompositeOperation = 'screen'; const g = ctx.createLinearGradient(0, R.y0, 0, R.y0 + R.h); g.addColorStop(0, `rgba(205,215,255,${0.75 * e})`); g.addColorStop(0.6, `rgba(170,185,240,${0.45 * e})`); g.addColorStop(1, `rgba(140,150,210,${0.25 * e})`); ctx.fillStyle = g; ctx.fillRect(R.x0, R.y0, R.w, R.h); ctx.restore();
    const b = fl.best; if (!b || !b.f.big || b.dt > 0.5 || e < 0.25) return;
    // A fork in the open sky to one side, reaching down towards the skyline, with a branch or two
    const r = rng(b.f.seed), side = r() < 0.5, x = R.x0 + R.w * (side ? 0.06 + r() * 0.2 : 0.74 + r() * 0.2), y0 = R.y0 - 4, y1 = R.y0 + R.h * (0.42 + r() * 0.12), S = v.iw / 1672;
    const fork = (x0, ya, yb, n, spread) => { const pts = [[x0, ya]]; let px = x0; for (let i = 1; i <= n; i++) { px += (r() - 0.5) * spread; pts.push([px, lerp(ya, yb, i / n)]); } return pts; };
    const main = fork(x, y0, y1, 14, R.w * 0.05), br = [main]; for (let k = 0; k < 2; k++) { const at = main[4 + Math.floor(r() * 6)]; br.push(fork(at[0], at[1], at[1] + R.h * (0.08 + r() * 0.1), 6, R.w * 0.05)); }
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    br.forEach((pts, k) => { const sw = k ? 0.6 : 1; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.strokeStyle = `rgba(170,180,255,${0.22 * e})`; ctx.lineWidth = 9 * S * sw; ctx.stroke(); ctx.strokeStyle = `rgba(220,225,255,${0.5 * e})`; ctx.lineWidth = 3.5 * S * sw; ctx.stroke(); ctx.strokeStyle = `rgba(255,255,255,${0.95 * Math.min(1, e)})`; ctx.lineWidth = 1.4 * S * sw; ctx.stroke(); });
    ctx.restore();
  }
  // Rain beyond the glass: thin fast streaks; every streak falls a whole number of times per loop so the loop is seamless
  function distantRain(ctx, R, tl, L, amt, v) {
    const n = Math.round(150 * amt), r = rng(5150); ctx.save(); ctx.lineCap = 'round';
    for (let layer = 0; layer < 2; layer++) { ctx.strokeStyle = layer ? 'rgba(200,210,235,0.2)' : 'rgba(170,185,220,0.12)'; ctx.lineWidth = layer ? 0.9 : 0.65; ctx.beginPath();
      for (let i = 0; i < n / 2; i++) { const x0 = r(), k = Math.round((layer ? 46 : 30) + r() * 18), spd = k * (R.h + 40) / L, len = (layer ? 16 : 10) + r() * 8, y = R.y0 - 20 + pmod(r() * (R.h + 40) + spd * tl, R.h + 40), x = R.x0 + pmod(x0 * R.w + (y - R.y0) * 0.16, R.w);
        ctx.moveTo(x, y); ctx.lineTo(x - len * 0.16, y - len); }
      ctx.stroke(); }
    ctx.restore();
  }
  // Falling snow: soft flakes at three depths (far ones small, slow and faint, near ones bigger and quicker), drifting side to
  // side, fading in at the top and out before they reach the bottom so none of them pops
  function snow(ctx, R, tl, L, amt, v) {
    const n = Math.round(230 * amt), r = rng(777), S = v.iw / 1672 * 1.3, fl = glowSprite('rgba(240,244,255,0.95)'); ctx.save();
    for (let i = 0; i < n; i++) { const depth = r(), k = depth < 0.55 ? 1 + Math.floor(r() * 2) : depth < 0.9 ? 2 + Math.floor(r() * 2) : 3 + Math.floor(r() * 2), span = R.h + 60, y = R.y0 - 30 + pmod(r() * span + k * span * tl / L, span), sw = Math.sin(TAU * (1 + Math.floor(r() * 3)) * tl / L + r() * TAU) * (5 + r() * 9) * (0.5 + depth), x = R.x0 + pmod(r() * R.w + sw, R.w), s = (depth < 0.55 ? 0.7 : depth < 0.9 ? 1.2 : 2.1) * (0.8 + r() * 0.5) * S;
      const f = sm((y - R.y0 + 20) / 40) * sm((R.y0 + R.h - 24 - y) / 70), a = (depth < 0.55 ? 0.45 : depth < 0.9 ? 0.7 : 0.85) * f; if (a <= 0.01) continue;
      ctx.globalAlpha = a; ctx.drawImage(fl, x - s * 2.2, y - s * 2.2, s * 4.4, s * 4.4); }
    ctx.restore();
  }
  // A drop that bends the view behind it: a little upside-down, slightly magnified copy of what is outside
  function lens(ctx, R, x, y, rx, ry, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.clip();
    const sx = (x - R.x0) * R.k, sy = (y - R.y0) * R.k, sw = rx * 7 * R.k, sh = ry * 7 * R.k;
    ctx.translate(x, y); ctx.scale(1, -1); ctx.filter = 'none'; ctx.drawImage(R.soft, sx - sw / 2, sy - sh / 2, sw, sh, -rx * 1.1, -ry * 1.1, rx * 2.2, ry * 2.2); ctx.restore();
    ctx.save(); ctx.globalAlpha = a; ctx.drawImage(beadSprite(), x - rx * 1.07, y - ry * 1.07, rx * 2.14, ry * 2.14); ctx.restore();
  }
  /* which: 0 every drop as it is now; 1 only the beads that sit still all through the step that starts at tq and lasts dq
     (landed, not yet drying: the kept picture of the wet glass); 2 everything else (the beads landing or drying in that
     step, and the runners) */
  function glass(ctx, Q, R, tl, L, w, amt, v, which, tq, dq) {
    const S = v.iw / 1672, bead = beadSprite();
    // Beads: land with a tiny splash, sit, then dry off or get swept away; small ones as a quick sprite, bigger ones bend the light
    const nb = Math.round(380 * w.beads * amt), r = rng(2024);
    for (let i = 0; i < nb; i++) { const a = r(), b = r(), size = Math.pow(r(), 2.4), rad = (1.1 + size * 5.5) * S, born = r() * L, life = L * (0.25 + r() * 0.6); let age = pmod(tl - born, L);
      if (which) { const a0 = pmod(tq - born, L), still = a0 >= (rad > 2.2 * S ? 0.12 : 0.06) && a0 + dq <= life - 1.2; if (still !== (which === 1)) continue; if (still) age = a0; }
      if (age > life) continue;
      const p = onGlass(Q, a, b), al = sm(age / 0.06) * (1 - sm((age - life + 1.2) / 1.2));
      if (age < 0.12 && rad > 2.2 * S) { ctx.save(); ctx.globalAlpha = (1 - age / 0.12) * 0.18; ctx.strokeStyle = 'rgba(220,230,255,1)'; ctx.lineWidth = 0.7 * S; ctx.beginPath(); ctx.arc(p[0], p[1], rad * (1 + age * 14), 0, TAU); ctx.stroke(); ctx.restore(); }
      if (rad > 2.6 * S) lens(ctx, R, p[0], p[1], rad, rad * 1.08, al); else { ctx.globalAlpha = al; ctx.drawImage(bead, p[0] - rad, p[1] - rad, rad * 2, rad * 2.1); }
    }
    ctx.globalAlpha = 1; if (which === 1) return;
    // Runners: gather, then slide down in fits and starts, leaving a wet trail with a few beads in it
    const nr = Math.round(24 * w.runners * amt), q = rng(4048), gh = Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]);
    for (let i = 0; i < nr; i++) { const a0 = 0.03 + q() * 0.94, b0 = q() * 0.45, born = q() * L, life = 2.5 + q() * 5, rate = 0.8 + q() * 1.4, spd = (0.18 + q() * 0.25), ph = q() * TAU, rad = (4 + q() * 3.5) * S, age = pmod(tl - born, L);
      if (age > life + 2.5) continue;
      const pos = tau => { const x = tau * rate, st = Math.floor(x) + sm((fract(x) - 0.55) / 0.45), g = (tau * 0.22 + 0.78 * st / rate) * spd; return [a0 + Math.sin(g * 9 + ph) * 0.004, b0 + g]; };
      const cur = Math.min(age, life), hd = pos(cur); if (hd[1] > 1.02) continue; const going = age <= life, fade = going ? sm(age / 0.3) : 1 - sm((age - life) / 2.5);
      // The wet trail
      const pts = []; for (let k = 0; k <= 24; k++) { const g2 = pos(cur * k / 24); pts.push(onGlass(Q, g2[0], Math.min(1, g2[1]))); }
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = 0.35 * fade; ctx.strokeStyle = 'rgba(8,12,24,0.22)'; ctx.lineWidth = rad * 0.6; ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(170,190,240,0.16)'; ctx.lineWidth = rad * 0.32; ctx.stroke(); ctx.restore();
      const rb = rng(i * 31 + 7); for (let k = 2; k < 22; k += 3) { const p = pts[k]; if (!p) break; const s = (0.6 + rb() * 0.9) * S; ctx.globalAlpha = 0.8 * fade; ctx.drawImage(bead, p[0] - s, p[1] - s, s * 2, s * 2); }
      ctx.globalAlpha = 1; if (going) { const hp = onGlass(Q, hd[0], hd[1]); lens(ctx, R, hp[0], hp[1], rad * 0.92, rad * 1.18, fade); }
    }
    ctx.globalAlpha = 1;
    void gh;
  }

  // Plants sway: thin strips of the picture slide a touch, more the further from where the plant is fixed
  function drawPlants(ctx, B, M, v, t, L) {
    (M.plants || []).forEach((m, i) => { const x0 = m[0] * v.iw, y0 = m[1] * v.ih, x1 = m[2] * v.iw, y1 = m[3] * v.ih, top = m[4] !== 'bottom', h = y1 - y0, step = v.moving ? Math.max(5, 6 / (v.px || 1)) : 5,   /* (playing: strips about six screen pixels deep; neighbours differ by a tenth of a pixel either way) */ amp = (top ? 2.2 : 1.6) * v.iw / 1672;
      const sw = wob(t, L, 500 + i, [2, 3, 5]); if (h < 4 || x1 - x0 < 4) return;
      // A plant in front of the window is left still: moving it would wipe the rain or snow off the glass behind it
      if (M.glass) { const G = M.glass.map(q => P(q, v)), gx0 = Math.min(...G.map(p => p[0])), gx1 = Math.max(...G.map(p => p[0])), gy0 = Math.min(...G.map(p => p[1])), gy1 = Math.max(...G.map(p => p[1])); if (x1 > gx0 && x0 < gx1 && y1 > gy0 && y0 < gy1) return; }
      // Every strip is drawn every frame (even when it has barely moved) so nothing switches on and off
      for (let y = y0; y < y1; y += step) { const f = top ? (y - y0) / h : (y1 - y) / h, dx = sw * amp * Math.pow(f, 1.4); roomPart(ctx, B, x0, y, x1 - x0, step, x0 + dx, y, x1 - x0, step); } });
  }

  /* The room's light: lamps glow and flicker, lightning floods in through the window (and throws its shape across the
     floor), and lights off or blackout bars darken the room. The first pass is behind the avatar, the second over them. */
  function drawLight(ctx, cfg, M, v, t, lamps, fl, room, over) {
    const S = v.iw / 1672, strength = cl(+cfg.lamps, 0, 2);
    if (!over) {
      (M.lamps || []).forEach((m, i) => { const x = m[0] * v.iw, y = m[1] * v.ih, rr = (m[2] || 0.05) * v.iw, f = lamps[i].f;
        if (f > 1) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = cl((f - 1) * 6 * strength, 0, 1); ctx.drawImage(glowSprite('rgba(255,170,80,0.55)'), x - rr * 1.6, y - rr * 1.6, rr * 3.2, rr * 3.2); ctx.restore(); }
        else if (f < 1) { ctx.save(); const k = cl(1 - f, 0, 1), g = ctx.createRadialGradient(x, y, 0, x, y, rr * 1.7); g.addColorStop(0, `rgba(10,6,4,${0.9 * k})`); g.addColorStop(0.45, `rgba(10,6,4,${0.6 * k})`); g.addColorStop(1, 'rgba(10,6,4,0)'); ctx.fillStyle = g; ctx.fillRect(x - rr * 1.7, y - rr * 1.7, rr * 3.4, rr * 3.4); ctx.restore(); }
        if (strength > 1) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (strength - 1) * 0.6 * Math.min(1, f); ctx.drawImage(glowSprite('rgba(255,160,70,0.5)'), x - rr * 2, y - rr * 2, rr * 4, rr * 4); ctx.restore(); }
      });
      return;
    }
    // Everything off: the room goes dark apart from the window
    const avgLamp = lamps.length ? lamps.reduce((a, x) => a + Math.min(1, x.f), 0) / lamps.length : 1, dark = Math.max(1 - room, (1 - avgLamp) * 0.55);
    if (dark > 0.01) { ctx.save(); ctx.beginPath(); ctx.rect(-10, -10, v.iw + 20, v.ih + 20); if (M.glass) { const Q = M.glass.map(m => P(m, v)); ctx.moveTo(Q[0][0], Q[0][1]); for (let k = 3; k >= 1; k--) ctx.lineTo(Q[k][0], Q[k][1]); ctx.closePath(); } ctx.fillStyle = `rgba(4,6,14,${cl(dark, 0, 0.85)})`; ctx.fill('evenodd'); ctx.restore(); }
    // Lightning lights the room from the window
    if (fl.e > 0.01 && M.glass) roomLight(ctx, M.glass.map(m => P(m, v)), v, [[150, 165, 240], [110, 125, 200], [80, 90, 160]], [0.3, 0.13, 0.05], fl.e, 0.5 * cl(fl.e, 0, 1.2), null);
    // Whatever is going on outside lights the room too (the avatar carries on regardless)
    if (v.EL && M.glass && v.EL.glow.length) { let e = 0, n = 0; const c = [0, 0, 0]; v.EL.glow.forEach(([rgb, x]) => { if (x <= 0) return; e += x; n++; rgb.forEach((q, i) => { c[i] += q * x; }); });
      if (e > 0.015) { if (v.maps) { const Q = M.glass.map(m => P(m, v)), G = v.EL.glow.filter(g => g[1] > 0).map(g => [g[0], g[1]]).sort((p, q) => q[1] - p[1]); for (let i = 3; i < G.length; i++) G[0][1] += G[i][1];   /* each colour's own kept picture (lights add up the same either way, to within a level); past three at once, the faintest are counted in with the strongest */
          G.slice(0, 3).forEach(([rgb, x]) => { if (x > 0.004) roomLight(ctx, Q, v, [rgb, rgb, rgb], [0.32, 0.14, 0.05], x, cl(0.5 * x, 0, 1), rgb); }); }
        else windowGlow(ctx, M.glass.map(m => P(m, v)), v, c.map(q => q / e), e); } }
    void S;
  }

  const flCache = { key: '', c: null };
  function floorLight(Q, v) { const key = JSON.stringify(Q) + v.iw; if (flCache.key === key) return flCache.c; const k = 1 / 10, c = mk(v.iw * k, v.ih * k), g = c.getContext('2d');
    const cx = (Q[0][0] + Q[1][0]) / 2, sk = (cx - v.iw * 0.5) * 0.85, fy = v.ih * 0.84, poly = [[Q[3][0] - sk * 0.15, fy], [Q[2][0] - sk * 0.15, fy], [Q[2][0] - sk * 1.05, v.ih * 1.04], [Q[3][0] - sk * 1.05, v.ih * 1.04]];
    g.scale(k, k); const gr = g.createLinearGradient(0, fy, 0, v.ih); gr.addColorStop(0, 'rgba(185,195,255,0.15)'); gr.addColorStop(0.35, 'rgba(185,195,255,0.6)'); gr.addColorStop(1, 'rgba(185,195,255,0.35)'); g.fillStyle = gr; pathOf(g, poly); g.fill();
    // Soften it by shrinking and growing it again
    const s2 = mk(c.width / 3, c.height / 3), g2 = s2.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(c, 0, 0, s2.width, s2.height); g.setTransform(1, 0, 0, 1, 0, 0);   // (shrunk with the canvas's best resize: the plain one skipped pixels, which left the slanting edges of the light on the floor stepped like a staircase) g.clearRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(s2, 0, 0, c.width, c.height);
    flCache.key = key; flCache.c = c; return c; }
  /* ---------- Your avatar: their own video, keyed or see-through, lit to sit in the room ---------- */
  const avBuf = {};
  const buf = (k, w, h) => { let c = avBuf[k]; if (!c || c.width !== Math.ceil(w) || c.height !== Math.ceil(h)) { c = avBuf[k] = mk(w, h); } return c; };
  // A scratch picture whose pixels are read back every frame (the one pass lighting below): kept on the processor wherever it is made
  const bufR = (k, w, h) => { let c = avBuf[k]; if (!c || c.width !== Math.ceil(w) || c.height !== Math.ceil(h)) { c = avBuf[k] = mk(w, h); c.getContext('2d', { willReadFrequently: true }); } return c; };
  function avatarRect(cfg, v) { const A = cfg.avatar, inf = avInfo(A); if (!A || !inf) return null; const fw = inf.fw || inf.w, fh = inf.fh || inf.h, h = cl(+A.h || 1, 0.05, 3) * v.ih, w = h * fw / fh;
    const ax = isFinite(+A.x) && A.x !== null && A.x !== '' ? +A.x : 0.5, ay = isFinite(+A.y) && A.y !== null && A.y !== '' ? +A.y : 0.5;   // a damaged or half made avatar still sits in the middle
    return { x: ax * v.iw - w / 2, y: ay * v.ih - h / 2, w, h, fw, fh, box: inf.box || [0, 0, fw, fh] }; }
  /* His lighting in one pass over his pixels (the preview; November 2026, the speed programme).

     Lit with the canvas's own tools he took up to 28 passes over a picture nearly the size of the frame: a copy of his
     outline, the grade (three), each rim of light (four), the dimming, each wash from the window (three), his shadow.
     Two of those tools (keep only what is inside, colour only what is inside) are the slowest a processor canvas has, and
     with the plane burning outside the lighting alone was 24 ms of a frame. Here the same sums are done once for each
     pixel he covers, in the order the canvas did them and with its arithmetic (colours carried multiplied by their
     see-through, added light clamped at white), so the picture is the same to within the rounding of one level:
     about 2.5 ms whatever the light is doing. Exports keep the canvas's tools (their pictures often live on the
     graphics card, where reading pixels back is the slow thing), so an export is exactly what it was.

     o: grade { ga, K, M } or null, rims [[rgb, dx, dy, k]], fills [[rgb, alpha]] (colour laid over him), washes
     [{ rgb, A0, A1, A2, x0, y0, x1, y1 }] (light fading across him).
     Hands back the box his pixels are in. */
  const LJ = { w: 0, h: 0, ra: null, rz: null, ei: new Int32Array(1 << 15), ev: new Uint32Array(1 << 15), L0: new Uint8Array(256), L1: new Uint8Array(256), L2: new Uint8Array(256), QT: new Uint16Array(2 * 3 * 1024) };
  function litPass(a, ag, o) {
    const W = a.width, H = a.height, id = ag.getImageData(0, 0, W, H), d = id.data, d32 = new Uint32Array(d.buffer, d.byteOffset, W * H), rims = o.rims, nr = rims.length;
    if (LJ.w !== W || LJ.h !== H) { LJ.ra = new Int16Array(H); LJ.rz = new Int16Array(H); LJ.w = W; LJ.h = H; }
    const ra = LJ.ra, rz = LJ.rz;
    /* Each rim: where its shifted outline is read from (four neighbours, as the canvas reads a picture moved by part of a
       pixel) and how strong. His outline is read straight from the picture: pixels he fully covers keep it as they are
       written, and the ones on his edge (whose see-through a rim can change) are written at the end. */
    const RO = new Int32Array(3), RX = new Int32Array(3), RY = new Int32Array(3), RW = new Float64Array(12), RE = new Float64Array(3), RC = new Float64Array(9); let pad = 1;
    for (let i = 0; i < nr; i++) { const [rgb, dx, dy, k] = rims[i], ix = Math.floor(-dx), fx = -dx - ix, iy = Math.floor(-dy), fy = -dy - iy; RX[i] = ix; RY[i] = iy; RO[i] = iy * W + ix; RW[i * 4] = (1 - fx) * (1 - fy) / 255; RW[i * 4 + 1] = fx * (1 - fy) / 255; RW[i * 4 + 2] = (1 - fx) * fy / 255; RW[i * 4 + 3] = fx * fy / 255; RE[i] = 0.9 * Math.min(1, k); RC[i * 3] = rgb[0]; RC[i * 3 + 1] = rgb[1]; RC[i * 3 + 2] = rgb[2]; pad = Math.max(pad, Math.ceil(Math.abs(dx)) + 1, Math.ceil(Math.abs(dy)) + 1); }
    const R0 = RO[0] + 1, R1 = RO[1] + 1, R2 = RO[2] + 1, yLo = pad, yHi = H - pad, xLo = pad, xHi = W - pad;   // inside these a rim's four neighbours are all in the picture
    /* By the border of the picture, as the canvas does it: a moved picture is painted only on the pixels whose middle it
       reaches (so past its end there is none of it), and reading past its last pixel reads that pixel again */
    const far = (x, y, i) => { const [, dx, dy] = rims[i]; if (x + 0.5 < dx || x + 0.5 >= dx + W || y + 0.5 < dy || y + 0.5 >= dy + H) return 0; let sum = 0; for (let m = 0; m < 4; m++) { const X = Math.max(0, Math.min(W - 1, x + RX[i] + (m & 1))), Y = Math.max(0, Math.min(H - 1, y + RY[i] + (m >> 1))); sum += (d32[Y * W + X] >>> 24) * RW[i * 4 + m]; } return sum; };
    const g = o.grade, ga = g ? g.ga : 0, K0 = g ? g.K[0] : 0, K1 = g ? g.K[1] : 0, K2 = g ? g.K[2] : 0, M0 = g ? g.M[0] : 1, M1 = g ? g.M[1] : 1, M2 = g ? g.M[2] : 1, fills = o.fills, nf = fills.length;
    // a pixel he fully covers, away from his edge: the grade and the colours laid over him come to one scale and one shift a colour (looked up, when no light is washing across him)
    let S0 = g ? (1 - ga) * M0 : 1, S1 = g ? (1 - ga) * M1 : 1, S2 = g ? (1 - ga) * M2 : 1, O0 = K0 * ga * M0, O1 = K1 * ga * M1, O2 = K2 * ga * M2;
    const FA = new Float64Array(8); for (let i = 0; i < nf; i++) { const [F, af] = fills[i]; FA[i * 4] = af; FA[i * 4 + 1] = F[0]; FA[i * 4 + 2] = F[1]; FA[i * 4 + 3] = F[2]; S0 *= 1 - af; S1 *= 1 - af; S2 *= 1 - af; O0 = O0 * (1 - af) + F[0] * af; O1 = O1 * (1 - af) + F[1] * af; O2 = O2 * (1 - af) + F[2] * af; }
    const ws = o.washes, nw = ws.length, WP = new Float64Array(20), L0 = LJ.L0, L1 = LJ.L1, L2 = LJ.L2;
    for (let i = 0; i < nw; i++) { const w = ws[i], vx = w.x1 - w.x0, vy = w.y1 - w.y0, n2 = vx * vx + vy * vy || 1; WP[i * 10] = vx / n2; WP[i * 10 + 1] = vy / n2; WP[i * 10 + 2] = ((0.5 - w.x0) * vx + (0.5 - w.y0) * vy) / n2; WP[i * 10 + 3] = w.A0; WP[i * 10 + 4] = (w.A1 - w.A0) / 0.55; WP[i * 10 + 5] = w.A1; WP[i * 10 + 6] = (w.A2 - w.A1) / 0.45; WP[i * 10 + 7] = w.rgb[0]; WP[i * 10 + 8] = w.rgb[1]; WP[i * 10 + 9] = w.rgb[2]; }
    for (let c = 0; c < 256; c++) { L0[c] = Math.min(255, c * S0 + O0 + 0.5); L1[c] = Math.min(255, c * S1 + O1 + 0.5); L2[c] = Math.min(255, c * S2 + O2 + 0.5); }
    // a wash on a pixel he fully covers: how far each colour is taken towards white, looked up along the way the light fades (1024 steps)
    const QT = LJ.QT, UN = 1024; for (let n = 0; n < nw; n++) { const m = n * 10; for (let k = 0; k < UN; k++) { const u = (k + 0.5) / UN, sA = u < 0.55 ? WP[m + 3] + WP[m + 4] * u : WP[m + 5] + WP[m + 6] * (u - 0.55), t = (n * UN + k) * 3; QT[t] = WP[m + 7] * sA * 256 / 255 + 0.5; QT[t + 1] = WP[m + 8] * sA * 256 / 255 + 0.5; QT[t + 2] = WP[m + 9] * sA * 256 / 255 + 0.5; } }
    let x0 = W, y0 = H, x1 = -1, y1 = -1, ne = 0, ei = LJ.ei, ev = LJ.ev;
    const ux = WP[0] * UN, vx = WP[10] * UN;
    for (let y = 0, i = 0; y < H; y++) { let fa = -1, fz = -1, cont = false, c0 = 0, c1 = 0, c2 = 0; const inY = y >= yLo && y < yHi, ua = (WP[1] * y + WP[2]) * UN, ub = (WP[11] * y + WP[12]) * UN;
      for (let x = 0; x < W; x++, i++) { const p = d32[i], A = p >>> 24; if (!A) { cont = false; continue; }
        if (fa < 0) fa = x; fz = x;
        let edge = A !== 255; const inside = inY && x >= xLo && x < xHi;
        /* Is a rim's light on this pixel? Not if the four pixels each rim reads are all fully his. Going along a row the
           pair on the right this time is the pair on the left next time, so each rim costs two looks a pixel. */
        if (inside) { if (nr > 0) { const k = i + R0, t = d32[k] & d32[k + W], f = cont ? c0 : d32[k - 1] & d32[k - 1 + W]; c0 = t; if ((f & t) >>> 24 !== 255) edge = true; }
          if (nr > 1) { const k = i + R1, t = d32[k] & d32[k + W], f = cont ? c1 : d32[k - 1] & d32[k - 1 + W]; c1 = t; if ((f & t) >>> 24 !== 255) edge = true; }
          if (nr > 2) { const k = i + R2, t = d32[k] & d32[k + W], f = cont ? c2 : d32[k - 1] & d32[k - 1 + W]; c2 = t; if ((f & t) >>> 24 !== 255) edge = true; }
          cont = true; } else { cont = false; if (nr) edge = true; }
        if (!edge) { if (!nw) { d32[i] = 0xff000000 | (L2[(p >> 16) & 255] << 16) | (L1[(p >> 8) & 255] << 8) | L0[p & 255]; continue; }
          let r = L0[p & 255], gg = L1[(p >> 8) & 255], b = L2[(p >> 16) & 255];
          { let k = (ua + x * ux) | 0; k = (k < 0 ? 0 : k >= UN ? UN - 1 : k) * 3; r += ((255 - r) * QT[k]) >> 8; gg += ((255 - gg) * QT[k + 1]) >> 8; b += ((255 - b) * QT[k + 2]) >> 8; }
          if (nw > 1) { let k = (ub + x * vx) | 0; k = (UN + (k < 0 ? 0 : k >= UN ? UN - 1 : k)) * 3; r += ((255 - r) * QT[k]) >> 8; gg += ((255 - gg) * QT[k + 1]) >> 8; b += ((255 - b) * QT[k + 2]) >> 8; }
          d32[i] = 0xff000000 | (b << 16) | (gg << 8) | r; continue; }
        // on his edge: the same steps in the canvas's own order, colours multiplied by how much of the pixel he covers
        const a0 = A / 255; let al = a0, r = (p & 255) * a0, gg = ((p >> 8) & 255) * a0, b = ((p >> 16) & 255) * a0;
        if (g) { r = M0 * (r * (1 - ga) + K0 * ga * a0 + 255 * (1 - a0)) * a0; gg = M1 * (gg * (1 - ga) + K1 * ga * a0 + 255 * (1 - a0)) * a0; b = M2 * (b * (1 - ga) + K2 * ga * a0 + 255 * (1 - a0)) * a0; }
        for (let n = 0; n < nr; n++) { const k = i + RO[n], e = RE[n] * a0 * (1 - (inside ? (d32[k] >>> 24) * RW[n * 4] + (d32[k + 1] >>> 24) * RW[n * 4 + 1] + (d32[k + W] >>> 24) * RW[n * 4 + 2] + (d32[k + W + 1] >>> 24) * RW[n * 4 + 3] : far(x, y, n))); if (e > 0) { r = Math.min(255, r + RC[n * 3] * e); gg = Math.min(255, gg + RC[n * 3 + 1] * e); b = Math.min(255, b + RC[n * 3 + 2] * e); al = Math.min(1, al + e); } }
        for (let n = 0; n < nf; n++) { const af = FA[n * 4], k = af * al; r = r * (1 - af) + FA[n * 4 + 1] * k; gg = gg * (1 - af) + FA[n * 4 + 2] * k; b = b * (1 - af) + FA[n * 4 + 3] * k; }
        for (let n = 0; n < nw; n++) { const m = n * 10, u = WP[m] * x + WP[m + 1] * y + WP[m + 2], s = (u <= 0 ? WP[m + 3] : u >= 1 ? WP[m + 5] + WP[m + 6] * 0.45 : u < 0.55 ? WP[m + 3] + WP[m + 4] * u : WP[m + 5] + WP[m + 6] * (u - 0.55)) * a0, wr = WP[m + 7] * s, wg = WP[m + 8] * s, wb = WP[m + 9] * s; r += wr - wr * r / 255; gg += wg - wg * gg / 255; b += wb - wb * b / 255; al += s - s * al; }
        if (ne === ei.length) { const e2 = new Int32Array(ne * 2), v2 = new Uint32Array(ne * 2); e2.set(ei); v2.set(ev); ei = LJ.ei = e2; ev = LJ.ev = v2; }
        ei[ne] = i; ev[ne++] = (Math.min(255, al * 255 + 0.5) << 24) | (Math.min(255, b / al + 0.5) << 16) | (Math.min(255, gg / al + 0.5) << 8) | Math.min(255, r / al + 0.5); }
      ra[y] = fa; rz[y] = fz; if (fz >= 0) { if (fa < x0) x0 = fa; if (fz > x1) x1 = fz; if (y < y0) y0 = y; y1 = y; } }
    if (x1 < 0) return null;
    for (let n = 0; n < ne; n++) d32[ei[n]] = ev[n];
    ag.putImageData(id, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    return { x0, y0, x1, y1, ra, rz };
  }
  /* Laying him on: only where he is. The box he is in is nearly all of his picture (the desk runs the width of it, his
     head stands above the middle), but four pixels in ten of that box are empty, and laying on empty picture costs as
     much as full. The rows he is on, in bands, are made the only place the canvas may paint (each band a pixel wider
     than what is in it and reaching into the rows above and below, so nothing of him is shaved). */
  function bandClip(ctx, B, sx0, sy0, fx, fy, dx, dy) {
    const { ra, rz, y0, y1 } = B, hb = 6; ctx.beginPath();
    for (let y = y0; y <= y1; y += hb) { let xa = 1e9, xz = -1; const ye = Math.min(y1, y + hb - 1); for (let k = Math.max(y0, y - 2); k <= Math.min(y1, ye + 2); k++) if (rz[k] >= 0) { if (ra[k] < xa) xa = ra[k]; if (rz[k] > xz) xz = rz[k]; } if (xz < 0) continue;
      ctx.rect(dx + (xa - 2 - sx0) * fx, dy + (y - (y === y0 ? 2 : 0) - sy0) * fy, (xz - xa + 5) * fx, (ye - y + 1 + (y === y0 ? 2 : 0) + (ye === y1 ? 2 : 0)) * fy); }
    ctx.clip();
  }
  /* When drawing and lighting him is a heavy part of a frame (over 5 ms: his laptop, not a fast desktop), the playing
     preview makes his picture afresh thirty times a second and lays the same picture on for the frame between: the room,
     the rain and whatever is happening outside still move sixty times a second, and the frame that only lays him on
     has time to spare, which is when the next step of the still part is painted. A video avatar's pictures are thirty a
     second to begin with, so its lit picture is always kept for the frame between. Nothing of this in paused frames
     or exports. */
  const HIM = { key: '', B: null, wall: false, ema: 0, n: 0, half: false, kept: 0, frame: 0 };
  function himPlan(cfg, v, tAv) { const A = cfg.avatar; if (!A) return null; const isChar = A.kind === 'char', tq = v.moving && (HIM.half || !isChar) ? Math.floor(tAv * 30 + 1e-6) / 30 : tAv;
    const key = [A.kind || '', A.id || '', tq.toFixed(4), Math.round((v.px0 || 0) * 1e4), v.iw, v.ih, A.x, A.y, A.h, A.mirror ? 1 : 0, A.grade, A.warm, A.cool, isChar && typeof Character !== 'undefined' ? Character.ticks : typeof Media !== 'undefined' ? Media.tick : 0].join('|');
    return { tq, key, reuse: v.moving && key === HIM.key && !!HIM.B }; }
  /* His desk carried on to the edges of the picture. Sat back in the room (smaller than full size) its cut ends showed; a
     column of it from just inside each end is drawn out sideways. Where the ends are is read once for a size. */
  const DESK = { k: '', e: null };
  function deskOut(ctx, a, ag, cw, ch, bx, by, bw, bh, key) { const w = Math.floor(cw), h = Math.floor(ch), k = key + '|' + w + '|' + h; if (DESK.k !== k || !DESK.e) { DESK.k = k; DESK.e = null; try {
      const col = x => ag.getImageData(x, 0, 1, h).data, m = col(w >> 1); let b = h - 1; while (b > h * 0.6 && m[b * 4 + 3] < 250) b--; const y0 = b - Math.round(h * 0.03), row = ag.getImageData(0, y0, w, 1).data; let l = 0, r = w - 1; while (l < w && row[l * 4 + 3] < 200) l++; while (r > l && row[r * 4 + 3] < 200) r--;   /* (his pictures may not be in yet: looked for again next time) */
      if (b > h * 0.6 && r - l > w * 0.6) { const ins = Math.max(3, Math.round(w * 0.014)), top = x => { const c = col(x); let y = y0; while (y > 0 && c[y * 4 + 3] > 200) y--; return y + 1; }; l += ins; r -= ins; const yl = top(l), yr = top(r); if (yl > h * 0.5 && yr > h * 0.5) DESK.e = { l, r, yl, yr }; } } catch (e) { } }
    const e = DESK.e; if (!e) return; const fx = bw / cw, fy = bh / ch, far2 = 4000; ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(a, e.l, e.yl, 1, h - e.yl, bx + e.l * fx - far2, by + e.yl * fy, far2 + fx, (h - e.yl) * fy); ctx.drawImage(a, e.r, e.yr, 1, h - e.yr, bx + e.r * fx, by + e.yr * fy, far2, (h - e.yr) * fy); ctx.restore(); }
  function drawAvatar(ctx, cfg, v, tAv, lamps, fl, room, M) {
    const A = cfg.avatar; if (!A) return; const R = avatarRect(cfg, v); if (!R) return; const isChar = A.kind === 'char', plan = v.him || null, reuse = !!(plan && plan.reuse); if (plan) tAv = plan.tq;
    const fr = isChar ? null : typeof Media !== 'undefined' ? Media.frame(A.id, cl(tAv, 0, 1e6)) : null; if (!fr && !isChar) return;
    const kx = R.w / R.fw, ky = R.h / R.fh, bx = R.x + R.box[0] * kx, by = R.y + R.box[1] * ky, bw = (R.box[2] - R.box[0]) * kx, bh = (R.box[3] - R.box[1]) * ky, flip = !!A.mirror, fast = !!v.fast;
    // Work at the size it appears on screen so the extra passes stay cheap (in the preview the size the room is at its closest, so his picture is not made again as the camera breathes in and out)
    const px = fast ? v.px0 || v.px || v.s : v.px || v.s, sc = Math.min(1, 1100 / Math.max(1, bh * px)) * (v.moving ? 0.6 : 1),   /* while the preview plays he is lit at a little over half the size; paused and in exports, full */ cw = Math.max(2, bw * px * sc), ch = Math.max(2, bh * px * sc), a = fast ? bufR('aj', cw, ch) : buf('a', cw, ch), ag = a.getContext('2d');
    const t0 = plan ? performance.now() : 0;
    if (!reuse) { ag.setTransform(1, 0, 0, 1, 0, 0); ag.clearRect(0, 0, a.width, a.height); if (flip) { ag.translate(cw, 0); ag.scale(-1, 1); } if (isChar) { const b = R.box; ag.scale(cw / (b[2] - b[0]), ch / (b[3] - b[1])); ag.translate(-b[0], -b[1]); ag.imageSmoothingQuality = v.moving ? 'low' : 'high';   /* playing, his pictures are already within a sixteenth of the size they are drawn at: the plain resize is the same picture */ Character.drawRig(ag, charCfg(), cl(tAv, 0, 1e6)); } else ag.drawImage(fr, 0, 0, cw, ch); ag.setTransform(1, 0, 0, 1, 0, 0); mark('him: drawn', ag); }
    const grade = cl(A.grade == null ? 0.6 : +A.grade, 0, 1), warm = cl(A.warm == null ? 0.5 : +A.warm, 0, 1), cool = cl(A.cool == null ? 0.45 : +A.cool, 0, 1), shadow = cl(A.shadow == null ? 0.5 : +A.shadow, 0, 1);
    const lampAvg = lamps.length ? lamps.reduce((s, x) => s + Math.min(1.2, x.f), 0) / lamps.length : 1, dim = Math.min(room, lerp(1, lampAvg, 0.6));
    /* The lights on him, as a list, in the order they are laid on: rims (a thin edge of colour on the side facing a light:
       his outline in that colour less the same outline moved a little), colours laid over him (the flash on a video
       avatar, the dimming), washes (light fading across him from the window side). One pass over his pixels reads the
       list in the preview; the canvas's own tools do the same in exports. */
    const rims = [], fills = [], washes = []; let wdir = null, se = 0;
    if (isChar) {
      /* His character is lit from where the lights really are: the window (lightning, whatever is going on outside, the
         cool night) on one side, the lamps on the other. Thin rims only on the side facing each light, a flash that is
         brightest on the window side and fades across him, and his shadow thrown on the wall away from the window. */
      const cx = bx + bw / 2, cy = by + bh * 0.4, Gl = M && M.glass ? M.glass.map(m => P(m, v)) : null;
      wdir = Gl ? (() => { const wx = Gl.reduce((a2, q) => a2 + q[0], 0) / 4, wy = Gl.reduce((a2, q) => a2 + q[1], 0) / 4, dx = wx - cx, dy = wy - cy, n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; })() : [1, -0.2];
      const Ls = (M && M.lamps || []).map((m, i) => [m[0] * v.iw, m[1] * v.ih, Math.min(1.2, lamps[i] ? lamps[i].f : 1)]), lw = Ls.reduce((a2, q) => a2 + q[2], 0);
      const ldir = lw > 0 ? (() => { const lx = Ls.reduce((a2, q) => a2 + q[0] * q[2], 0) / lw, ly = Ls.reduce((a2, q) => a2 + q[1] * q[2], 0) / lw, dx = lx - cx, dy = ly - cy, n = Math.hypot(dx, dy) || 1; return [dx / n, dy / n]; })() : [-wdir[0], wdir[1]];
      let glow = null; if (v.EL && v.EL.glow && v.EL.glow.length) { let e = 0; const c = [0, 0, 0]; v.EL.glow.forEach(([rgb, x]) => { if (x <= 0) return; e += x; rgb.forEach((q, i) => { c[i] += q * x; }); }); if (e > 0.015) glow = { c: c.map(q => Math.round(q / e)), e }; }
      const fe = cl(fl.e, 0, 1.2), d = Math.max(1.5, cw * 0.006);
      rims.push([[255, 170, 90], -ldir[0] * d, -ldir[1] * d, warm * 0.55 * cl(lampAvg, 0, 1.2) * room]);
      rims.push([[140, 165, 255], -wdir[0] * d, -wdir[1] * d, cool * 0.4 + fe * 0.9]);
      if (glow) rims.push([glow.c, -wdir[0] * d * 1.4, -wdir[1] * d * 1.4, cl(glow.e, 0, 1) * 0.8]);
      if (dim < 0.99) fills.push([[4, 6, 14], cl((1 - dim) * 0.85, 0, 0.85)]);
      const wash = (rgb, k) => { if (k > 0.01) washes.push({ rgb, A0: cl(0.55 * k, 0, 0.75), A1: cl(0.18 * k, 0, 0.4), A2: cl(0.04 * k, 0, 0.2), x0: cw / 2 + wdir[0] * cw * 0.55, y0: ch * 0.4 + wdir[1] * ch * 0.55, x1: cw / 2 - wdir[0] * cw * 0.55, y1: ch * 0.4 - wdir[1] * ch * 0.55 }); };
      wash([175, 190, 255], fe); if (glow) wash(glow.c, cl(glow.e, 0, 1) * 0.7);
      se = Math.max(fe, glow ? cl(glow.e, 0, 1) * 0.6 : 0);   // his shadow on the wall, away from the window, while the window is lit
    } else {
      const d = Math.max(2, cw * 0.012);
      rims.push([[255, 170, 90], d, d * 0.25, warm * 0.7 * cl(lampAvg, 0, 1.2)]);
      rims.push([[130, 160, 255], -d, d * 0.15, cool * 0.6 + cl(fl.e, 0, 1.2) * 0.8]);
      if (fl.e > 0.01) fills.push([[170, 185, 255], 0.28 * cl(fl.e, 0, 1)]);
      if (dim < 0.99) fills.push([[4, 6, 14], cl((1 - dim) * 0.85, 0, 0.85)]);
    }
    const gradeO = grade > 0 ? { ga: 0.4 * grade, K: [28, 20, 34], M: [1, Math.round(lerp(255, 226, grade)) / 255, Math.round(lerp(255, 200, grade)) / 255] } : null, wall = isChar && se > (v.moving ? 0.05 : 0.02);   // (playing, a shadow under 4 in a hundred strong is left out: it cannot be seen and costs as much as a dark one)
    const wallAt = () => { const ox = -wdir[0] * bw * 0.11, oy = -wdir[1] * bh * 0.06 - bh * 0.01; return [bx + ox - bw * 0.02, by + oy - bh * 0.02, bw * 1.04, bh * 1.04, cl(0.7 * se, 0, 0.7)]; };
    const floor = () => { if (shadow > 0) { ctx.save(); const cx = bx + bw / 2, cy = by + bh * 0.985, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, bw * 0.6); g.addColorStop(0, `rgba(0,0,0,${0.55 * shadow})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.translate(cx, cy); ctx.scale(1, 0.16); ctx.translate(-cx, -cy); ctx.fillStyle = g; ctx.fillRect(cx - bw * 0.6, cy - bw * 0.6, bw * 1.2, bw * 1.2); ctx.restore(); } };   // a soft shadow on the floor under the desk
    if (fast) {
      let sb = null, B = null;
      if (reuse) { B = HIM.B; sb = wall && HIM.wall ? buf('shj', a.width, a.height) : null; HIM.kept = HIM.frame; }
      else { if (wall) { sb = buf('shj', a.width, a.height); const sg = sb.getContext('2d'); sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = 'copy'; sg.drawImage(a, 0, 0); sg.globalCompositeOperation = 'source-atop'; sg.fillStyle = 'rgb(3,5,14)'; sg.fillRect(0, 0, a.width, a.height); sg.globalCompositeOperation = 'source-over'; }   // his outline, dark, for the shadow on the wall (taken before he is lit)
      B = litPass(a, ag, { grade: gradeO, rims: rims.filter(r => r[3] > 0.01), fills, washes }); mark('him: lit', ag); if (DBG.grab) DBG.shot = ag.getImageData(0, 0, a.width, a.height);
        if (plan) { HIM.key = B ? plan.key : ''; HIM.B = B ? { x0: B.x0, y0: B.y0, x1: B.x1, y1: B.y1, ra: B.ra.slice(), rz: B.rz.slice() } : null; HIM.wall = !!sb;
          if (v.moving && isChar && !DBG.on) { const ms = performance.now() - t0; HIM.ema = HIM.n++ < 6 ? ms : HIM.ema * 0.9 + ms * 0.1; if (HIM.n > 12) { if (!HIM.half && HIM.ema > 5) HIM.half = true; else if (HIM.half && HIM.ema < 3.3) HIM.half = false; } } } }
      if (!B) return;
      // only the part of the picture he is in is laid on (the rest is empty, and laying on empty picture costs as much as full)
      const sx = Math.max(0, B.x0 - 2), sy = Math.max(0, B.y0 - 2), sw = Math.min(a.width, B.x1 + 3) - sx, sh = Math.min(a.height, B.y1 + 3) - sy;
      if (wall && sb) { const W4 = wallAt(), fx = W4[2] / cw, fy = W4[3] / ch; ctx.save(); bandClip(ctx, B, 0, 0, fx, fy, W4[0], W4[1]); ctx.globalAlpha = W4[4]; if (v.moving) ctx.imageSmoothingEnabled = false;   /* playing: a flat dark shape behind him for the length of a flash, laid on without smoothing (a quarter of the cost) */ ctx.drawImage(sb, sx, sy, sw, sh, W4[0] + sx * fx, W4[1] + sy * fy, sw * fx, sh * fy); ctx.restore(); mark('him: shadow on the wall', ctx); }
      floor(); const fx = bw / cw, fy = bh / ch; ctx.save(); bandClip(ctx, B, 0, 0, fx, fy, bx, by); ctx.drawImage(a, sx, sy, sw, sh, bx + sx * fx, by + sy * fy, sw * fx, sh * fy); ctx.restore(); if (isChar) deskOut(ctx, a, ag, cw, ch, bx, by, bw, bh, (A.puppet || '') + R.box.join()); mark('him: laid on', ctx); return;
    }
    // Exports: the same lights with the canvas's own tools. Match the room: darker and a touch warmer in the shadows, then the edges catch the lamps and the window
    const m0 = buf('m', cw, ch), mg0 = m0.getContext('2d'); mg0.setTransform(1, 0, 0, 1, 0, 0); mg0.globalCompositeOperation = 'copy'; mg0.drawImage(a, 0, 0); mg0.globalCompositeOperation = 'source-over';
    if (gradeO) { ag.globalCompositeOperation = 'source-atop'; ag.fillStyle = `rgba(28,20,34,${0.4 * grade})`; ag.fillRect(0, 0, cw, ch); ag.globalCompositeOperation = 'multiply'; ag.fillStyle = `rgb(255,${Math.round(lerp(255, 226, grade))},${Math.round(lerp(255, 200, grade))})`; ag.fillRect(0, 0, cw, ch); ag.globalCompositeOperation = 'destination-in'; ag.drawImage(m0, 0, 0); }
    ag.globalCompositeOperation = 'source-over';
    /* A rim: his outline less the same outline moved, then coloured (colouring what is left, "source-atop", is a quick tool;
       colouring the whole outline first needed "source-in", one of the two slow ones, for the same picture) */
    rims.forEach(([rgb, dx, dy, k], i) => { if (k <= 0.01) return; const m = buf('r' + i, cw, ch), mg = m.getContext('2d'); mg.setTransform(1, 0, 0, 1, 0, 0); mg.globalCompositeOperation = 'copy'; mg.drawImage(m0, 0, 0); mg.globalCompositeOperation = 'destination-out'; mg.drawImage(m0, dx, dy); mg.globalCompositeOperation = 'source-atop'; mg.fillStyle = `rgb(${rgb.join(',')})`; mg.fillRect(0, 0, cw, ch); mg.globalCompositeOperation = 'source-over';
      ag.save(); ag.globalCompositeOperation = 'lighter'; ag.globalAlpha = 0.9 * Math.min(1, k); ag.drawImage(m, 0, 0); ag.restore(); });
    fills.forEach(([rgb, af]) => { ag.save(); ag.globalCompositeOperation = 'source-atop'; ag.fillStyle = `rgba(${rgb.join(',')},${af})`; ag.fillRect(0, 0, cw, ch); ag.restore(); });
    washes.forEach(w => { const g2 = ag.createLinearGradient(w.x0, w.y0, w.x1, w.y1); g2.addColorStop(0, `rgba(${w.rgb.join(',')},${w.A0})`); g2.addColorStop(0.55, `rgba(${w.rgb.join(',')},${w.A1})`); g2.addColorStop(1, `rgba(${w.rgb.join(',')},${w.A2})`);
      const lb = buf('lit', cw, ch), lg = lb.getContext('2d'); lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'copy'; lg.fillStyle = g2; lg.fillRect(0, 0, cw, ch); lg.globalCompositeOperation = 'destination-in'; lg.drawImage(m0, 0, 0); lg.globalCompositeOperation = 'source-over';
      ag.save(); ag.globalCompositeOperation = 'screen'; ag.drawImage(lb, 0, 0); ag.restore(); });
    if (wall) { const sb = buf('sh', cw, ch), sg = sb.getContext('2d'), W4 = wallAt(); sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = 'copy'; sg.drawImage(m0, 0, 0); sg.globalCompositeOperation = 'source-atop'; sg.fillStyle = 'rgb(3,5,14)'; sg.fillRect(0, 0, cw, ch); sg.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.globalAlpha = W4[4]; ctx.drawImage(sb, W4[0], W4[1], W4[2], W4[3]); ctx.restore(); }
    mark('him: lit', ag); if (DBG.grab) DBG.shot = ag.getImageData(0, 0, a.width, a.height); floor(); ctx.drawImage(a, bx, by, bw, bh); if (isChar) deskOut(ctx, a, ag, cw, ch, bx, by, bw, bh, (A.puppet || '') + R.box.join()); mark('him: laid on', ctx);
  }
  function drawAvatarAlone(ctx, cfg, tAv, W, H) { if (!cfg.avatar) return; const v = { s: Math.min(W / 1920, H / 1080), ox: 0, oy: 0, iw: 1920, ih: 1080 }; v.ox = (W - 1920 * v.s) / 2; v.oy = (H - 1080 * v.s) / 2; ctx.save(); const base = ctx.getTransform ? Math.hypot(ctx.getTransform().a, ctx.getTransform().b) || 1 : 1; ctx.transform(v.s, 0, 0, v.s, v.ox, v.oy); v.px = v.s * base; drawAvatar(ctx, cfg, v, tAv, [], { e: 0 }, 1); ctx.restore(); }

  /* ---------- Picture frames as screens ---------- */
  const NAMES = { charts: 'Chart', timeline: 'Timeline', map: 'World map', flights: 'Flights', flyover: 'Map flyover', picto: 'Pictogram', news: 'Newspaper', story: 'Story', broll: 'B roll' };
  const raw = k => ({ charts: typeof Charts !== 'undefined' && Charts, timeline: typeof Timeline !== 'undefined' && Timeline, map: typeof MapMod !== 'undefined' && MapMod, flights: typeof Flights !== 'undefined' && Flights, flyover: typeof Flyover !== 'undefined' && Flyover, picto: typeof Picto !== 'undefined' && Picto, news: typeof News !== 'undefined' && News, story: typeof Story !== 'undefined' && Story, broll: typeof Broll !== 'undefined' && Broll })[k] || null;
  const modOf = k => { const m = raw(k); return m ? (typeof Layers !== 'undefined' ? Layers.wrap(m) : m) : null; };
  const showBufs = {};
  function showPicture(sh, t, look, w, h) {
    const key = sh.id + ':' + Math.round(w) + 'x' + Math.round(h); let c = showBufs[key]; if (!c) { if (Object.keys(showBufs).length > 24) Object.keys(showBufs).forEach(k => delete showBufs[k]); c = showBufs[key] = mk(w, h); }
    // A picture or headline only changes when it is edited, so it is drawn again only then
    const stamp = sh.kind === 'clip' ? null : [sh.kind, sh.text, sh.sub, sh.style, sh.asset, sh.fit, typeof Layers !== 'undefined' && sh.asset && Layers.assets[sh.asset] ? 1 : 0].join('|'); if (stamp && c.stamp === stamp) return c; c.stamp = stamp;
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    if (sh.kind === 'pic') { const a = sh.asset && typeof Layers !== 'undefined' && Layers.assets[sh.asset]; g.fillStyle = '#111'; g.fillRect(0, 0, w, h); if (a && a.bmp) { const k = sh.fit === 'fit' ? Math.min(w / a.w, h / a.h) : Math.max(w / a.w, h / a.h); g.drawImage(a.bmp, (w - a.w * k) / 2, (h - a.h * k) / 2, a.w * k, a.h * k); } }
    else if (sh.kind === 'text') { const paper = sh.style === 'paper'; g.fillStyle = paper ? '#e9e3d4' : '#101216'; g.fillRect(0, 0, w, h); const pad = w * 0.08, fw = w - pad * 2; let sz = Math.min(h * 0.22, w * 0.2); const words = String(sh.text || 'HEADLINE').split(/\s+/);
      const wrap = () => { g.font = paper ? `900 ${sz}px "Playfair Display", Georgia, serif` : `${sz}px Anton, Impact, sans-serif`; const lines = []; let cur = ''; words.forEach(wd => { const tr = cur ? cur + ' ' + wd : wd; if (g.measureText(tr).width > fw && cur) { lines.push(cur); cur = wd; } else cur = tr; }); if (cur) lines.push(cur); return lines; };
      let lines = wrap(); while ((lines.length * sz * 1.08 > h * (sh.sub ? 0.66 : 0.82) || lines.some(l => g.measureText(l).width > fw)) && sz > 8) { sz *= 0.92; lines = wrap(); }
      g.fillStyle = paper ? '#151515' : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const y0 = h / 2 - (lines.length - 1) * sz * 0.54 - (sh.sub ? h * 0.07 : 0); lines.forEach((l, i) => g.fillText(paper ? l : l.toUpperCase(), w / 2, y0 + i * sz * 1.08));
      if (sh.sub) { g.font = `500 ${Math.max(8, h * 0.06)}px Lora, Georgia, serif`; g.fillStyle = paper ? '#444' : '#f5c542'; g.fillText(sh.sub, w / 2, h - h * 0.14); }
      if (paper) { g.fillStyle = '#151515'; g.fillRect(pad, h * 0.08, fw, Math.max(1, h * 0.008)); } }
    else if (sh.kind === 'clip') { const M = modOf(sh.mod); if (M && sh.mcfg) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const d = (() => { try { return M.duration(sh.mcfg, look); } catch (e) { return 3; } })(), lt = Math.min(Math.max(0, t - (+sh.start || 0) + (+sh.inPt || 0)), Math.max(0, d - 1e-3));
      const k = Math.max(w / 1920, h / 1080); g.save(); g.translate((w - 1920 * k) / 2, (h - 1080 * k) / 2); g.scale(k, k); try { M.draw(g, lt, sh.mcfg, Object.assign({}, look || {}, { format: '16:9', preview: false, scheme: sh.mod === 'story' || sh.mod === 'broll' ? 'chalk' : (look && look.scheme) || 'saltire' }), 1920, 1080); } catch (e) { } g.restore(); } }
    return c;
  }
  // Maps a flat picture onto a frame that may be seen at an angle, as a grid of small triangles
  function warp(ctx, img, Q, n = 6) {
    const w = img.width, h = img.height, pt = (a, b) => onGlass(Q, a, b);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a0 = i / n, a1 = (i + 1) / n, b0 = j / n, b1 = (j + 1) / n, p00 = pt(a0, b0), p10 = pt(a1, b0), p01 = pt(a0, b1), p11 = pt(a1, b1);
      tri(ctx, img, [a0 * w, b0 * h], [a1 * w, b0 * h], [a0 * w, b1 * h], p00, p10, p01); tri(ctx, img, [a1 * w, b0 * h], [a1 * w, b1 * h], [a0 * w, b1 * h], p10, p11, p01); }
  }
  function tri(ctx, img, s0, s1, s2, d0, d1, d2) {
    // Grow the triangle a hair so neighbours overlap and no seams show
    const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3, gr = p => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * 0.6, p[1] + dy / l * 0.6]; };
    const D0 = gr(d0), D1 = gr(d1), D2 = gr(d2);
    ctx.save(); ctx.beginPath(); ctx.moveTo(D0[0], D0[1]); ctx.lineTo(D1[0], D1[1]); ctx.lineTo(D2[0], D2[1]); ctx.closePath(); ctx.clip();
    const den = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]); if (Math.abs(den) < 1e-6) { ctx.restore(); return; }
    const a = ((d1[0] - d0[0]) * (s2[1] - s0[1]) - (d2[0] - d0[0]) * (s1[1] - s0[1])) / den, b = ((d1[1] - d0[1]) * (s2[1] - s0[1]) - (d2[1] - d0[1]) * (s1[1] - s0[1])) / den;
    const c = ((d2[0] - d0[0]) * (s1[0] - s0[0]) - (d1[0] - d0[0]) * (s2[0] - s0[0])) / den, d = ((d2[1] - d0[1]) * (s1[0] - s0[0]) - (d1[1] - d0[1]) * (s2[0] - s0[0])) / den;
    ctx.transform(a, b, c, d, d0[0] - a * s0[0] - c * s0[1], d0[1] - b * s0[0] - d * s0[1]); ctx.drawImage(img, 0, 0); ctx.restore();
  }
  function drawShows(ctx, cfg, M, v, t, look) {
    const frames = M.frames || []; if (!frames.length) return;
    (cfg.shows || []).forEach(sh => { const fr = frames.find(f => f.id === sh.frame); if (!fr || !fr.p) return; const st = +sh.start || 0, en = st + Math.max(0.3, +sh.dur || 5); if (t < st || t > en) return;
      const fd = Math.min(0.35, (en - st) / 3), a = sm((t - st) / fd) * sm((en - t) / fd); if (a <= 0.003) return;
      const Q = fr.p.map(m => P(m, v)), wpx = Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]) * (v.px || v.s), hpx = Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]) * (v.px || v.s), k = Math.min(1, 720 / Math.max(wpx, hpx, 1));
      const img = showPicture(sh, t, look, Math.max(16, wpx * k * 1.5), Math.max(16, hpx * k * 1.5));
      // Frames seen nearly square on are laid on with one slant; only a frame in real perspective needs the triangle mesh
      const par = Math.hypot(Q[2][0] - (Q[1][0] + Q[3][0] - Q[0][0]), Q[2][1] - (Q[1][1] + Q[3][1] - Q[0][1]));
      ctx.save(); ctx.globalAlpha = a; if (par < 1.5) { ctx.save(); pathOf(ctx, Q); ctx.clip(); ctx.transform((Q[1][0] - Q[0][0]) / img.width, (Q[1][1] - Q[0][1]) / img.width, (Q[3][0] - Q[0][0]) / img.height, (Q[3][1] - Q[0][1]) / img.height, Q[0][0], Q[0][1]); ctx.drawImage(img, 0, 0); ctx.restore(); } else warp(ctx, img, Q, par < 14 ? 3 : 6);
      // The room's light falls on it too, unless it glows like a screen; and a faint sheen of glass
      const lit = !!sh.glow; pathOf(ctx, Q); ctx.fillStyle = lit ? 'rgba(10,12,30,0.08)' : 'rgba(14,10,18,0.45)'; ctx.fill();
      const g = ctx.createLinearGradient(Q[0][0], Q[0][1], Q[2][0], Q[2][1]); g.addColorStop(0, 'rgba(255,255,255,0.07)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.03)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fill(); ctx.restore();
      if (lit) { const cx = (Q[0][0] + Q[2][0]) / 2, cy = (Q[0][1] + Q[2][1]) / 2, rr = Math.max(Q[2][0] - Q[0][0], Q[2][1] - Q[0][1]); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18 * a; ctx.drawImage(glowSprite('rgba(170,190,255,0.6)'), cx - rr, cy - rr, rr * 2, rr * 2); ctx.restore(); } });
  }

  /* ---------- The PatterSquid neon sign on the wall under the window. It hums with the faintest flicker; every so often the
     squid blinks and slowly curls a tentacle. Drawn once per pose into its own picture, then laid on with its glow. ---------- */
  // The sign's four corners (top left, top right, bottom right, bottom left) as fractions of the room picture, so it can sit
  // at the same angle as the wall. By default it hangs in the top picture frame.
  const SIGN_Q = hasBuiltin && STUDIO_MARKS.sign ? STUDIO_MARKS.sign : [[0.38, 0.03], [0.45, 0.044], [0.45, 0.166], [0.38, 0.153]];
  const NEON0 = { on: true, x: 0.70, y: 0.651, s: 1, text: false, style: 'logo', q: SIGN_Q };
  // Older settings (the first neon, or a logo sign without corners) move to the new default spot in the top frame
  const neonOf = cfg => { const n = typeof cfg.neon === 'object' && cfg.neon ? cfg.neon : {}; return Object.assign({}, NEON0, n.style && (n.q || n.style === 'neon') ? n : { on: n.on !== false }); };
  const quadOf = (N, v) => N.q.map(m => P(m, v));
  const qCentre = q => [q.reduce((a, p) => a + p[0], 0) / 4, q.reduce((a, p) => a + p[1], 0) / 4];
  const qScale = (q, f) => { const c = qCentre(q); return q.map(p => [r4(c[0] + (p[0] - c[0]) * f), r4(c[1] + (p[1] - c[1]) * f)]); };
  // A quad a little inside a frame's corners
  const qInFrame = (fp, f = 0.84) => qScale(fp, f);
  const SQUID_H = 100;
  // The squid as tube lines, in units where it is 100 tall; curl (0..1) winds the tentacle tips in a little more
  function squidTubes(curl, k) {
    const T = [], dome = []; for (let i = 0; i <= 28; i++) { const a = Math.PI + i / 28 * Math.PI, rx = 27, ry = 30; dome.push([Math.cos(a) * rx, 32 + Math.sin(a) * ry * (a > Math.PI * 1.5 ? 1 : 1)]); }
    // the head: a dome narrowing into the body
    T.push([[-20, 54], [-25, 44], ...dome, [25, 44], [20, 54]]);
    const ten = (x0, dir, len, spread, ph, ck) => { const p = []; for (let i = 0; i <= 16; i++) { const u = i / 16; p.push([x0 + dir * spread * u * u * 34 + Math.sin(u * Math.PI * 1.4 + ph) * 3 * dir, 54 + u * len]); }
      const e = p[p.length - 1], q = p[p.length - 3], a0 = Math.atan2(e[1] - q[1], e[0] - q[0]), turn = (1.6 + 0.9 * ck) * dir, r0 = 6.5; for (let i = 1; i <= 12; i++) { const f = i / 12, a = a0 - dir * Math.PI / 2 + turn * f * Math.PI, r = r0 * (1 - f * 0.55); p.push([e[0] + Math.cos(a0 - dir * Math.PI / 2) * -r0 + Math.cos(a) * r, e[1] + Math.sin(a0 - dir * Math.PI / 2) * -r0 + Math.sin(a) * r]); } return p; };
    [[-20, -1, 30, 1.25, 0.3], [-11, -1, 39, 0.55, 1.1], [-4, -1, 44, 0.3, 0.4], [4, 1, 44, 0.3, 0.9], [11, 1, 39, 0.55, 0.7], [20, 1, 30, 1.25, 1.6]].forEach(([x0, d0, ln, sp, ph], i) => T.push(ten(x0, d0, ln, sp, ph, curl * (k === i ? 1 : 0.15))));
    return T;
  }
  const neonCache = new Map();
  function neonSprite(N, px, curl, k, eyes) {
    const q = Math.round(curl * 24), key = [Math.round(px * 20), q, k, eyes, N.text ? 1 : 0].join(':'); let c = neonCache.get(key); if (c) return c;
    const sc = px, pad = 40 * sc, textW = N.text ? 330 * sc : 0, W = Math.ceil(80 * sc + textW + pad * 2), Hh = Math.ceil(SQUID_H * sc + pad * 2); c = mk(W, Hh); const g = c.getContext('2d');
    const tubes = squidTubes(q / 24, k), ox = pad + 40 * sc, oy = pad, path = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(ox + p[0] * sc, oy + p[1] * sc) : g.moveTo(ox + p[0] * sc, oy + p[1] * sc)); };
    const pass = (col, w, blur, a) => { g.save(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w * sc; g.lineCap = 'round'; g.lineJoin = 'round'; if (blur) { g.shadowColor = col; g.shadowBlur = blur * sc; } tubes.forEach(tp => { path(tp); g.stroke(); });
      if (eyes > 0) { [-11, 11].forEach(ex => { g.beginPath(); g.ellipse(ox + ex * sc, oy + 31 * sc, 5.5 * sc, 5.5 * sc * eyes + 0.6 * sc, 0, 0, TAU); g.stroke(); }); } else { [-11, 11].forEach(ex => { g.beginPath(); g.moveTo(ox + (ex - 5) * sc, oy + 32 * sc); g.quadraticCurveTo(ox + ex * sc, oy + 35 * sc, ox + (ex + 5) * sc, oy + 32 * sc); g.stroke(); }); }
      if (N.text) { g.font = `700 ${Math.round(46 * sc)}px Kalam, "Gochi Hand", cursive`; g.textBaseline = 'middle'; g.lineWidth = w * sc * 0.8; g.strokeStyle = col === '#ffffff' ? '#ffffff' : col.replace('#f2f6ff', '#5fb4ff'); g.shadowColor = g.strokeStyle; g.strokeText('PatterSquid', ox + 46 * sc, oy + 52 * sc); }
      g.restore(); };
    // tubes: soft wide glow, coloured tube, white-hot core
    pass('#9ec8ff', 9, 26, 0.55); pass('#f2f6ff', 4.2, 10, 0.9); pass('#ffffff', 1.6, 0, 0.95);
    if (neonCache.size > 60) neonCache.clear(); neonCache.set(key, c); c.ox = ox; c.oy = oy; return c;
  }
  // Where the sign sits and how big, in picture units (for drawing and for dragging it on the preview)
  const LOGO_D = 104;
  function neonBox(cfg, v) { const N = neonOf(cfg); if (N.style !== 'neon') { const Q = quadOf(N, v), xs = Q.map(p => p[0]), ys = Q.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, u: v.iw / 1920, logo: true, Q }; }
    const u = v.iw / 1920 * N.s, logo = false, w = ((logo ? LOGO_D + 14 : 80) + (N.text ? 330 : 0)) * u, h = (logo ? LOGO_D : SQUID_H) * u; return { x: N.x * v.iw - w / 2, y: N.y * v.ih - h / 2, w, h, u, logo }; }
  function drawNeon(ctx, cfg, v, t, L, room) {
    const N = neonOf(cfg); if (!N.on) return; const B = neonBox(cfg, v), px = B.u * (v.px || v.s);
    // Very subtle life: a blink every 10 to 15 seconds and a slow tentacle curl now and then, whole numbers per loop
    const nb = Math.max(1, Math.round(L / 12)), r = rng(616); let eyes = 1, curl = 0, k = 0;
    for (let i = 0; i < nb; i++) { const tb = (i + 0.2 + r() * 0.6) * L / nb, dt = pmod(t - tb, L); if (dt < 0.22) eyes = Math.min(eyes, Math.abs(1 - dt / 0.11)); const tc = pmod(t - tb - L / nb / 2, L), kk = [0, 5, 1, 4, 2, 3][i % 6]; if (tc < 2.4) { const c = Math.sin(tc / 2.4 * Math.PI); if (c > curl) { curl = c; k = kk; } } }
    if (B.logo) { drawLogoSign(ctx, N, B, eyes, t, L, room, px, cfg, v); return; }
    const spr = neonSprite(N, px, curl, k, eyes < 0.15 ? 0 : eyes), hum = 0.965 + 0.025 * Math.sin(t * TAU * 50) * 0 + 0.02 * wob(t, L, 77, [41, 67, 97]), lit = cl(room, 0, 1) * hum;
    const sx = B.x - spr.ox / px + 40 * B.u * 0, sy = B.y - spr.oy / px;
    // Its light on the wall and spilling down onto the floor
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.32 * lit; const cx = B.x + B.w * 0.45, cy = B.y + B.h * 0.5, rr = B.w * 0.75; ctx.drawImage(glowSprite('rgba(110,160,255,0.55)'), cx - rr, cy - rr * 0.8, rr * 2, rr * 1.6);
    ctx.globalAlpha = 0.18 * lit; ctx.drawImage(glowSprite('rgba(110,160,255,0.5)'), cx - rr * 1.1, B.y + B.h * 1.3 - rr * 0.25, rr * 2.2, rr * 0.5);
    ctx.globalAlpha = lit; ctx.drawImage(spr, sx, sy, spr.width / px, spr.height / px); ctx.restore();
  }

  // His own logo as a round lit sign, laid onto the wall at the wall's own angle (any four cornered shape), glowing onto the
  // wall, the frame round it and the shelf below, lit from within, and the squid blinking now and then
  const signBuf = {};
  function drawLogoSign(ctx, N, B, eyes, t, L, room, px, cfg, v) {
    const a = typeof Layers !== 'undefined' && Layers.assets[LOGO]; if (!a || !a.bmp) { ready(); return; }
    const Q = B.Q, [cx, cy] = qCentre(Q), side = Math.max(Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1])), hum = 0.975 + 0.02 * wob(t, L, 77, [41, 67, 97]); let lit = cl(room, 0, 1) * hum;
    if (!(side > 0.5 && side < 1e5 && isFinite(cx + cy))) return;                       // corners that make no sign
    // Light thrown out onto everything round it, and down onto whatever is below
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.42 * lit; ctx.drawImage(glowSprite('rgba(110,160,255,0.6)'), cx - side * 1.35, cy - side * 1.3, side * 2.7, side * 2.6);
    ctx.globalAlpha = 0.2 * lit; ctx.drawImage(glowSprite('rgba(140,180,255,0.5)'), cx - side * 0.95, cy + side * 0.55, side * 1.9, side * 0.8); ctx.restore();
    // Hung in a picture frame: the whole frame is lit by it, evenly, the white edge most of all (its own light added back
    // onto itself, tinted the logo's blue), fading off a little at the very outside so it sits in the room
    const fr = ((cfg && cfg.marks && cfg.marks.frames) || []).find(f => f.p && f.p.length === 4 && inPoly(f.p.map(m => P(m, v)), cx, cy));
    if (fr && v.B) { const FQ = fr.p.map(m => P(m, v)), xs = FQ.map(p => p[0]), ys = FQ.map(p => p[1]), fx0 = Math.max(0, Math.min(...xs) - 4), fy0 = Math.max(0, Math.min(...ys) - 4), fx1 = Math.min(v.iw, Math.max(...xs) + 4), fy1 = Math.min(v.ih, Math.max(...ys) + 4);
      ctx.save(); pathOf(ctx, FQ); ctx.clip(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 * lit; roomPart(ctx, v.B, fx0, fy0, fx1 - fx0, fy1 - fy0, fx0, fy0, fx1 - fx0, fy1 - fy0);
      ctx.globalAlpha = 1; ctx.fillStyle = `rgba(60,90,170,${0.22 * lit})`; ctx.fillRect(fx0, fy0, fx1 - fx0, fy1 - fy0); ctx.restore();
      // and a thin bright line where the light catches the frame's edge
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 * lit; ctx.strokeStyle = '#9fc0ff'; ctx.lineWidth = Math.max(0.6, side * 0.008); pathOf(ctx, FQ); ctx.stroke(); ctx.restore(); }
    // The disc itself, drawn flat at the size it shows, then laid onto the corners
    // (kept for the few brightness and blink steps it goes through, so it is not redrawn every frame)
    const n = Math.max(32, Math.min(640, Math.round(side * px * 1.25))); lit = Math.round(lit * 50) / 50; eyes = eyes > 0.995 ? 1 : Math.round(eyes * 20) / 20; const skey = n + ':' + lit + ':' + eyes; let c = signBuf.m && signBuf.m.get(skey);
    if (!c) { if (!signBuf.m || signBuf.m.size > 16) signBuf.m = new Map(); c = mk(n, n); signBuf.m.set(skey, c); const g = c.getContext('2d'), D = n;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); g.save(); g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 1, 0, TAU); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(a.bmp, 0, 0, n, n);
    if (eyes < 0.999) { const k = 1 - eyes, er = D * 0.048; [[0.412, 0.373], [0.585, 0.373]].forEach(([ex, ey]) => { const X = ex * D, Y = ey * D; g.save(); g.beginPath(); g.arc(X, Y, er * 1.08, 0, TAU); g.clip(); g.fillStyle = '#e4dfd9'; g.fillRect(X - er * 1.2, Y - er * 1.2, er * 2.4, er * 2.4 * k); g.strokeStyle = 'rgba(90,80,70,0.7)'; g.lineWidth = Math.max(0.6, er * 0.14); g.beginPath(); g.moveTo(X - er * 1.1, Y - er * 1.2 + er * 2.4 * k); g.lineTo(X + er * 1.1, Y - er * 1.2 + er * 2.4 * k); g.stroke(); g.restore(); }); }
    g.globalCompositeOperation = 'screen'; const gr = g.createRadialGradient(n / 2, n * 0.42, 0, n / 2, n / 2, n / 2); gr.addColorStop(0, `rgba(170,190,255,${0.16 * lit})`); gr.addColorStop(0.75, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(150,180,255,${0.35 * lit})`); g.fillStyle = gr; g.fillRect(0, 0, n, n);
    if (lit < 0.98) { g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(3,4,10,${cl((1 - lit) * 0.9, 0, 0.9)})`; g.fillRect(0, 0, n, n); }
    g.restore(); g.save(); g.globalAlpha = 0.6 * lit; g.strokeStyle = '#d4e3ff'; g.lineWidth = Math.max(1, n * 0.012); g.beginPath(); g.arc(n / 2, n / 2, n / 2 - g.lineWidth, 0, TAU); g.stroke(); g.restore(); }
    // A soft shadow where it stands off the wall, nudged down and to the right
    const sh = Q.map(p => [p[0] + side * 0.025, p[1] + side * 0.035]); ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = '#05070d'; ctx.beginPath(); for (let i = 0; i <= 32; i++) { const an = i / 32 * TAU, p = onGlass(sh, 0.5 + 0.5 * Math.cos(an), 0.5 + 0.5 * Math.sin(an)); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.fill(); ctx.restore();
    // Laid on with one smooth slant (no seams): across follows the top and bottom edges, down follows the two sides
    const ex = [(Q[1][0] - Q[0][0] + Q[2][0] - Q[3][0]) / 2, (Q[1][1] - Q[0][1] + Q[2][1] - Q[3][1]) / 2], ey = [(Q[3][0] - Q[0][0] + Q[2][0] - Q[1][0]) / 2, (Q[3][1] - Q[0][1] + Q[2][1] - Q[1][1]) / 2];
    ctx.save(); ctx.transform(ex[0] / n, ex[1] / n, ey[0] / n, ey[1] / n, cx - (ex[0] + ey[0]) / 2, cy - (ex[1] + ey[1]) / 2); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c, 0, 0); ctx.restore();
  }

  // While marking things up: outlines of everything the room knows about
  function guides(ctx, M, v) {
    const lw = 2 / v.s; ctx.save(); ctx.lineWidth = lw; ctx.font = `600 ${14 / v.s}px system-ui, sans-serif`; ctx.textBaseline = 'bottom';
    const lab = (s, x, y, c) => { ctx.fillStyle = c; ctx.fillText(s, x, y - 3 / v.s); };
    if (M.glass) { const Q = M.glass.map(m => P(m, v)); ctx.strokeStyle = '#4fd1ff'; ctx.setLineDash([8 / v.s, 6 / v.s]); pathOf(ctx, Q); ctx.stroke(); lab('Window glass', Q[0][0], Q[0][1], '#4fd1ff'); }
    ctx.setLineDash([]);
    (M.front || []).forEach(f => { if (!f.p) return; ctx.strokeStyle = '#ff6b6b'; pathOf(ctx, f.p.map(m => P(m, v))); ctx.stroke(); });
    (M.lamps || []).forEach(m => { ctx.strokeStyle = '#ffc94d'; ctx.beginPath(); ctx.arc(m[0] * v.iw, m[1] * v.ih, (m[2] || 0.05) * v.iw, 0, TAU); ctx.stroke(); lab('Lamp', m[0] * v.iw, m[1] * v.ih - (m[2] || 0.05) * v.iw, '#ffc94d'); });
    (M.frames || []).forEach(f => { if (!f.p) return; const Q = f.p.map(m => P(m, v)); ctx.strokeStyle = '#ff7ce0'; pathOf(ctx, Q); ctx.stroke(); lab(f.name || 'Frame', Q[0][0], Q[0][1], '#ff7ce0'); });
    (M.plants || []).forEach(m => { ctx.strokeStyle = '#6ee07a'; ctx.strokeRect(m[0] * v.iw, m[1] * v.ih, (m[2] - m[0]) * v.iw, (m[3] - m[1]) * v.ih); lab('Plant', m[0] * v.iw, m[1] * v.ih, '#6ee07a'); });
    (M.street || []).forEach(m => { ctx.strokeStyle = '#ff9b3d'; ctx.beginPath(); ctx.arc(m[0] * v.iw, m[1] * v.ih, 8 / v.s, 0, TAU); ctx.stroke(); });
    const road = (M.road || []).map(m => P(m, v)); if (road.length > 1) { ctx.strokeStyle = '#ff9b3d'; ctx.setLineDash([4 / v.s, 4 / v.s]); ctx.beginPath(); road.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.setLineDash([]); lab('Road', road[0][0], road[0][1], '#ff9b3d'); }
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1 / v.s; (M.lit || []).forEach(m => ctx.strokeRect(m[0] * v.iw, m[1] * v.ih, m[2] * v.iw, m[3] * v.ih));
    ctx.restore();
  }

  /* ---------- Finding things in a room picture: the window (the biggest patch of sky), lamps (bright warm blobs), and,
     out of the window, lit windows in the flats and street lamps. Runs once when a picture is added. ---------- */
  function inPoly(pts, x, y) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (((yi > y) !== (yj > y)) && x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi) c = !c; } return c; }
  function detect(bmp, glassIn) {
    const W = bmp.width, Hh = bmp.height, c = mk(W, Hh), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); const d = g.getImageData(0, 0, W, Hh).data;
    const comps = test => { const seen = new Uint8Array(W * Hh), out = [], q = new Int32Array(W * Hh);
      for (let i = 0; i < W * Hh; i++) { if (seen[i] || !test(i * 4)) continue; let h = 0, tl = 0; q[tl++] = i; seen[i] = 1; let n = 0, sx = 0, sy = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, mx = 0;
        while (h < tl) { const p = q[h++], x = p % W, y = (p - x) / W; n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; const k = p * 4, lum = d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11; if (lum > mx) mx = lum;
          const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < Hh - 1 ? p + W : -1]; for (const o of nb) if (o >= 0 && !seen[o] && test(o * 4)) { seen[o] = 1; q[tl++] = o; } }
        out.push({ n, cx: sx / n, cy: sy / n, x0, y0, x1, y1, mx }); } return out; };
    let glass = glassIn ? glassIn.map(m => [m[0] * W, m[1] * Hh]) : null;
    if (!glass) { const sky = comps(k => d[k + 2] > d[k] + 12 && d[k + 2] > 55).sort((a, b) => b.n - a.n)[0]; if (sky && sky.n > W * Hh * 0.01) glass = [[sky.x0, sky.y0], [sky.x1, sky.y0], [sky.x1, sky.y1], [sky.x0, sky.y1]]; }
    const warm = k => { const r = d[k], gg = d[k + 1], b = d[k + 2]; return r > 150 && gg > 95 && b < r * 0.82 && (r + gg) / 2 > b + 45; };
    const all = comps(warm), lit = [], street = [], lamps = [];
    all.forEach(o => { const inside = glass && inPoly(glass, o.cx, o.cy), w = o.x1 - o.x0 + 1, h = o.y1 - o.y0 + 1;
      if (inside) {
        if (o.mx > 225 && o.n >= 4 && o.n <= 90 && glass && o.cy > lerp(Math.min(...glass.map(p => p[1])), Math.max(...glass.map(p => p[1])), 0.55)) { street.push([r4(o.cx / W), r4(o.cy / Hh), r4(Math.max(4, Math.sqrt(o.n) * 1.6) / W)]); return; }
        if (o.n <= 70 && w <= 16 && h <= 16) { let sr = 0, sg = 0, sb = 0, sn = 0; for (let y = o.y0 - 2; y <= o.y1 + 2; y++) for (let x = o.x0 - 2; x <= o.x1 + 2; x++) { if (x < 0 || y < 0 || x >= W || y >= Hh) continue; if (x >= o.x0 && x <= o.x1 && y >= o.y0 && y <= o.y1) continue; const k = (y * W + x) * 4; if (warm(k)) continue; sr += d[k]; sg += d[k + 1]; sb += d[k + 2]; sn++; }
          const col = sn ? `rgba(${Math.round(sr / sn * 0.9)},${Math.round(sg / sn * 0.9)},${Math.round(sb / sn * 0.9)},0.96)` : ''; lit.push([r4(o.x0 / W), r4(o.y0 / Hh), r4(w / W), r4(h / Hh), col]); }
      } else if (o.n > 120 && o.mx > 235) lamps.push([r4(o.cx / W), r4(o.cy / Hh), r4(cl(Math.sqrt(o.n) * 4.5 / W, 0.025, 0.09))]);
    });
    return { glass: glass ? glass.map(p => [r4(p[0] / W), r4(p[1] / Hh)]) : null, lit: lit.slice(0, 400), street: street.slice(0, 12), lamps: lamps.slice(0, 10) };
  }

  /* ---------- Exports: which video pictures are needed ---------- */
  function mediaFor(cfg) { const ids = new Set(); if (cfg.avatar && cfg.avatar.id) ids.add(cfg.avatar.id); (cfg.shows || []).forEach(sh => { if (sh.kind !== 'clip') return; const M = modOf(sh.mod); if (M && M.mediaFor && sh.mcfg) (M.mediaFor(sh.mcfg) || []).forEach(x => ids.add(x)); }); return [...ids]; }
  function mediaAtAv(cfg, t, tAv) { const out = []; if (cfg.avatar && cfg.avatar.id) out.push([cfg.avatar.id, Math.max(0, tAv)]);
    (cfg.shows || []).forEach(sh => { if (sh.kind !== 'clip') return; const st = +sh.start || 0; if (t < st || t > st + (+sh.dur || 5)) return; const M = modOf(sh.mod); if (M && M.mediaAt && sh.mcfg) out.push(...(M.mediaAt(sh.mcfg, Math.max(0, t - st + (+sh.inPt || 0))) || [])); }); return out; }
  const mediaAt = (cfg, t) => mediaAtAv(cfg, t, t + (cfg.avatar ? +cfg.avatar.inPt || 0 : 0));
  const needsMap = cfg => (cfg.shows || []).some(sh => sh.kind === 'clip' && (sh.mod === 'map' || sh.mod === 'flights' || sh.mod === 'flyover'));
  // The vertical frame moves gently, the lightning flickers: tell the exporter when it should blend frames for motion blur
  function blurHint() { return 1; }

  /* ---------- Sound: thunder that rolls in just after each flash, cars going past outside, wind when it snows, and a clunk
     or buzz when the lights go. No rain. Worked out sample by sample so it lines up with the picture exactly. Saved as its
     own WAV file. ---------- */
  function soundData(cfg, segs, total, sr = 44100) {
    const S0 = cfg.sound || {}, vol = cl(S0.vol == null ? 0.8 : +S0.vol, 0, 1.5), L = loopOf(cfg);
    const loopIt = !segs && !cfg.avatar && !(+cfg.len > 0), tail = loopIt ? 2 : 0.5, N = Math.ceil((total + tail) * sr), Lc = new Float32Array(N), Rc = new Float32Array(N), r = rng(hash('snd' + cfg.weather));
    if (S0.on === false || vol <= 0) return { L: Lc.subarray(0, Math.ceil(total * sr)), R: Rc.subarray(0, Math.ceil(total * sr)), sr };
    // Wind, only when it snows
    if (cfg.weather === 'snow') { let brown = 0, brownR = 0, lp2 = 0; for (let i = 0; i < N; i++) { const t = i / sr, gust = 1 + 0.5 * wob(t, L, 71, [1, 2, 3]), w1 = r() * 2 - 1, w2 = r() * 2 - 1; brown = (brown + 0.02 * w1) * 0.996; brownR = (brownR + 0.02 * w2) * 0.996; lp2 += 0.04 * (brown - lp2); const wa = 0.5 * (0.6 + 0.4 * gust); Lc[i] += lp2 * wa; Rc[i] += (brownR * 0.6 + lp2 * 0.4) * wa; } }
    const add = (t0, fn, len, pan) => { const i0 = Math.floor(t0 * sr), n = Math.floor(len * sr), gl = Math.sqrt(1 - pan) * 0.9, gr = Math.sqrt(pan) * 0.9; for (let k = 0; k < n; k++) { const j = i0 + k; if (j < 0 || j >= N) continue; const v = fn(k / sr); Lc[j] += v * gl; Rc[j] += v * gr; } };
    // A car going by outside
    if (S0.cars !== false && cfg.outside !== false && ((cfg.marks && cfg.marks.road) || []).length >= 2) { const n = Math.max(1, Math.round(L / 15)), rc = rng(77); for (let k = 0; k < n; k++) { const st = (k + rc() * 0.6) * L / n, dur = 4 + rc() * 3, dir = rc() < 0.5 ? 1 : -1; for (let tt = st; tt < total + tail; tt += L) { let lp = 0; const nr = rng(hash('car' + k + tt));
          add(tt, x => { const u = x / dur, e = Math.sin(Math.PI * cl(u, 0, 1)) ** 2; lp += 0.08 * ((nr() * 2 - 1) - lp); return lp * e * 0.14; }, dur, dir > 0 ? 0.3 : 0.7); } } }
    // Thunder: a crack for the close ones, then a long rumble rolling round
    if (S0.thunder !== false) { const hits = []; flashTimes(cfg).forEach(f => { for (let tt = f.t; tt < total + tail; tt += L) hits.push({ t: tt, big: f.big, seed: f.seed }); }); (cfg.stings || []).forEach(s2 => { if (s2.k === 'thunder') hits.push({ t: +s2.start || 0, big: true, seed: hash(s2.id), pow: +s2.pow || 1 }); }); if (Ev) Ev.thunders(cfg).forEach(h => hits.push(h));
      hits.forEach(h => { const rr = rng(h.seed + 5), delay = h.big ? 0.15 + rr() * 0.5 : 0.8 + rr() * 1.4, len = 4 + rr() * 3, pw = (h.pow || 1) * (h.big ? 1 : 0.6); let b1 = 0, b2 = 0, l1 = 0, l2 = 0, c1 = 0, env = 0;
        add(h.t + delay, x => { const n = rr() * 2 - 1; b1 = (b1 + 0.03 * n) * 0.998; l1 += 0.02 * (b1 - l1); b2 = (b2 + 0.03 * (rr() * 2 - 1)) * 0.998; l2 += 0.06 * (b2 - l2); env += 0.0004 * ((0.4 + 0.6 * Math.abs(Math.sin(x * 2.1 + Math.sin(x * 0.7) * 3))) - env);
          const att = cl(x / 0.25, 0, 1), dec = Math.exp(-Math.max(0, x - 0.3) / (len * 0.45)), crack = h.big ? (c1 += 0.5 * (n - c1), c1 * Math.exp(-x / 0.12) * 0.6) : 0; return (l1 * 1.6 + l2 * 0.9) * att * dec * (0.6 + env) * 0.55 * pw + crack * 0.6 * pw; }, len + 1, 0.4 + rr() * 0.2); }); }
    // Stings: a clunk when the lights go, an electric buzz while they flicker
    (cfg.stings || []).forEach(s2 => { const st = +s2.start || 0, d = Math.max(0.2, +s2.dur || 1);
      if (s2.k === 'lightsoff' || s2.k === 'blackout') { add(st, x => Math.sin(TAU * 70 * x) * 0.35 * Math.exp(-x / 0.06), 0.3, 0.5); add(st + d, x => Math.sin(TAU * 90 * x) * 0.2 * Math.exp(-x / 0.05), 0.25, 0.5); }
      if (s2.k === 'flicker') { const rb = rng(hash(s2.id)); add(st, x => { const on = Math.sin(x * 47) > 0.15 ? 1 : 0; return (Math.sign(Math.sin(TAU * 100 * x)) * 0.5 + (rb() - 0.5) * 0.4) * 0.06 * on; }, d, 0.5); } });
    // Fireworks for Bonfire Night and Hogmanay: a whizz going up, a bang, a crackle falling away
    if (Dc && S0.outside !== false) Dc.sounds(cfg, L).forEach((f, j) => { for (let tt = f.t; tt < total + tail; tt += L) { const rr = rng(hash('fw' + j)), pan = 0.3 + rr() * 0.4, pw = 0.5 * f.size; let lp = 0, b = 0;
      add(tt, x => { const k = x / 0.9; lp += 0.3 * ((rr() * 2 - 1) - lp); return Math.sin(TAU * (1800 + 1400 * k) * x) * 0.04 * Math.sin(Math.PI * k) * pw + lp * 0.05 * k * pw; }, 0.9, pan);
      add(tt + 0.9 + 0.25 + rr() * 0.3, x => { b = (b + 0.2 * (rr() * 2 - 1)) * 0.97; return (b * 2.4 * Math.exp(-x / 0.18) + (rr() * 2 - 1) * 0.5 * Math.exp(-x / 0.04)) * pw; }, 1.4, pan);
      if (f.kind !== 'ring') add(tt + 1.4, x => (rr() < 0.012 ? (rr() * 2 - 1) * 0.6 : 0) * Math.exp(-x / 0.9) * pw, 1.8, pan); } });
    // Whatever is going on outside: the plane, the bangs, sirens, the seagull...
    if (Ev && S0.outside !== false && (cfg.events || []).length) Ev.sound(cfg, add, sr);
    // Join the end round to the start so a loop never clicks, then keep it all in range
    const M0 = Math.ceil(total * sr);
    if (loopIt) { const X = Math.min(Math.floor(2 * sr), N - M0); for (let i = 0; i < X; i++) { const f = i / X, a = Math.sin(f * Math.PI / 2), b = Math.cos(f * Math.PI / 2); Lc[i] = Lc[i] * a + Lc[M0 + i] * b; Rc[i] = Rc[i] * a + Rc[M0 + i] * b; } }
    const env = segs ? new Float32Array(M0) : null; if (env) segs.forEach(([a0, a1]) => { const i0 = Math.max(0, Math.floor(a0 * sr)), i1 = Math.min(M0, Math.ceil(a1 * sr)), f = Math.floor(0.15 * sr); for (let i = i0; i < i1; i++) env[i] = Math.max(env[i], Math.min(1, (i - i0) / f, (i1 - i) / f)); });
    for (let i = 0; i < M0; i++) { const e = env ? env[i] : 1; Lc[i] = Math.tanh(Lc[i] * vol * 1.6) * 0.9 * e; Rc[i] = Math.tanh(Rc[i] * vol * 1.6) * 0.9 * e; }
    return { L: Lc.subarray(0, M0), R: Rc.subarray(0, M0), sr };
  }
  function wav({ L, R, sr }) { const n = L.length, buf = new ArrayBuffer(44 + n * 4), dv = new DataView(buf), ws = (o, s2) => { for (let i = 0; i < s2.length; i++) dv.setUint8(o + i, s2.charCodeAt(i)); };
    ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); ws(8, 'WAVE'); ws(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, n * 4, true);
    for (let i = 0, o = 44; i < n; i++, o += 4) { dv.setInt16(o, Math.round(cl(L[i], -1, 1) * 32767), true); dv.setInt16(o + 2, Math.round(cl(R[i], -1, 1) * 32767), true); } return new Blob([buf], { type: 'audio/wav' }); }
  let playing = null;
  function listen(data) { if (playing) { try { playing.stop(); } catch (e) { } playing = null; return false; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false; const ac = new AC(), b = ac.createBuffer(2, data.L.length, data.sr); b.copyToChannel(data.L, 0); b.copyToChannel(data.R, 1); const s2 = ac.createBufferSource(); s2.buffer = b; s2.connect(ac.destination); s2.onended = () => { playing = null; ac.close(); }; s2.start(); playing = s2; return true; }

  /* ---------- The timeline: stings on the room, what each frame shows, and the avatar ---------- */
  const hooks = {};
  const STING_LEN = { thunder: 2.5, lightning: 1, flicker: 2, lightsoff: 3, blackout: 3 };
  const KINDS = [['pic', 'Picture'], ['text', 'Headline'], ['clip', 'Clip from a tab']];
  const frameName = (cfg, id) => { const f = ((cfg.marks || {}).frames || []).find(x => x.id === id); return f ? f.name || 'Frame' : 'Frame'; };
  const editor = { formIsScene: true,
    tracks(cfg, look) { const d = duration(cfg), T = [];
      if (cfg.avatar) { const inf = avInfo(cfg.avatar); T.push({ id: 'av', name: 'Avatar', colour: '#a03a6a', items: [{ id: 'AV', start: 0, end: inf ? Math.max(0.3, inf.dur - (+cfg.avatar.inPt || 0)) : d, label: '🎙 ' + (cfg.avatar.name || 'Avatar'), colour: '#a03a6a', move: false, trim: 'none', title: 'Your avatar video' }] }); }
      T.push({ id: 'room', name: 'Room', colour: '#4f6fd0', items: (cfg.stings || []).map(s2 => ({ id: 'S:' + s2.id, start: +s2.start || 0, end: (+s2.start || 0) + Math.max(0.2, +s2.dur || 1), label: (STINGS.find(x => x[0] === s2.k) || [, s2.k])[1], colour: s2.k === 'thunder' || s2.k === 'lightning' ? '#5b6fd8' : '#b0703a', move: true, trim: 'both', minLen: 0.2 })) });
      if (Ev) T.push({ id: 'out', name: 'Outside', colour: '#c0603a', items: (cfg.events || []).filter(e => Ev.LEN[e.k]).map(e => ({ id: 'X:' + e.id, start: +e.start || 0, end: (+e.start || 0) + Ev.durOf(e), label: e.k === 'spell' ? '💡 ' + (Ev.cleanWord(e.text) || 'Word') : Ev.nameOf(e.k), colour: Ev.TINT[e.k] || '#c0603a', move: true, trim: 'both', minLen: 1 })) });
      const fr = (cfg.marks && cfg.marks.frames) || []; fr.forEach(f => { const its = (cfg.shows || []).filter(sh => sh.frame === f.id); if (!its.length) return; T.push({ id: 'f:' + f.id, name: f.name || 'Frame', colour: '#b0458f', items: its.map(sh => ({ id: 'W:' + sh.id, start: +sh.start || 0, end: (+sh.start || 0) + Math.max(0.3, +sh.dur || 5), label: sh.kind === 'text' ? '“' + (sh.text || 'Headline') + '”' : sh.kind === 'clip' ? '🎞 ' + (NAMES[sh.mod] || 'Clip') : '🖼 ' + (sh.name || 'Picture'), colour: '#b0458f', move: true, trim: 'both', minLen: 0.3 })) }); });
      return T; },
    update(cfg, id, ch) { const [k, x] = id.split(':'); const it = k === 'S' ? (cfg.stings || []).find(q => q.id === x) : k === 'W' ? (cfg.shows || []).find(q => q.id === x) : k === 'X' ? (cfg.events || []).find(q => q.id === x) : null; if (!it) return; it.start = r2(Math.max(0, ch.start)); it.dur = r2(Math.max(k === 'X' ? 1 : 0.2, ch.end - ch.start)); },
    adds: [
      ...(Ev ? [{ label: 'Outside', title: 'Something happens out the window: a plane into the flats, a seagull, the polis, a UFO and more, at the playhead', choices: () => Ev.KINDS.map(([k, l]) => ({ label: l, key: k, icon: Ev.icon(k) })),
        fn(cfg, t, sel, ch) { const k = (ch && ch.key) || 'gull', e = { id: nid('x'), k, start: r2(Math.max(0, t)), dur: Ev.LEN[k] }; if (k === 'spell') e.text = 'BAWS'; cfg.events = cfg.events || []; cfg.events.push(e); return 'X:' + e.id; } }] : []),
      { label: 'Sting', title: 'Thunder, a flash of lightning, or the lights flickering or going off, at the playhead', choices: () => STINGS.map(([k, l]) => ({ label: l, key: k, icon: c => { const g = c.getContext('2d'); g.fillStyle = k === 'thunder' || k === 'lightning' ? '#2c3a7a' : '#3a2a14'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = k === 'thunder' || k === 'lightning' ? '#dfe4ff' : '#ffb35c'; g.lineWidth = 3; g.beginPath(); if (k === 'thunder' || k === 'lightning') { g.moveTo(c.width * 0.55, 4); g.lineTo(c.width * 0.4, c.height * 0.5); g.lineTo(c.width * 0.58, c.height * 0.5); g.lineTo(c.width * 0.42, c.height - 4); } else { g.arc(c.width / 2, c.height * 0.42, c.height * 0.22, 0, TAU); } g.stroke(); } })),
        fn(cfg, t, sel, ch) { const k = (ch && ch.key) || 'thunder', s2 = { id: nid('s'), k, start: r2(Math.max(0, t)), dur: STING_LEN[k] || 2, pow: 1 }; cfg.stings = cfg.stings || []; cfg.stings.push(s2); return 'S:' + s2.id; } },
      { label: 'In a frame', title: 'Show a picture, a headline or a clip in one of the frames on your wall', choices: cfg0 => { const fr = (cfg0 && cfg0.marks && cfg0.marks.frames) || (hooks.cfg && hooks.cfg().marks.frames) || []; return fr.length ? fr.map(f => ({ label: f.name || 'Frame', key: f.id, icon: c => { const g = c.getContext('2d'); g.fillStyle = '#2a2230'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = '#ff7ce0'; g.lineWidth = 3; g.strokeRect(c.width * 0.25, c.height * 0.18, c.width * 0.5, c.height * 0.64); } })) : [{ label: 'No frames marked yet: mark them on the left', key: '' }]; },
        fn(cfg, t, sel, ch) { const fr = (cfg.marks && cfg.marks.frames) || [], f = fr.find(x => x.id === (ch && ch.key)) || fr[0]; if (!f) return null; const sh = { id: nid('w'), frame: f.id, kind: 'text', text: 'HEADLINE HERE', style: 'paper', start: r2(Math.max(0, t)), dur: 6 }; cfg.shows = cfg.shows || []; cfg.shows.push(sh); return 'W:' + sh.id; } },
    ],
    remove(cfg, id) { const [k, x] = id.split(':'); if (k === 'X') cfg.events = (cfg.events || []).filter(q => q.id !== x); if (k === 'S') cfg.stings = (cfg.stings || []).filter(q => q.id !== x); if (k === 'W') cfg.shows = (cfg.shows || []).filter(q => q.id !== x); if (k === 'AV') cfg.avatar = null; if (cfg.mark) removeMark(cfg, id); },
    duplicate(cfg, id) { const [k, x] = id.split(':'); const list = k === 'S' ? cfg.stings : k === 'W' ? cfg.shows : k === 'X' ? cfg.events : null; const it = list && list.find(q => q.id === x); if (!it) return null; const c = JSON.parse(JSON.stringify(it)); c.id = nid(k === 'S' ? 's' : k === 'X' ? 'x' : 'w'); if (k === 'X') c.dur = Ev.durOf(it); c.start = r2((+it.start || 0) + (+it.dur || 1)); list.push(c); return k + ':' + c.id; },
    inspect(root, cfg, id, changed, done) { panel(root, cfg, changed, id, done); },
    scene(root, cfg, changed) { panel(root, cfg, changed, null, null); },
    /* On the preview: drag yourself about, click a frame to choose what it shows; while marking, drag the marks */
    hits(cfg, look, t, W, H) { cfg = eff(cfg); const v = view(cfg, W, H, t), X = x => v.ox + x * v.s, Y = y => v.oy + y * v.s, out = [], M = cfg.marks || {}, hb = (x, y, r) => [X(x) - r, Y(y) - r, X(x) + r, Y(y) + r];
      if (!roomBmp(cfg)) { return out; }
      if (cfg.mark) {
        (M.plants || []).forEach((m, i) => out.push({ id: 'PL:' + i, box: [X(m[0] * v.iw), Y(m[1] * v.ih), X(m[2] * v.iw), Y(m[3] * v.ih)], scale: true, label: 'Plant' }));
        (M.front || []).forEach((f, i) => { const p = f.p.map(m => P(m, v)); out.push({ id: 'O:' + i, box: [X(Math.min(...p.map(q => q[0]))), Y(Math.min(...p.map(q => q[1]))), X(Math.max(...p.map(q => q[0]))), Y(Math.max(...p.map(q => q[1])))], scale: true, label: 'In front of the glass' }); });
        (M.frames || []).forEach(f => { const p = f.p.map(m => P(m, v)); out.push({ id: 'Fm:' + f.id, box: [X(Math.min(...p.map(q => q[0]))), Y(Math.min(...p.map(q => q[1]))), X(Math.max(...p.map(q => q[0]))), Y(Math.max(...p.map(q => q[1])))], label: f.name || 'Frame' }); p.forEach((q, c) => out.push({ id: 'Fc:' + f.id + ':' + c, box: hb(q[0], q[1], 9), label: 'Corner' })); });
        (M.lamps || []).forEach((m, i) => { const r = (m[2] || 0.05) * v.iw * v.s; out.push({ id: 'L:' + i, box: [X(m[0] * v.iw) - r, Y(m[1] * v.ih) - r, X(m[0] * v.iw) + r, Y(m[1] * v.ih) + r], scale: true, label: 'Lamp' }); });
        (M.street || []).forEach((m, i) => out.push({ id: 'SL:' + i, box: hb(m[0] * v.iw, m[1] * v.ih, 10), label: 'Street lamp' }));
        (M.road || []).forEach((m, i) => out.push({ id: 'R:' + i, box: hb(m[0] * v.iw, m[1] * v.ih, 8), label: 'Road' }));
        if (M.glass) M.glass.forEach((m, i) => out.push({ id: 'G:' + i, box: hb(m[0] * v.iw, m[1] * v.ih, 11), label: 'Window corner' }));
        return out; }
      (M.frames || []).forEach(f => { const p = f.p.map(m => P(m, v)); out.push({ id: 'F:' + f.id, box: [X(Math.min(...p.map(q => q[0]))), Y(Math.min(...p.map(q => q[1]))), X(Math.max(...p.map(q => q[0]))), Y(Math.max(...p.map(q => q[1])))], label: (f.name || 'Frame') + ': click to fill it' }); });
      if (neonOf(cfg).on && cfg.neon !== false) { const B = neonBox(cfg, v); out.push({ id: 'NE', box: [X(B.x), Y(B.y), X(B.x + B.w), Y(B.y + B.h)], scale: !B.logo, label: B.logo ? 'PatterSquid sign: drag to move, drag the pink dots to tilt it' : 'PatterSquid sign: drag to move, corners to size' }); if (B.logo) B.Q.forEach((p, i) => out.push({ id: 'NQ:' + i, box: hb(p[0], p[1], 7), label: 'Corner of the sign' })); }
      const R = avatarRect(cfg, v); if (R) { const b = R.box, kx = R.w / R.fw, ky = R.h / R.fh; out.push({ id: 'AV', box: [X(R.x + b[0] * kx), Y(R.y + b[1] * ky), X(R.x + b[2] * kx), Y(R.y + b[3] * ky)], scale: true, label: 'You: drag to move, corners to size' }); }
      return out; },
    grab(cfg, id, g) { const v = view(cfg, g.W, g.H, g.t || 0); return { v, cfg: JSON.parse(JSON.stringify({ a: cfg.avatar, m: cfg.marks, n: neonOf(cfg) })) }; },
    move(cfg, id, snap, dx, dy) { const v = snap.v, du = dx / v.s / v.iw, dv = dy / v.s / v.ih, M = cfg.marks, M0 = snap.cfg.m, [k, a, b] = id.split(':'), mv = (dst, src) => { dst[0] = r4(cl(src[0] + du, -0.1, 1.1)); dst[1] = r4(cl(src[1] + dv, -0.1, 1.1)); };
      if (k === 'NE') cfg.neon = Object.assign({}, snap.cfg.n, { x: r4(snap.cfg.n.x + du), y: r4(snap.cfg.n.y + dv), q: snap.cfg.n.q.map(p => [r4(p[0] + du), r4(p[1] + dv)]) });
      else if (k === 'NQ') { const q = snap.cfg.n.q.map(p => p.slice()); q[+a] = [r4(q[+a][0] + du), r4(q[+a][1] + dv)]; cfg.neon = Object.assign({}, snap.cfg.n, { q }); }
      else if (k === 'AV' && cfg.avatar) { cfg.avatar.x = r4(snap.cfg.a.x + du); cfg.avatar.y = r4(snap.cfg.a.y + dv); }
      else if (k === 'G') mv(M.glass[+a], M0.glass[+a]);
      else if (k === 'L' || k === 'SL' || k === 'R') { const key = k === 'L' ? 'lamps' : k === 'SL' ? 'street' : 'road'; mv(M[key][+a], M0[key][+a]); }
      else if (k === 'PL') { const m = M.plants[+a], o = M0.plants[+a]; m[0] = r4(o[0] + du); m[2] = r4(o[2] + du); m[1] = r4(o[1] + dv); m[3] = r4(o[3] + dv); }
      else if (k === 'O') M.front[+a].p.forEach((p, i) => mv(p, M0.front[+a].p[i]));
      else if (k === 'Fm') { const f = M.frames.find(x => x.id === a), o = M0.frames.find(x => x.id === a); if (f) f.p.forEach((p, i) => mv(p, o.p[i])); }
      else if (k === 'Fc') { const f = M.frames.find(x => x.id === a), o = M0.frames.find(x => x.id === a); if (f) mv(f.p[+b], o.p[+b]); } },
    resize(cfg, id, snap, f) { const [k, a] = id.split(':'), M = cfg.marks, M0 = snap.cfg.m;
      if (k === 'NE') cfg.neon = Object.assign({}, snap.cfg.n, { s: r4(cl(snap.cfg.n.s * f, 0.3, 4)), q: qScale(snap.cfg.n.q, cl(f, 0.2, 5)) });
      else if (k === 'AV' && cfg.avatar) cfg.avatar.h = r4(cl(snap.cfg.a.h * f, 0.05, 3));
      else if (k === 'L') M.lamps[+a][2] = r4(cl((M0.lamps[+a][2] || 0.05) * f, 0.005, 0.4));
      else if (k === 'PL') { const o = M0.plants[+a], cx = (o[0] + o[2]) / 2, cy = (o[1] + o[3]) / 2, m = M.plants[+a]; m[0] = r4(cx + (o[0] - cx) * f); m[2] = r4(cx + (o[2] - cx) * f); m[1] = r4(cy + (o[1] - cy) * f); m[3] = r4(cy + (o[3] - cy) * f); }
      else if (k === 'O') { const o = M0.front[+a].p, cx = o.reduce((s2, p) => s2 + p[0], 0) / o.length, cy = o.reduce((s2, p) => s2 + p[1], 0) / o.length; M.front[+a].p = o.map(p => [r4(cx + (p[0] - cx) * f), r4(cy + (p[1] - cy) * f)]); } },
  };
  function removeMark(cfg, id) { const [k, a] = id.split(':'), M = cfg.marks; const cut = (key, i) => { M[key] = (M[key] || []).filter((_, j) => j !== +i); };
    if (k === 'L') cut('lamps', a); if (k === 'SL') cut('street', a); if (k === 'R') cut('road', a); if (k === 'PL') cut('plants', a); if (k === 'O') cut('front', a);
    if (k === 'Fm' || k === 'Fc' || k === 'F') { M.frames = (M.frames || []).filter(f => f.id !== a); cfg.shows = (cfg.shows || []).filter(sh => sh.frame !== a); } }

  /* ---------- The panel on the left ---------- */
  function panel(root, cfg, changed, id, done) {
    const { H, field, sel, txt, area, num, card, grid2, btn } = UI;
    const redo = () => { root.innerHTML = ''; panel(root, cfg, changed, id, done); }, ch = () => { changed(); redo(); };
    const seg = (items, cur, fn) => H('div', { className: 'st-seg wrap' }, ...items.map(([k, l]) => H('button', { type: 'button', className: String(k) === String(cur) ? 'on' : '', textContent: l, 'aria-pressed': String(String(k) === String(cur)), on: { click: () => fn(k) } })));
    const range = (v0, min, max, step, fn, label, fmt = x => Math.round(x * 100) + '%') => { const out = H('span', { className: 'st-rv', textContent: fmt(v0) }), inp = H('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(v0), 'aria-label': label, on: { input: e => { const x = +e.target.value; out.textContent = fmt(x); fn(x); changed(false); }, change: () => changed() } }); return H('div', { className: 'st-range' }, inp, out); };
    const foot = (...b) => H('div', { className: 'btnrow' }, ...b, done ? btn('Done', done) : '');
    if (!cfg.room && hasBuiltin) { cfg.room = { asset: BUILTIN, name: 'Your studio' }; if (!(cfg.marks && cfg.marks.glass)) cfg.marks = builtinMarks(); if (cfg.clouds == null) cfg.clouds = true; }
    const M = cfg.marks = (cfg.marks && typeof cfg.marks === 'object') ? cfg.marks : {}; Object.entries({ glass: null, front: [], lamps: [], frames: [], plants: [], street: [], lit: [], road: [] }).forEach(([q, v]) => { if (!(q in M)) M[q] = v; });   // fill gaps in place: rebuilding the object would reorder it and count as an edit
    const now = () => (typeof Layers !== 'undefined' && Layers.hooks && Layers.hooks.time ? Layers.hooks.time() : 0);
    const [k, a] = (id || '').split(':');
    if (k === 'S') { const s2 = (cfg.stings || []).find(q => q.id === a); if (s2) { root.append(card('Sting', field('What happens', sel(s2.k, STINGS, v => { s2.k = v; ch(); }, 'Sting')), grid2(field('Starts at (seconds)', num(s2.start, v => { s2.start = r2(v); changed(); }, 0, 3600, 0.1, 'Start')), field('Lasts (seconds)', num(s2.dur, v => { s2.dur = r2(v); changed(); }, 0.2, 60, 0.1, 'Length'))),
      s2.k === 'thunder' || s2.k === 'lightning' ? field('How big', range(+s2.pow || 1, 0.3, 2, 0.05, v => { s2.pow = r2(v); }, 'How big')) : '', H('p', { className: 'hint', textContent: s2.k === 'thunder' ? 'Lightning lights the room, the lamps dip, and the thunder is in the sound file.' : s2.k === 'lightsoff' ? 'The lamps go out and flicker back on at the end.' : s2.k === 'blackout' ? 'The whole room goes dark apart from the window.' : '' }), foot())); return; } }
    if (k === 'W') { const sh = (cfg.shows || []).find(q => q.id === a); if (sh) { showCard(sh); return; } }
    if (k === 'X' && Ev) { const e = (cfg.events || []).find(q => q.id === a); if (e) { eventCard(e); return; } }
    if (k === 'F' || k === 'Fm' || k === 'Fc') { const f = M.frames.find(x => x.id === a); if (f) { frameCard(f); return; } }
    if (k === 'AV') { avatarCard(); return; }
    if (k === 'NE' || k === 'NQ') { neonCard(true); return; }
    if (['L', 'SL', 'R', 'PL', 'O', 'G'].includes(k)) { const names = { L: 'Lamp', SL: 'Street lamp', R: 'Road point', PL: 'Plant', O: 'In front of the glass', G: 'Window corner' };
      root.append(card(names[k], H('p', { className: 'hint', textContent: k === 'PL' ? 'Drag it over the plant; a corner makes it bigger or smaller.' + (M.plants[+a] ? '' : '') : k === 'O' ? 'Whatever is inside this shape stays in front of the rain on the glass.' : k === 'L' ? 'Put it on the bulb; a corner sets how far its glow reaches.' : 'Drag it into place.' }),
        k === 'PL' && M.plants[+a] ? field('Fixed at', seg([['top', 'The top (hanging)'], ['bottom', 'The bottom (in a pot)']], M.plants[+a][4] || 'top', v => { M.plants[+a][4] = v; ch(); })) : '',
        foot(k !== 'G' ? btn('Remove it', () => { removeMark(cfg, id); changed(); hooks.select && hooks.select(null); }) : ''))); return; }
    roomCard(); if (roomBmp(cfg)) { weatherCard(); if (Dc) decorCard(); if (Ev) flatsCard(); neonCard(false); avatarCard(); framesCard(); soundCard(); }

    function roomCard() {
      const note = H('p', { className: 'hint' }), has = !!roomBmp(cfg);
      const pick = () => { const inp = H('input', { type: 'file', accept: 'image/*' }); inp.onchange = async () => { const f = inp.files && inp.files[0]; if (!f) return; note.textContent = 'Reading ' + f.name + '…';
        try { const im = await Layers.importImage(f, 2600); cfg.room = { asset: im.id, name: f.name }; const bmp = Layers.assets[im.id] && Layers.assets[im.id].bmp; if (bmp) { const d = detect(bmp, null); Object.assign(cfg.marks, { glass: d.glass, lit: d.lit, street: d.street, lamps: d.lamps, frames: [], plants: [], front: [], road: [] }); }
          cfg.mark = true; ch(); } catch (e) { note.textContent = 'That picture could not be read.'; } }; inp.click(); };
      if (!has) { root.append(card('Your studio', H('p', { className: 'hint', textContent: 'Add a picture of your room. Patter Studio finds the window, the lamps and the lights outside by itself, then you can mark picture frames, plants and anything standing in front of the window.' }), H('div', { className: 'btnrow' }, btn('Add a picture of your room', pick, 'primary')), note)); return; }
      const cnt = (n, one, many) => n + ' ' + (n === 1 ? one : many);
      const kids = [cfg.room.asset === BUILTIN ? H('p', { className: 'hint', textContent: 'Your studio, already animated: rain on the window, clouds drifting, lamps, the flats outside and the odd car going past. Change the weather and light below, or add your avatar.' }) : '', H('p', { className: 'hint', textContent: '🖼 ' + (cfg.room.name || 'Room') + '. ' + [M.glass ? 'window found' : 'no window yet', cnt(M.lamps.length, 'lamp', 'lamps'), cnt(M.frames.length, 'frame', 'frames'), cnt(M.plants.length, 'plant', 'plants'), cnt(M.lit.length, 'light outside', 'lights outside')].join(', ') + '.' }),
        H('label', { className: 'chk' }, H('input', { type: 'checkbox', checked: !!cfg.mark, on: { change: e => { cfg.mark = e.target.checked; if (cfg.mark && cfg.room.asset === BUILTIN && !cfg.marksOwn) { cfg.marks = builtinMarks(); cfg.marksOwn = true; } ch(); } } }), ' Mark things on the preview')];
      if (cfg.mark) { const add = (label, fn) => btn(label, () => { fn(); changed(); redo(); }), c = 0.5;
        kids.push(H('p', { className: 'hint', textContent: 'Drag the outlines on the preview so they sit on the real things. Drag a corner to resize. Select one and press Delete to remove it. Untick when you are done.' }),
          H('div', { className: 'btnrow' }, add('+ Lamp', () => M.lamps.push([c, 0.3, 0.05])), add('+ Picture frame', () => M.frames.push({ id: nid('f'), name: 'Frame ' + (M.frames.length + 1), p: [[0.42, 0.2], [0.54, 0.2], [0.54, 0.4], [0.42, 0.4]] })), add('+ Plant', () => M.plants.push([0.45, 0.3, 0.52, 0.5, 'top'])),
            add('+ In front of the window', () => { const G = M.glass || [[0.6, 0.1], [0.95, 0.1], [0.95, 0.55], [0.6, 0.55]], gx = (G[3][0] + G[2][0]) / 2, gy = G[3][1]; M.front.push({ p: [[gx - 0.03, gy - 0.08], [gx + 0.03, gy - 0.08], [gx + 0.03, gy + 0.01], [gx - 0.03, gy + 0.01]] }); }),
            add('+ Street lamp', () => { const G = M.glass || [[0.6, 0.1], [0.95, 0.1], [0.95, 0.55], [0.6, 0.55]]; M.street.push([(G[0][0] + G[1][0]) / 2, lerp(G[0][1], G[3][1], 0.8), 0.006]); }),
            M.road.length ? add('Remove the road', () => { M.road = []; }) : add('+ Road for cars', () => { const G = M.glass || [[0.6, 0.1], [0.95, 0.1], [0.95, 0.55], [0.6, 0.55]], y = lerp(G[0][1], G[3][1], 0.88); M.road = [0, 0.25, 0.5, 0.75, 1].map(f => [r4(lerp(G[3][0] + 0.02, G[2][0] - 0.02, f)), r4(y)]); }),
            M.glass ? '' : add('+ Window', () => { M.glass = [[0.6, 0.1], [0.95, 0.1], [0.95, 0.55], [0.6, 0.55]]; }),
            btn('Find the lights again', () => { const bmp = roomBmp(cfg); if (!bmp) return; const d = detect(bmp, M.glass); M.lit = d.lit; M.street = d.street; if (!M.lamps.length) M.lamps = d.lamps; changed(); redo(); })));
      }
      kids.push(H('div', { className: 'btnrow' }, cfg.room.asset === BUILTIN ? '' : hasBuiltin ? btn('Back to my studio', () => { cfg.room = { asset: BUILTIN, name: 'Your studio' }; cfg.marks = builtinMarks(); cfg.marksOwn = false; cfg.mark = false; ch(); }, 'primary') : '', btn(cfg.room.asset === BUILTIN ? 'Use a different room picture' : 'Change picture', pick)), note);
      root.append(card('Your studio', ...kids));
    }
    function decorCard() {
      const k = cfg.decor || 'none', now = Dc.byDate();
      root.append(card('Decorations', H('div', { className: 'st-seg wrap g3' }, ...seg(Dc.THEMES, k, v => { if (v === 'none') delete cfg.decor; else cfg.decor = v; ch(); }).childNodes),
        H('p', { className: 'hint', textContent: k === 'auto' ? 'By the date picks for the day you make the video: ' + (now === 'none' ? 'nothing on today.' : (Dc.THEMES.find(q => q[0] === now) || [0, ''])[1] + ' today.') : 'Dress the studio for the time of year. Fireworks outside on Bonfire Night and Hogmanay come with their own bangs on the studio sound.' })));
    }
    function weatherCard() {
      const L = loopOf(cfg), w = cfg.weather || 'rain';
      root.append(card('Weather and light',
        H('div', { className: 'st-seg wrap g3' }, ...seg(WEATHER, w, v => { cfg.weather = v; ch(); }).childNodes),
        w !== 'dry' ? field(w === 'snow' ? 'How much snow' : 'Rain on the window', range(cl(+cfg.rain, 0, 2), 0, 2, 0.05, v => { cfg.rain = r2(v); }, 'Rain amount')) : '',
        w === 'storm' ? field('Lightning', seg([[0, 'None'], [0.6, 'Now and then'], [1, 'Some'], [2, 'Lots']], +cfg.lightning, v => { cfg.lightning = +v; ch(); })) : '',
        field('Lamp glow', range(cl(+cfg.lamps, 0, 2), 0, 2, 0.05, v => { cfg.lamps = r2(v); }, 'Lamp glow')),
        field('Lamp flicker', range(cl(+cfg.flicker, 0, 1), 0, 1, 0.05, v => { cfg.flicker = r2(v); }, 'Lamp flicker')),
        field('Clouds drifting', seg([['1', 'On'], ['0', 'Off']], cfg.clouds !== false ? '1' : '0', v => { cfg.clouds = v === '1'; ch(); })),
        grid2(field('Life outside', seg([['1', 'On'], ['0', 'Off']], cfg.outside !== false ? '1' : '0', v => { cfg.outside = v === '1'; ch(); })), field('Plants sway', seg([['1', 'On'], ['0', 'Off']], cfg.sway !== false ? '1' : '0', v => { cfg.sway = v === '1'; ch(); }))),
        field('Camera drift', seg([['off', 'Still'], ['gentle', 'Gentle'], ['more', 'More']], cfg.drift || 'gentle', v => { cfg.drift = v; ch(); })),
        field('In a vertical (9:16) video, keep in shot', seg([['auto', 'Automatic'], ['you', 'You'], ['window', 'The window'], ['middle', 'The middle']], cfg.vfocus || 'auto', v => { cfg.vfocus = v; ch(); }), 'Automatic follows you, or the window when something is happening outside.'),
        grid2(field('Repeats every (seconds)', num(L, v => { cfg.loop = r2(v); changed(); }, 4, 120, 1, 'Loop length'), 'Everything repeats exactly, so it loops without a join.'), field('Clip length (seconds, 0 = automatic)', num(+cfg.len || 0, v => { cfg.len = r2(v); changed(); }, 0, 1800, 1, 'Clip length'), cfg.avatar ? 'Automatic follows your avatar video.' : 'Automatic is one loop.')),
        H('p', { className: 'hint', textContent: 'Add thunder, lightning, flickers and lights off at a moment with + Sting on the timeline. Camera moves, captions, name titles and a subscribe reminder are under Layers.' })));
    }
    function avatarCard() {
      const A = cfg.avatar, note = H('p', { className: 'hint' }), inf = avInfo(A), opts = keyOpts;
      const cc = charCfg(), canChar = typeof Character !== 'undefined' && cc && cc.puppet, useChar = () => { cfg.avatar = Object.assign({ x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 }, A && A.kind === 'char' ? A : {}, { kind: 'char', name: 'My character' }); delete cfg.avatar.id; changed(); redo(); };   // how to read the next avatar file: a panel setting, not part of the clip
      const load = (src, what) => { if (typeof Media === 'undefined' || !Media.importAvatar) { note.textContent = 'Videos can only be added in the app itself.'; return; } note.textContent = 'Reading ' + what + '…';
        Media.importAvatar(src, { key: opts.key, tol: opts.tol, fps: opts.fps }, q => { note.textContent = 'Reading ' + what + ': ' + Math.round(q * 100) + '%'; })
          .then(m => { cfg.avatar = Object.assign({ x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 }, A || {}, { id: m.id, name: m.name }); delete cfg._key; Object.assign(keyOpts, { key: 'auto', tol: 0.5, fps: 30 }); changed(); redo(); const n2 = root.querySelector('.av-note'); if (n2) n2.textContent = (m.key === 'green' || m.key === 'blue' ? 'The ' + m.key + ' screen was taken out. ' : '') + (m.cut ? 'Only the first 10 minutes were read. ' : '') + (m.unsaved ? 'There was no room to keep it on this computer, so add it again after closing the app.' : ''); })
          .catch(e => { note.textContent = e.message || String(e); }); };
      const pickVid = () => { const inp = H('input', { type: 'file', accept: 'video/*,.webm,.mov,.mp4' }); inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) load(f, f.name); }; inp.click(); };
      const pickPng = () => { const inp = H('input', { type: 'file', accept: 'image/png,image/webp', multiple: true }); inp.onchange = () => { const fs = [...(inp.files || [])]; if (fs.length) load(fs, fs.length + ' pictures'); }; inp.click(); };
      note.className = 'hint av-note';
      if (!A || !inf) { root.append(card('Your avatar', H('p', { className: 'hint', textContent: A && !inf ? 'Your avatar video is not on this computer. Add it again.' : 'From Character Animator, export a PNG sequence (File, Export, PNG Sequence and WAV) or a video on a green screen. A see-through WebM works too. Up to 10 minutes.' }),
          grid2(field('Background', sel(opts.key, [['auto', 'Find it myself'], ['green', 'Green screen'], ['blue', 'Blue screen'], ['none', 'Already see-through']], v => { opts.key = v; }, 'Background')), field('PNG frames a second', num(opts.fps, v => { opts.fps = v; }, 1, 60, 1, 'Frames a second'))),
          field('Green screen strength', range(opts.tol, 0, 1, 0.05, v => { opts.tol = v; }, 'Key strength')),
          H('div', { className: 'btnrow' }, ...(canChar ? [btn('Use my character', useChar, 'primary')] : []), btn('Add avatar video', pickVid, canChar ? '' : 'primary'), btn('Add a PNG sequence', pickPng)), canChar ? '' : H('p', { className: 'hint', textContent: 'Or load your puppet in Animator, Character, and he can sit here himself, talking from your voice.' }), note)); return; }
      const set = (key, v) => { A[key] = r2(v); };
      root.append(card('Your avatar', H('p', { className: 'hint', textContent: (A.kind === 'char' ? '🗣 Your character, from the Character tab (puppet, voice and script), ' : '🎙 ' + (A.name || 'Avatar') + ', ') + inf.dur.toFixed(1) + ' s. Drag yourself on the preview to move, or a corner to change your size.' }),
        grid2(field('Size', range(cl(+A.h || 1, 0.1, 2), 0.1, 2, 0.01, v => set('h', v), 'Avatar size', x => Math.round(x * 100) + '%')), field('Start from (seconds into your video)', num(+A.inPt || 0, v => { A.inPt = r2(v); changed(); }, 0, 600, 0.1, 'Start from'))),
        field('Match the room', range(A.grade == null ? 0.6 : +A.grade, 0, 1, 0.05, v => set('grade', v), 'Match the room')),
        grid2(field('Lamp light on your edge', range(A.warm == null ? 0.5 : +A.warm, 0, 1, 0.05, v => set('warm', v), 'Warm edge')), field('Window light on your edge', range(A.cool == null ? 0.45 : +A.cool, 0, 1, 0.05, v => set('cool', v), 'Cool edge'))),
        grid2(field('Shadow on the floor', range(A.shadow == null ? 0.5 : +A.shadow, 0, 1, 0.05, v => set('shadow', v), 'Shadow')), field('Flip left to right', seg([['0', 'No'], ['1', 'Yes']], A.mirror ? '1' : '0', v => { A.mirror = v === '1'; ch(); }))),
        H('div', { className: 'btnrow' }, btn('Fill the frame', () => { A.x = 0.5; A.y = 0.5; A.h = 1; ch(); }), ...(A.kind !== 'char' && canChar ? [btn('Use my character instead', useChar)] : []), btn(A.kind === 'char' ? 'Use a video instead' : 'Change video', pickVid), btn('Change to PNG sequence', pickPng), btn('Remove', () => { cfg.avatar = null; ch(); })), note, done ? foot() : ''));
    }
    // The flats across the road: what state they are in at the start (so the damage carries on from video to video), and
    // a quick way to add something happening out there
    function flatsCard() {
      const evs = (cfg.events || []).filter(e => Ev.LEN[e.k]), endState = Ev.towerAt(cfg, 1e9).s, nm = st => (Ev.TOWER.find(x => x[0] === st) || [, st])[1].toLowerCase();
      root.append(card('Outside the window', H('p', { className: 'hint', textContent: 'Things happen in the flats across the road, and you never notice. Add one at the playhead below or with + Outside on the timeline.' }),
        field('Add at the playhead', sel('', [['', 'Choose what happens…'], ...Ev.KINDS], v2 => { if (!v2) return; const e = { id: nid('x'), k: v2, start: r2(now()), dur: Ev.LEN[v2] }; if (v2 === 'spell') e.text = 'BAWS'; cfg.events = cfg.events || []; cfg.events.push(e); changed(); hooks.select && hooks.select('X:' + e.id); }, 'Add something outside')),
        field('The big block of flats at the start', seg(Ev.TOWER, Ev.TOWER.some(x => x[0] === cfg.tower) ? cfg.tower : 'standing', v2 => { cfg.tower = v2; ch(); })),
        H('p', { className: 'hint', textContent: (evs.length ? evs.length + ' thing' + (evs.length > 1 ? 's' : '') + ' happen' + (evs.length > 1 ? '' : 's') + ' out there in this clip. ' : '') + (endState !== (cfg.tower || 'standing') ? 'By the end the flats are ' + nm(endState) + '. For your next video, press the button below: the flats start ' + nm(endState) + ' and the bar that did it comes off the timeline.' : 'Set this to however your last video left them, so the damage carries on.') }),
        endState !== (cfg.tower || 'standing') ? H('div', { className: 'btnrow' }, btn('Set up for the next video: ' + nm(endState) + ' from the start', () => { cfg.tower = endState; cfg.events = (cfg.events || []).filter(e => e.k !== 'plane' && e.k !== 'demolish'); ch(); })) : ''));
    }
    function eventCard(e) {
      const kids = [field('What happens', sel(e.k, Ev.KINDS, v2 => { e.k = v2; e.dur = Ev.LEN[v2]; if (v2 === 'spell' && !e.text) e.text = 'BAWS'; ch(); }, 'What happens')), H('p', { className: 'hint', textContent: Ev.HINT[e.k] || '' })];
      if (e.k === 'spell') kids.push(field('The word', txt(e.text == null ? 'BAWS' : e.text, v2 => { e.text = v2.toUpperCase().slice(0, 24); changed(false); }, 'BAWS', 'Word'), 'Letters, numbers, ! and ?. Up to 3 letters sit still on the block; longer words scroll across it.'));
      kids.push(grid2(field('Starts at (seconds)', num(+e.start || 0, v2 => { e.start = r2(v2); changed(); }, 0, 3600, 0.1, 'Start')), field('Lasts (seconds)', num(Ev.durOf(e), v2 => { e.dur = r2(v2); changed(); }, 1, 120, 0.1, 'Length'), 'Longer plays it slower. Normal is ' + Ev.LEN[e.k] + ' s.')));
      kids.push(foot(btn('Normal speed', () => { e.dur = Ev.LEN[e.k]; ch(); })));
      root.append(card(Ev.nameOf(e.k), ...kids));
    }
    function neonCard(picked) {
      const N = neonOf(cfg), set = (o) => { cfg.neon = Object.assign({}, N, o); }, fr = (eff(cfg).marks.frames || []);
      const kids = [H('p', { className: 'hint', textContent: N.style === 'neon' ? 'A neon outline of the squid. Drag it on the preview to move it, or a corner to change its size.' : 'Your PatterSquid logo, lit up and set into the wall at the same angle, glowing onto the wall round it. Every so often the squid blinks. Drag it to move it, and drag the four pink dots to tilt it to match the wall.' }),
        field('Look', seg([['logo', 'Your logo, lit'], ['neon', 'Neon outline']], N.style === 'neon' ? 'neon' : 'logo', v2 => { set({ style: v2 }); ch(); })),
        field('Sign', seg([['1', 'On'], ['0', 'Off']], N.on ? '1' : '0', v2 => { set({ on: v2 === '1' }); ch(); }))];
      if (N.style !== 'neon') kids.push(H('div', { className: 'btnrow' }, btn('Smaller', () => { set({ q: qScale(N.q, 0.9) }); ch(); }), btn('Bigger', () => { set({ q: qScale(N.q, 1.1) }); ch(); }), btn('Straighten', () => { const c2 = qCentre(N.q), w2 = (Math.hypot(N.q[1][0] - N.q[0][0], N.q[1][1] - N.q[0][1]) + Math.hypot(N.q[2][0] - N.q[3][0], N.q[2][1] - N.q[3][1])) / 4, h2 = w2 * 1920 / 1080; set({ q: [[c2[0] - w2, c2[1] - h2], [c2[0] + w2, c2[1] - h2], [c2[0] + w2, c2[1] + h2], [c2[0] - w2, c2[1] + h2]].map(p => p.map(r4)) }); ch(); })),
        fr.length ? field('Hang it in a frame', sel('', [['', 'Choose a frame…'], ...fr.map(f => [f.id, f.name || 'Frame'])], v2 => { const f = fr.find(x => x.id === v2); if (f) { set({ q: qInFrame(f.p) }); ch(); } }, 'Hang it in a frame')) : '');
      else kids.push(field('Name next to it', seg([['1', 'Yes'], ['0', 'No']], N.text ? '1' : '0', v2 => { set({ text: v2 === '1' }); ch(); })));
      kids.push(H('div', { className: 'btnrow' }, btn('Put it back where it was', () => { cfg.neon = Object.assign({}, NEON0, { on: N.on, style: N.style, q: SIGN_Q.map(p => p.slice()) }); ch(); }), picked && done ? btn('Done', done) : ''));
      root.append(card('PatterSquid sign', ...kids));
    }
    function framesCard() {
      if (!M.frames.length) return; const list = H('div', { className: 'vid-list' }, ...M.frames.map(f => { const n = (cfg.shows || []).filter(sh => sh.frame === f.id).length; return H('div', { className: 'vid-row' }, H('i', { style: 'background:#b0458f' }), H('span', { className: 'vid-name', textContent: f.name || 'Frame' }), H('span', { className: 'vid-len', textContent: n ? n + ' on show' : 'empty' }), btn('Show something', () => { const sh = addShow(f.id); hooks.select && hooks.select('W:' + sh.id); }));
      }));
      root.append(card('Frames on the wall', H('p', { className: 'hint', textContent: 'Each frame can show a picture, a headline or a clip from one of the other tabs, for as long as you like. They fade in and out, lit by the room.' }), list));
    }
    function addShow(fid) { const sh = { id: nid('w'), frame: fid, kind: 'text', text: 'HEADLINE HERE', style: 'paper', start: r2(now()), dur: 6 }; cfg.shows = cfg.shows || []; cfg.shows.push(sh); changed(); return sh; }
    function frameCard(f) {
      const its = (cfg.shows || []).filter(sh => sh.frame === f.id);
      root.append(card(f.name || 'Frame', field('Name', txt(f.name || '', v => { f.name = v; changed(false); }, 'Frame', 'Frame name')),
        H('p', { className: 'hint', textContent: its.length ? 'Shows ' + its.length + ' thing' + (its.length > 1 ? 's' : '') + '. Pick one on the timeline to change it.' : 'Nothing on show yet.' }),
        foot(btn('Show something here at the playhead', () => { const sh = addShow(f.id); hooks.select && hooks.select('W:' + sh.id); }, 'primary'), cfg.mark ? btn('Remove this frame', () => { removeMark(cfg, 'F:' + f.id); changed(); hooks.select && hooks.select(null); }) : '')));
    }
    function showCard(sh) {
      const fr = M.frames, note = H('p', { className: 'hint' }), kids = [field('Frame', sel(sh.frame, fr.map(f => [f.id, f.name || 'Frame']), v => { sh.frame = v; changed(); }, 'Frame')), seg(KINDS, sh.kind || 'pic', v => { sh.kind = v; ch(); })];
      if (sh.kind === 'pic') { const pick = () => { const inp = H('input', { type: 'file', accept: 'image/*' }); inp.onchange = async () => { const f = inp.files && inp.files[0]; if (!f) return; try { const im = await Layers.importImage(f); sh.asset = im.id; sh.name = f.name; ch(); } catch (e) { note.textContent = 'That picture could not be read.'; } }; inp.click(); };
        kids.push(H('p', { className: 'hint', textContent: sh.asset ? '🖼 ' + (sh.name || 'Picture') : 'No picture yet.' }), H('div', { className: 'btnrow' }, btn(sh.asset ? 'Change picture' : 'Choose a picture', pick, sh.asset ? '' : 'primary')), field('Fit', seg([['fill', 'Fill the frame'], ['fit', 'Whole picture']], sh.fit || 'fill', v => { sh.fit = v; ch(); }))); }
      else if (sh.kind === 'text') kids.push(field('Headline', area(sh.text || '', v => { sh.text = v; changed(false); }, 'HEADLINE', 3, 'Headline')), field('Small line underneath (optional)', txt(sh.sub || '', v => { sh.sub = v; changed(false); }, '', 'Small line')), field('Look', seg([['paper', 'Newspaper'], ['poster', 'Poster']], sh.style || 'paper', v => { sh.style = v; ch(); })));
      else { const opts2 = Object.keys(NAMES).filter(m => raw(m)).map(m => [m, NAMES[m]]); kids.push(field('From the tab', sel(sh.mod || 'charts', opts2, v => { sh.mod = v; changed(); }, 'Tab')), H('div', { className: 'btnrow' }, btn(sh.mcfg ? 'Copy that tab again' : 'Copy what is on that tab now', () => { sh.mod = sh.mod || 'charts'; const c = typeof Video !== 'undefined' && Video.hooks.tabCfg ? Video.hooks.tabCfg(sh.mod) : null; sh.mcfg = JSON.parse(JSON.stringify(c || raw(sh.mod).defaults())); ch(); }, sh.mcfg ? '' : 'primary')),
        H('p', { className: 'hint', textContent: sh.mcfg ? 'Plays the ' + NAMES[sh.mod] + ' clip from its start, in the frame.' : 'Make the clip in its own tab first, then copy it in here.' }), field('Start part way in (seconds)', num(+sh.inPt || 0, v => { sh.inPt = r2(v); changed(); }, 0, 600, 0.1, 'Start part way in'))); }
      kids.push(grid2(field('Starts at (seconds)', num(+sh.start || 0, v => { sh.start = r2(v); changed(); }, 0, 3600, 0.1, 'Start')), field('Shows for (seconds)', num(+sh.dur || 6, v => { sh.dur = r2(v); changed(); }, 0.3, 3600, 0.1, 'Length'))), field('Glows like a screen', seg([['0', 'No, lit by the room'], ['1', 'Yes']], sh.glow ? '1' : '0', v => { sh.glow = v === '1'; ch(); })), note, foot());
      root.append(card('In ' + frameName(cfg, sh.frame), ...kids));
    }
    function soundCard() {
      const S0 = cfg.sound = Object.assign({ on: true, vol: 0.8, thunder: true, cars: true }, cfg.sound || {}), note = H('p', { className: 'hint' });
      const make = () => { const d = duration(cfg); return soundData(cfg, null, d); };
      root.append(card('Sound', H('p', { className: 'hint', textContent: 'Thunder that rolls in after each flash, cars going past outside, wind when it snows, a clunk or buzz when the lights go, and whatever is happening outside. No rain. Saved as a WAV to put under your voice in Premiere or After Effects.' }),
        field('Sound', seg([['1', 'On'], ['0', 'Off']], S0.on !== false ? '1' : '0', v => { S0.on = v === '1'; ch(); })),
        S0.on !== false ? H('div', {}, field('Volume', range(S0.vol, 0, 1.5, 0.05, v => { S0.vol = r2(v); }, 'Volume')),
          grid2(field('Thunder', seg([['1', 'On'], ['0', 'Off']], S0.thunder !== false ? '1' : '0', v => { S0.thunder = v === '1'; ch(); })), field('Cars outside', seg([['1', 'On'], ['0', 'Off']], S0.cars !== false ? '1' : '0', v => { S0.cars = v === '1'; ch(); }))),
          Ev ? field('Things happening outside (the plane, sirens, the seagull…)', seg([['1', 'On'], ['0', 'Off']], S0.outside !== false ? '1' : '0', v => { S0.outside = v === '1'; ch(); })) : '',
          H('div', { className: 'btnrow' }, btn('▶ Listen', () => { note.textContent = 'Making the sound…'; setTimeout(() => { const on = listen(make()); note.textContent = on ? 'Playing. Press Listen again to stop.' : ''; }, 20); }), btn('Save the sound (WAV)', () => { note.textContent = 'Making the sound…'; setTimeout(async () => { try { await E.saveBlob(wav(make()), (cfg.room && cfg.room.name ? cfg.room.name.replace(/\.\w+$/, '') : 'studio') + ' sound.wav', [{ description: 'WAV sound', accept: { 'audio/wav': ['.wav'] } }]); note.textContent = 'Saved.'; } catch (e) { note.textContent = ''; } }, 20); }, 'primary')), note) : ''));
    }
  }

  const mainThread = cfg => !!(cfg && cfg.avatar && cfg.avatar.kind === 'char');
  // With his character in: the export helpers get the Character tab's settings and a copy of his puppet and lip sync
  const workerData = cfg => { if (!mainThread(cfg) || typeof Character === 'undefined' || !Character.workerData) return null; const c = charCfg(); const d = c && Character.workerData(c); return d ? { char: c, data: d } : null; };
  const adoptWorker = x => { if (!x) return; hooks.char = () => x.char; Character.adoptWorker(x.data); };
  async function prepare(cfg) { if (cfg && cfg.avatar && cfg.avatar.kind === 'char' && typeof Character !== 'undefined') { const cc = charCfg(); if (cc) await Character.prepare(cc); } }
  return { id: 'studio', name: 'Studio', liveFirst: true, evenFirst: true, mainThread, workerData, adoptWorker, prepare, ready, BUILTIN, editor, hooks, soundData, wav, form: (root, cfg, changed) => panel(root, cfg, changed, null, null), defaults, duration, draw, drawAt, mediaFor, mediaAt, mediaAtAv, needsMap, blurHint, view, flashAt, flashTimes, lampLevel, loopOf, WEATHER, WX, STINGS, NAMES, modOf, avatarRect, roomBmp, detect, _dbg: DBG, _internals: { hash, rng, wob, pmod, sm, mk, P, onGlass, litPass, dbg: () => ({ cloud: cloudBuf.c, rooms: roomCache }) } };
})();
