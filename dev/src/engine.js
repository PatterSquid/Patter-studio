/* Patter Studio engine: maths, colour schemes, comic drawing kit, renderer, preview player, exporters. */
/* Drawing on the processor (the default, see previewOnCpu below): every 2D canvas the page makes is a processor canvas, so the
   scratch pictures the tabs draw into (clouds, wet glass, his lighting, puppet layers) never have to be copied back from the
   graphics card into the preview, which on his Intel laptop cost a fixed 40 ms a frame whatever the preview size. A canvas
   that asks otherwise keeps its own setting; the render helpers and WebGL are untouched. Read when each canvas is first used,
   so switching "Draw on" fully takes effect after reopening the app. */
(() => {
  if (typeof document === 'undefined' || (typeof self !== 'undefined' && self.PATTER_WORKER)) return;
  const cpu = () => { try { return localStorage.getItem('patter-draw') !== 'gpu'; } catch (e) { return true; } };
  const patch = C => { if (!C || !C.prototype || C.prototype.getContext.__patter) return; const gc = C.prototype.getContext;
    const f = function (type, o) { if (type === '2d' && cpu()) o = Object.assign({ willReadFrequently: true }, o || {}); return gc.call(this, type, o); }; f.__patter = true; C.prototype.getContext = f; };
  patch(typeof HTMLCanvasElement !== 'undefined' ? HTMLCanvasElement : null); patch(typeof OffscreenCanvas !== 'undefined' ? OffscreenCanvas : null);
})();
const E = (() => {
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = {
    io4: t => { t = cl(t, 0, 1); return t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2; },
    io3: t => { t = cl(t, 0, 1); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    sine: t => { t = cl(t, 0, 1); return -(Math.cos(Math.PI * t) - 1) / 2; },
    out3: t => { t = cl(t, 0, 1); return 1 - Math.pow(1 - t, 3); },
    expo: t => { t = cl(t, 0, 1); return t === 1 ? 1 : 1 - Math.pow(2, -10 * t); },
    in3: t => { t = cl(t, 0, 1); return t * t * t; },
    back: (t, c = 1.6) => { t = cl(t, 0, 1); return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  };
  const spring = (t, k = 7, w = 10) => t <= 0 ? 0 : 1 - Math.exp(-k * t) * Math.cos(w * t);
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  const SCHEMES = {
    saltire: { name: 'Saltire blue', bg: '#1d5bbd', dot: '#16489a' },
    chalk: { name: 'Chalkboard green', bg: '#25463b', dot: '#1d382f' },
    studio: { name: 'Night studio', bg: '#152340', dot: '#1d2f55' },
    bru: { name: 'Irn-Bru orange', bg: '#ee7a1c', dot: '#d9670f' },
    newsprint: { name: 'Newsprint', bg: '#e6dfcc', dot: '#d3c9b0' },
    charcoal: { name: 'Charcoal', bg: '#2b2e34', dot: '#35393f' },
  };
  const BASE = { paper: '#f4eedf', ink: '#0d1420', shadow: '#08101c', grid: '#ddd3bb', text: '#0d1420' };
  const COLOURS = { 'Irn-Bru orange': '#f5821f', 'Neon red': '#e3302c', 'Saltire blue': '#1d5bbd', 'Grass green': '#3fae49', 'Sunshine yellow': '#f7c531', 'Thistle purple': '#8a5cc2', 'Sky teal': '#2bb3b1', 'Ink black': '#0d1420' };
  function palette(look) { const s = SCHEMES[look.scheme] || SCHEMES.saltire; return Object.assign({}, BASE, s, { accent: look.accent || COLOURS['Irn-Bru orange'], accent2: look.accent2 || COLOURS['Neon red'] }); }
  function dims(format) { return format === '9:16' ? { W: 1080, H: 1920 } : { W: 1920, H: 1080 }; }

  const FONT = { display: 'Anton, Impact, "Arial Narrow", sans-serif', label: '"Archivo Narrow", "Arial Narrow", Arial, sans-serif' };
  const fd = s => `${s}px ${FONT.display}`, fl = (s, w = 700) => `${w} ${s}px ${FONT.label}`;

  // Halftone background, cached per scheme and size.
  const bgCache = {};
  function bgTile(P, W, H, texture) {
    const key = P.bg + P.dot + W + 'x' + H + texture;
    if (bgCache[key]) return bgCache[key];
    const pad = Math.round(Math.max(W, H) * 0.12), c = document.createElement('canvas'); c.width = W + pad * 2; c.height = H + pad * 2;
    const g = c.getContext('2d'); g.fillStyle = P.bg; g.fillRect(0, 0, c.width, c.height);
    if (texture) {
      const step = Math.round(Math.min(W, H) / 54); g.fillStyle = P.dot;
      for (let y = 0, r = 0; y < c.height; y += step, r++) for (let x = (r % 2) * step / 2; x < c.width + step; x += step) {
        const f = cl((x * 0.55 + y) / (c.width * 0.55 + c.height), 0, 1), rad = step * (0.04 + Math.pow(f, 1.3) * 0.3);
        g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
      }
    }
    const gr = g.createRadialGradient(c.width * 0.45, c.height * 0.42, Math.min(W, H) * 0.1, c.width * 0.5, c.height * 0.5, Math.max(W, H) * 0.75);
    gr.addColorStop(0, 'rgba(255,255,255,0.07)'); gr.addColorStop(1, 'rgba(0,0,30,0.26)'); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    const out = { c, pad }; bgCache[key] = out; return out;
  }
  function drawBg(ctx, P, look, W, H, px = 0, py = 0, hook = true) {
    if (!look.transparent) { const b = bgTile(P, W, H, look.texture !== false); ctx.drawImage(b.c, -b.pad + cl(px, -b.pad, b.pad), -b.pad + cl(py, -b.pad, b.pad)); }
    if (hook) behind(ctx);
  }
  // Layers set to "behind the scene" are drawn here: straight after the background, before the clip's own content
  const hookBox = { fn: null };
  function behind(ctx) { const f = hookBox.fn; if (f) { hookBox.fn = null; f(ctx); } }

  // Comic drawing kit. Sizes are in frame pixels; u is a unit equal to min(W,H)/1080.
  function panel(ctx, x, y, w, h, P, u, opt = {}) {
    const sh = (opt.shadow ?? 16) * u;
    ctx.fillStyle = P.shadow; ctx.fillRect(x + sh, y + sh, w, h);
    ctx.fillStyle = opt.fill || P.paper; ctx.fillRect(x, y, w, h);
    if (opt.grain) { ctx.save(); ctx.globalAlpha = 0.5; ctx.imageSmoothingEnabled = false; ctx.fillStyle = grain(ctx);   /* faint noise looks the same unsmoothed, and sampling it smoothed under the camera's zoom was half a chart frame */ ctx.fillRect(x, y, w, h); ctx.restore(); }
    ctx.lineWidth = 7 * u; ctx.strokeStyle = P.ink; ctx.lineJoin = 'miter'; ctx.strokeRect(x, y, w, h);
  }
  let grainPat = null;
  function grain(ctx) {
    if (grainPat) return grainPat; const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'), im = g.createImageData(160, 160), r = rng(7);
    for (let i = 0; i < im.data.length; i += 4) { im.data[i] = 95; im.data[i + 1] = 80; im.data[i + 2] = 55; im.data[i + 3] = r() * 26; }
    g.putImageData(im, 0, 0); grainPat = ctx.createPattern(c, 'repeat'); return grainPat;
  }
  function banner(ctx, text, cx, cy, fs, fill, txt, P, rot = 0, sc = 1) {
    if (!text || sc <= 0.001) return { w: 0, h: 0 };
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(sc, sc); ctx.font = fd(fs);
    const w = ctx.measureText(text).width + fs * 0.9, h = fs * 1.42, s = fs * 0.12;
    ctx.fillStyle = P.shadow; ctx.fillRect(-w / 2 + s, -h / 2 + s, w, h); ctx.fillStyle = fill; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.lineWidth = Math.max(2, fs * 0.08); ctx.strokeStyle = P.ink; ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = txt; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, fs * 0.05);
    ctx.restore(); return { w, h };
  }
  const ARROW = [[0, 0], [-38, -28], [-38, -12], [-110, -12], [-110, 12], [-38, 12], [-38, 28]];
  function arrow(ctx, tx, ty, ang, size, fill, P, sq = 1) {
    const k = size / 110, path = () => { ctx.beginPath(); ARROW.forEach((p, i) => i ? ctx.lineTo(p[0] * k, p[1] * k) : ctx.moveTo(p[0] * k, p[1] * k)); ctx.closePath(); };
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(ang); ctx.scale(sq, 1 / sq);
    ctx.save(); ctx.translate(size * 0.05, size * 0.05); path(); ctx.fillStyle = P.shadow; ctx.fill(); ctx.restore();
    path(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = size * 0.055; ctx.strokeStyle = P.ink; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
  }
  // Impact lines: tapered strokes that shoot out and fade, eased so they never pop on or off.
  function burst(ctx, cx, cy, r, p, P, u, n = 14, sx = 1, sy = 1) {
    if (p <= 0 || p >= 1) return; const head = ease.out3(p), tail = ease.out3(cl((p - 0.2) / 0.8, 0, 1)), alpha = cl(p / 0.08, 0, 1) * (1 - ease.sine(cl((p - 0.5) / 0.5, 0, 1)));
    ctx.save(); ctx.fillStyle = P.ink; ctx.globalAlpha *= alpha;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + 0.25, len = r * (i % 3 ? 0.32 : 0.42), d0 = r * 0.82 + tail * len, d1 = r * 0.82 + head * len; if (d1 - d0 < 0.5) continue;
      const dx = Math.cos(a), dy = Math.sin(a), w = (6 * u) * (1 - p * 0.55), nx = -dy, ny = dx, x0 = cx + dx * d0 * sx, y0 = cy + dy * d0 * sy, x1 = cx + dx * d1 * sx, y1 = cy + dy * d1 * sy;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 + nx * w, y1 + ny * w); ctx.arc(x1, y1, w, a + Math.PI / 2, a - Math.PI / 2, true); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  function ripple(ctx, cx, cy, r, p, col, u) {
    for (let k = 0; k < 2; k++) { const q = ease.out3((p - k * 0.2) / 0.8); if (q > 0 && q < 1) { ctx.save(); ctx.globalAlpha *= (1 - q) * Math.min(1, q * 8); ctx.beginPath(); ctx.arc(cx, cy, r * (0.25 + q), 0, 7); ctx.lineWidth = 6 * u * (1 - q * 0.5); ctx.strokeStyle = col; ctx.stroke(); ctx.restore(); } }
  }
  function star(ctx, cx, cy, ro, ri, n, fill, P, u, rot = 0, seed = 1) {
    const r = rng(seed); ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const rad = i % 2 ? ri * (0.85 + r() * 0.3) : ro * (0.85 + r() * 0.3), a = rot + i * Math.PI / n; ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 6 * u; ctx.strokeStyle = P.ink; ctx.lineJoin = 'round'; ctx.stroke();
  }
  function puff(ctx, cx, cy, r, P, u, alpha) {
    if (alpha <= 0) return; ctx.save(); ctx.globalAlpha = alpha; ctx.beginPath();
    [[0, 0, 1], [-0.7, 0.2, 0.7], [0.7, 0.15, 0.75], [0.1, -0.55, 0.65]].forEach(([dx, dy, s]) => { ctx.moveTo(cx + dx * r + s * r, cy + dy * r); ctx.arc(cx + dx * r, cy + dy * r, s * r, 0, 7); });
    ctx.fillStyle = P.paper; ctx.fill(); ctx.lineWidth = 4 * u; ctx.strokeStyle = P.ink; ctx.stroke(); ctx.restore();
  }
  function speedLines(ctx, x, y, ang, len, spread, n, p, P, u, seed = 3) {
    const r = rng(seed); ctx.save(); ctx.strokeStyle = P.ink; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) { const off = (r() - 0.5) * spread, l = len * (0.5 + r() * 0.6), ph = (p * 2 + r()) % 1, a = ang + Math.PI;
      const sx = x + Math.cos(ang + Math.PI / 2) * off + Math.cos(a) * l * ph * 0.6, sy = y + Math.sin(ang + Math.PI / 2) * off + Math.sin(a) * l * ph * 0.6;
      ctx.globalAlpha = 0.65 * (1 - ph); ctx.lineWidth = 5 * u; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * l * 0.5, sy + Math.sin(a) * l * 0.5); ctx.stroke(); }
    ctx.restore();
  }
  function wrapText(ctx, text, maxW, maxLines = 3) {
    const ws = String(text).split(/\s+/).filter(Boolean), L = []; let c = '';
    ws.forEach(w => { const n = c ? c + ' ' + w : w; if (ctx.measureText(n).width > maxW && c) { L.push(c); c = w; } else c = n; });
    if (c) L.push(c); return L.slice(0, maxLines);
  }
  function fitFont(ctx, text, maxW, size, fontFn) { let s = size; ctx.font = fontFn(s); while (ctx.measureText(text).width > maxW && s > 8) { s *= 0.94; ctx.font = fontFn(s); } return s; }
  function curvePath(ctx, p) {
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      ctx.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); }
  }
  function shake(t, t0, amp, dur = 0.45) { const d = t - t0; if (d < 0 || d > dur) return [0, 0]; const a = Math.exp(-d * 9) * amp; return [Math.sin(t * 83) * a, Math.cos(t * 61) * a * 0.7]; }

  // Renders one frame of a module at full size, with optional motion blur sub samples.
  function renderInto(ctx, mod, cfg, look, W, H, t, samples, fps, scratch) {
    // Keeps the transform it is handed (a Video export below or above 1080p draws through a scaled context)
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore();
    if (samples <= 1) { mod.draw(ctx, t, cfg, look, W, H); return; }
    const sx = scratch.getContext('2d'), shutter = 0.5 / fps;
    for (let i = 0; i < samples; i++) {
      const ts = t - shutter / 2 + shutter * (i + 0.5) / samples;
      sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, scratch.width, scratch.height); mod.draw(sx, ts, cfg, look, W, H);
      ctx.globalAlpha = 1 / (i + 1); ctx.drawImage(scratch, 0, 0, W, H); ctx.globalAlpha = 1;
    }
  }

  // Live preview player.
  function Player(canvas, getState, onTime) {
    const vctx = canvas.getContext('2d'); let cpu = null, cctx = null; let park = 0, cache = null, playing = false, t = 0, last = performance.now(), dur = 5, scrubbing = false, quality = 1, avg = 0, count = 0, frozen = false, lastKey = '', mode = 'normal', loop = null;
    // Resting: while paused with nothing changing and nobody touching anything, the preview checks a few times a second
    // instead of every screen refresh, so the computer is left alone. Any click, key, typing or mouse move wakes it at once.
    let active = performance.now(), sleepT = 0; const recent = []; let lastMod = '';
    const nap = ms => { sleepT = setTimeout(() => { sleepT = 0; last = performance.now(); requestAnimationFrame(frame); }, ms); };
    // Has anything changed? The answer needs the whole clip's settings written out and compared, which for a long video is
    // a lot to do sixty times a second. So it is done when something may have changed them (a press, a key, typing, a drag
    // with the button held, a change the app reports) and otherwise four times a second as a safety net; moving the mouse
    // across the window costs nothing.
    let dirty = true, heavyKey = '', heavyAt = 0, heavyMod = '';
    const wake = ev => { if (!ev || ev.type !== 'pointermove' || ev.buttons) dirty = true; active = performance.now(); if (sleepT) { clearTimeout(sleepT); sleepT = 0; last = active; requestAnimationFrame(frame); } };
    ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'keyup', 'input', 'change', 'dragover', 'drop', 'focusin', 'resize'].forEach(k => window.addEventListener(k, wake, { capture: true, passive: true }));
    // An even beat: when a tab cannot be drawn inside one screen refresh, a new picture every second (or third) refresh,
    // each held the same length, looks far smoother than as many as possible at uneven gaps (the judder he saw on his
    // laptop: 16, 33 and 50 ms pictures mixed together). vs is the screen's refresh, div how many refreshes a picture is held.
    let vs = 1000 / 60, div = 1, lastRaf = 0, lastShown = 0, seen = 0, miss = 0, drawEma = 0, wasPlaying = false, lastUp = 0, lastDown = -1e9, hold = 1500, shownN = 0, warm = 0, lateRun = 0, qRun = 0, qHold = 0, qWait = 4000, qUpAt = -1e9, qLateAt = -1e9; const beatOf = {}, qLim = [1e9, 1e9, 1e9, 1e9, 1e9];
    // (for a tab that puts an even beat before sharpness, below) the smallest the playing preview may go at a beat, and what a drawing time would be at another size (seven tenths of it goes with the pixels)
    const qFloor = d => d === 1 ? Math.min(1, 1 / Math.min(window.devicePixelRatio || 1, 1.5)) : 0.5, atSize = (ms, k) => ms * (0.3 + 0.7 * k * k);
    let ladder = null, ladderFor = 0; const LADDER = () => { const dp = window.devicePixelRatio || 1; if (!ladder || ladderFor !== dp) { ladderFor = dp; ladder = []; for (let d = 1; d <= 4; d++) [1, 0.85, 0.7, 0.55, 0.5].forEach(q => { const qq = Math.max(q, qFloor(d)); if (!ladder.some(x => x[0] === d && x[1] === qq)) ladder.push([d, qq]); }); } return ladder; };
    function frame(now) {
      const rg = now - lastRaf; lastRaf = now; if (rg > 5 && rg < 22) vs = vs * 0.9 + rg * 0.1;
      if (playing && !scrubbing && div > 1 && now - lastShown < (div - 0.5) * vs) { requestAnimationFrame(frame); return; }   // hold this picture until its time is up
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const st = getState(); if (!st || frozen) { nap(250); return; }
      const { mod, cfg, look } = st, { W, H } = dims(look.format);
      if (mod.id !== lastMod) { lastMod = mod.id; recent.length = 0; div = beatOf[mod.id] || 1; seen = miss = 0; drawEma = 0; hold = 1500; lateRun = 0; qRun = 0; qHold = 0; qWait = 4000; qLim.fill(1e9); }   // and its beat is remembered for when he comes back to it   // each tab's drawing time is its own
      dur = mod.duration(cfg, look);
      if (park === 1) { park = 2; try { t = mod.park ? cl(mod.park(cfg, look), 0, dur) : dur; } catch (e) { t = dur; } }   // resting on the finished picture (see toEnd)
      if (playing && !scrubbing) { t += dt; if (loop) { if (t > loop[1] || t < loop[0] - 0.05) t = loop[0]; } else if (t >= dur) { t = dur; playing = false; } }
      // When paused, only redraw if something actually changed (time, settings or size), so the computer isn't kept busy
      if (!playing) { if (dirty || now - heavyAt > 240 || mod.id !== heavyMod) { heavyKey = JSON.stringify(cfg) + JSON.stringify(look); heavyAt = now; heavyMod = mod.id; dirty = false; }
        const key = t.toFixed(4) + '|' + mode + (previewOnCpu() ? 'c' : 'g') + (scrubbing ? 's' : '') + '|' + mod.id + '|' + (typeof Media !== 'undefined' ? Media.tick : 0) + '|' + (typeof CutMedia !== 'undefined' ? CutMedia.tick : 0) + '|' + (typeof Character !== 'undefined' ? Character.ticks : 0) + '|' + (typeof Packs !== 'undefined' ? Packs.version : 0) + '|' + heavyKey + canvas.clientWidth + 'x' + canvas.clientHeight + '|' + (E.fontVersion || 0) + '|' + (typeof GeoData !== 'undefined' ? GeoData.state.version : 0); if (key === lastKey) { if (performance.now() - active > 700) { nap(200); return; } onTime && onTime(Math.min(t, dur), dur, playing); requestAnimationFrame(frame); return; } lastKey = key; } else lastKey = '';
      // Normal previews are at most 1.5 pixels per screen pixel (a sharp laptop screen at scale 2 doesn't need 4 times the work)
      const dpr = mode === 'draft' ? Math.min(1, window.devicePixelRatio || 1) * 0.5 : Math.min(window.devicePixelRatio || 1, mode === 'full' ? 2 : 1.5) * (mode === 'full' || (!playing && !scrubbing) ? 1 : quality), cw = canvas.clientWidth, ch = canvas.clientHeight;   // a paused picture is always at full sharpness; only the playing one gives any up (below)
      const pxW = Math.round(cw * dpr), pxH = Math.round(ch * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) { canvas.width = pxW; canvas.height = pxH; }
      // Draw on the processor and hand the finished picture over in one go: on built in graphics (his Intel laptop) painting
      // thousands of chalk strokes through the graphics card was 2 to 6 times slower. "Graphics card" in the gear goes direct.
      const onCpu = previewOnCpu(); let ctx = vctx;
      if (onCpu) { if (!cpu) cpu = document.createElement('canvas'); if (cpu.width !== pxW || cpu.height !== pxH) { cpu.width = pxW; cpu.height = pxH; cctx = null; } if (!cctx) cctx = cpu.getContext('2d', { willReadFrequently: true }); ctx = cctx; }
      const fs = performance.now();
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      const k = Math.min(canvas.width / W, canvas.height / H), ox = (canvas.width - W * k) / 2, oy = (canvas.height - H * k) / 2;
      if (look.transparent) { checker(ctx, ox, oy, W * k, H * k); }
      ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, W * k, H * k); ctx.clip(); ctx.translate(ox, oy); ctx.scale(k, k);
      // While playing, use the smooth preview's ready made frame when there is one; paused frames are always drawn live
      const cf = cache && playing && !scrubbing && cache.frameAt ? cache.frameAt(Math.min(t, dur)) : null;
      if (cf) { ctx.drawImage(cf, 0, 0, W, H); } else
      try { mod.draw(ctx, Math.min(t, dur), cfg, Object.assign({}, look, { preview: mode !== 'full', paused: !playing || scrubbing, scrub: scrubbing }), W, H); } catch (e) { console.error(e); }   // scrub: a tab may draw the quick way while the scrubber is dragged (the Studio does); the frame is drawn again in full when it is let go
      ctx.restore(); if (onCpu && pxW > 0 && pxH > 0) { vctx.setTransform(1, 0, 0, 1, 0, 0); vctx.clearRect(0, 0, canvas.width, canvas.height); vctx.drawImage(cpu, 0, 0); } onTime && onTime(Math.min(t, dur), dur, playing);
      // Keep the preview smooth: drop the preview resolution a notch on slow frames, raise it again when there's headroom.
      const ms = performance.now() - fs; avg = avg * 0.9 + ms * 0.1; if (!cf) { recent.push(ms); if (recent.length > 5) recent.shift(); }
      // Choosing the beat. Up: pictures arriving late one time in four, two checks running (so a stumble as playing starts
      // does not count), mean this beat cannot be held and each picture is shown a refresh longer; past two refreshes only
      // when half of them are late and the drawing itself is why. Down: when the drawing would fit the quicker beat with
      // room to spare, and not straight after a failed try (each failed try waits twice as long before the next, up to
      // half a minute), so a tab on the edge settles on the beat it can keep and a clip with one heavy stretch goes back
      // to full rate after it.
      if (playing && !scrubbing && wasPlaying) { const gap = now - lastShown, cost = (drawEma = drawEma ? drawEma * 0.85 + ms * 0.15 : ms) + 3; if (++warm > 10) { seen++; if (gap > (div + 0.5) * vs) miss++; }
        if (seen >= 12) { const late = div === 1 ? miss >= 3 : miss >= 6 && cost > div * vs * 0.9;
          /* A tab that asks for it (evenFirst: the Studio, where nearly every millisecond is painting and goes with the
             picture's size) gives up a little sharpness before it gives up the beat. Its states, best first: sixty pictures
             a second at full size, at 0.85, at the smallest sixty may go (one preview pixel a screen pixel); then thirty at
             full size, 0.85, 0.7, 0.55, half; then twenty, fifteen. When pictures come late one time in four for two
             checks running (or three in four in one) and the drawing is a fair share of the time there is, it moves to the
             first state further down that the drawing time says will fit (one move, not a step at a time: a slow machine
             would spend seconds getting there), as far as thirty a second at half size; below thirty it follows the rule
             for every tab. The drawing time at which a beat failed is remembered a while (qLim) so it is not put straight
             back to where it failed. */
          const even = !!mod.evenFirst && mode === 'normal' && !cf, lateQ = even && miss >= 3 && drawEma > 0.4 * div * vs; qRun = lateQ ? qRun + 1 : 0; let to = null;
          if (lateQ && (qRun >= 2 || miss >= 9)) { const L = LADDER(), at = L.findIndex(x => x[0] === div && x[1] <= quality + 0.02), from = at >= 0 ? at : L.map(x => x[0]).lastIndexOf(div),
              rest = L.slice(from + 1).filter(x => x[0] === div || (div === 1 && x[0] === 2 && x[1] <= quality + 0.02));   // a smaller size at this beat, or from sixty to thirty at no bigger a size (it is put back up from there if there is room); below thirty only by the rule for every tab
            to = rest.find(x => atSize(drawEma, x[1] / quality) + 3 < x[0] * vs * 0.85) || rest[rest.length - 1] || null; }
          if (to) { qRun = 0; lateRun = 0; qLateAt = now; qLim[div] = Math.min(qLim[div], drawEma); drawEma = atSize(drawEma, to[1] / quality); quality = to[1]; qWait = now - qUpAt < 6000 ? Math.min(30000, qWait * 2) : 4000; qHold = now + qWait;
            if (to[0] !== div) { div = to[0]; hold = now - lastDown < 6000 ? Math.min(30000, hold * 2) : 1500; lastUp = now; beatOf[mod.id] = div; } }
          else { lateRun = late ? lateRun + 1 : 0;
            if (lateRun >= 2 && div < 4) { div++; lateRun = 0; qRun = 0; qHold = now + 1000; hold = now - lastDown < 6000 ? Math.min(30000, hold * 2) : 1500; lastUp = now; beatOf[mod.id] = div; }
            else if (div > 1 && !late && now - lastUp > hold) {
              if (!even) { if (cost < (div - 1) * vs * 0.85) { div--; lastDown = now; beatOf[mod.id] = div; } }
              else { const to = LADDER().find(x => x[0] === div - 1 && atSize(drawEma, x[1] / quality) + 3 < x[0] * vs * 0.85 && atSize(drawEma, x[1] / quality) < 0.85 * qLim[x[0]]);   // the quicker beat, at the sharpest size that fits it
                if (to) { div--; lastDown = now; beatOf[mod.id] = div; drawEma = atSize(drawEma, to[1] / quality); quality = to[1]; qHold = now + 2000; qRun = 0; } } } }
          seen = miss = 0; } }
      else if (!playing) warm = 0;
      wasPlaying = playing && !scrubbing; lastShown = now; shownN++;
      /* Sharpness is given up only to hold thirty pictures a second: when the playing pictures take nearly three quarters
         of two screen refreshes to draw (24 ms at 60 a second: any closer and some arrive late), a notch off the preview's
         size; back up when the next size up would fit in a little over half (18 ms).
         (It used to drop whenever a picture took over 20 ms and only come back under 8: a tab drawing in 10 to 20 ms that
         had once dipped sat at a soft picture for good, and the heavy pictures drawn while paused pushed it down too.) */
      if (!cf && playing && !scrubbing && ++count % 30 === 0 && mode === 'normal') { const two = 2 * vs;
        if (mod.evenFirst) {   // (see the beat above) back up only when the next size would fit in a little over half the beat, was not what failed, and nothing has been late since
          if (now - qLateAt > 20000) qLim.fill(1e9);
          if (div > 1 && drawEma > 0.72 * div * vs && quality > 0.5) { const q2 = Math.max(0.5, quality - 0.15); drawEma = atSize(drawEma, q2 / quality); quality = q2; qHold = now + 2000; }
          else if (quality < 1 && now > qHold && !qRun && !lateRun) { const q2 = Math.min(1, quality + 0.1), pred = atSize(drawEma, q2 / quality); if (pred < 0.55 * div * vs && pred < 0.85 * qLim[div]) { quality = q2; drawEma = pred; qUpAt = now; } } }
        else if (drawEma > 0.72 * two && quality > 0.5) quality = Math.max(0.5, quality - 0.15); else if (quality < 1 && drawEma * Math.pow((quality + 0.1) / quality, 2) < 0.55 * two) quality = Math.min(1, quality + 0.1); }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return {
      setCache(c) { cache = c; wake(); }, play() { playing = true; wake(); }, pause() { playing = false; wake(); }, freeze(v) { frozen = !!v; wake(); }, toggle() { if (!playing && !loop && (t >= dur - 1e-3 || park === 2)) t = 0; park = 0; playing = !playing; wake(); return playing; }, reset() { t = loop ? loop[0] : 0; playing = false; park = 0; wake(); },
      /* Rest on the finished picture instead of the empty first frame (a chart being typed in is seen as it will end up); Play
         then starts from the beginning. The tab says where with park(cfg, look), else it is the last frame. */
      toEnd() { playing = false; park = loop ? 0 : 1; if (loop) t = loop[0]; wake(); },
      restart() { t = loop ? loop[0] : 0; playing = true; park = 0; wake(); }, seek(v) { t = v; park = 0; wake(); }, setMode(m) { mode = m; quality = 1; wake(); }, setLoop(r) { loop = r; if (r) { t = r[0]; playing = true; } wake(); }, get loop() { return loop; }, scrub(on) { scrubbing = on; wake(); }, wake, get drawMs() { if (!recent.length) return 0; const r = recent.slice().sort((a, b) => a - b); return r[r.length >> 1]; }, get t() { return t; }, get playing() { return playing; }, get beat() { return div; }, get pictures() { return shownN; }, get refresh() { return vs; },
    };
  }
  function checker(ctx, x, y, w, h) { const s = 12; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = '#cfcfcf'; ctx.fillRect(x, y, w, h); ctx.fillStyle = '#efefef'; for (let j = 0; j * s < h; j++) for (let i = (j % 2); i * s < w; i += 2) ctx.fillRect(x + i * s, y + j * s, s, s); ctx.restore(); }

  // Export: MP4 via WebCodecs H.264 and our muxer.
  async function pickCodec(W, H, fps) {
    const list = ['avc1.640033', 'avc1.64002A', 'avc1.640028', 'avc1.4D402A', 'avc1.42E02A'];
    for (const codec of list) {
      for (const hw of ['prefer-hardware', 'no-preference']) {
        const c = { codec, width: W, height: H, framerate: fps, bitrate: Math.round(Math.min(80e6, Math.max(12e6, W * H * fps * 0.32))), // about 40 Mbps at 1080p60: a clean master for After Effects
          bitrateMode: 'variable', latencyMode: 'quality', hardwareAcceleration: hw, avc: { format: 'avc' } };
        try { const s = await VideoEncoder.isConfigSupported(c); if (s.supported) return s.config; } catch (e) { }
      }
    }
    return null;
  }
  async function exportMP4(mod, cfg, look, { fps = 60, blur = 'smart', onProgress, signal, onInfo, range } = {}) {
    if (document.fonts) await document.fonts.ready;
    if (typeof VideoEncoder === 'undefined') throw new Error('This browser cannot encode video. Open the file in Microsoft Edge or Google Chrome.');
    const { W, H } = dims(look.format), dur = mod.duration(cfg, look), t0 = range ? cl(range[0], 0, dur) : 0, t1 = range ? cl(range[1], t0 + 1 / fps, dur) : dur, n = Math.ceil((t1 - t0) * fps) + 1;
    const config = await pickCodec(W, H, fps); if (!config) throw new Error('H.264 encoding is not available in this browser. Update Edge and try again.');
    const chunks = []; let avcC = null, err = null;
    const enc = new VideoEncoder({ output: (chunk, meta) => { if (meta && meta.decoderConfig && meta.decoderConfig.description) avcC = new Uint8Array(meta.decoderConfig.description); const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); chunks.push({ d, ts: chunk.timestamp, key: chunk.type === 'key' }); }, error: e => { err = e; } });
    enc.configure(config);
    const lookX = Object.assign({}, look, { transparent: false, preview: false });
    try {
      await Render.renderFrames(mod, cfg, lookX, { fps, blur, signal, onInfo, frames: n, t0, onFrame: async (vf, i) => {
        if (err) { vf.close(); throw err; }
        enc.encode(vf, { keyFrame: i % fps === 0 }); vf.close(); // a keyframe every second keeps scrubbing snappy in editors
        while (enc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 2));
        if (i % 4 === 0) onProgress && onProgress(i / n);
      } });
      await enc.flush();
    } finally { try { enc.close(); } catch (e) { } }
    if (err) throw err; if (!avcC) throw new Error('The encoder did not return stream settings.');
    const timescale = fps * 1000, delta = 1000;
    const sortedTs = chunks.map(c => c.ts).sort((a, b) => a - b);
    let shift = 0; chunks.forEach((c, i) => { shift = Math.max(shift, Math.round((sortedTs[i] - c.ts) * timescale / 1e6)); });
    const samplesOut = chunks.map((c, i) => ({ data: c.d, dur: delta, key: c.key, cto: Math.round(c.ts * timescale / 1e6) - i * delta + shift }));
    const mp4 = MP4Mux.mux({ width: W, height: H, timescale, samples: samplesOut, avcC });
    onProgress && onProgress(1);
    return new Blob([mp4], { type: 'video/mp4' });
  }

  // Export: transparent PNG sequence, written straight to a folder when possible, otherwise a zip.
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function Zip() {
    const parts = [], central = []; let offset = 0;
    const le = (n, b) => { const a = []; for (let i = 0; i < b; i++) a.push((n >>> (8 * i)) & 255); return a; };
    return {
      add(name, data) {
        const nm = new TextEncoder().encode(name), crc = crc32(data);
        const head = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(crc, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(nm.length, 2), 0, 0]);
        parts.push(head, nm, data);
        central.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(crc, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(nm.length, 2), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le(offset, 4)]), nm);
        offset += head.length + nm.length + data.length;
      },
      blob() {
        let size = 0; central.forEach(c => size += c.length); const count = central.length / 2;
        const end = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...le(count, 2), ...le(count, 2), ...le(size, 4), ...le(offset, 4), 0, 0]);
        return new Blob([...parts, ...central, end], { type: 'application/zip' });
      }
    };
  }
  async function exportPNG(mod, cfg, look, { fps = 60, blur = 'smart', onProgress, signal, dir, range } = {}) {
    if (document.fonts) await document.fonts.ready;
    const { W, H } = dims(look.format), dur = mod.duration(cfg, look), t0 = range ? cl(range[0], 0, dur) : 0, t1 = range ? cl(range[1], t0 + 1 / fps, dur) : dur, n = Math.ceil((t1 - t0) * fps) + 1;
    if (mod.mediaFor && typeof Media !== 'undefined') await Media.ensure(mod.mediaFor(cfg));
    const lookX = Object.assign({}, look, { transparent: true, preview: false }), zip = dir ? null : Zip(), R = Render.frameRenderer(mod, cfg, lookX, W, H, fps, blur, true, t0);
    const toPng = c => c.convertToBlob ? c.convertToBlob({ type: 'image/png' }) : new Promise(r => c.toBlob(r, 'image/png'));
    const pipe = typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function'; let chain = Promise.resolve(); const pend = [];
    for (let i = 0; i < n; i++) {
      if (signal && signal.aborted) throw new Error('Export cancelled.');
      if (mod.mediaAt && typeof Media !== 'undefined') await Media.prepare(mod.mediaAt(cfg, t0 + i / fps, lookX));
      R.render(i);
      // packed and saved in the background while the next frame is drawn (a few at once), in frame order
      const name = 'frame_' + String(i).padStart(5, '0') + '.png', job = pipe ? createImageBitmap(R.canvas).then(bmp => { const oc = new OffscreenCanvas(bmp.width, bmp.height); oc.getContext('bitmaprenderer').transferFromImageBitmap(bmp); return oc.convertToBlob({ type: 'image/png' }); }) : toPng(R.canvas);
      if (!pipe) await job;
      chain = chain.then(async () => { const blob = await job; if (dir) { const fh = await dir.getFileHandle(name, { create: true }), w = await fh.createWritable(); await w.write(blob); await w.close(); } else zip.add(name, new Uint8Array(await blob.arrayBuffer())); });
      pend.push(chain); if (pend.length > 3) await pend.shift(); if (pipe) await new Promise(r => setTimeout(r, 0));
      if (i % 3 === 0) onProgress && onProgress(i / n);
    }
    await chain;
    onProgress && onProgress(1); return dir ? null : zip.blob();
  }
  async function saveBlob(blob, name, types) {
    if (window.showSaveFilePicker) {
      try { const h = await showSaveFilePicker({ suggestedName: name, types }); const w = await h.createWritable(); await w.write(blob); await w.close(); return true; }
      catch (e) { if (e.name === 'AbortError') return false; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return true;
  }

  function title(ctx, text, t, W, H, C, u, y) {
    /* The title banner of the map, timeline and pictogram tabs. It used to swell up on a spring and rock several times; it
       now drops into place from just above, a touch big, and settles with one small rock (quality pass, November 2026). */
    if (!text) return; const x = (t - 0.05) / 0.42; if (x <= 0) return; const e = ease.out3(x), T = String(text).toUpperCase(), fs0 = (H > W ? 60 : 62) * u;   /* read on a phone: it was 48 */
    ctx.font = fd(fs0); const w = ctx.measureText(T).width + fs0 * 0.9, k = Math.min(1, W * 0.86 / w);
    ctx.save(); ctx.globalAlpha *= Math.min(1, x * 3.5);
    banner(ctx, T, W / 2, (y ?? H * (H > W ? 0.075 : 0.085)) - (1 - e) * 64 * u, fs0 * k, C.accent2, '#fff', C, (-2 - 5 * (1 - e)) * Math.PI / 180 + wob(t - 0.05 - 0.4, 0.016, 8, 19), 1 + 0.14 * (1 - e));
    ctx.restore();
  }
  function fadeIn(ctx, t, W, H, C, look) { const f = 1 - ease.expo(t / 0.35); if (f > 0 && !look.transparent) { ctx.save(); ctx.globalAlpha = f; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); ctx.restore(); } }
  function hexMix(a, b, t) { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16); const r = Math.round(lerp(pa >> 16, pb >> 16, t)), g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(lerp(pa & 255, pb & 255, t)); return `rgb(${r},${g},${bl})`; }
  function camera(ctx, W, H, fx, fy, z, t, u, shx = 0, shy = 0) { const d = Math.min(1, t / 1.2); fx += Math.sin(t * 0.9) * 3 * u * d; fy += Math.cos(t * 0.7) * 2.5 * u * d; ctx.translate(W / 2 + shx, H / 2 + shy); ctx.scale(z, z); ctx.translate(-fx, -fy); return [fx, fy]; }
  // Timing overrides from dragging bars on the timeline: cfg.timing[id] = seconds. Missing means automatic.
  const tm = (cfg, id) => { const v = cfg && cfg.timing && +cfg.timing[id]; return v > 0 && isFinite(v) ? v : undefined; };
  const setTm = (cfg, id, v) => { if (!cfg.timing || typeof cfg.timing !== 'object') cfg.timing = {}; cfg.timing[id] = Math.round(Math.max(0.1, Math.min(600, v)) * 100) / 100; };
  // Where previews are drawn: the processor by default (much faster on built in graphics), or straight on the graphics card
  const previewOnCpu = () => { try { return localStorage.getItem('patter-draw') !== 'gpu'; } catch (e) { return true; } };
  // Clock readouts shared by every timeline and the play bar: minutes, seconds and frames, and the short labels on a ruler
  const tc = (s, fps = 30) => { s = Math.max(0, +s || 0); const m = Math.floor(s / 60), sec = Math.floor(s % 60), f = Math.min(fps - 1, Math.floor((s - Math.floor(s)) * fps + 1e-6)); return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0') + ':' + String(f).padStart(2, '0'); };
  const rulerLabel = (s, step) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; if (step >= 1) return m + ':' + String(Math.round(r)).padStart(2, '0'); const d = step < 0.1 ? 2 : 1, v = r.toFixed(d); return m + ':' + (r < 10 ? '0' : '') + v; };
  /* The motion kit (quality pass on the Graphics tabs, November 2026).
     smear: a thing drawn with a true smear along the way it is travelling, for the few frames it moves fast (a clipping
     thrown in, a card whipping across). fn(g) draws it; box = [x0, y0, x1, y1] covers everything it draws, in the
     coordinates ctx is in; vx, vy is its speed in those units a second. Slow things are drawn straight, at no cost. It
     works along the surface's sides only (up, down, across), which is how things fly in here; under a turned camera it
     draws straight. fn must not size anything by the scale along the travel (it is drawn squeezed that way).
     How: the thing is drawn once into a scratch picture, full size across its travel and squeezed along it, and halved
     along it (each halving an exact average) until one row is about seven pixels of travel. The smear's whole length is
     then K such rows: K copies of that small picture a row apart are added up, and the sum is stretched back onto the
     surface in one go. (One big squeeze with no adding up keeps too few rows: a thin thing lying across the travel, a
     shadow under a tilted edge, came out as a staircase. Adding up full size copies was right but cost three frames'
     worth of time.) About 5 ms a frame at 1080p here for a clipping, for the half second it flies.
     wob: a wobble that dies away (0 before d = 0): what a thing does after it lands. */
  const SHUTTER = 1 / 100, scr = {};
  const scratch = (key, w, h) => { let c = scr[key]; if (!c) c = scr[key] = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); } return c; };
  function smear(ctx, fn, box, vx, vy, key = 'sm') {
    const m = ctx.getTransform(), cv = ctx.canvas, horiz = Math.abs(vx * m.a) >= Math.abs(vy * m.d), len = Math.abs(horiz ? vx * m.a : vy * m.d) * SHUTTER;
    if (!(len > 1.6) || Math.abs(m.b) > 1e-4 || Math.abs(m.c) > 1e-4 || !cv) { fn(ctx); return; }
    const K = Math.max(1, Math.min(12, Math.round(len / 7))), each = K > 1 ? len / K : len / 1.6, pre = each >= 4 ? 2 : 1;   // each: pixels of travel in one row of the small picture
    const pad = Math.ceil(len + each) + 2, px = horiz ? pad : 2, py = horiz ? 2 : pad;
    const x0 = Math.floor(Math.max(-px, Math.min(box[0] * m.a, box[2] * m.a) + m.e - px)), x1 = Math.ceil(Math.min(cv.width + px, Math.max(box[0] * m.a, box[2] * m.a) + m.e + px));
    const y0 = Math.floor(Math.max(-py, Math.min(box[1] * m.d, box[3] * m.d) + m.f - py)), y1 = Math.ceil(Math.min(cv.height + py, Math.max(box[1] * m.d, box[3] * m.d) + m.f + py));
    const bw = x1 - x0, bh = y1 - y0; if (bw < 2 || bh < 2) return; if (bw * bh > 16e6) { fn(ctx); return; }
    const use = (c, w, h, smooth = true) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = smooth; g.imageSmoothingQuality = 'low';   /* the plain filter: halving with it is an exact average of each pair, and the finer ones cost several times more */ g.clearRect(0, 0, w + 1, h + 1); return g; };
    let cw = horiz ? Math.ceil(bw / pre) : bw, ch = horiz ? bh : Math.ceil(bh / pre), c = scratch(key, cw + 1, ch + 1), g = use(c, cw, ch);
    g.save(); g.setTransform(m.a * cw / bw, 0, 0, m.d * ch / bh, (m.e - x0) * cw / bw, (m.f - y0) * ch / bh); fn(g); g.restore();
    const target = Math.max(3, (horiz ? bw : bh) / each);
    for (let i = 0; i < 9 && (horiz ? cw : ch) > target * 1.02; i++) {
      const to = Math.max(target, (horiz ? cw : ch) / 2), nw = horiz ? Math.ceil(to) : cw, nh = horiz ? ch : Math.ceil(to), n = scratch(key + i, nw + 1, nh + 1); use(n, nw, nh).drawImage(c, 0, 0, cw, ch, 0, 0, nw, nh); c = n; cw = nw; ch = nh;
    }
    let off = 0;
    if (K > 1) { const a = scratch(key + 'a', cw + 1, ch + 1), ag = use(a, cw, ch, false); ag.globalCompositeOperation = 'lighter'; ag.globalAlpha = 1 / K;
      for (let i = 0; i < K; i++) { const o = i - (K >> 1); ag.drawImage(c, 0, 0, cw, ch, horiz ? o : 0, horiz ? 0 : o, cw, ch); }
      ag.globalAlpha = 1; ag.globalCompositeOperation = 'source-over'; c = a; off = K % 2 ? 0 : 0.5 * (horiz ? bw / cw : bh / ch); }   // an even count sits half a row to one side: put it back
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; ctx.drawImage(c, 0, 0, cw, ch, x0 + (horiz ? off : 0), y0 + (horiz ? 0 : off), bw, bh); ctx.restore();
  }
  const wob = (d, amp, decay = 9, freq = 26) => d <= 0 ? 0 : amp * Math.exp(-decay * d) * Math.sin(freq * d);
  const hexA = (c, al) => { const m = /^#([0-9a-f]{6})$/i.exec(c || ''); if (!m) return `rgba(245,130,31,${al})`; const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${al})`; };   // a colour let through (a streak that fades to nothing in its own colour)
  return { smear, wob, hexA, tc, rulerLabel, previewOnCpu, tm, setTm, hookBox, behind, title, fadeIn, hexMix, camera, cl, lerp, ease, spring, rng, SCHEMES, COLOURS, palette, dims, FONT, fd, fl, drawBg, panel, grain, banner, arrow, burst, ripple, star, puff, speedLines, wrapText, fitFont, curvePath, shake, renderInto, Player, exportMP4, exportPNG, saveBlob, checker, Zip };
})();
