/* Video: the editor. A whole video on a multi-track timeline, like CapCut.
   - The main track (cfg.items) is magnetic: clips butt up one after another, with transitions overlapping them. It holds
     clips made in the other tabs, your own footage and pictures, you in your studio (where you talk to camera) and colour cards.
   - Overlay tracks (cfg.tracks, kind 'video') hold footage, pictures and clips placed freely on top, plus adjustment clips
     that grade everything under them. Audio tracks (kind 'audio') hold voiceover, music and sound effects.
   - Text, stickers and the rest come from Layers, on top of everything.
   Every clip can be moved, scaled, turned, cropped, masked, blended, graded, keyed, sped up, animated and keyframed. */
const Video = (() => {
  const { H, field, sel, txt, area, btn, card } = UI;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
  const NAMES = { charts: 'Chart', timeline: 'Timeline', map: 'World map', flights: 'Flights', flyover: 'Map flyover', picto: 'Pictogram', news: 'Newspaper', story: 'Story', broll: 'B roll', studio: 'Studio', char: 'Character', intro: 'Intro' };
  const COLS = { intro: '#c81d24', introtab: '#c81d24', charts: '#3b7dd8', timeline: '#2f9a8a', map: '#3c8f4a', flights: '#4f6fd0', flyover: '#2d7a6a', picto: '#b0703a', news: '#8a8a8a', story: '#7d6420', broll: '#6d4f9a', studio: '#3a5f8a', char: '#a03a6a', avatar: '#a03a6a', media: '#2a6f8f', image: '#7a5a2a', audio: '#2f7d4f', colour: '#555b66', adjust: '#6a4f8a' };
  const raw = k => ({ charts: typeof Charts !== 'undefined' && Charts, timeline: typeof Timeline !== 'undefined' && Timeline, map: typeof MapMod !== 'undefined' && MapMod, flights: typeof Flights !== 'undefined' && Flights, flyover: typeof Flyover !== 'undefined' && Flyover, picto: typeof Picto !== 'undefined' && Picto, news: typeof News !== 'undefined' && News, story: typeof Story !== 'undefined' && Story, broll: typeof Broll !== 'undefined' && Broll, studio: typeof Studio !== 'undefined' && Studio, intro: typeof Intro !== 'undefined' && Intro, char: typeof Character !== 'undefined' && Character })[k] || null;
  const modOf = k => { const m = raw(k); return m ? (typeof Layers !== 'undefined' ? Layers.wrap(m) : m) : null; };
  const hooks = {};
  const nid = p => p + Math.random().toString(36).slice(2, 9);
  const lookFor = (it, look) => { const L = Object.assign({}, look, it.look || {}); if (it.mod === 'story' || it.mod === 'broll') L.scheme = 'chalk'; L.exporting = !!(look && look.cutEnv && !look.preview); delete L.cutEnv; return L; };
  const WPS = 2.6;
  const fitWords = s => r2(cl(String(s || '').trim().split(/\s+/).filter(Boolean).length / WPS + 0.6, 1.2, 120));
  const M = id => typeof CutMedia !== 'undefined' ? CutMedia.info(id) : null;
  const isVis = it => it && it.kind !== 'audio';
  const hasPic = it => it && (it.kind === 'clip' || it.kind === 'media' || it.kind === 'colour' || it.kind === 'avatar' || it.kind === 'intro');

  /* ---------- Lengths and layout ---------- */
  function natural(it, look) { const Mo = modOf(it.mod); if (!Mo || !it.cfg) return 3; let d = 3; try { d = Mo.duration(it.cfg, lookFor(it, look)); } catch (e) { } return d > 0 && isFinite(d) ? d : 3; }
  const speedOf = it => cl(+it.speed || 1, 0.05, 100);
  // Speed curves (CapCut's "Curve" speed): it.curve = { k, pts: [[u, m]], a, b }. m is a speed multiplier (0.1 to 10,
  // times the clip's speed) along the source from a to b (fixed when the curve was put on, so trims and splits keep its
  // shape where it was). Timeline time maps to source time by adding up the time each little bit of source takes.
  const CURVES = { montage: { label: 'Montage', pts: [[0, 1], [0.25, 3], [0.5, 0.6], [0.75, 3], [1, 1]] }, hero: { label: 'Hero', pts: [[0, 1.6], [0.38, 1.6], [0.5, 0.25], [0.62, 1.6], [1, 1.6]] },
    bullet: { label: 'Bullet time', pts: [[0, 3], [0.33, 3], [0.45, 0.3], [0.62, 0.3], [0.74, 3], [1, 3]] }, jump: { label: 'Jump cut', pts: [[0, 1], [0.4, 1], [0.5, 6], [0.6, 1], [1, 1]] },
    flashIn: { label: 'Flash in', pts: [[0, 6], [0.3, 1], [1, 1]] }, flashOut: { label: 'Flash out', pts: [[0, 1], [0.7, 1], [1, 6]] }, slowmo: { label: 'Slow middle', pts: [[0, 1], [0.35, 1], [0.5, 0.3], [0.65, 1], [1, 1]] } };
  const curvePts = it => { const c = it && it.curve; if (!c || typeof c !== 'object') return null; const P = Array.isArray(c.pts) ? c.pts.filter(q => Array.isArray(q) && isFinite(+q[0]) && isFinite(+q[1])).map(q => [cl(+q[0], 0, 1), cl(+q[1], 0.1, 10)]).sort((x, y) => x[0] - y[0]) : null; return P && P.length >= 2 ? P : null; };
  function curveMul(P, u) { if (u <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (u <= P[i][0]) { const [u0, m0] = P[i - 1], [u1, m1] = P[i], f = u1 > u0 ? (u - u0) / (u1 - u0) : 1, e = 0.5 - 0.5 * Math.cos(Math.PI * f); return Math.exp(Math.log(m0) + (Math.log(m1) - Math.log(m0)) * e); } return P[P.length - 1][1]; }
  const curveCache = new Map();
  function curveMap(it, a, b) {
    const P = curvePts(it); if (!P || !(b > a)) return null; const s0 = speedOf(it), ca = isFinite(+it.curve.a) ? +it.curve.a : a, cb = isFinite(+it.curve.b) && +it.curve.b > ca ? +it.curve.b : b, key = JSON.stringify(P) + '|' + a + '|' + b + '|' + s0 + '|' + ca + '|' + cb;
    let m = curveCache.get(key); if (m) return m; if (curveCache.size > 300) curveCache.clear();
    const N = 256, T = new Float64Array(N + 1), X = new Float64Array(N + 1), dx = (b - a) / N, mul = x => s0 * curveMul(P, cl((x - ca) / (cb - ca), 0, 1));
    X[0] = a; for (let i = 1; i <= N; i++) { X[i] = a + dx * i; T[i] = T[i - 1] + dx / mul(X[i] - dx / 2); }
    const toSrc = local => { if (local <= 0) return a; if (local >= T[N]) return b; let lo = 0, hi = N; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (T[mid] <= local) lo = mid; else hi = mid; } return X[lo] + (local - T[lo]) / (T[hi] - T[lo]) * dx; };
    m = { len: T[N], toSrc, rateAt: local => mul(toSrc(local)) }; curveCache.set(key, m); return m;
  }
  const hasCurve = it => !!curvePts(it) && !(it.kind === 'media' && it.still != null);
  // A tab clip's own stretch: from its in point to its out point (seconds of the clip itself), and its whole length
  // Clips that keep animating for as long as you like (the studio is a pure function of time), so they stretch instead of holding
  const runsOn = it => !!it && it.kind === 'clip' && it.mod === 'studio';
  function clipSpan(it, look) { const nat = natural(it, look), d = runsOn(it) ? Math.max(nat, 3600) : nat, a = cl(+it.inPt || 0, 0, Math.max(0, d - 0.2)), e = it.outPt != null ? cl(+it.outPt, a + 0.1, d) : Math.max(a + 0.1, nat); return [a, e, d]; }
  const clipInner = (it, local, look) => { const [a, e] = clipSpan(it, look), cm = hasCurve(it) && curveMap(it, a, e); return Math.min(e - 1e-4, cm ? cm.toSrc(Math.max(0, local)) : a + Math.max(0, local) * speedOf(it)); };
  // Source stretch of a footage or sound clip: where it starts and ends in the file
  function srcSpan(it) { const m = M(it.asset), full = m ? (m.dur || 0) : 0; let a = cl(+it.src0 || 0, 0, Math.max(0, full - 0.04)), b = it.src1 == null ? full : cl(+it.src1, a + 0.04, Math.max(a + 0.04, full)); if (!m) b = it.src1 == null ? a + 3 : +it.src1; return [a, Math.max(a + 0.04, b)]; }
  function lenOf(it, look) { const d = lenOf0(it, look); return isFinite(d) ? Math.min(d, 36000) : 3; }   // ten hours at most
  function lenOf0(it, look) {
    if (!it) return 0;
    if (it.kind === 'avatar') return cl(+it.dur || 3, 0.3, 3600);
    if (it.kind === 'colour' || it.kind === 'adjust') return cl(+it.dur || 3, 0.1, 3600);
    if (it.kind === 'intro') { const D = typeof PatterIntro !== 'undefined' ? PatterIntro.DUR : 5; return cl(+it.dur || D, 0.3, D); }
    if (it.kind === 'media' || it.kind === 'audio') { const m = M(it.asset); if (m && m.kind === 'image') return cl(+it.dur || 4, 0.1, 3600); if (it.still != null) return cl(+it.dur || 2, 0.1, 3600); const [a, b] = srcSpan(it), cm = it.kind === 'media' && hasCurve(it) && curveMap(it, a, b); return Math.max(0.04, cm ? cm.len : (b - a) / speedOf(it)); }
    const [a, e] = clipSpan(it, look), cm = hasCurve(it) && curveMap(it, a, e); return Math.max(0.2, (cm ? cm.len : (e - a) / speedOf(it)) + cl(+it.hold || 0, 0, 600));
  }
  // A transition on a main track clip overlaps it with the next one; it can't be longer than half of either
  const TRMAX = (a, b, look) => Math.max(0, Math.min(lenOf(a, look), lenOf(b, look)) / 2 - 0.02);
  // Blank time before a main track clip (only when Snap is off; snapping closes every gap)
  const gapOf = it => { const g = +(it && it.gap) || 0; return g > 0 ? Math.min(g, 36000) : 0; };
  function trLen(it, next, look, free) { if (!it || !next || (free && gapOf(next) > 0) || !it.tr || !it.tr.k || it.tr.k === 'none') return 0; const mx = Math.min(3, TRMAX(it, next, look)); if (mx < 0.1) return 0; return cl(+it.tr.d || 0.5, 0.1, mx); }
  function layout(cfg, look) { const items = cfg.items || [], out = []; let t = 0;
    for (let i = 0; i < items.length; i++) { const it = items[i], d = lenOf(it, look), g = cfg.free ? gapOf(it) : 0; t += g; const o = { it, i, t0: t, d, trIn: out.length && !g ? out[out.length - 1].trOut : 0, trOut: trLen(it, items[i + 1], look, !!cfg.free) }; out.push(o); t += d - o.trOut; }
    return out; }
  // Puts main track clips at the times wanted (Snap off): in time order, a gap before each, never overlapping (a clip that
  // would overlap the one before goes straight after it, and the rest follow on)
  function setMainStarts(cfg, look, pairs) {
    pairs = pairs.filter(q => q && q.it).sort((a, b) => a.start - b.start || (a.k || 0) - (b.k || 0)); cfg.items = pairs.map(q => q.it);
    let pt0 = 0, pd = 0;
    pairs.forEach((q, i) => { const it = q.it, d = lenOf(it, look), prevEnd = i ? pt0 + pd : 0, g = Math.max(0, q.start - prevEnd);
      if (g > 0.004) it.gap = Math.round(g * 1000) / 1000; else delete it.gap;
      pt0 = it.gap ? prevEnd + it.gap : i ? pt0 + pd - trLen(pairs[i - 1].it, it, look, true) : 0; pd = d; });
    return cfg.items; }
  const mainStarts = (cfg, look) => layout(cfg, look).map((o, k) => ({ it: o.it, start: o.t0, k }));
  const closeGaps = cfg => (cfg.items || []).forEach(it => { delete it.gap; });
  const mainEnd = (cfg, look) => { const L = layout(cfg, look), l = L[L.length - 1]; return l ? l.t0 + l.d : 0; };
  function at(cfg, look, t) { const L = layout(cfg, look); if (!L.length) return null; let o = L[0]; for (const x of L) { if (x.t0 <= t + 1e-9) o = x; else break; } return o; }
  const tracksOf = (cfg, kind) => (cfg.tracks || []).filter(T => T && (!kind || T.kind === kind));
  function duration(cfg, look) { let d = mainEnd(cfg, look); (cfg.tracks || []).forEach(T => (T.items || []).forEach(it => { d = Math.max(d, (+it.start || 0) + lenOf(it, look)); })); return Math.max(0.5, d); }
  function defaults() {
    const clip = k => { const Mo = raw(k); return Mo ? { id: nid('i'), kind: 'clip', mod: k, name: '', cfg: Mo.defaults(), inPt: 0, hold: 0 } : null; };
    return { v: 2, bg: 'black', items: [clip('broll'), { id: nid('i'), kind: 'avatar', text: 'Aye, ye heard that right. Wait till ye see the next bit.', dur: fitWords('Aye, ye heard that right. Wait till ye see the next bit.') }, clip('charts')].filter(Boolean), tracks: [], markers: [], bin: [] };
  }
  // Every clip on any track, with where it plays on the whole timeline
  function allPlaced(cfg, look) {
    const out = layout(cfg, look).map(o => ({ it: o.it, t0: o.t0, d: o.d, track: 'main', o }));
    (cfg.tracks || []).forEach(T => (T.items || []).forEach(it => out.push({ it, t0: +it.start || 0, d: lenOf(it, look), track: T.id, T })));
    return out;
  }
  function findItem(cfg, id) { id = String(id || '').replace(/^C:/, ''); const i = (cfg.items || []).findIndex(x => x.id === id); if (i >= 0) return { it: cfg.items[i], list: cfg.items, i, track: 'main' };
    for (const T of cfg.tracks || []) { const j = (T.items || []).findIndex(x => x.id === id); if (j >= 0) return { it: T.items[j], list: T.items, i: j, track: T.id, T }; } return null; }

  /* ---------- Keyframes, animations ---------- */
  // it.kf = { prop: [[t, value, ease], ...] } with t in seconds from the clip's start
  const EASES = { lin: x => x, io: x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2, in: x => x * x, out: x => 1 - (1 - x) * (1 - x), hold: x => 0, soft: x => x * x * x * (x * (x * 6 - 15) + 10) };
  function kfAt(it, prop, local, base) { const L = it.kf && it.kf[prop]; if (!L || !L.length) return base; if (local <= L[0][0]) return L[0][1]; const z = L[L.length - 1]; if (local >= z[0]) return z[1];
    for (let i = 1; i < L.length; i++) if (local <= L[i][0]) { const a = L[i - 1], b = L[i], q = (local - a[0]) / Math.max(1e-6, b[0] - a[0]), e = EASES[b[2] || 'io'] || EASES.io; return a[1] + (b[1] - a[1]) * e(q); } return base; }
  const ANIM_IN = { none: 'None', fade: 'Fade in', zoomIn: 'Zoom in', zoomOut: 'Zoom out', pop: 'Pop', slideL: 'Slide from left', slideR: 'Slide from right', slideU: 'Slide up', slideD: 'Slide down', spin: 'Spin in', blur: 'Blur in', drop: 'Drop and bounce', swing: 'Swing in' };
  const ANIM_OUT = { none: 'None', fade: 'Fade out', zoomIn: 'Zoom in', zoomOut: 'Zoom out', pop: 'Shrink', slideL: 'Slide to left', slideR: 'Slide to right', slideU: 'Slide up', slideD: 'Slide down', spin: 'Spin out', blur: 'Blur out' };
  const ANIM_LOOP = { none: 'None', pulse: 'Pulse', wobble: 'Wobble', float: 'Float', swing: 'Swing', heartbeat: 'Heartbeat', shake: 'Shake', kenburns: 'Slow zoom' };
  const easeOut = x => 1 - Math.pow(1 - cl(x, 0, 1), 3), back = x => { x = cl(x, 0, 1); const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  function bounceOut(x) { const n = 7.5625, d = 2.75; x = cl(x, 0, 1); if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; }
  // Changes to position, size, turn, opacity and blur from the clip's animations at this moment
  function animOf(it, local, len, W, H) {
    const A = { dx: 0, dy: 0, s: 1, rot: 0, op: 1, blur: 0 };
    const ai = it.anIn, ao = it.anOut, alp = it.anLoop;
    if (ai && ai.k && ai.k !== 'none') { const d = cl(+ai.d || 0.5, 0.05, len), p = local / d; if (p < 1) { const e = easeOut(p), q = 1 - e;
      switch (ai.k) { case 'fade': A.op *= e; break; case 'zoomIn': A.s *= 0.5 + 0.5 * e; A.op *= cl(p * 3, 0, 1); break; case 'zoomOut': A.s *= 1 + 0.6 * q; A.op *= cl(p * 3, 0, 1); break; case 'pop': A.s *= back(p) || 0.001; break;
        case 'slideL': A.dx -= q * W; break; case 'slideR': A.dx += q * W; break; case 'slideU': A.dy += q * H; break; case 'slideD': A.dy -= q * H; break; case 'spin': A.rot -= q * 360; A.s *= 0.3 + 0.7 * e; break;
        case 'blur': A.blur += q * 30; A.op *= cl(p * 2, 0, 1); break; case 'drop': A.dy -= (1 - bounceOut(p)) * H * 0.8; break; case 'swing': A.rot += Math.sin(p * Math.PI * 3) * (1 - p) * 25; A.op *= cl(p * 4, 0, 1); break; } } }
    if (ao && ao.k && ao.k !== 'none') { const d = cl(+ao.d || 0.5, 0.05, len), p = (len - local) / d; if (p < 1) { const e = easeOut(p), q = 1 - e;
      switch (ao.k) { case 'fade': A.op *= e; break; case 'zoomIn': A.s *= 1 + 0.6 * q; A.op *= cl(p * 3, 0, 1); break; case 'zoomOut': A.s *= 0.5 + 0.5 * e; A.op *= cl(p * 3, 0, 1); break; case 'pop': A.s *= Math.max(0.001, e); break;
        case 'slideL': A.dx -= q * W; break; case 'slideR': A.dx += q * W; break; case 'slideU': A.dy -= q * H; break; case 'slideD': A.dy += q * H; break; case 'spin': A.rot += q * 360; A.s *= 0.3 + 0.7 * e; break; case 'blur': A.blur += q * 30; A.op *= cl(p * 2, 0, 1); break; } } }
    if (alp && alp.k && alp.k !== 'none') { const sp = cl(+alp.speed || 1, 0.1, 5), w = local * sp * Math.PI * 2;
      switch (alp.k) { case 'pulse': A.s *= 1 + 0.04 * Math.sin(w); break; case 'wobble': A.rot += 3 * Math.sin(w * 1.3); break; case 'float': A.dy += Math.sin(w * 0.6) * H * 0.012; break; case 'swing': A.dx += Math.sin(w * 0.5) * W * 0.02; break;
        case 'heartbeat': { const ph = (local * sp) % 1; A.s *= 1 + 0.06 * Math.exp(-ph * 9) + 0.04 * Math.exp(-Math.max(0, ph - 0.2) * 9) * (ph > 0.2 ? 1 : 0); break; }
        case 'shake': A.dx += (Math.sin(w * 7.1) + Math.sin(w * 11.3)) * W * 0.004; A.dy += (Math.sin(w * 8.7) + Math.sin(w * 13.1)) * H * 0.004; break; case 'kenburns': A.s *= 1 + 0.08 * cl(local / Math.max(0.1, len), 0, 1); break; } }
    return A;
  }

  /* ---------- Drawing ---------- */
  const mk = (w, h) => { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // Scratch canvases, kept between frames and reused by name
  const scr = {}; function scratch(name, w, h) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); let c = scr[name]; if (!c || c.width !== w || c.height !== h) c = scr[name] = mk(w, h); const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.clearRect(0, 0, w, h); return c; }
  // The picture a clip shows at a moment (and its size, and how far round it must be turned)
  function source(it, local, look, W, H, env, slot) {
    if (it.kind === 'colour' && it.paper) { const k = env && env.k || 1, c = scratch('paper' + (slot || '') + it.id.slice(-3), W * k, H * k), g = c.getContext('2d'), L = lookFor(it, look); g.setTransform(k, 0, 0, k, 0, 0); E.drawBg(g, E.palette(L), Object.assign({}, L, { transparent: false }), W, H, local * -5, local * -2); return { img: c, w: c.width, h: c.height, rot: 0, full: true }; }   // the paper the charts and maps are on, drifting
    if (it.kind === 'colour') return { colour: typeof it.fill === 'string' ? it.fill : typeof it.col === 'string' ? it.col : '#000000', w: W, h: H };   // fill (older cards kept it in col)
    if (it.kind === 'media') {
      const m = M(it.asset); if (!m) return { missing: it.file || it.name || 'footage', w: W, h: H };
      if (m.kind === 'image') { const b = (env && env.images && env.images.get(it.asset)) || CutMedia.image(it.asset); return b ? { img: b, w: b.width, h: b.height, rot: 0 } : { pending: true, w: m.w || W, h: m.h || H }; }
      const s = srcTime(it, local);
      if (env && env.frames) { const f = env.frames.get(it.id); if (f && f.img) { const rot = f.rot || 0, fw = f.img.displayWidth || f.img.videoWidth || f.img.width, fh = f.img.displayHeight || f.img.videoHeight || f.img.height; return { img: f.img, w: rot % 180 ? fh : fw, h: rot % 180 ? fw : fh, rot, iw: fw, ih: fh }; } return { pending: true, w: m.w || W, h: m.h || H }; }
      const el = CutMedia.live(it.asset, it.id + (slot || ''), s, !!(!look.paused && !it.rev && it.still == null), rateOf(it, local)); return el ? { img: el, w: el.videoWidth || m.w, h: el.videoHeight || m.h, rot: 0 } : { pending: true, w: m.w || W, h: m.h || H };
    }
    if (it.kind === 'intro') { if (typeof PatterIntro === 'undefined') return { colour: '#0a2556', w: W, h: H }; const k = env && env.k || 1, c = scratch('intro' + (slot || '') + it.id.slice(-3), W * k, H * k), g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0);
      try { PatterIntro.draw(g, local, W, H, { text: it.text, gull: it.gull }); } catch (e) { console.warn(e); } return { img: c, w: c.width, h: c.height, rot: 0, full: true }; }
    if (it.kind === 'clip') {
      const Mo = modOf(it.mod); if (!Mo) return { missing: 'Unknown clip', w: W, h: H };
      const k = env && env.k || 1, c = scratch('clip' + (slot || '') + it.id.slice(-3), W * k, H * k), g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0);
      const tt = clipInner(it, local, look), L = lookFor(it, look);
      g.save(); try { if (env && env.blur && Mo.blurHint && !look.preview) E.renderInto(g, Mo, it.cfg, L, W, H, tt, env.blurN ? env.blurN(Mo, it.cfg, L, tt) : 1, env.fps || 30, scratch('blurs', W, H)); else Mo.draw(g, tt, it.cfg, L, W, H); } catch (e) { console.warn(e); } g.restore();
      return { img: c, w: c.width, h: c.height, rot: 0, full: true };
    }
    return null;
  }
  // Where in its file a footage clip is at this moment
  // How fast the source is running at this moment (for the preview's video element)
  function rateOf(it, local) { if (it.kind === 'media' && hasCurve(it)) { const [a, b] = srcSpan(it), cm = curveMap(it, a, b); if (cm) return cm.rateAt(local); } return speedOf(it); }
  function srcTime(it, local) { if (it.kind === 'clip') return clipInner(it, local, hooks.look ? hooks.look() : { format: '16:9' }); if (it.still != null) return +it.still; const [a, b] = srcSpan(it), s = speedOf(it); const cm = it.kind === 'media' && hasCurve(it) && curveMap(it, a, b); if (cm) { const x = cm.toSrc(Math.max(0, local)); return it.rev ? Math.max(a, b - (x - a) - 1e-3) : Math.min(b - 1e-3, x); } return it.rev ? Math.max(a, b - local * s - 1e-3) : Math.min(b - 1e-3, a + local * s); }
  // Box the clip fills before its own moves: fitted inside the frame, filling it, or stretched
  function baseBox(it, sw, sh, W, H) { const fit = it.fit || (it.kind === 'clip' || it.kind === 'colour' || it.kind === 'intro' ? 'stretch' : 'fit'); if (fit === 'stretch') return [W, H]; const k = fit === 'fill' ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh); return [sw * k, sh * k]; }
  // Transform of a clip at a moment: position (centre, as fractions), scale, turn, opacity, flips, plus animations
  function placeOf(it, local, len, W, H) {
    const A = animOf(it, local, len, W, H);
    return { x: kfAt(it, 'x', local, it.x == null ? 0.5 : +it.x) * W + A.dx, y: kfAt(it, 'y', local, it.y == null ? 0.5 : +it.y) * H + A.dy, s: Math.max(0.001, kfAt(it, 's', local, it.s == null ? 1 : +it.s) * A.s),
      rot: kfAt(it, 'rot', local, +it.rot || 0) + A.rot, op: cl(kfAt(it, 'op', local, it.op == null ? 1 : +it.op) * A.op, 0, 1), blur: A.blur };
  }
  // Draws one clip into g (in frame units W x H). Returns the box it covers (for selecting it on the preview).
  function drawItem(g, it, local, len, look, W, H, env, slot) {
    if (it.kind === 'adjust') return adjust(g, it, local, len, look, W, H, env);
    const src = source(it, local, look, W, H, env, slot); if (!src) return null;
    const P = typeof CutGL !== 'undefined' ? CutGL.params(it, (env && env.t != null ? env.t : local)) : null, pl = placeOf(it, local, len, W, H);
    const crop = it.crop || [0, 0, 0, 0], cw = src.w * (1 - crop[0] - crop[2]), ch = src.h * (1 - crop[1] - crop[3]);
    const [bw, bh] = baseBox(it, Math.max(1, cw), Math.max(1, ch), W, H), dw = bw * pl.s, dh = bh * pl.s;
    if (pl.op <= 0.001) return [pl.x - dw / 2, pl.y - dh / 2, pl.x + dw / 2, pl.y + dh / 2];
    // Effects that move the picture
    let shake = [0, 0], zoom = 1; (it.fx || []).forEach(f => { if (f.off) return; const a = cl(f.amt == null ? 60 : +f.amt, 0, 100) / 100, tt = env && env.t != null ? env.t : local;
      if (f.k === 'shake') { /* a hand held camera: slow sway with quick jolts on top, pushed in a touch so the picture's edge never shows */ const jx = Math.sin(tt * 37) + Math.sin(tt * 23.3) + 0.7 * Math.sin(tt * 61.7 + 1.3) * Math.sin(tt * 3.1), jy = Math.sin(tt * 31) + Math.sin(tt * 19.7) + 0.7 * Math.sin(tt * 53.3 + 0.4) * Math.sin(tt * 2.3); shake = [jx * W * 0.007 * a, jy * H * 0.007 * a]; zoom *= 1 + 0.035 * a; } if (f.k === 'pulse') zoom *= 1 + 0.06 * a * Math.max(0, Math.sin(tt * Math.PI * 2)); });
    const k = env && env.k || 1;
    g.save();
    g.globalAlpha *= pl.op; if (it.blend && it.blend !== 'normal') g.globalCompositeOperation = it.blend;
    const blurPx = (P && P.blur ? P.blur * 24 : 0) + (pl.blur || 0);
    g.translate(pl.x + shake[0], pl.y + shake[1]); if (pl.rot) g.rotate(pl.rot * Math.PI / 180); g.scale((it.flipH ? -1 : 1) * zoom, (it.flipV ? -1 : 1) * zoom);
    const masked = it.mask && it.mask.k && it.mask.k !== 'none';
    // A card: a picture standing in the room beside him, with a soft shadow, a rounded edge and a line round it, all of which
    // go as it grows to fill the screen
    const cd = it.card ? cl((0.985 - pl.s) / 0.2, 0, 1) : 0, cr2 = 20 * cd; if (cd > 0) { const u = H / 1080; for (let i = 6; i > 0; i--) { g.fillStyle = `rgba(0,0,0,${0.075 * cd})`; g.beginPath(); g.roundRect(-dw / 2 - i * 6 * u, -dh / 2 - i * 4 * u + 14 * u, dw + i * 12 * u, dh + i * 11 * u, (20 + i * 7) * u); g.fill(); } g.save(); g.beginPath(); g.roundRect(-dw / 2, -dh / 2, dw, dh, cr2 * u); g.clip(); }
    const target = masked ? scratch('mask' + (slot || ''), Math.min(W * 1.5, dw * k) + 2, Math.min(H * 1.5, dh * k) + 2) : null;
    const draw = (gg, x, y, w, h) => {
      if (src.colour) { gg.fillStyle = src.colour; gg.fillRect(x, y, w, h); return; }
      if (src.missing || src.pending) { if (look.preview) { gg.fillStyle = src.missing ? 'rgba(120,30,40,0.85)' : 'rgba(20,24,32,0.9)'; gg.fillRect(x, y, w, h); if (src.missing) { gg.fillStyle = '#fff'; gg.font = `600 ${Math.max(10, Math.round(h * 0.06))}px Archivo, sans-serif`; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillText('Missing: ' + src.missing, x + w / 2, y + h / 2); } } return; }
      let img = src.img, iw = src.iw || src.w, ih = src.ih || src.h;
      // Grade and effects on the graphics chip, at no more than the size it will be shown
      if (P && CutGL.needs(P)) { const sk = Math.min(1, Math.max(Math.abs(w), Math.abs(h)) * k / Math.max(iw, ih)), ow = Math.max(2, Math.round(iw * Math.max(sk, 0.25))), oh = Math.max(2, Math.round(ih * Math.max(sk, 0.25)));
        const out = CutGL.process(img, iw, ih, ow, oh, P), tmp = scratch('graded' + (slot || ''), ow, oh); tmp.getContext('2d').drawImage(out, 0, 0); img = tmp; iw = ow; ih = oh; }
      if (blurPx > 0.3) gg.filter = `blur(${(blurPx * k).toFixed(1)}px)`;
      const rot = src.rot || 0;
      // Crop is in the shown picture's terms; for a turned picture it maps back onto the stored one
      let cx = crop[0], cy = crop[1], cr = crop[2], cb = crop[3]; if (rot === 90) [cx, cy, cr, cb] = [cy, cr, cb, cx]; else if (rot === 180) [cx, cy, cr, cb] = [cr, cb, cx, cy]; else if (rot === 270) [cx, cy, cr, cb] = [cb, cx, cy, cr];
      const sx = iw * cx, sy = ih * cy, sw2 = Math.max(1, iw * (1 - cx - cr)), sh2 = Math.max(1, ih * (1 - cy - cb));
      if (rot) { gg.save(); gg.translate(x + w / 2, y + h / 2); gg.rotate(rot * Math.PI / 180); const rw = rot % 180 ? h : w, rh = rot % 180 ? w : h; gg.drawImage(img, sx, sy, sw2, sh2, -rw / 2, -rh / 2, rw, rh); gg.restore(); }
      else gg.drawImage(img, sx, sy, sw2, sh2, x, y, w, h);
      gg.filter = 'none';
    };
    if (masked) { const tg = target.getContext('2d'), tw = target.width, th = target.height; tg.setTransform(tw / dw, 0, 0, th / dh, tw / 2, th / 2); draw(tg, -dw / 2, -dh / 2, dw, dh); applyMask(tg, it.mask, dw, dh, tw, th); g.drawImage(target, -dw / 2, -dh / 2, dw, dh); }
    else draw(g, -dw / 2, -dh / 2, dw, dh);
    if (cd > 0) { g.restore(); const u = H / 1080; g.lineWidth = 7 * u; g.strokeStyle = `rgba(244,238,223,${cd})`; g.beginPath(); g.roundRect(-dw / 2, -dh / 2, dw, dh, cr2 * u); g.stroke(); }
    g.restore();
    return [pl.x - dw / 2, pl.y - dh / 2, pl.x + dw / 2, pl.y + dh / 2];
  }
  // Masks: a shape, soft edged, cut out of the clip (or the clip cut out of it, when inverted)
  const MASKS = { none: 'None', rect: 'Rectangle', circle: 'Circle', line: 'Split line', band: 'Band', heart: 'Heart', star: 'Star' };
  function applyMask(tg, mk2, dw, dh, tw, th) {
    const m = scratch('maskShape', tw, th), mg = m.getContext('2d'), fx = tw / dw, fy = th / dh;
    const cx = tw / 2 + (+mk2.x || 0) * tw, cy = th / 2 + (+mk2.y || 0) * th, w = (mk2.w == null ? 0.6 : +mk2.w) * tw, h = (mk2.h == null ? 0.6 : +mk2.h) * th, feather = cl(+mk2.feather || 0, 0, 100) / 100 * Math.min(tw, th) * 0.15;
    mg.save(); if (feather > 0.5) mg.filter = `blur(${feather.toFixed(1)}px)`; mg.fillStyle = '#fff'; mg.translate(cx, cy); mg.rotate((+mk2.rot || 0) * Math.PI / 180); mg.beginPath();
    switch (mk2.k) {
      case 'circle': mg.ellipse(0, 0, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2); break;
      case 'line': mg.rect(-tw * 2, 0, tw * 4, th * 4); break;
      case 'band': mg.rect(-tw * 2, -Math.abs(h) / 2, tw * 4, Math.abs(h)); break;
      case 'heart': { const s = Math.min(Math.abs(w), Math.abs(h)) / 2; mg.moveTo(0, s * 0.9); mg.bezierCurveTo(-s * 1.4, -s * 0.2, -s * 0.6, -s * 1.2, 0, -s * 0.45); mg.bezierCurveTo(s * 0.6, -s * 1.2, s * 1.4, -s * 0.2, 0, s * 0.9); break; }
      case 'star': { const R = Math.min(Math.abs(w), Math.abs(h)) / 2; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.42 : R; mg.lineTo(Math.cos(a) * r, Math.sin(a) * r); } mg.closePath(); break; }
      default: { const rr = cl(+mk2.round || 0, 0, 100) / 100 * Math.min(Math.abs(w), Math.abs(h)) / 2; if (mg.roundRect) mg.roundRect(-Math.abs(w) / 2, -Math.abs(h) / 2, Math.abs(w), Math.abs(h), rr); else mg.rect(-Math.abs(w) / 2, -Math.abs(h) / 2, Math.abs(w), Math.abs(h)); }
    }
    mg.fill(); mg.restore();
    tg.save(); tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalCompositeOperation = mk2.inv ? 'destination-out' : 'destination-in'; tg.drawImage(m, 0, 0); tg.restore();
  }
  // An adjustment clip grades and treats everything drawn under it
  function adjust(g, it, local, len, look, W, H, env) {
    if (typeof CutGL === 'undefined') return null; const P = CutGL.params(it, env && env.t != null ? env.t : local), A = animOf(it, local, len, W, H), op = cl((it.op == null ? 1 : +it.op) * A.op * kfAt(it, 'op', local, 1), 0, 1);
    if (!CutGL.needs(P) && !P.blur || op <= 0.001) return [0, 0, W, H];
    const m = g.getTransform(), cv = g.canvas, x = Math.round(m.e), y = Math.round(m.f), w = Math.round(W * m.a), h = Math.round(H * m.d);
    if (w < 2 || h < 2) return [0, 0, W, H];
    const grab = scratch('adjGrab', w, h); grab.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, w, h);
    const out = CutGL.needs(P) ? CutGL.process(grab, w, h, w, h, P) : grab;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = op; if (P.blur) g.filter = `blur(${(P.blur * 24 * m.a).toFixed(1)}px)`; g.drawImage(out, x, y, w, h); g.restore();
    return [0, 0, W, H];
  }
  // Canvas behind a main track clip that doesn't fill the frame: black, a colour, or the clip itself blurred
  function drawBackground(g, it, local, len, look, W, H, env, slot) {
    const bg = it.bg || look.cutBg || 'black';
    if (look.transparent) return;
    if (bg === 'blur' && (it.kind === 'media')) { const src = source(it, local, look, W, H, env, slot); if (src && src.img) { const k = env && env.k || 1, sw = src.w, sh = src.h, s = Math.max(W / sw, H / sh) * 1.08, small = scratch('bgblur', Math.max(8, W * k / 4), Math.max(8, H * k / 4)), sg = small.getContext('2d');
        sg.filter = 'blur(6px)'; const rot = src.rot || 0; sg.save(); sg.translate(small.width / 2, small.height / 2); sg.scale(small.width / W, small.height / H); if (rot) sg.rotate(rot * Math.PI / 180); const rw = rot % 180 ? sh * s : sw * s, rh = rot % 180 ? sw * s : sh * s; sg.drawImage(src.img, -rw / 2, -rh / 2, rw, rh); sg.restore(); sg.filter = 'none';
        g.drawImage(small, 0, 0, W, H); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, W, H); return; } }
    g.fillStyle = bg === 'black' || bg === 'blur' ? '#000000' : bg === 'white' ? '#ffffff' : /^#/.test(bg) ? bg : '#000000'; g.fillRect(0, 0, W, H);
  }

  /* ---------- Transitions ---------- */
  const TRANS = { none: 'None', fade: 'Cross dissolve', black: 'Dip to black', white: 'Dip to white', wipeL: 'Wipe left', wipeR: 'Wipe right', wipeU: 'Wipe up', wipeD: 'Wipe down',
    slideL: 'Slide left', slideR: 'Slide right', pushL: 'Push left', pushR: 'Push right', pushU: 'Push up', pushD: 'Push down', zoomIn: 'Zoom in', zoomOut: 'Zoom out', spin: 'Spin', circle: 'Circle open', clock: 'Clock wipe',
    blur: 'Blur', whip: 'Whip pan', glitch: 'Glitch', flash: 'Flash', split: 'Split open', squeeze: 'Squeeze', dissolve: 'Pixel dissolve',
    swL: 'Whoosh left', swR: 'Whoosh right', swU: 'Whoosh up', swD: 'Whoosh down', whip2: 'Whip pan', punch: 'Zoom punch', punchOut: 'Zoom out punch', spinB: 'Spin blur', smash: 'Smash cut',
    glitch2: 'Glitch', stretch: 'Stretch swipe', cover: 'Slide over', leak: 'Light leak', burn: 'Film burn', ink: 'Ink splat' };
  /* The professional set (November 2026: he found the first ones novice): real motion, eased hard, with motion blur from
     several sub frame samples, overshoot and shake where it suits. PRO is what the library offers first; the rest stay so
     old videos play. TRLEN is each one's natural length when it is first put on a cut. */
  const PRO = ['swL', 'swR', 'swU', 'swD', 'whip2', 'punch', 'spinB', 'smash', 'glitch2', 'stretch', 'cover', 'leak', 'burn', 'ink', 'fade', 'black', 'white'];   // punchOut kept for old videos only
  const TRLEN = { swL: 0.35, swR: 0.35, swU: 0.35, swD: 0.35, whip2: 0.4, punch: 0.4, punchOut: 0.4, spinB: 0.5, smash: 0.3, glitch2: 0.4, stretch: 0.45, cover: 0.5, leak: 0.8, burn: 0.8, ink: 0.9 };
  const expo = x => x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;
  const quint = x => x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2, inQ = x => x * x * x, outQ = x => 1 - Math.pow(1 - x, 3);
  const outBack = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  /* Motion blur without steps (November 2026: he asked for CapCut's quality; the old way laid up to 14 copies of the picture
     along the move, and on a fast whoosh they showed as echoes of the lettering).
     strip: the two pictures side by side (or one above the other) seen through a window sliding along them. The blur along
     the slide is exact and cheap: the strip is squeezed along that way by the blur's length (the browser averages the pixels
     it merges) and stretched back, which is a true smear of that length, the same at any speed. The seam blurs like the rest.
     mblur: for zooms and turns. The copies go into a smaller picture the bigger the move is (the blur hides the detail
     anyway), so neighbours sit about two of its pixels apart, however far it travels in a frame. */
  let trHQ = false; const cl01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
  function strip(g, A, B, W, H, horiz, off, blur, zoom, rot, sx) {
    const k0 = Math.min(1, A.width / W), f = Math.max(1, blur * k0 / 1.6), hv = horiz ? 'h' : 'v', axis = c => horiz ? c.width : c.height;
    // the strip at full size, then halved along the slide until the blur's length is about a pixel and a half: each halving
    // averages neighbours exactly (one big squeeze skipped pixels, which showed as blocks), and the last step takes up the rest
    let c = scratch('strip' + hv, horiz ? 2 * Math.ceil(W * k0) : Math.ceil(W * k0), horiz ? Math.ceil(H * k0) : 2 * Math.ceil(H * k0)), x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.clearRect(0, 0, c.width, c.height);
    if (horiz) { x.drawImage(A, 0, 0, c.width / 2, c.height); x.drawImage(B, c.width / 2, 0, c.width / 2, c.height); } else { x.drawImage(A, 0, 0, c.width, c.height / 2); x.drawImage(B, 0, c.height / 2, c.width, c.height / 2); }
    const target = Math.max(8, axis(c) / f); let i = 0;
    while (axis(c) > target * 1.02 && i < 9) { const to = Math.max(target, axis(c) / 2), nx = scratch('strip' + hv + i, horiz ? Math.ceil(to) : c.width, horiz ? c.height : Math.ceil(to)), ng = nx.getContext('2d'); ng.imageSmoothingEnabled = true; ng.imageSmoothingQuality = 'high'; ng.clearRect(0, 0, nx.width, nx.height); ng.drawImage(c, 0, 0, nx.width, nx.height); c = nx; i++; }
    const cw = c.width, ch = c.height;
    const o = cl01(off); g.save(); g.translate(W / 2, H / 2); if (rot) g.rotate(rot); g.scale((zoom || 1) * (horiz ? sx || 1 : 1), (zoom || 1) * (horiz ? 1 : sx || 1)); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (horiz) g.drawImage(c, o * cw / 2, 0, cw / 2, ch, -W / 2, -H / 2, W, H); else g.drawImage(c, 0, o * ch / 2, cw, ch / 2, -W / 2, -H / 2, W, H);
    g.restore();
  }
  function mblur(g, src, W, H, at, n, key) {
    const a0 = at(-0.5), a1 = at(0.5), k0 = Math.min(1, src.width / W), move = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) + Math.abs(a1[2] - a0[2]) * W * 0.6 + Math.abs(a1[3] - a0[3]) * W * 0.6;
    if (move < 1.5) { const [tx, ty, sc, r] = at(0); g.save(); g.translate(W / 2 + tx, H / 2 + ty); if (r) g.rotate(r); if (sc !== 1) g.scale(sc, sc); g.drawImage(src, -W / 2, -H / 2, W, H); g.restore(); return; }
    const cap = trHQ ? 72 : 24, k = Math.min(k0, Math.max(0.3, Math.min(1, (cap - 1) * 2.2 / move))); n = Math.max(2, Math.min(cap, Math.ceil(move * k / 2.2) + 1));
    const c = scratch(key, Math.ceil(W * k), Math.ceil(H * k)), x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.filter = 'none'; x.clearRect(0, 0, c.width, c.height);
    const step = move * k / (n - 1); if (step > 2.4) x.filter = `blur(${Math.min(8, step * 0.5).toFixed(1)}px)`;
    for (let i = 0; i < n; i++) { const w = i / (n - 1), tx = a0[0] + (a1[0] - a0[0]) * w, ty = a0[1] + (a1[1] - a0[1]) * w, sc = a0[2] + (a1[2] - a0[2]) * w, r = a0[3] + (a1[3] - a0[3]) * w;   /* evenly from the shutter's opening to its close: an even smear (following the easing inside one frame bunched the copies into an echo) */ x.globalAlpha = 1 / (i + 1); x.setTransform(k, 0, 0, k, 0, 0); x.translate(W / 2 + tx, H / 2 + ty); if (r) x.rotate(r); if (sc !== 1) x.scale(sc, sc); x.drawImage(src, -W / 2, -H / 2, W, H); }
    x.globalAlpha = 1; x.filter = 'none'; x.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H); }
  // The film burn's grain: smooth noise that is lowest round the edges, so the burn eats in from the sides in ragged tongues
  let burnTex = null;
  function burnNoise() { if (burnTex) return burnTex; const w = 192, h = 108, d = new Float32Array(w * h);
    const vn = (x, y, s) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), a = hash(ix + s * 17, iy), b = hash(ix + 1 + s * 17, iy), c = hash(ix + s * 17, iy + 1), e = hash(ix + 1 + s * 17, iy + 1); return a + (b - a) * ux + (c - a) * uy + (a - b - c + e) * ux * uy; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let n = 0, a = 0.5, fq = 3; for (let o = 0; o < 4; o++) { n += vn(x / w * fq * 1.78, y / h * fq, o) * a; a *= 0.5; fq *= 2; } const edge = Math.min(1, Math.min(Math.min(x, w - 1 - x) / w * 1.78, Math.min(y, h - 1 - y) / h) * 3.2); d[y * w + x] = n / 0.9375 * 0.62 + edge * 0.38; }
    return (burnTex = { w, h, d }); }
  // a picture seen through a soft mask (fn paints the mask: opaque where the picture shows)
  function masked(g, src, W, H, key, fn) { const c = scratch(key, src.width, src.height), x = c.getContext('2d'), k = src.width / W; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'destination-in'; x.setTransform(k, 0, 0, k, 0, 0); fn(x); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; g.drawImage(c, 0, 0, W, H); }
  // A colour channel of a picture, for the glitch's red and blue split
  function channel(src, col, key) { const c = scratch(key, src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-over'; return c; }
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  function transition(g, A, B, kind, p, W, H, o2) {
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2, img = (c, a = 1) => { g.globalAlpha = a; g.drawImage(c, 0, 0, W, H); g.globalAlpha = 1; };
    trHQ = !!(o2 && o2.hq); const e2 = quint(cl01(p)), dur = (o2 && o2.dur) || 0.5, n = o2 && o2.hq ? 12 : 7, sh = Math.min(0.3, 0.5 / 30 / Math.max(0.05, dur));   // half a frame of shutter, as a share of the transition
    g.save();
    switch (kind) {
      case 'swL': case 'swR': case 'swU': case 'swD': { const hz = kind === 'swL' || kind === 'swR', fwd = kind === 'swL' || kind === 'swU', L = hz ? W : H, x = expo(p), v = Math.abs(expo(Math.min(1, p + sh / 2)) - expo(Math.max(0, p - sh / 2))) * L;
        const bl = Math.max(v, L * 0.07 * Math.pow(Math.sin(Math.PI * p), 2)), z = 1 + 0.05 * Math.sin(Math.PI * p);   // the pair held together and pushed in a touch: no gap between them, no bare edge
        if (fwd) strip(g, A, B, W, H, hz, x, bl, z); else strip(g, B, A, W, H, hz, 1 - x, bl, z); break; }
      case 'whip2': { const f = q => quint(cl01(q)), x = f(p), v = Math.abs(f(p + sh * 1.3) - f(p - sh * 1.3)) * W, s1 = Math.sin(Math.PI * p);
        strip(g, A, B, W, H, true, x, Math.max(v, W * 0.16 * s1 * s1), 1 + 0.08 * s1, 0.022 * Math.sin(Math.PI * 2 * p) * s1);   // a camera whipped round: long smear, a slight tilt, a breath of light
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.07 * s1; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); break; }
      case 'punch': case 'punchOut': { const s2 = sh * 1.8;   // punches in on the old clip, lands on the new one zoomed in and springs back to size
        if (p < 0.5) { const sA = q => 1 + 2.2 * inQ(Math.max(0, Math.min(1, q * 2))); mblur(g, A, W, H, u => [0, 0, sA(p + u * s2), 0], n, 'mbA'); }
        else { const sB = q => { const x = Math.max(0, Math.min(1, (q - 0.5) * 2)); return 1 + 0.9 * Math.pow(1 - x, 3) - 0.04 * Math.sin(Math.PI * x) * (1 - x); }; mblur(g, B, W, H, u => [0, 0, sB(p + u * s2), 0], n, 'mbB'); }
        g.fillStyle = '#fff'; g.globalAlpha = 0.22 * Math.pow(Math.max(0, 1 - Math.abs(p - 0.5) * 8), 2); g.fillRect(0, 0, W, H); break; }
      case 'spinB': { const s2 = sh * 2, cov = r => Math.abs(Math.cos(r)) + (W / H) * Math.abs(Math.sin(r)) + 0.03 * Math.min(1, Math.abs(r) * 6);   // big enough that the turned picture always fills the frame
        if (p < 0.5) mblur(g, A, W, H, u => { const x = inQ(cl01((p + u * s2) * 2)), r = x * Math.PI * 0.6; return [0, 0, Math.max(1 + 0.5 * x, cov(r)), r]; }, n + 2, 'mbA');
        else mblur(g, B, W, H, u => { const x = outQ(cl01((p + u * s2 - 0.5) * 2)), r = -(1 - x) * Math.PI * 0.6; return [0, 0, Math.max(1.5 - 0.5 * x, cov(r)), r]; }, n + 2, 'mbB');
        g.fillStyle = '#fff'; g.globalAlpha = 0.16 * Math.pow(Math.max(0, 1 - Math.abs(p - 0.5) * 7), 2); g.fillRect(0, 0, W, H); break; }
      case 'smash': { if (p < 0.5) { const z = 1 + 0.07 * inQ(p * 2); g.translate(W / 2, H / 2); g.scale(z, z); g.drawImage(A, -W / 2, -H / 2, W, H); }
        else { const q = (p - 0.5) * 2, land = u => { const qq = cl01(q + u * sh * 3), a2 = Math.pow(1 - qq, 2.6); return [Math.sin(qq * 58) * W * 0.03 * a2, Math.cos(qq * 43) * H * 0.028 * a2, 1 + 0.2 * a2, 0.014 * Math.sin(qq * 37) * a2]; };   // lands big and rattles down to size
          mblur(g, B, W, H, land, n, 'mbB'); }
        g.restore(); g.save(); const fl = p < 0.5 ? 0 : Math.max(0, 1 - (p - 0.5) * 6); if (fl > 0) { g.fillStyle = '#fff'; g.globalAlpha = fl * 0.85; g.fillRect(0, 0, W, H); } break; }
      case 'glitch2': { const base = p < 0.5 ? A : B, other = p < 0.5 ? B : A, amt = Math.pow(Math.sin(Math.PI * p), 0.7), fr = Math.floor(p * dur * 30 + 0.001), near = Math.max(0, 1 - Math.abs(p - 0.5) * 5);
        const roll = near > 0.4 && hash(fr, 71) < 0.5 ? (hash(fr, 72) - 0.5) * H * 0.1 : 0, off = W * (0.003 + 0.02 * amt * hash(fr, 3));   // the colours pulled apart, the picture slipping a line now and then
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
        [['#ff0000', 'chR', -off], ['#00ff00', 'chG', 0], ['#0000ff', 'chB', off]].forEach(([col, key, dx]) => { const ch = channel(base, col, key); g.drawImage(ch, dx, roll, W, H); if (roll) g.drawImage(ch, dx, roll + (roll > 0 ? -H : H), W, H); }); g.globalCompositeOperation = 'source-over';   // (a slipped picture wraps round: no bare band)
        for (let i = 0; i < 7; i++) { if (hash(i, fr) > amt * 0.85) continue; const y = Math.floor(hash(i + 7, fr) * H), h = H * (0.015 + 0.07 * hash(i, fr + 3)), dx = (hash(i + 3, fr) - 0.5) * W * 0.16 * amt, src = near > 0.3 && hash(i + 11, fr) < 0.45 ? other : base;   // slices knocked sideways; only round the cut do they come from the other clip
          g.drawImage(src, 0, y / H * src.height, src.width, h / H * src.height, dx, y, W, h); }
        g.globalCompositeOperation = 'screen'; for (let i = 0; i < 5; i++) { if (hash(i + 40, fr) > amt) continue; g.fillStyle = `rgba(255,255,255,${(0.1 + 0.25 * hash(i, fr + 9)).toFixed(2)})`; g.fillRect(0, hash(i + 2, fr) * H, W, Math.max(1, H * 0.003)); }
        g.globalCompositeOperation = 'source-over'; if (amt > 0.05) { g.globalAlpha = 0.12 * amt; g.fillStyle = '#000'; const st = Math.max(2, Math.round(H / 240)); for (let y = (fr % 2) * st; y < H; y += st * 2) g.fillRect(0, y, W, Math.max(1, st / 2)); g.globalAlpha = 1; }
        if (near > 0.75) { g.fillStyle = '#fff'; g.globalAlpha = 0.12; g.fillRect(0, 0, W, H); } break; }
      case 'stretch': { const x = expo(p), s1 = Math.sin(Math.PI * p), v = Math.abs(expo(Math.min(1, p + sh)) - expo(Math.max(0, p - sh))) * W, q = cl01((p - 0.62) / 0.38), settle = 1 + 0.035 * Math.sin(q * Math.PI * 2.2) * (1 - q) * (p > 0.62 ? 1 : 0);
        strip(g, A, B, W, H, true, x, Math.max(v * 1.6, W * 0.22 * s1 * s1), 1, 0, (1 + 0.3 * s1 * s1) * settle); break; }   // the picture pulled long as it goes, the new one arriving long and springing back to shape
      case 'cover': { const x = expo(p); g.save(); g.translate(W / 2, H / 2); const z = 1 - 0.08 * x; g.scale(z, z); g.drawImage(A, -W / 2, -H / 2, W, H); g.restore(); g.fillStyle = 'rgba(0,0,0,' + (0.55 * x) + ')'; g.fillRect(0, 0, W, H);
        const bx = (1 - x) * W, sg = g.createLinearGradient(bx - W * 0.06, 0, bx, 0); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = sg; g.fillRect(bx - W * 0.06, 0, W * 0.06, H);
        mblur(g, B, W, H, u => [(1 - expo(p + u * sh)) * W, 0, 1, 0], n, 'mbB'); break; }
      case 'leak': { img(A); img(B, e); const a = Math.sin(Math.PI * p); g.globalCompositeOperation = 'screen';
        [[-0.3 + 1.6 * p, 0.35, '255,120,30', 0.95], [-0.6 + 1.9 * p, 0.75, '255,60,40', 0.6], [1.2 - 1.4 * p, 0.2, '255,200,110', 0.75], [0.5 + 0.3 * Math.sin(p * 5), 0.5, '255,170,80', 0.35]].forEach(([cx, cy, col, k]) => { const R = Math.max(W, H) * 0.5, gr = g.createRadialGradient(cx * W, cy * H, 0, cx * W, cy * H, R); gr.addColorStop(0, `rgba(${col},${(k * a).toFixed(3)})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(0, 0, W, H); });
        { const sx = (-0.2 + 1.4 * p) * W, sg = g.createLinearGradient(sx - W * 0.5, 0, sx + W * 0.5, 0); sg.addColorStop(0, 'rgba(255,190,120,0)'); sg.addColorStop(0.5, `rgba(255,215,160,${(0.5 * a).toFixed(3)})`); sg.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = sg; g.fillRect(0, H * 0.42, W, H * 0.08); }   // a streak across, like light down a lens
        g.globalCompositeOperation = 'soft-light'; g.fillStyle = `rgba(255,150,60,${(0.5 * a).toFixed(3)})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'screen'; g.fillStyle = `rgba(255,225,190,${(0.16 * a * a).toFixed(3)})`; g.fillRect(0, 0, W, H); break; }
      case 'burn': { const T = burnNoise(), th = -0.1 + 1.2 * e, mk = (key) => { const c = scratch(key, T.w, T.h); return [c, c.getContext('2d')]; };   // the film catching: scorched brown, a bright ragged edge, the new picture through the holes
        const [mc, mx] = mk('burnM'), [gc, gx] = mk('burnG'), [dc, dx] = mk('burnD'), M = mx.createImageData(T.w, T.h), G = gx.createImageData(T.w, T.h), D = dx.createImageData(T.w, T.h);
        for (let i = 0, j = 0; i < T.d.length; i++, j += 4) { const v = T.d[i] - th, hot = Math.exp(-(v * v) / 0.0011), halo = v > 0 ? Math.exp(-(v * v) / 0.011) : Math.exp(-(v * v) / 0.003) * 0.6, sc = v > 0 ? Math.exp(-(v * v) / 0.03) : 0;
          M.data[j + 3] = v < -0.012 ? 255 : v > 0.012 ? 0 : Math.round(255 * (0.012 - v) / 0.024);
          G.data[j] = 255; G.data[j + 1] = Math.min(255, Math.round(255 * (hot * 0.95 + halo * 0.5))); G.data[j + 2] = Math.min(255, Math.round(255 * (hot * 0.75 + halo * 0.06))); G.data[j + 3] = Math.min(255, Math.round(255 * (hot + halo * 0.85)));
          D.data[j] = 46; D.data[j + 1] = 14; D.data[j + 2] = 4; D.data[j + 3] = Math.round(190 * sc); }
        mx.putImageData(M, 0, 0); gx.putImageData(G, 0, 0); dx.putImageData(D, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        img(A); g.drawImage(dc, 0, 0, W, H); masked(g, B, W, H, 'burnB', x => { x.imageSmoothingQuality = 'high'; x.drawImage(mc, 0, 0, W, H); });
        g.globalCompositeOperation = 'screen'; g.drawImage(gc, 0, 0, W, H); g.globalAlpha = 0.55; g.drawImage(gc, 0, 0, W, H); g.globalAlpha = 1; break; }
      case 'ink': { const INK = '#0b0a12';
        if (p < 0.55) { img(A); const c = inQ(Math.min(1, p / 0.55)), R = Math.hypot(W, H) * 0.62 * c; g.fillStyle = INK; g.beginPath(); g.ellipse(W * 0.5, H * 0.45, R * 1.15, R, 0, 0, Math.PI * 2);
          for (let i = 0; i < 26; i++) { const an = hash(i, 5) * Math.PI * 2, L2 = R * (1 + 0.5 * hash(i, 6)), rr = R * (0.08 + 0.14 * hash(i, 7)); g.moveTo(W * 0.5 + Math.cos(an) * L2 * 1.15 + rr, H * 0.45 + Math.sin(an) * L2); g.arc(W * 0.5 + Math.cos(an) * L2 * 1.15, H * 0.45 + Math.sin(an) * L2, rr, 0, Math.PI * 2); } g.fill(); }
        else { img(B); const q = inQ(cl01((p - 0.55) / 0.45)) * 0.6 + cl01((p - 0.55) / 0.45) * 0.4, y = q * H * 1.5 - H * 0.12, NP = 13, edge = xx => { const fx = xx / W * NP, i = Math.floor(fx), t = fx - i, u = (1 - Math.cos(Math.PI * t)) / 2, a = hash(i, 9), b = hash(i + 1, 9), nse = a + (b - a) * u; return y - Math.pow(nse, 2.4) * H * 0.42 * (0.35 + 0.65 * q) - Math.sin(xx / W * 37) * H * 0.006; };   // it runs off the bottom, the slow parts hanging back as long rounded drips
          g.fillStyle = INK; g.beginPath(); g.moveTo(0, H + 2); for (let xx = 0; xx <= W; xx += W / 160) g.lineTo(xx, Math.min(H + 2, edge(xx))); g.lineTo(W, H + 2); g.closePath(); g.fill(); } break; }
      case 'black': case 'white': { if (p < 0.5) img(A); else img(B); g.fillStyle = kind === 'black' ? '#000' : '#fff'; g.globalAlpha = 1 - Math.abs(p - 0.5) * 2; g.fillRect(0, 0, W, H); break; }
      case 'flash': { img(p < 0.5 ? A : B); g.fillStyle = '#fff'; g.globalAlpha = Math.pow(1 - Math.abs(p - 0.5) * 2, 2); g.fillRect(0, 0, W, H); break; }
      case 'wipeL': case 'wipeR': case 'wipeU': case 'wipeD': { img(A); const hz = kind === 'wipeL' || kind === 'wipeR', L = hz ? W : H, fw = L * 0.09, back = kind === 'wipeL' || kind === 'wipeU', b = back ? (L + fw) * (1 - e2) - fw / 2 : (L + fw) * e2 - fw / 2;   // a soft edge, eased
        masked(g, B, W, H, 'wipe', x => { const a = back ? b - fw / 2 : b + fw / 2, z = back ? b + fw / 2 : b - fw / 2, gr = hz ? x.createLinearGradient(a, 0, z, 0) : x.createLinearGradient(0, a, 0, z); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, W, H); }); break; }
      case 'slideL': case 'slideR': { img(A); const sg = kind === 'slideL' ? 1 : -1; g.fillStyle = 'rgba(0,0,0,' + (0.35 * e2).toFixed(3) + ')'; g.fillRect(0, 0, W, H); mblur(g, B, W, H, u => [sg * W * (1 - quint(cl01(p + u * sh))), 0, 1, 0], n, 'mbB'); break; }
      case 'pushL': case 'pushR': case 'pushU': case 'pushD': { const hz = kind === 'pushL' || kind === 'pushR', fwd = kind === 'pushL' || kind === 'pushU', L = hz ? W : H, v = Math.abs(quint(cl01(p + sh / 2)) - quint(cl01(p - sh / 2))) * L;
        if (fwd) strip(g, A, B, W, H, hz, e2, v, 1); else strip(g, B, A, W, H, hz, 1 - e2, v, 1); break; }
      case 'zoomIn': { const e = e2, z = (I, k, a) => { g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.globalAlpha = a; g.drawImage(I, -W / 2, -H / 2, W, H); g.restore(); }; z(B, 1.14 - 0.14 * e, 1); z(A, 1 + e * 0.6, 1 - e); break; }   // the old picture comes at you and clears, the new one settles behind it: neither ever shows an edge
      case 'zoomOut': { const e = e2, z = (I, k, a) => { g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.globalAlpha = a; g.drawImage(I, -W / 2, -H / 2, W, H); g.restore(); }; z(A, 1, 1); z(B, 1.5 - 0.5 * e, e); break; }
      case 'spin': { const rr = q => quint(cl01(q)) * Math.PI * 2, cov = r => Math.abs(Math.cos(r)) + (W / H) * Math.abs(Math.sin(r)); mblur(g, p < 0.5 ? A : B, W, H, u => { const r = rr(p + u * sh); return [0, 0, cov(r) + 0.02 * Math.min(1, Math.abs(Math.sin(r)) * 8), r]; }, n, 'mbA'); break; }
      case 'circle': { img(A); const R = Math.hypot(W, H) / 2, fw = R * 0.1, r = e2 * (R + fw); masked(g, B, W, H, 'wipe', x => { const gr = x.createRadialGradient(W / 2, H / 2, Math.max(0, r - fw), W / 2, H / 2, Math.max(0.01, r)); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, W, H); }); break; }
      case 'clock': { const e = e2; img(A); g.beginPath(); g.moveTo(W / 2, H / 2); g.arc(W / 2, H / 2, Math.hypot(W, H), -Math.PI / 2, -Math.PI / 2 + e * Math.PI * 2); g.closePath(); g.clip(); img(B); break; }
      case 'split': { const e = e2; img(B); const o = e * W / 2; g.save(); g.beginPath(); g.rect(0, 0, W / 2, H); g.clip(); g.drawImage(A, -o, 0, W, H); g.restore(); g.beginPath(); g.rect(W / 2, 0, W / 2, H); g.clip(); g.drawImage(A, o, 0, W, H); break; }
      case 'squeeze': { if (p < 0.5) { const s = 1 - e * 2; g.drawImage(A, W * (1 - Math.max(0.001, s)) / 2, 0, W * Math.max(0.001, s), H); } else { const s = (e - 0.5) * 2; g.drawImage(B, W * (1 - Math.max(0.001, s)) / 2, 0, W * Math.max(0.001, s), H); } break; }
      case 'blur': { const b = Math.sin(p * Math.PI) * 28; g.filter = `blur(${b.toFixed(1)}px)`; img(A, 1 - e); img(B, e); break; }
      case 'whip': { const s1 = Math.sin(Math.PI * p); strip(g, A, B, W, H, true, e2, W * 0.14 * s1 * s1 + 2, 1 + 0.04 * s1); break; }
      case 'glitch': { img(p < 0.5 ? A : B); const n = 14, src = p < 0.5 ? B : A, amt = Math.sin(p * Math.PI); for (let i = 0; i < n; i++) { const r = Math.sin(i * 91.7 + Math.floor(p * 20) * 13.1) * 0.5 + 0.5; if (r > amt) continue; const y = i / n * H, h = H / n, dx = (r - 0.5) * W * 0.25 * amt; g.drawImage(src, 0, y / H * src.height, src.width, h / H * src.height, dx, y, W, h); } break; }
      case 'dissolve': { img(A); const n = 24, cw = W / n, ch = H / Math.round(n * H / W) || H / n, rows = Math.ceil(H / ch); g.beginPath(); for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const r = (Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1; if (Math.abs(r) < e) g.rect(i * cw, j * ch, cw + 0.5, ch + 0.5); } g.clip(); img(B); break; }
      default: img(A); img(B, e);
    }
    g.restore();
  }

  /* ---------- The frame ---------- */
  // Where he talks to camera the video always shows his studio with his avatar, carrying on from one [ME] part to the next.
  // A video can keep its own copy of the studio (cfg.studio); otherwise it follows the Studio tab as it is.
  let dfltStudio = null;
  const studioCfg = cfg => cfg.studio || (hooks.studio && hooks.studio()) || (dfltStudio = dfltStudio || Studio.defaults());
  const studioOn = cfg => typeof Studio !== 'undefined';
  function avStart(cfg, o, look) { let s = 0; for (const x of layout(cfg, look)) { if (x === o || x.it === o.it) break; if (x.it.kind === 'avatar') s += x.d; } const A = studioOn(cfg) && studioCfg(cfg).avatar; return (A ? +A.inPt || 0 : 0) + (o.it.avIn != null && o.it.avIn !== '' ? +o.it.avIn : s); }
  const studioT = (st, tAv) => Math.max(0, tAv - (st && st.avatar ? +st.avatar.inPt || 0 : 0));
  function drawGap(ctx, o, t, cfg, look, W, H) {
    // The studio's own clock (rain, lights, the plane and the rest outside) carries on from part to part with the avatar,
    // so its timeline plays through the [ME] parts in order rather than running on behind the other clips
    if (studioOn(cfg)) { const st = studioCfg(cfg), tAv = avStart(cfg, o, look) + (t - o.t0); ctx.save(); try { Studio.drawAt(ctx, studioT(st, tAv), tAv, st, look, W, H); } finally { ctx.restore(); } return; }
    if (look.transparent) ctx.clearRect(0, 0, W, H); else { ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, W, H); }
    if (!look.preview) return;
    label(ctx, W, H, 'AVATAR', o.it.text || '', Math.max(0, o.d - (t - o.t0)));
  }
  function label(ctx, W, H, big, small, left) {
    const u = Math.min(W, H) / 1080; ctx.save(); ctx.fillStyle = 'rgba(160,58,106,0.18)'; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.setLineDash([18 * u, 14 * u]); ctx.lineWidth = 4 * u; ctx.strokeRect(30 * u, 30 * u, W - 60 * u, H - 60 * u); ctx.setLineDash([]);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff'; ctx.font = `800 ${Math.round(110 * u)}px Anton, Impact, sans-serif`; ctx.fillText(big, W / 2, H * 0.4);
    if (small) { ctx.font = `500 ${Math.round(46 * u)}px Lora, Georgia, serif`; const words = String(small).split(/\s+/), lines = []; let cur = ''; words.forEach(w => { const tr = cur ? cur + ' ' + w : w; if (ctx.measureText(tr).width > W * 0.8 && cur) { lines.push(cur); cur = w; } else cur = tr; }); if (cur) lines.push(cur); lines.slice(0, 5).forEach((ln, i) => ctx.fillText(ln, W / 2, H * 0.55 + i * 58 * u)); }
    if (left != null) { ctx.font = `600 ${Math.round(34 * u)}px system-ui, sans-serif`; ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillText(left.toFixed(1) + ' s left, not in the export', W / 2, H * 0.86); }
    ctx.restore();
  }
  /* Picture fades on the clip itself: vfIn / vfOut seconds, vfCol 'black' or 'white'. On the main track the picture dips from
     or to that colour; on an overlay track it fades to see through. vfSound (on unless false) fades its sound with it. */
  // A small picture of one clip at a moment of its own, for the timeline's filmstrip: the clip's own content, without its
  // move, effects or anything laid over it. tt is the clip's own time (thumbTime). False when there is nothing to show.
  function thumb(g, it, tt, cfg, look, W, H) {
    const lk = Object.assign({}, look, { preview: true, paused: true, thumb: true });
    if (it.kind === 'clip') { const Mo = modOf(it.mod); if (!Mo || !it.cfg) return false; Mo.draw(g, tt, it.cfg, lookFor(it, lk), W, H); return true; }
    if (it.kind === 'avatar') { if (!studioOn(cfg)) return false; const st = studioCfg(cfg); lk.paused = false; g.save(); try { Studio.drawAt(g, studioT(st, tt), tt, st, lk, W, H); } finally { g.restore(); } return true; }   // as the playing preview draws him: the lighter lighting pass
    if (it.kind === 'intro') { if (typeof PatterIntro === 'undefined') return false; PatterIntro.draw(g, tt, W, H, { text: it.text, gull: it.gull }); return true; }
    return false;
  }
  const thumbTime = (it, local, cfg, look, o) => it.kind === 'clip' ? clipInner(it, local, look) : it.kind === 'avatar' && o ? avStart(cfg, o, look) + local : local;
  const thumbStudio = cfg => studioOn(cfg) ? studioCfg(cfg) : null;
  function picFade(it, local, d) { const fi = +it.vfIn || 0, fo = +it.vfOut || 0; let a = 0; if (fi > 0 && local < fi) a = Math.max(a, 1 - cl(local / fi, 0, 1)); if (fo > 0 && local > d - fo) a = Math.max(a, 1 - cl((d - local) / fo, 0, 1)); return a; }
  const fadeCol = it => it.vfCol === 'white' ? '#ffffff' : '#000000';
  // One main track clip, whole frame: background, the clip, (its gap card for avatars), then its fade from or to black
  function drawMain(g, o, t, cfg, look, W, H, env, slot) { drawMain0(g, o, t, cfg, look, W, H, env, slot); const a = picFade(o.it, t - o.t0, o.d); if (a > 0.001) { g.save(); g.globalAlpha = a; g.globalCompositeOperation = 'source-over'; g.fillStyle = fadeCol(o.it); g.fillRect(0, 0, W, H); g.restore(); } }
  function drawMain0(g, o, t, cfg, look, W, H, env, slot) {
    const it = o.it, local = t - o.t0;
    if (it.kind === 'avatar') { // a punch zoom on a [ME] part: scale (keyframes too) around his face
      const zs = kfAt(it, 's', local, it.s == null ? 1 : +it.s), put = it.x != null || it.y != null || (it.kf && (it.kf.x || it.kf.y)); if (Math.abs(zs - 1) < 1e-3 && !put) return drawGap(g, o, t, cfg, look, W, H);
      // put to one side (an edit sheet's "him" and "beside"): where the middle of the picture goes
      if (put) { g.save(); try { g.translate(kfAt(it, 'x', local, it.x == null ? 0.5 : +it.x) * W, kfAt(it, 'y', local, it.y == null ? 0.5 : +it.y) * H); g.scale(zs, zs); g.translate(-W / 2, -H / 2); drawGap(g, o, t, cfg, look, W, H); } finally { g.restore(); } return; }
      g.save(); try { g.translate(W * 0.5, H * 0.4); g.scale(zs, zs); g.translate(-W * 0.5, -H * 0.4); drawGap(g, o, t, cfg, look, W, H); } finally { g.restore(); } return; }
    if (cfg.mainHide) { if (!look.transparent) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); } return; }
    const full = it.kind === 'clip' && !it.fit && (it.s == null || +it.s === 1) && !it.x && !it.y && !it.rot && !it.anIn && !it.anOut && !it.anLoop && !it.kf && !it.mask && !(it.crop && it.crop.some(Boolean));
    if (full && !it.col && !(it.fx && it.fx.length) && !it.key && (it.op == null || +it.op >= 1) && (!it.blend || it.blend === 'normal')) {
      const Mo = modOf(it.mod); if (Mo) { const L2 = lookFor(it, look), tt = clipInner(it, local, look); g.save(); try { if (env.blur && !look.preview && env.blurN) E.renderInto(g, Mo, it.cfg, L2, W, H, tt, env.blurN(Mo, it.cfg, L2, tt), env.fps || 30, scratch('blurs', W, H)); else Mo.draw(g, tt, it.cfg, L2, W, H); } catch (e) { console.warn(e); } g.restore(); if (env.boxes) env.boxes.push({ id: it.id, box: [0, 0, W, H] }); return; }
    }
    if (!full) drawBackground(g, it, local, o.d, Object.assign({}, look, { cutBg: cfg.bg }), W, H, env, slot);
    const box = drawItem(g, it, local, o.d, look, W, H, env, slot); if (env && env.boxes && box) env.boxes.push({ id: it.id, box });
  }
  function draw(ctx, t, cfg, look, W, H) {
    const env = Object.assign({ t, boxes: null }, look.cutEnv || {}); if (!env.k) { const m = ctx.getTransform(); env.k = cl(Math.hypot(m.a, m.b) || 1, 0.1, 2); }
    const L = layout(cfg, look);
    if (!L.length && !(cfg.tracks || []).some(T => (T.items || []).length)) { ctx.fillStyle = '#0b1424'; ctx.fillRect(0, 0, W, H); if (look.preview) label(ctx, W, H, 'YOUR VIDEO', 'Drop footage, music and pictures here, or add clips from the panel on the left', null); return; }
    // Main track: one clip, or two while a transition plays
    let A = null, B = null; for (const o of L) { if (t >= o.t0 - 1e-9 && t < o.t0 + o.d) { if (!A) A = o; else { B = o; break; } } }
    if (!A && L.length && t >= L[L.length - 1].t0) A = L[L.length - 1];
    // a card that fills the screen hides everything under it: nothing there is drawn
    const over = (cfg.tracks || []).some(T => T && T.kind === 'video' && !T.hide && (T.items || []).some(it => { if (!it.card || it.blend || it.mask || it.op != null) return false; const s = +it.start || 0, l = t - s, d = lenOf(it, look); return l >= 0 && l < d && !it.anIn && !it.anOut && !(it.kf && it.kf.op) && kfAt(it, 's', l, it.s == null ? 1 : +it.s) > 0.9995 && Math.abs(kfAt(it, 'x', l, it.x == null ? 0.5 : +it.x) - 0.5) < 2e-4 && Math.abs(kfAt(it, 'y', l, it.y == null ? 0.5 : +it.y) - 0.5) < 2e-4; }));
    if (over) { /* nothing */ } else if (A && B) {
      const k = env.k, ca = scratch('trA', W * k, H * k), cb = scratch('trB', W * k, H * k), ga = ca.getContext('2d'), gb = cb.getContext('2d'); ga.setTransform(k, 0, 0, k, 0, 0); gb.setTransform(k, 0, 0, k, 0, 0);
      drawMain(ga, A, t, cfg, look, W, H, env, 'a'); drawMain(gb, B, t, cfg, look, W, H, env, 'b');
      const p = cl((t - B.t0) / Math.max(1e-3, A.trOut), 0, 1); if (!look.transparent) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
      transition(ctx, ca, cb, (A.it.tr && A.it.tr.k) || 'fade', p, W, H, { dur: A.trOut, hq: !look.preview });
    } else if (A) drawMain(ctx, A, t, cfg, look, W, H, env, '');
    else if (!look.transparent) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
    // Overlay tracks, bottom to top
    (cfg.tracks || []).forEach(T => { if (!T || T.kind !== 'video' || T.hide) return; (T.items || []).forEach(it => { const s = +it.start || 0, d = lenOf(it, look); if (t < s - 1e-9 || t >= s + d) return; const pf = picFade(it, t - s, d); if (pf >= 0.999) return; ctx.save(); ctx.globalAlpha = 1 - pf; const box = drawItem(ctx, it, t - s, d, look, W, H, env, ''); ctx.restore(); if (env.boxes && box) env.boxes.push({ id: it.id, box }); }); });
    if (env.boxes) env.boxes.main = A ? A.it.id : null;
    if (look.preview && typeof CutMedia !== 'undefined' && !look.cutEnv) CutMedia.endFrame();
  }

  /* ---------- Export helpers ---------- */
  // Which footage clips are on screen at t, and the exact source moment of each (for the export to decode first)
  function framesAt(cfg, look, t) {
    const out = [], add = (it, local) => { if (it.kind !== 'media') return; const m = M(it.asset); if (!m || m.kind !== 'video') return; out.push({ id: it.id, asset: it.asset, src: srcTime(it, local) }); };
    for (const o of layout(cfg, look)) if (t >= o.t0 - 1e-9 && t < o.t0 + o.d && !cfg.mainHide) { add(o.it, t - o.t0); if (o.it.bg === 'blur' || (!o.it.bg && cfg.bg === 'blur')) { } }
    (cfg.tracks || []).forEach(T => { if (T.kind !== 'video' || T.hide) return; (T.items || []).forEach(it => { const s = +it.start || 0, d = lenOf(it, look); if (t >= s - 1e-9 && t < s + d) add(it, t - s); }); });
    return out;
  }
  // Moments the export draws on the page itself: his own footage (decoded there) or the intro; everything else the helpers can draw
  function pageOnlyAt(cfg, look, t) { if (framesAt(cfg, look, t).length) return true;
    return allPlaced(cfg, look).some(p => t >= p.t0 - 1e-9 && t < p.t0 + p.d && (p.it.kind === 'intro' || (p.it.kind === 'clip' && !modOf(p.it.mod)))); }
  // Pictures (still images) used anywhere, so the export can load them first
  function imagesUsed(cfg) { const ids = new Set(); const f = it => { if (it && it.kind === 'media') { const m = M(it.asset); if (m && m.kind === 'image') ids.add(it.asset); } }; (cfg.items || []).forEach(f); (cfg.tracks || []).forEach(T => (T.items || []).forEach(f)); return [...ids]; }
  function assetsUsed(cfg) { const ids = new Set(); const f = it => { if (it && it.asset) ids.add(it.asset); }; (cfg.items || []).forEach(f); (cfg.tracks || []).forEach(T => (T.items || []).forEach(f)); return [...ids]; }
  // Old B roll footage (Media) inside tab clips, and the studio avatar
  function mediaFor(cfg) { const ids = new Set(); if (studioOn(cfg) && (cfg.items || []).some(it => it && it.kind === 'avatar')) (Studio.mediaFor(studioCfg(cfg)) || []).forEach(x => ids.add(x)); const f = it => { const Mo = it.kind === 'clip' && modOf(it.mod); if (Mo && Mo.mediaFor) (Mo.mediaFor(it.cfg) || []).forEach(x => ids.add(x)); }; (cfg.items || []).forEach(f); (cfg.tracks || []).forEach(T => (T.items || []).forEach(f)); return [...ids]; }
  function mediaAt(cfg, t, look) { const lk = look || { format: '16:9' }, out = []; for (const p of allPlaced(cfg, lk)) { if (t < p.t0 || t >= p.t0 + p.d) continue; const it = p.it, local = t - p.t0;
      if (it.kind === 'avatar' && studioOn(cfg) && p.o) { const st = studioCfg(cfg), tAv = avStart(cfg, p.o, lk) + local; out.push(...Studio.mediaAtAv(st, studioT(st, tAv), tAv)); }
      if (it.kind === 'clip') { const Mo = modOf(it.mod); if (Mo && Mo.mediaAt) out.push(...(Mo.mediaAt(it.cfg, clipInner(it, local, lk)) || [])); } }
    return out; }
  function blurHint(cfg, look, t, fps, W, H) { const o = at(cfg, look, t); if (!o || o.it.kind !== 'clip' || (cfg.tracks || []).length) return null; const Mo = modOf(o.it.mod); if (!Mo || !Mo.blurHint) return null; return Mo.blurHint(o.it.cfg, lookFor(o.it, look), clipInner(o.it, t - o.t0, look), fps, W, H); }
  const needsMap = cfg => { const f = it => it && it.kind === 'clip' && (it.mod === 'map' || it.mod === 'flights' || it.mod === 'flyover' || (it.mod === 'studio' && Studio.needsMap(it.cfg))); return (cfg.items || []).some(f) || (cfg.tracks || []).some(T => (T.items || []).some(f)) || (studioOn(cfg) && (cfg.items || []).some(it => it && it.kind === 'avatar') && Studio.needsMap(studioCfg(cfg))); };
  // Anything only the new editor can draw (own footage, sound, overlay tracks, grading...): exported by the editor's own exporter
  const isCut = cfg => !!((cfg.tracks || []).some(T => (T.items || []).length) || (cfg.items || []).some(it => it.kind === 'media' || it.kind === 'colour' || it.kind === 'intro' || it.tr || it.col || it.fx || it.key || it.mask || it.anIn || it.anOut || it.anLoop || it.kf || (it.speed && +it.speed !== 1) || it.x != null || it.s != null || it.crop || it.blend || it.vol != null) || (cfg.bg && cfg.bg !== 'black'));

  /* ---------- Editing API (used by the editor workspace and the preview) ---------- */
  const NAME = it => it.name || (it.kind === 'intro' ? 'PatterSquid intro' : it.kind === 'avatar' ? (it.text ? '🎙 ' + it.text : 'You in the studio') : it.kind === 'media' ? ((M(it.asset) || {}).name || 'Footage') : it.kind === 'audio' ? ((M(it.asset) || {}).name || 'Sound') : it.kind === 'colour' ? 'Colour' : it.kind === 'adjust' ? 'Adjustment' : NAMES[it.mod] || it.mod || 'Clip');
  const editor = { formIsScene: true,
    tracks() { return []; },
    update() { },
    hits(cfg, look, t, W, Hh) {
      const out = [];
      allPlaced(cfg, look).forEach(p => { const it = p.it; if (!isVis(it) || it.kind === 'avatar' || it.kind === 'adjust' || t < p.t0 || t >= p.t0 + p.d) return; if (p.T && (p.T.hide || p.T.lock)) return; if (p.track === 'main' && (cfg.mainHide || cfg.mainLock)) return;
        const local = t - p.t0, pl = placeOf(it, local, p.d, W, Hh); let sw = W, sh = Hh; if (it.kind === 'media') { const m = M(it.asset); if (m) { sw = m.w || W; sh = m.h || Hh; } }
        const crop = it.crop || [0, 0, 0, 0], [bw, bh] = baseBox(it, Math.max(1, sw * (1 - crop[0] - crop[2])), Math.max(1, sh * (1 - crop[1] - crop[3])), W, Hh), dw = bw * pl.s, dh = bh * pl.s;
        out.push({ id: 'C:' + it.id, box: [pl.x - dw / 2, pl.y - dh / 2, pl.x + dw / 2, pl.y + dh / 2], scale: true, rot: true, label: NAME(it), ctr: [pl.x, pl.y] }); });
      return out;
    },
    grab(cfg, id, ctx) { const f = findItem(cfg, id); if (!f) return null; const it = f.it; return { x: it.x == null ? 0.5 : +it.x, y: it.y == null ? 0.5 : +it.y, s: it.s == null ? 1 : +it.s, rot: +it.rot || 0, W: ctx.W, H: ctx.H, t: ctx.t }; },
    move(cfg, id, snap, dx, dy, mods) { const f = findItem(cfg, id); if (!f || !snap) return; const it = f.it; let x = snap.x + dx / snap.W, y = snap.y + dy / snap.H; const guides = [];
      if (mods && mods.snap !== false) { if (Math.abs(x - 0.5) < 0.012) { x = 0.5; guides.push(['x', snap.W / 2]); } if (Math.abs(y - 0.5) < 0.012) { y = 0.5; guides.push(['y', snap.H / 2]); } }
      setProp(it, 'x', r3(x), snap); setProp(it, 'y', r3(y), snap); return { guides }; },
    resize(cfg, id, snap, f) { const g = findItem(cfg, id); if (!g || !snap) return; setProp(g.it, 's', r3(cl(snap.s * f, 0.02, 20)), snap); },
    rotate(cfg, id, snap, deg, mods) { const g = findItem(cfg, id); if (!g || !snap) return; let r = snap.rot + deg; if (mods && mods.shift) r = Math.round(r / 15) * 15; setProp(g.it, 'rot', r2(r), snap); },
    remove(cfg, id) { const f = findItem(cfg, id); if (!f) return; f.list.splice(f.i, 1); if (f.track !== 'main') pruneTracks(cfg); },
    duplicate(cfg, id) { const f = findItem(cfg, id); if (!f) return null; const c = JSON.parse(JSON.stringify(f.it)); c.id = nid('i'); if (f.track === 'main') f.list.splice(f.i + 1, 0, c); else { const look = hooks.look ? hooks.look() : { format: '16:9' }; c.start = r2((+f.it.start || 0) + lenOf(f.it, look)); placeFree(cfg, f.T.kind, c, f.T); } return 'C:' + c.id; },
    inspect(root, cfg, id, changed, done) { if (hooks.inspect) hooks.inspect(root, cfg, id, changed, done); },
    scene(root, cfg, changed) { if (hooks.scene) hooks.scene(root, cfg, changed); else root.append(card('Your video', H('p', { className: 'hint', textContent: 'Add footage, sound and clips from the panel on the left.' }))); },
    adds: [],
  };
  // While a clip has keyframes for a setting, changing it on the preview sets a keyframe at the playhead instead
  function setProp(it, k, v, snap) { if (it.kf && it.kf[k] && it.kf[k].length && hooks.time) { const look = hooks.look ? hooks.look() : { format: '16:9' }; const cfg = hooks.cfg && hooks.cfg(); const p = cfg && allPlaced(cfg, look).find(q => q.it === it); if (p) { setKey(it, k, hooks.time() - p.t0, v); return; } } it[k] = v; }
  function setKey(it, prop, local, v, ease) { it.kf = it.kf || {}; const L = it.kf[prop] = it.kf[prop] || []; local = r3(Math.max(0, local)); const i = L.findIndex(q => Math.abs(q[0] - local) < 0.02); if (i >= 0) L[i][1] = v; else { L.push([local, v, ease || 'io']); L.sort((a, b) => a[0] - b[0]); } }
  function pruneTracks(cfg) { cfg.tracks = (cfg.tracks || []).filter(T => (T.items || []).length || T.keep); }
  // Puts a clip on the first track of its kind with room at its start time, making a new track when none has room
  function placeFree(cfg, kind, it, prefer) {
    cfg.tracks = cfg.tracks || []; const look = hooks.look ? hooks.look() : { format: '16:9' }, s = +it.start || 0, e = s + lenOf(it, look);
    const free = T => !(T.items || []).some(x => x !== it && (+x.start || 0) < e - 1e-3 && (+x.start || 0) + lenOf(x, look) > s + 1e-3);
    let T = prefer && prefer.kind === kind && free(prefer) ? prefer : cfg.tracks.find(T2 => T2.kind === kind && free(T2) && !T2.lock);
    if (!T) { T = { id: nid('t'), kind, name: kind === 'audio' ? 'Audio ' + (tracksOf(cfg, 'audio').length + 1) : 'Overlay ' + (tracksOf(cfg, 'video').length + 1), items: [] }; if (kind === 'video') { const lastV = cfg.tracks.map(x => x.kind).lastIndexOf('video'); cfg.tracks.splice(lastV + 1, 0, T); } else cfg.tracks.push(T); }
    T.items.push(it); T.items.sort((a, b) => (+a.start || 0) - (+b.start || 0)); return T;
  }
  function pinCurve(it, look) { if (!curvePts(it)) return; const [a, b] = it.kind === 'clip' ? clipSpan(it, look) : srcSpan(it); if (!isFinite(+it.curve.a) || !isFinite(+it.curve.b)) { it.curve.a = r3(a); it.curve.b = r3(b); } }
  // Split a clip in two at the timeline moment t
  function split(cfg, id, t, look) {
    const f = findItem(cfg, id); if (!f) return null; const it = f.it, p = allPlaced(cfg, look).find(q => q.it === it); if (!p) return null; const local = t - p.t0; if (local < 0.05 || local > p.d - 0.05) return null;
    pinCurve(it, look);
    const b = JSON.parse(JSON.stringify(it)); b.id = nid('i'); delete b.gap;
    if (it.kind === 'media' || it.kind === 'audio') { const m = M(it.asset); if (m && m.kind !== 'image' && it.still == null) { const s = srcTime(it, local); if (it.rev) { b.src1 = r3(s); it.src0 = r3(s); } else { it.src1 = r3(s); b.src0 = r3(s); } } else { it.dur = r3(local); b.dur = r3(p.d - local); } }
    else if (it.kind === 'clip') { const [a, e] = clipSpan(it, look), inner = clipInner(it, local, look); if (inner < e - 0.1) { b.inPt = r3(inner); it.outPt = r3(inner); it.hold = 0; } else { const left = p.d - local; it.hold = r3(Math.max(0, (+it.hold || 0) - left)); b.inPt = r3(Math.max(a, e - 0.15)); b.outPt = r3(e); b.hold = r3(Math.max(0.05, left - 0.15 / speedOf(it))); } }
    else { it.dur = r3(local); b.dur = r3(p.d - local); }
    // Keyframes and the out animation go with the right half
    if (it.kf) { const ka = {}, kb = {}; Object.entries(it.kf).forEach(([k, L]) => { ka[k] = L.filter(q => q[0] <= local); kb[k] = L.filter(q => q[0] >= local).map(q => [r3(q[0] - local), q[1], q[2]]); if (!ka[k].length) ka[k] = [[0, kfAt(it, k, local, 0)]]; if (!kb[k].length) kb[k] = [[0, kfAt(it, k, local, 0)]]; }); it.kf = ka; b.kf = kb; }
    delete it.anOut; delete it.tr; delete b.anIn; if (it.fadeOut) { b.fadeOut = it.fadeOut; delete it.fadeOut; } delete b.fadeIn;
    if (f.track === 'main') f.list.splice(f.i + 1, 0, b); else { b.start = r3(p.t0 + local); f.list.splice(f.i + 1, 0, b); }
    return 'C:' + b.id;
  }

  return { id: 'video', name: 'Video', defaults, duration, draw, thumb, thumbTime, thumbStudio, editor, mediaFor, mediaAt, blurHint, needsMap, hooks, layout, lenOf, NAMES, COLS, NAME, form: (root, cfg, changed) => editor.scene(root, cfg, changed),
    // for the editor workspace, audio and export
    PRO, TRLEN, picFade, natural, clipSpan, clipInner, speedOf, srcSpan, srcTime, allPlaced, pageOnlyAt, studioCfg, findItem, tracksOf, placeFree, pruneTracks, split, setKey, kfAt, placeOf, animOf, framesAt, imagesUsed, assetsUsed, isCut, mainEnd, trLen, TRMAX, fitWords, lookFor, modOf, raw, nid, drawItem, transition,
    runsOn, CURVES, curvePts, curveMul, hasCurve, rateOf, pinCurve, gapOf, setMainStarts, mainStarts, closeGaps, TRANS, ANIM_IN, ANIM_OUT, ANIM_LOOP, MASKS, EASES, studioOn, studioCfg, avStart };
})();
