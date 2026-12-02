/* The Thumbnail tab (module `thumb`): a picture editor for YouTube thumbnails, in place of Canva and remove.bg.
   This file is the workspace: the picture on its stage (zoom, pan), choosing things (one, several, a box dragged round
   them, groups), moving, resizing and turning them with guides that snap, typing words straight onto the picture,
   cropping a photograph on the picture, fixing a cut out by brush, drawing by hand, the right click menu, the keys, and
   the tab's own entry points. What a thumbnail is and how it is drawn: thumb_core.js. The panels round the stage (drawers,
   the bar along the top, the settings, the layers, saving): thumb_panels.js. */
const Thumb = (() => {
  const C = ThumbCore, TT = ThumbText, FX = ThumbFX, cl = FX.cl, r1 = v => Math.round(v * 10) / 10, dims = C.dims, nid = C.nid;
  const W = { cfg: null, changed: null, root: null, sel: [], drawer: 'tpl', tab: 'edit', cv: null, ov: null, stage: null, ime: null, view: { z: 1, cx: null, cy: null }, k: 1, ox: 0, oy: 0, cache: C.makeCache(), fast: false, drag: null, guides: [], badge: null, hover: null, feed: false, brush: null, crop: null, edit: null, pen: null, busy: '', say: '', clip: null, style: null, space: false, grid: false, safe: true, menu: null };
  const hooks = { videoFrame: null }, P = () => ThumbPanels;
  const Ls = () => (W.cfg && Array.isArray(W.cfg.layers) ? W.cfg.layers : []);
  const byId = id => Ls().find(L => L && L.id === id) || null;
  const selLs = () => W.sel.map(byId).filter(Boolean);
  const one = () => { const s = selLs(); return s.length === 1 ? s[0] : null; };
  let mg = null; const meas = () => mg || (mg = FX.mk(8, 8).getContext('2d'));

  /* ---------- the view ---------- */
  const stageBox = () => W.stage.getBoundingClientRect();
  function fitK(r) { const [PW, PH] = dims(W.cfg); r = r || stageBox(); return Math.max(0.02, Math.min((r.width - 56) / PW, (r.height - 56) / PH)); }
  function viewCalc(r) { const [PW, PH] = dims(W.cfg), V = W.view; r = r || stageBox(); if (V.cx == null) { V.cx = PW / 2; V.cy = PH / 2; } W.k = fitK(r) * V.z; W.ox = r.width / 2 - V.cx * W.k; W.oy = r.height / 2 - V.cy * W.k; }
  const toPic = ev => { const r = stageBox(); return [(ev.clientX - r.left - W.ox) / W.k, (ev.clientY - r.top - W.oy) / W.k]; };
  const toScr = p => [W.ox + p[0] * W.k, W.oy + p[1] * W.k];
  function zoomTo(z, at) { const V = W.view, r = stageBox(), [PW, PH] = dims(W.cfg); z = cl(z, 0.2, ZMAX); viewCalc(r); const a = at || [r.width / 2, r.height / 2], px = (a[0] - W.ox) / W.k, py = (a[1] - W.oy) / W.k; V.z = z; const k = fitK(r) * z; V.cx = px - (a[0] - r.width / 2) / k; V.cy = py - (a[1] - r.height / 2) / k;
    if (z <= 1.001) { V.cx = PW / 2; V.cy = PH / 2; } else { V.cx = cl(V.cx, 0, PW); V.cy = cl(V.cy, 0, PH); } viewFor(180); P().zoomLabel(); }
  const zoomFit = () => { W.view = { z: 1, cx: null, cy: null }; viewFor(120); P().zoomLabel(); };

  /* ---------- drawing the stage ---------- */
  let raf = 0, settleT = 0;
  function redraw() { if (raf || !W.root || !document.body.classList.contains('thb')) return; raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
  // while the hand is on something the heavy pictures may lag (see thumb_core.js); the frame after it lets go puts them right
  function live() { W.fast = true; clearTimeout(settleT); settleT = setTimeout(settle, 400); redraw(); }
  function settle() { clearTimeout(settleT); if (!W.fast && !W.cache.stale) return; W.fast = false; redraw(); }
  function fastFor(ms) { W.fast = true; clearTimeout(settleT); settleT = setTimeout(settle, ms); redraw(); }
  /* Zooming and panning: while the view moves, the whole thumbnail is one flat picture drawn bigger, smaller or shifted,
     so a frame is one copy however much is on it. Two flats are kept, each for as long as nothing on the thumbnail has
     changed (viewSig): one the size of the fitted view, made in a moment from the kept layer pictures as a move
     starts; and, zoomed in, a bigger one (up to 8 million pixels) made a layer at a time while the hand rests, so
     panning about close up stays sharp. When the view comes to rest the layers are drawn properly again, their pictures
     for the new size made a couple a frame, the slow ones once the hand has rested. */
  const ZMAX = 5; let viewT = 0;
  function viewFor(ms) { W.viewFast = true; clearTimeout(viewT); viewT = setTimeout(() => { W.viewFast = false; W.vsig = null; redraw(); }, ms); redraw(); }
  const hidden = () => { const h = new Set(); if (W.brush) h.add(W.brush.id); if (W.crop) h.add(W.crop.id); return h; };
  const viewSig = hide => { try { return JSON.stringify(W.cfg) + '|' + [...hide].join() + '|' + (W.edit ? W.edit.id : '') + '|' + (W.picTick || 0); } catch (e) { return String(Math.random()); } };
  function fitFlat(O, r, dpr) { const [PW, PH] = dims(W.cfg), kf = Math.min(fitK(r) * dpr, Math.sqrt(4e6 / (PW * PH))), c = FX.mk(Math.max(1, Math.round(PW * kf)), Math.max(1, Math.round(PH * kf)));
    C.renderAt(c.getContext('2d'), W.cfg, c.width / PW, 0, 0, Object.assign({}, O, { fast: false, budget: 0, lazy: true, rough: true, zoom: W.zoomPaint || null })); return { cv: c, sig: W.vsig }; }
  function zoomFlatStep() { W.pzT = 0; if (!W.root || !W.cfg || !document.body.classList.contains('thb') || !(W.view.z > 1.001)) return;
    if (W.fast || W.viewFast || W.cache.stale || W.drag || performance.now() - (W.lastIn || 0) < 500) { W.pzT = setTimeout(zoomFlatStep, 300); return; }
    const hide = hidden(), sig = viewSig(hide), [PW, PH] = dims(W.cfg), all = Ls(); let Z = W.pz;
    if (!Z || Z.sig !== sig) { const kf = Math.min(W.kPaint || 1, Math.sqrt(8e6 / (PW * PH))); Z = W.pz = { cv: FX.mk(Math.max(1, Math.round(PW * kf)), Math.max(1, Math.round(PH * kf))), sig, i: -1, done: false }; }
    if (Z.done) return; const O = { cache: W.cache, hide, flatId: W.edit ? W.edit.id : null, dpr: window.devicePixelRatio || 1, zoom: W.zoomPaint || null, lazy: true, rough: true, from: Math.max(0, Z.i), to: Z.i, noBg: Z.i >= 0 };
    try { C.renderAt(Z.cv.getContext('2d'), W.cfg, Z.cv.width / PW, 0, 0, O); } catch (e) { } Z.i++; if (Z.i >= all.length) Z.done = true; else W.pzT = setTimeout(zoomFlatStep, 12); }
  // typing in, cropping or fixing a layer that is no longer there (a layout was picked, it went to the background): let go
  function tidyModes() { if (W.crop && !byId(W.crop.id)) W.crop = null; if (W.brush && !byId(W.brush.id)) W.brush = null; if (W.edit && !byId(W.edit.id)) { W.edit = null; clearInterval(blink); } if (W.sel.some(id => !byId(id))) W.sel = W.sel.filter(id => byId(id)); }
  function changed(full) { if (!W.changed) return; tidyModes(); W.fast = false; clearTimeout(settleT); W.changed(); if (full) { P().panels(); P().layersList(); } P().bar(); redraw(); }
  function paint() {
    const cv = W.cv, ov = W.ov, st = W.stage; if (!cv || !st || !W.cfg) return; tidyModes(); const r = stageBox(); if (!(r.width > 20 && r.height > 20)) return; const dpr = window.devicePixelRatio || 1, [PW, PH] = dims(W.cfg);
    const t0 = W.rec ? performance.now() : 0; viewCalc(r); const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; ov.width = w; ov.height = h; }
    const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); const k = W.k * dpr, ox = Math.round(W.ox * dpr), oy = Math.round(W.oy * dpr);
    if (W.page) { const ps = W.page.style, tr = 'translate(' + ox / dpr + 'px,' + oy / dpr + 'px)'; if (ps.transform !== tr) ps.transform = tr; const pw = PW * W.k + 'px', ph = PH * W.k + 'px'; if (ps.width !== pw) { ps.width = pw; ps.height = ph; } }
    const hide = new Set(); if (W.brush) hide.add(W.brush.id); if (W.crop) hide.add(W.crop.id); W.cache.stale = false; const O = { cache: W.cache, fast: W.fast, hide, flatId: W.edit ? W.edit.id : null, dpr, zoom: W.view.z > 1.001 ? { kz: fitK(r) * ZMAX * dpr } : null, budget: W.fast ? 0 : 9, idle: performance.now() - (W.lastIn || 0) > 330 };
    /* While the hand is on what is chosen (dragging it, or moving one of its sliders) nothing else on the thumbnail can
       change, so everything under it and everything over it are each kept as one flat picture: a frame is then two plain
       copies and the chosen layers, however much else is on the thumbnail. */
    const all = Ls(), idx = W.fast && !W.brush && !W.crop ? W.sel.map(id => all.findIndex(L => L && L.id === id)).filter(i => i >= 0) : [];
    let F = null; if (W.viewFast) { if (!W.vsig) W.vsig = viewSig(hide); F = W.pz && W.pz.done && W.pz.sig === W.vsig ? W.pz : null;
      if (!F) { if (!W.pf || W.pf.sig !== W.vsig) { try { W.pf = fitFlat(O, r, dpr); } catch (e) { W.pf = null; } } F = W.pf; } }
    if (F) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low'; g.drawImage(F.cv, 0, 0, F.cv.width, F.cv.height, ox, oy, PW * k, PH * k); }
    else if (idx.length && idx.length < all.length) { const lo = Math.min(...idx), hi = Math.max(...idx), key = [lo, hi, all.length, k, ox, oy, w, h, O.flatId].join('|');
      if (!W.flat || W.flat.key !== key) { const below = W.flat ? W.flat.below : FX.mk(w, h), above = W.flat ? W.flat.above : FX.mk(w, h); for (const c of [below, above]) { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else c.getContext('2d').clearRect(0, 0, w, h); }
        C.renderAt(below.getContext('2d'), W.cfg, k, ox, oy, Object.assign({}, O, { fast: false, from: 0, to: lo - 1 })); C.renderAt(above.getContext('2d'), W.cfg, k, ox, oy, Object.assign({}, O, { fast: false, from: hi + 1, to: all.length - 1, noBg: true })); W.flat = { key, below, above, top: hi < all.length - 1 }; }
      g.drawImage(W.flat.below, 0, 0); C.renderAt(g, W.cfg, k, ox, oy, Object.assign({}, O, { from: lo, to: hi, noBg: true })); if (W.flat.top) g.drawImage(W.flat.above, 0, 0); }
    else { if (W.flat && !W.fast) W.flat = null; C.renderAt(g, W.cfg, k, ox, oy, O); }
    if (!W.viewFast) { W.kPaint = k; W.zoomPaint = O.zoom; if (!O.zoom) W.pz = null; else if (!W.pzT && !(W.pz && W.pz.done)) W.pzT = setTimeout(zoomFlatStep, 450); }
    if (W.brush) paintBrush(g, k, ox, oy); if (W.crop) paintCrop(g, k, ox, oy);
    paintOverlay(); if (W.feed) P().feed(); if (W.zl !== W.k) { W.zl = W.k; P().zoomLabel(); }
    // pictures still to make (after a zoom, or lagging behind a slider): the quick ones next frame, the slow ones once the hand has rested
    if (W.cache.stale && !W.fast && !W.viewFast) { W.cache.stale = false; clearTimeout(W.idleT); if (O.idle || W.cache.made) redraw(); else W.idleT = setTimeout(redraw, Math.max(30, 345 - (performance.now() - (W.lastIn || 0)))); }
    if (W.rec) { g.getImageData(0, 0, 1, 1); W.rec.push(performance.now() - t0); }   // for the speed check: the frame's time with its painting done
  }
  const scrPts = L => C.corners(L).map(toScr);
  // the handles of what is chosen: one layer has its own turned box, several share an upright one
  function selBox() { const S = selLs().filter(L => !L.hide); if (!S.length) return null; if (S.length === 1) { const L = S[0]; return { one: L, pts: C.corners(L), rot: L.rot || 0, lock: !!L.lock }; } const b = C.boxOf(S); return { many: S, pts: [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], rot: 0, lock: S.every(L => L.lock), b }; }
  function handles(B) { const Cn = B.pts, a = B.rot * Math.PI / 180, px = 1 / W.k, out = Cn.map((p, i) => ({ k: 'c' + i, x: p[0], y: p[1] })), mid = (i, j) => [(Cn[i][0] + Cn[j][0]) / 2, (Cn[i][1] + Cn[j][1]) / 2];
    if (B.one) { [[1, 2, 'e'], [3, 0, 'w']].forEach(([i, j, k]) => { const m = mid(i, j); out.push({ k, x: m[0], y: m[1] }); }); if (B.one.k !== 'text') [[0, 1, 'n'], [2, 3, 's']].forEach(([i, j, k]) => { const m = mid(i, j); out.push({ k, x: m[0], y: m[1] }); }); }
    const t = mid(0, 1), d = 30 * px; out.push({ k: 'rot', x: t[0] + Math.sin(a) * d, y: t[1] - Math.cos(a) * d }); return out; }
  function paintOverlay() {
    const ov = W.ov; if (!ov) return; const g = ov.getContext('2d'), dpr = window.devicePixelRatio || 1, [PW, PH] = dims(W.cfg); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ov.width, ov.height); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const line = (a, b) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }, poly = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
    if (W.grid && !W.brush) { g.save(); g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 1; for (const f of [1 / 3, 2 / 3]) { line(toScr([PW * f, 0]), toScr([PW * f, PH])); line(toScr([0, PH * f]), toScr([PW, PH * f])); } g.setLineDash([5, 5]); g.strokeStyle = 'rgba(255,255,255,0.2)'; line(toScr([PW / 2, 0]), toScr([PW / 2, PH])); line(toScr([0, PH / 2]), toScr([PW, PH / 2])); g.restore(); }
    if (W.safe && W.cfg.fmt === '16:9' && !W.brush && !W.crop) { // where YouTube puts the video's length
      const a = toScr([PW - 150, PH - 74]), s = W.k; g.save(); g.fillStyle = 'rgba(0,0,0,0.45)'; TT.rr(g, a[0], a[1], 128 * s, 52 * s, 8 * s); g.fill(); g.setLineDash([4, 3]); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = '600 ' + 30 * s + 'px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('8:29', a[0] + 64 * s, a[1] + 27 * s); g.restore(); }
    if (W.brush || W.crop) { if (W.crop) cropOverlay(g); placeFloat(null); return; }
    for (const q of W.guides) { g.save(); g.strokeStyle = '#ff3fb4'; g.lineWidth = 1; if (q.x != null) line(toScr([q.x, q.a]), toScr([q.x, q.b])); else line(toScr([q.a, q.y]), toScr([q.b, q.y])); g.restore(); }
    if (W.pen && W.pen.pts && W.pen.pts.length > 1) { g.save(); g.strokeStyle = W.pen.c; g.lineWidth = Math.max(1, W.pen.w * W.k); g.lineCap = g.lineJoin = 'round'; g.beginPath(); W.pen.pts.forEach((p, i) => { const s = toScr(p); i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); }); g.stroke(); g.restore(); }
    const H = W.hover && !W.drag && !W.edit ? byId(W.hover) : null; if (H && !W.sel.includes(H.id)) { g.save(); g.strokeStyle = 'rgba(245,130,31,0.75)'; g.lineWidth = 1.5; poly(scrPts(H)); g.stroke(); g.restore(); }
    if (W.drag && W.drag.k === 'marquee' && W.drag.p1) { const a = toScr(W.drag.p0), b = toScr(W.drag.p1); g.save(); g.fillStyle = 'rgba(245,130,31,0.12)'; g.strokeStyle = '#f5821f'; g.lineWidth = 1; g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); g.strokeRect(a[0] + 0.5, a[1] + 0.5, b[0] - a[0], b[1] - a[1]); g.restore(); }
    const B = selBox();
    if (B) { g.save(); g.strokeStyle = '#f5821f'; g.lineWidth = 1.5;
      if (B.many) { g.save(); g.globalAlpha = 0.6; g.lineWidth = 1; B.many.forEach(L => { poly(scrPts(L)); g.stroke(); }); g.restore(); g.setLineDash([5, 4]); }
      poly(B.pts.map(toScr)); g.stroke(); g.setLineDash([]);
      if (W.edit) paintEdit(g);
      else if (!B.lock && !(W.drag && W.drag.k === 'move')) handles(B).forEach(hd => { const s = toScr([hd.x, hd.y]); g.beginPath(); if (hd.k === 'rot') { g.arc(s[0], s[1], 7, 0, Math.PI * 2); g.fillStyle = '#f5821f'; g.fill(); g.strokeStyle = '#fff'; g.stroke(); g.strokeStyle = '#f5821f'; } else if (/^[ewns]$/.test(hd.k)) { const a = B.rot * Math.PI / 180 + (/[ns]/.test(hd.k) ? Math.PI / 2 : 0); g.save(); g.translate(s[0], s[1]); g.rotate(a); TT.rr(g, -3, -8, 6, 16, 3); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.restore(); } else { g.arc(s[0], s[1], 5.5, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.stroke(); } });
      else if (B.lock && B.one) { const s = toScr(B.pts[1]); g.fillStyle = '#f5821f'; g.font = '12px Arial'; g.fillText('locked', s[0] - 40, s[1] - 6); }
      g.restore(); }
    if (W.badge) { const b = W.badge, tw = (g.font = '600 11.5px Arial, sans-serif', g.measureText(b.t).width) + 12; g.save(); g.fillStyle = 'rgba(12,18,32,0.92)'; TT.rr(g, b.x + 14, b.y + 16, tw, 20, 5); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(b.t, b.x + 20, b.y + 26.5); g.restore(); }
    placeFloat(B);
  }

  /* ---------- finding things ---------- */
  function hitLayer(p, skipLocked) { const a = Ls(); for (let i = a.length - 1; i >= 0; i--) { const L = a[i]; if (!C.okLayer(L) || (skipLocked && L.lock)) continue; const q = C.local(L, p); if (Math.abs(q[0]) <= L.w / 2 && Math.abs(q[1]) <= L.h / 2) {
        // a click through the gap of a cut out, a frame, a ring or an arrow reaches what is behind it
        if (((L.k === 'image' && ((L.cut && L.cut.on !== false) || (L.frame && L.frame.k && L.frame.k !== 'none'))) || L.k === 'shape') && !W.sel.includes(L.id) && !C.paintAt(C.entryOf(W.cache, L.id), L, q)) continue; return L; } } return null; }
  const groupOf = L => L && L.group ? Ls().filter(x => x.group === L.group).map(x => x.id) : L ? [L.id] : [];
  function setSel(ids, quiet) { ids = [...new Set(ids)].filter(id => byId(id)); const same = ids.length === W.sel.length && ids.every((id, i) => id === W.sel[i]); if (W.edit && !(ids.length === 1 && ids[0] === W.edit.id)) endEdit(); if (W.crop && !(ids.length === 1 && ids[0] === W.crop.id)) endCrop(true);
    W.sel = ids; if (!same && !quiet) { P().panels(); P().layersList(); P().bar(); } redraw(); }

  /* ---------- guides that snap ---------- */
  // candidate lines: the picture's edges and middle, and the edges and middles of everything not being moved
  function snapLines(skip) { const [PW, PH] = dims(W.cfg), xs = [{ v: 0, a: 0, b: PH }, { v: PW / 2, a: 0, b: PH }, { v: PW, a: 0, b: PH }], ys = [{ v: 0, a: 0, b: PW }, { v: PH / 2, a: 0, b: PW }, { v: PH, a: 0, b: PW }];
    Ls().forEach(o => { if (!C.okLayer(o) || skip.has(o.id)) return; const b = C.boxOf(o); [b.x0, b.cx, b.x1].forEach(v => xs.push({ v, a: b.y0, b: b.y1 })); [b.y0, b.cy, b.y1].forEach(v => ys.push({ v, a: b.x0, b: b.x1 })); }); return { xs, ys }; }
  // moves a box (x0..x1, y0..y1) to the nearest lines within reach; returns the shift and the guides to show
  function snapBox(b, S, edgesX, edgesY) { const th = 6 / W.k, out = { dx: 0, dy: 0, g: [] }; let bx = null, by = null;
    for (const e of edgesX) for (const c of S.xs) { const d = c.v - e; if (Math.abs(d) < th && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, c }; }
    for (const e of edgesY) for (const c of S.ys) { const d = c.v - e; if (Math.abs(d) < th && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, c }; }
    if (bx) { out.dx = bx.d; out.g.push({ x: bx.c.v, a: Math.min(bx.c.a, b.y0), b: Math.max(bx.c.b, b.y1) }); } if (by) { out.dy = by.d; out.g.push({ y: by.c.v, a: Math.min(by.c.a, b.x0), b: Math.max(by.c.b, b.x1) }); } return out; }

  /* ---------- the mouse ---------- */
  const near = (hd, p, r) => Math.hypot(hd.x - p[0], hd.y - p[1]) < r / W.k;
  const snapOf = L => ({ x: L.x, y: L.y, w: L.w, h: L.h, rot: L.rot || 0, size: L.size, pw: L.pw });
  function wireStage() {
    const st = W.stage, ov = W.ov;
    // Shift held: the little bar by what is chosen steps aside (one listener for the life of the page)
    if (!W.shiftWired) { W.shiftWired = true; const sh = e => { if (e.key !== 'Shift' || !document.body.classList.contains('thb')) return; const v = e.type === 'keydown'; if (v !== !!W.shiftHeld) { W.shiftHeld = v; paintOverlay(); } }; document.addEventListener('keydown', sh, true); document.addEventListener('keyup', sh, true); window.addEventListener('blur', () => { if (W.shiftHeld) { W.shiftHeld = false; if (W.root && document.body.classList.contains('thb')) paintOverlay(); } }); }
    // when the hand was last on the stage: the slow pictures of a zoomed view are made once it has rested
    const touched = ev => { tidyModes(); if (ev.type !== 'pointermove' || ev.buttons) W.lastIn = performance.now(); }; ['pointerdown', 'pointermove', 'pointerup', 'wheel'].forEach(t => st.addEventListener(t, touched, { capture: true, passive: true }));
    ov.addEventListener('contextmenu', ev => { ev.preventDefault(); if (W.brush || W.crop || W.pen) return; const p = toPic(ev), L = hitLayer(p); if (L && !W.sel.includes(L.id)) setSel(groupOf(L)); else if (!L) setSel([]); openMenu(ev.clientX, ev.clientY); });
    ov.addEventListener('pointerdown', ev => {
      closeMenu(); if (ev.button === 2) return; ov.focus({ preventScroll: true }); const p = toPic(ev);
      if (ev.button === 1 || W.space) { W.drag = { k: 'pan', s: [ev.clientX, ev.clientY], v: Object.assign({}, W.view) }; ov.setPointerCapture(ev.pointerId); ov.style.cursor = 'grabbing'; ev.preventDefault(); return; }
      if (W.brush) return brushDown(ev); if (W.crop) return cropDown(ev, p);
      if (W.pen) { W.pen.pts = [p]; W.drag = { k: 'pen' }; ov.setPointerCapture(ev.pointerId); return; }
      if (W.edit) { const L = byId(W.edit.id), q = L && C.local(L, p); if (L && Math.abs(q[0]) <= L.w / 2 + 14 / W.k && Math.abs(q[1]) <= L.h / 2 + 14 / W.k) { const i = TT.indexAt(meas(), L, q[0] * (L.flipH ? -1 : 1), q[1] * (L.flipV ? -1 : 1)); if (ev.detail === 2) { const [a, b] = TT.wordAt(L.text, i); setCaret(a, b); } else if (ev.detail >= 3) setCaret(0, String(L.text || '').length); else { setCaret(ev.shiftKey ? W.edit.a : i, i); W.drag = { k: 'textsel', L }; ov.setPointerCapture(ev.pointerId); } ev.preventDefault(); return; } endEdit(); }
      const B = selBox();
      if (B && !B.lock) { const hd = handles(B).find(hd => near(hd, p, hd.k === 'rot' ? 12 : 10)); if (hd) { const S = selLs(); W.drag = { k: hd.k, B, p0: p, o: S.map(snapOf), S, box: B.many ? B.b : null, lines: snapLines(new Set(W.sel)) }; ov.setPointerCapture(ev.pointerId); return; } }
      const L = hitLayer(p);
      if (!L) { if (!ev.shiftKey) setSel([]); W.drag = { k: 'marquee', p0: p, p1: null, add: ev.shiftKey ? W.sel.slice() : [] }; ov.setPointerCapture(ev.pointerId); return; }
      const ids = groupOf(L), had = ids.every(id => W.sel.includes(id));
      let shiftOff = false; if (ev.shiftKey) { if (had) shiftOff = true; else setSel(W.sel.concat(ids)); }   // Shift and click adds or takes away; Shift and drag keeps the move level
      const deep = !ev.shiftKey && ((ev.ctrlKey || ev.metaKey) || (had && ids.length > 1 && W.sel.length === ids.length));   // inside a group that is already chosen: this one alone
      if (!had && !ev.shiftKey) setSel(ids); const S = selLs().filter(x => !x.lock);
      W.drag = { k: 'move', p0: p, S, o: S.map(snapOf), alt: ev.altKey, hit: L, deep, had, shiftOff, ids, ctrl: ev.ctrlKey || ev.metaKey, n0: W.sel.length, box: S.length ? C.boxOf(S) : null, lines: snapLines(new Set(W.sel)), sx: ev.clientX, sy: ev.clientY }; ov.setPointerCapture(ev.pointerId); });
    ov.addEventListener('pointermove', ev => {
      const D = W.drag, p = toPic(ev);
      if (!D) { if (W.brush) return brushMove(ev); if (W.crop) { ov.style.cursor = cropCursor(p); return; } if (W.pen) { ov.style.cursor = 'crosshair'; return; } hover(p); return; }
      if (D.k === 'pan') { const V = W.view; if (V.z > 1.001) V.cx = D.v.cx - (ev.clientX - D.s[0]) / W.k; if (V.z <= 1.001) return; V.cy = D.v.cy - (ev.clientY - D.s[1]) / W.k; viewFor(160); return; }
      if (D.k === 'brush') return brushMove(ev); if (D.k === 'crop') return cropMove(ev, p);
      if (D.k === 'pen') { const l = W.pen.pts[W.pen.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 2.5 / W.k) W.pen.pts.push(p); paintOverlay(); return; }
      if (D.k === 'textsel') { const L = D.L, q = C.local(L, p); setCaret(W.edit.a, TT.indexAt(meas(), L, q[0] * (L.flipH ? -1 : 1), q[1] * (L.flipV ? -1 : 1))); return; }
      if (D.k === 'marquee') { D.p1 = p; const x0 = Math.min(D.p0[0], p[0]), x1 = Math.max(D.p0[0], p[0]), y0 = Math.min(D.p0[1], p[1]), y1 = Math.max(D.p0[1], p[1]);
        if ((x1 - x0) * W.k > 3 || (y1 - y0) * W.k > 3) { const hit = []; Ls().forEach(L => { if (!C.okLayer(L) || L.lock) return; const b = C.boxOf(L); if (b.x0 < x1 && b.x1 > x0 && b.y0 < y1 && b.y1 > y0) hit.push(...groupOf(L)); }); const ids = [...new Set(D.add.concat(hit))]; if (ids.join() !== W.sel.join()) { W.sel = ids; D.dirty = true; } } paintOverlay(); return; }
      if (D.k === 'move') { if (!D.moved && Math.hypot(ev.clientX - D.sx, ev.clientY - D.sy) < 3) return; if (!D.S.length) return;
        if (!D.moved && D.alt) { const copies = cloneLayers(D.S); W.sel = copies.map(L => L.id); D.S = copies; D.o = copies.map(snapOf); D.lines = snapLines(new Set(W.sel)); D.copied = true; }
        D.moved = true; let dx = p[0] - D.p0[0], dy = p[1] - D.p0[1]; if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } W.guides = [];
        if (!ev.ctrlKey && !ev.metaKey) { const b = { x0: D.box.x0 + dx, x1: D.box.x1 + dx, y0: D.box.y0 + dy, y1: D.box.y1 + dy }, s = snapBox(b, D.lines, [b.x0, (b.x0 + b.x1) / 2, b.x1], [b.y0, (b.y0 + b.y1) / 2, b.y1]); dx += s.dx; dy += s.dy; W.guides = s.g; }
        D.S.forEach((L, i) => { L.x = r1(D.o[i].x + dx); L.y = r1(D.o[i].y + dy); }); const f = D.S[0]; W.badge = { x: ev.clientX - stageBox().left, y: ev.clientY - stageBox().top, t: Math.round(D.box.x0 + dx) + ', ' + Math.round(D.box.y0 + dy) }; live(); return; }
      D.moved = true; if (D.k === 'rot') return rotMove(ev, p, D); resizeMove(ev, p, D); });
    const up = ev => { if (W.brush && (!W.drag || W.drag.k === 'brush')) { W.drag = null; return brushUp(ev); } const D = W.drag; W.drag = null; W.guides = []; W.badge = null; ov.style.cursor = ''; if (!D) return;
      if (D.k === 'pan') { settle(); return; } if (D.k === 'crop') { settle(); redraw(); return; } if (D.k === 'pen') return penUp(); if (D.k === 'textsel') return;
      if (D.k === 'marquee') { if (D.dirty) { P().panels(); P().layersList(); P().bar(); } redraw(); return; }
      if (D.k === 'move' && !D.moved) { if (D.shiftOff) setSel(W.sel.filter(id => !D.ids.includes(id))); else if (D.deep && !ev.shiftKey && (D.had || D.ctrl)) setSel([D.hit.id]); else if (D.had && !ev.shiftKey && D.n0 > groupOf(D.hit).length) setSel(groupOf(D.hit)); redraw(); return; }
      if (D.moved) { D.S.forEach(L => { delete L.box; }); W.fast = false; changed(true); } settle(); redraw(); };
    ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
    ov.addEventListener('pointerleave', () => { if (W.hover) { W.hover = null; paintOverlay(); } });
    ov.addEventListener('dblclick', ev => { if (W.brush || W.crop || W.pen || W.edit) return; const p = toPic(ev), L = hitLayer(p) || one(); if (!L) return; if (L.lock) return say('That layer is locked: unlock it in Layers to change it.');
      if (L.k === 'image' && !L.asset) { setSel([L.id]); pickPicture(L); } else if (L.k === 'text') { const q = C.local(L, p); startEdit(L, TT.indexAt(meas(), L, q[0] * (L.flipH ? -1 : 1), q[1] * (L.flipV ? -1 : 1)), true); } else if (L.k === 'image') { setSel([L.id]); startCrop(L); } });
    st.addEventListener('wheel', ev => { if (W.feed) return; ev.preventDefault(); const r = stageBox(); if (ev.ctrlKey || ev.metaKey) { zoomTo(W.view.z * Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : Math.abs(ev.deltaY) < 40 ? 0.01 : 0.0022)), [ev.clientX - r.left, ev.clientY - r.top]); return; }   // a pinch on a touchpad comes as Ctrl and a wheel of a few units at a time: a bigger step for each than for a mouse wheel's hundred
      if (W.view.z <= 1.001) return; const V = W.view, [PW, PH] = dims(W.cfg), dx = (ev.shiftKey ? ev.deltaY : ev.deltaX) / W.k, dy = (ev.shiftKey ? 0 : ev.deltaY) / W.k; V.cx = cl(V.cx + dx, 0, PW); V.cy = cl(V.cy + dy, 0, PH); viewFor(160); }, { passive: false });
    // pictures dropped from the computer: into an empty slot under the pointer, else a new layer
    st.addEventListener('dragover', ev => { ev.preventDefault(); }); st.addEventListener('drop', ev => { ev.preventDefault(); const f = [...(ev.dataTransfer.files || [])].find(f => /^image\//.test(f.type)); const p = toPic(ev); if (!f) { const id = ev.dataTransfer.getData('text/patter-pic'); if (id) P().usePicture(id, p); return; } const L = hitLayer(p); addPicture(f, L && L.k === 'image' && !L.asset ? L : null, p); });
  }
  function hover(p) { const ov = W.ov, B = selBox(); let cur = ''; if (W.space) cur = 'grab'; else if (B && !B.lock) { const hd = handles(B).find(hd => near(hd, p, hd.k === 'rot' ? 12 : 10)); if (hd) { if (hd.k === 'rot') cur = 'grab'; else { const base = { c0: 225, c1: 315, c2: 45, c3: 135, e: 0, w: 180, n: 270, s: 90 }[hd.k], a = (((base + B.rot) % 180) + 180) % 180; cur = a < 22.5 || a >= 157.5 ? 'ew-resize' : a < 67.5 ? 'nwse-resize' : a < 112.5 ? 'ns-resize' : 'nesw-resize'; } } }
    const L = cur ? null : hitLayer(p); if (!cur) cur = W.edit && L && L.id === W.edit.id ? 'text' : L ? (L.lock ? 'default' : 'move') : 'default'; ov.style.cursor = cur; const h = L ? L.id : null; if (h !== W.hover) { W.hover = h; paintOverlay(); } }
  function rotMove(ev, p, D) { const B = D.B, c = B.one ? [D.o[0].x, D.o[0].y] : [D.box.cx, D.box.cy]; let a = Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI + 90, a0 = Math.atan2(D.p0[1] - c[1], D.p0[0] - c[0]) * 180 / Math.PI + 90, base = B.one ? D.o[0].rot : 0, na = base + (a - a0);
    const s = Math.round(na / 15) * 15; if (ev.shiftKey || Math.abs(na - s) < 3) na = s; const d = (na - base) * Math.PI / 180, cs = Math.cos(d), sn = Math.sin(d);
    D.S.forEach((L, i) => { const o = D.o[i]; if (L.lock) return; L.rot = r1((((o.rot + na - base) % 360) + 540) % 360 - 180); if (!B.one) { const dx = o.x - c[0], dy = o.y - c[1]; L.x = r1(c[0] + dx * cs - dy * sn); L.y = r1(c[1] + dx * sn + dy * cs); } });
    W.badge = { x: ev.clientX - stageBox().left, y: ev.clientY - stageBox().top, t: Math.round((((na % 360) + 540) % 360) - 180) + '°' }; live(); }
  function resizeMove(ev, p, D) { const st = stageBox();
    if (D.B.many) { // several: all scale from the corner opposite the one held
      const b = D.box, i = +D.k[1], ax = i === 0 || i === 3 ? b.x1 : b.x0, ay = i < 2 ? b.y1 : b.y0, f = Math.max(0.03, ((p[0] - ax) / (D.p0[0] - ax) + (p[1] - ay) / (D.p0[1] - ay)) / 2); if (!isFinite(f)) return;
      D.S.forEach((L, j) => { const o = D.o[j]; if (L.lock) return; L.x = r1(ax + (o.x - ax) * f); L.y = r1(ay + (o.y - ay) * f); L.w = r1(o.w * f); L.h = r1(o.h * f); if (L.k === 'text') L.size = Math.max(6, r1((o.size || 100) * f)); if (o.pw) L.pw = r1(o.pw * f); });
      W.badge = { x: ev.clientX - st.left, y: ev.clientY - st.top, t: Math.round(b.w * f) + ' × ' + Math.round(b.h * f) }; live(); return; }
    const L = D.S[0], o = D.o[0], Lo = Object.assign({}, L, o), q0 = C.local(Lo, D.p0), q = C.local(Lo, p), a = (o.rot || 0) * Math.PI / 180; W.guides = [];
    if (D.k[0] === 'c') { // corners keep the shape, and scale from the opposite corner (Alt: from the middle; Shift on a shape: freely)
      const sx = Math.sign(q0[0]) || 1, sy = Math.sign(q0[1]) || 1, fx = (q[0] * sx + o.w / 2) / o.w, fy = (q[1] * sy + o.h / 2) / o.h, free = ev.shiftKey && L.k === 'shape'; let f = Math.max(0.03, (fx + fy) / 2);
      if (free) { L.w = r1(Math.max(4, o.w * fx)); L.h = r1(Math.max(4, o.h * fy)); } else { L.w = r1(o.w * f); L.h = r1(o.h * f); if (L.k === 'text') L.size = Math.max(6, r1((o.size || 100) * f)); if (o.pw) L.pw = r1(o.pw * f); }
      const dx = sx * (L.w - o.w) / 2, dy = sy * (L.h - o.h) / 2; if (!ev.altKey) { L.x = r1(o.x + dx * Math.cos(a) - dy * Math.sin(a)); L.y = r1(o.y + dx * Math.sin(a) + dy * Math.cos(a)); } else { L.x = o.x; L.y = o.y; } }
    else { const ax = D.k === 'e' || D.k === 'w', s = D.k === 'e' || D.k === 's' ? 1 : -1; let dl = ax ? (q[0] - q0[0]) * s : (q[1] - q0[1]) * s;
      if (!o.rot && !ev.ctrlKey && !ev.metaKey) { // the edge being dragged snaps to the guides
        const edge = ax ? o.x + s * (o.w / 2 + dl) : o.y + s * (o.h / 2 + dl), b = C.boxOf(Lo), sn = ax ? snapBox(b, D.lines, [edge], []) : snapBox(b, D.lines, [], [edge]); if (ax && sn.dx) { dl += sn.dx * s; W.guides = sn.g; } if (!ax && sn.dy) { dl += sn.dy * s; W.guides = sn.g; } }
      if (ax) { L.w = r1(Math.max(10, o.w + dl)); if (L.k === 'image') { if (L.frame && L.frame.k && L.frame.k !== 'none' && L.asset) coverCrop(L, o); else L.h = r1(L.w / C.aspectOf(L)); } if (L.k === 'text' && !L.fit && !L.wrap && !L.curve) L.wrap = true; const dx = s * (L.w - o.w) / 2; L.x = r1(o.x + dx * Math.cos(a)); L.y = r1(o.y + dx * Math.sin(a)); }
      else { L.h = r1(Math.max(10, o.h + dl)); if (L.k === 'image') { if (L.frame && L.frame.k && L.frame.k !== 'none' && L.asset) coverCrop(L, o); else L.w = r1(L.h * C.aspectOf(L)); } const dy = s * (L.h - o.h) / 2; L.x = r1(o.x - dy * Math.sin(a)); L.y = r1(o.y + dy * Math.cos(a)); } }
    if (L.k === 'text') C.sizeOf(L); W.badge = { x: ev.clientX - st.left, y: ev.clientY - st.top, t: Math.round(L.w) + ' × ' + Math.round(L.h) }; live(); }
  // a framed picture stretched by a side: the frame takes the new shape and the photograph is cropped to fill it
  function coverCrop(L, o) { const b = C.bmOf(L.asset); if (!b) return; if (!o.crop0) { const c = L.crop || {}; o.crop0 = { l: c.l || 0, t: c.t || 0, r: c.r || 0, b: c.b || 0 }; } const c0 = o.crop0, vw = 1 - c0.l - c0.r, vh = 1 - c0.t - c0.b, cxn = c0.l + vw / 2, cyn = c0.t + vh / 2, pxw = o.w / (vw * b.width);
    // keep the picture's own scale if the new window still fits inside it, else scale to cover
    let nw = L.w / (pxw * b.width), nh = L.h / (pxw * b.height); if (nw > 1 || nh > 1) { const f = Math.max(nw, nh); nw /= f; nh /= f; }
    const l = cl(cxn - nw / 2, 0, 1 - nw), t = cl(cyn - nh / 2, 0, 1 - nh); L.crop = { l: r4(l), t: r4(t), r: r4(1 - nw - l), b: r4(1 - nh - t) }; }
  const r4 = v => Math.round(Math.max(0, v) * 1e4) / 1e4;

  /* ---------- typing on the picture ---------- */
  let blink = 0, typeT = 0;
  function startEdit(L, at, word) { if (!L || L.k !== 'text' || L.lock) return; if (W.crop) endCrop(true); if (W.edit && W.edit.id !== L.id) endEdit(); W.sel = [L.id]; const ime = W.ime, txt = String(L.text == null ? '' : L.text); ime.value = txt; W.edit = { id: L.id, a: 0, b: txt.length, on: true, t0: txt, m0: JSON.stringify(L.marks || []) };
    if (at != null) { const [a, b] = word ? TT.wordAt(txt, at) : [at, at]; W.edit.a = word && b > a ? a : at; W.edit.b = word && b > a ? b : at; }
    focusIme(); clearInterval(blink); blink = setInterval(() => { if (!W.edit) return clearInterval(blink); W.edit.on = !W.edit.on; paintOverlay(); }, 530); P().panels(); P().layersList(); P().bar(); redraw(); }
  function focusIme() { const ime = W.ime, Ed = W.edit; if (!Ed) return; const L = byId(Ed.id); if (L) { const s = toScr([L.x, L.y]); ime.style.left = cl(s[0], 0, 4000) + 'px'; ime.style.top = cl(s[1], 0, 4000) + 'px'; } ime.focus({ preventScroll: true }); try { ime.setSelectionRange(Math.min(Ed.a, Ed.b), Math.max(Ed.a, Ed.b), Ed.a > Ed.b ? 'backward' : 'forward'); } catch (e) { } }
  function setCaret(a, b) { const Ed = W.edit; if (!Ed) return; Ed.a = a; Ed.b = b; Ed.on = true; focusIme(); P().bar(); paintOverlay(); }
  function syncCaret() { const Ed = W.edit, ime = W.ime; if (!Ed || document.activeElement !== ime) return; const s = ime.selectionStart, e = ime.selectionEnd, back = ime.selectionDirection === 'backward', a = back ? e : s, b = back ? s : e; if (a !== Ed.a || b !== Ed.b) { Ed.a = a; Ed.b = b; Ed.on = true; P().bar(); paintOverlay(); } }
  function endEdit() { const Ed = W.edit; if (!Ed) return; W.edit = null; clearInterval(blink); clearTimeout(typeT); const L = byId(Ed.id); if (document.activeElement === W.ime) W.ov.focus({ preventScroll: true });
    if (L && !String(L.text || '').trim()) { W.cfg.layers = Ls().filter(x => x !== L); W.sel = []; changed(true); return; }
    if (L && (L.text !== Ed.t0 || JSON.stringify(L.marks || []) !== Ed.m0)) changed(true); else { P().panels(); P().bar(); } redraw(); }
  function wireIme() { const ime = W.ime;
    ime.addEventListener('input', () => { const Ed = W.edit, L = Ed && byId(Ed.id); if (!L) return; const old = String(L.text == null ? '' : L.text), neu = ime.value; if (Array.isArray(L.marks) && L.marks.length) L.marks = TT.shiftMarks(L.marks, old, neu); L.text = neu; const s = ime.selectionStart; Ed.a = Ed.b = s; Ed.on = true; if (W.view.z > 1.001) live(); else redraw();   // zoomed in, the rest of the thumbnail is kept flat while the letters go in
      // the Words box in the settings follows what is typed on the picture; a line more or fewer gets its colour box when the typing pauses
      const box = W.root && W.root.querySelector('.th-insp textarea.th-text'); if (box && box.value !== neu) box.value = neu; const lines = (a) => a.split('\n').length, grew = lines(old) !== lines(neu); if (grew) Ed.lines = true;
      clearTimeout(typeT); typeT = setTimeout(() => { if (W.changed) W.changed(); P().layersList(); if (Ed.lines && W.edit === Ed) { Ed.lines = false; P().panels(); } }, 450); });
    ime.addEventListener('keydown', e => { const Ed = W.edit, L = Ed && byId(Ed.id); if (!L) return; const k = e.key, ctrl = e.ctrlKey || e.metaKey;
      if (k === 'Escape' || k === 'Tab') { e.preventDefault(); e.stopPropagation(); endEdit(); return; }
      if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); const i = TT.vertical(meas(), L, Ed.b, k === 'ArrowUp' ? -1 : 1); setCaret(e.shiftKey ? Ed.a : i, i); return; }
      if (ctrl && k.toLowerCase() === 'b') { e.preventDefault(); P().toggleBold(L); return; } if (ctrl && k.toLowerCase() === 'i') { e.preventDefault(); L.italic = !L.italic; changed(true); return; }
      setTimeout(syncCaret, 0); });
    ['keyup', 'select', 'pointerup'].forEach(t => ime.addEventListener(t, syncCaret)); }
  function paintEdit(g) { const Ed = W.edit, L = byId(Ed.id); if (!L) return; const fx = L.flipH ? -1 : 1, fy = L.flipV ? -1 : 1, S = q => toScr(C.toPage(L, [q[0] * fx, q[1] * fy]));
    if (Ed.a !== Ed.b) { g.save(); g.fillStyle = 'rgba(80,160,255,0.38)'; TT.selBoxes(meas(), L, Ed.a, Ed.b).forEach(b => { g.beginPath(); b.map(S).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); }); g.restore(); }
    if (Ed.on || Ed.a !== Ed.b) { const c = TT.caret(meas(), L, Ed.b); if (c) { const a = S([c.x0, c.y0]), b = S([c.x1, c.y1]); g.save(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 2; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.restore(); } } }
  // a colour for the letters picked while typing, or for the whole of the words
  function textColour(L, c, liveOnly) { const Ed = W.edit && W.edit.id === L.id ? W.edit : null, n = String(L.text || '').length;
    if (Ed && Ed.a !== Ed.b && Math.abs(Ed.a - Ed.b) < n) L.marks = TT.setMark(L.marks, Ed.a, Ed.b, c);
    // typing with nothing picked: the line the caret is on (each line has its own colour)
    else if (Ed && String(L.text || '').indexOf('\n') >= 0) { const txt = String(L.text || ''), before = txt.slice(0, Math.min(Ed.a, Ed.b)), i = before.split('\n').length - 1, a0 = before.lastIndexOf('\n') + 1, nx = txt.indexOf('\n', a0), a1 = nx < 0 ? txt.length : nx, cols = TT.colsOf(L).slice(), lines = txt.split('\n').length;
      while (cols.length < lines) cols.push(cols[cols.length - 1]); cols[i] = c; L.cols = cols; if (Array.isArray(L.marks)) L.marks = L.marks.filter(m => !(m[0] >= a0 && m[1] <= a1)); }
    else { L.cols = TT.colsOf(L).map(() => c); if (Array.isArray(L.marks) && L.marks.length) L.marks = []; }
    if (liveOnly) live(); else changed(true); }

  /* ---------- cropping a photograph on the picture ---------- */
  function startCrop(L) { if (!L || L.k !== 'image' || !L.asset || L.lock) return; if (W.edit) endEdit(); const c = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, L.crop || {}), fx = L.flipH ? -1 : 1, fy = L.flipV ? -1 : 1, Fw = L.w / Math.max(0.02, 1 - c.l - c.r), Fh = L.h / Math.max(0.02, 1 - c.t - c.b);
    W.crop = { id: L.id, o: { x: L.x, y: L.y, w: L.w, h: L.h, crop: Object.assign({}, c), box: L.box }, F: { x: -L.w / 2 - c.l * Fw, y: -L.h / 2 - c.t * Fh, w: Fw, h: Fh }, c0: [L.x, L.y], fx, fy, rot: L.rot || 0 }; W.sel = [L.id]; P().panels(); P().bar(); redraw(); }
  function endCrop(keep) { const K = W.crop; if (!K) return; W.crop = null; const L = byId(K.id); if (L) { if (!keep) { Object.assign(L, { x: K.o.x, y: K.o.y, w: K.o.w, h: K.o.h }); L.crop = K.o.crop; } else if (JSON.stringify(L.crop) !== JSON.stringify(K.o.crop)) { delete L.box; changed(true); redraw(); return; } } P().panels(); P().bar(); redraw(); }
  // the crop as fractions, to the layer's place on the picture (the photograph itself stays where it is)
  function applyCrop(L, c) { const K = W.crop, F = K.F, w = F.w * (1 - c.l - c.r), h = F.h * (1 - c.t - c.b), cx = F.x + c.l * F.w + w / 2, cy = F.y + c.t * F.h + h / 2, base = { x: K.c0[0], y: K.c0[1], rot: K.rot }, pg = C.toPage(base, [cx * K.fx, cy * K.fy]); L.crop = { l: r4(c.l), t: r4(c.t), r: r4(c.r), b: r4(c.b) }; L.w = r1(w); L.h = r1(h); L.x = r1(pg[0]); L.y = r1(pg[1]); }
  const cropUV = p => { const K = W.crop, q = C.local({ x: K.c0[0], y: K.c0[1], rot: K.rot }, p); return [(q[0] * K.fx - K.F.x) / K.F.w, (q[1] * K.fy - K.F.y) / K.F.h]; };
  function cropHandles() { const L = byId(W.crop.id), c = L.crop, xs = [c.l, (c.l + 1 - c.r) / 2, 1 - c.r], ys = [c.t, (c.t + 1 - c.b) / 2, 1 - c.b], out = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (i !== 1 || j !== 1) out.push({ i, j, u: xs[i], v: ys[j] }); return out; }
  const uvToScr = (u, v) => { const K = W.crop; return toScr(C.toPage({ x: K.c0[0], y: K.c0[1], rot: K.rot }, [(K.F.x + u * K.F.w) * K.fx, (K.F.y + v * K.F.h) * K.fy])); };
  function cropHit(p) { const s = toScr(p); return cropHandles().find(h => { const q = uvToScr(h.u, h.v); return Math.hypot(q[0] - s[0], q[1] - s[1]) < 12; }) || null; }
  function cropCursor(p) { const h = cropHit(p); if (h) return h.i === 1 ? 'ns-resize' : h.j === 1 ? 'ew-resize' : (h.i === h.j ? 'nwse-resize' : 'nesw-resize'); const [u, v] = cropUV(p), c = byId(W.crop.id).crop; return u > c.l && u < 1 - c.r && v > c.t && v < 1 - c.b ? 'move' : 'default'; }
  function cropDown(ev, p) { const L = byId(W.crop.id), h = cropHit(p), [u, v] = cropUV(p), c = L.crop, inside = u > c.l && u < 1 - c.r && v > c.t && v < 1 - c.b; if (!h && !inside) { endCrop(true); return; } const K = W.crop, q = C.local({ x: K.c0[0], y: K.c0[1], rot: K.rot }, p); W.drag = { k: 'crop', h, c0: Object.assign({}, c), q0: [q[0] * K.fx, q[1] * K.fy], F0: { x: K.F.x, y: K.F.y } }; W.ov.setPointerCapture(ev.pointerId); }
  function cropMove(ev, p) { const D = W.drag, L = byId(W.crop.id), [u, v] = cropUV(p), c = Object.assign({}, D.c0), mn = 0.04;
    if (D.h) { if (D.h.i === 0) c.l = cl(u, 0, 1 - c.r - mn); if (D.h.i === 2) c.r = cl(1 - u, 0, 1 - c.l - mn); if (D.h.j === 0) c.t = cl(v, 0, 1 - c.b - mn); if (D.h.j === 2) c.b = cl(1 - v, 0, 1 - c.t - mn); applyCrop(L, c); }
    else { // dragging inside slides the photograph under the window
      const K = W.crop, q = C.local({ x: K.c0[0], y: K.c0[1], rot: K.rot }, p), mx = cl((q[0] * K.fx - D.q0[0]) / K.F.w, -D.c0.r, D.c0.l), my = cl((q[1] * K.fy - D.q0[1]) / K.F.h, -D.c0.b, D.c0.t);
      L.crop = { l: r4(D.c0.l - mx), r: r4(D.c0.r + mx), t: r4(D.c0.t - my), b: r4(D.c0.b + my) }; K.F.x = D.F0.x + mx * K.F.w; K.F.y = D.F0.y + my * K.F.h; }
    live(); }
  function paintCrop(g, k, ox, oy) { const K = W.crop, L = byId(K.id), b = L && C.bmOf(L.asset); if (!b) return; g.save(); g.setTransform(k, 0, 0, k, ox, oy); g.translate(K.c0[0], K.c0[1]); if (K.rot) g.rotate(K.rot * Math.PI / 180); g.scale(K.fx, K.fy); g.globalAlpha = 0.32; g.imageSmoothingQuality = 'low'; g.drawImage(b, K.F.x, K.F.y, K.F.w, K.F.h); g.restore();
    C.renderAt(g, { fmt: W.cfg.fmt, layers: [L] }, k, ox, oy, { cache: W.cropCache || (W.cropCache = C.makeCache()), fast: W.fast, noBg: true, clip: false }); }
  function cropOverlay(g) { const L = byId(W.crop.id); if (!L) return; const c = L.crop, P4 = [[c.l, c.t], [1 - c.r, c.t], [1 - c.r, 1 - c.b], [c.l, 1 - c.b]].map(q => uvToScr(q[0], q[1])); g.save(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); P4.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    g.globalAlpha = 0.45; g.lineWidth = 1; for (const f of [1 / 3, 2 / 3]) { const a = uvToScr(c.l + (1 - c.l - c.r) * f, c.t), b = uvToScr(c.l + (1 - c.l - c.r) * f, 1 - c.b), d = uvToScr(c.l, c.t + (1 - c.t - c.b) * f), e = uvToScr(1 - c.r, c.t + (1 - c.t - c.b) * f); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.moveTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.stroke(); } g.globalAlpha = 1;
    cropHandles().forEach(h => { const s = uvToScr(h.u, h.v); g.beginPath(); g.arc(s[0], s[1], 6, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#111'; g.lineWidth = 1.5; g.stroke(); }); g.restore(); }

  /* ---------- drawing by hand ---------- */
  function startPen(o) { if (W.edit) endEdit(); if (W.crop) endCrop(true); setSel([]); W.pen = Object.assign({ c: '#ff2a1f', w: 14, head: false, pts: null }, W.penSet || {}, o || {}); P().panels(); P().bar(); redraw(); }
  function endPen() { if (!W.pen) return; W.penSet = { c: W.pen.c, w: W.pen.w, head: W.pen.head }; W.pen = null; P().panels(); P().bar(); redraw(); }
  function penUp() { const Pn = W.pen, src = Pn && Pn.pts; if (!Pn) return; Pn.pts = null; if (!src || src.length < 2) { paintOverlay(); return; }
    // rounded off once (corner cutting), then kept as fractions of the box round it
    let pts = src; if (pts.length > 3) { const sm = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; sm.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } sm.push(pts[pts.length - 1]); pts = sm; }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); const m = Pn.w * (Pn.head ? 1.6 : 0.6); x0 -= m; y0 -= m; x1 += m; y1 += m; const w = Math.max(8, x1 - x0), h = Math.max(8, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const L = C.newShape({ name: 'Drawn by hand', shape: 'pen', x: r1(cx), y: r1(cy), w: r1(w), h: r1(h), fill: Pn.c, sw: 0, pw: Pn.w, head: !!Pn.head, pts: pts.map(p => [Math.round((p[0] - cx) / w * 1e4) / 1e4, Math.round((p[1] - cy) / h * 1e4) / 1e4]) });
    W.cfg.layers.push(L); if (W.changed) W.changed(); P().layersList(); redraw(); }

  /* ---------- pictures ---------- */
  async function addPicture(file, slot, at) {
    try { status('Adding the picture…'); const m = await CutMedia.importFile(file, null, { builtin: true }); await CutMedia.bitmap(m.id); const [PW, PH] = dims(W.cfg);
      let L = slot; if (L) { L.asset = m.id; L.cut = null; L.crop = { l: 0, t: 0, r: 0, b: 0 }; C.fitImage(L); } else { L = C.newImage({ name: (file.name || 'Picture').replace(/\.\w+$/, '').slice(0, 30), asset: m.id, x: at ? at[0] : PW / 2, y: at ? at[1] : PH / 2, w: PW * 0.5, h: PH * 0.5 }); C.fitImage(L); W.cfg.layers.push(L); }
      W.sel = [L.id]; changed(true); status('');
      if (L.autoCut && (await Cutout.check()) === 'ready') removeBg(L); else if (L.autoCut) say('Picture in. Press Remove background to cut it out.'); return L; }
    catch (e) { status(''); say(e.message || String(e)); } }
  function pickPicture(slot) { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = !slot; i.onchange = async () => { for (const f of [...(i.files || [])]) await addPicture(f, slot || null); }; i.click(); }
  async function grabVideo() { if (!hooks.videoFrame) return say('Open the Video tab first.'); try { status('Taking the frame from the Video tab…'); const b = await hooks.videoFrame(); status(''); if (!b) return say('There is nothing in the Video tab yet.'); const L = one(); await addPicture(new File([b], 'Video frame.png', { type: 'image/png' }), L && L.k === 'image' && !L.asset ? L : null); } catch (e) { status(''); say(e.message || String(e)); } }
  const status = s => { W.busy = s; const el = W.root && W.root.querySelector('.th-status'); if (el) { el.textContent = s; el.hidden = !s; } };
  const say = s => { W.say = s; const el = W.root && W.root.querySelector('.th-say'); if (el) { el.textContent = s; el.classList.toggle('on', !!s); clearTimeout(say.t); say.t = setTimeout(() => { if (el.textContent === s) { el.textContent = ''; el.classList.remove('on'); } }, 6000); } };
  const keep = async (blob, name) => { const m = await CutMedia.importFile(new File([blob], name, { type: 'image/png' }), null, { builtin: true }); await CutMedia.bitmap(m.id); return m.id; };

  /* ---------- background removal ---------- */
  async function removeBg(L, opts = {}) {
    if (!L || !L.asset) return; try {
      if ((await Cutout.check()) !== 'ready') { status('Downloading the background remover (once, about 140 MB)…'); await Cutout.download(q => status('Downloading the background remover (once): ' + Math.round(q * 100) + '%')); }
      status('Cutting out the background…'); const bm = await CutMedia.bitmap(L.asset), t0 = performance.now(), r = await Cutout.cut(bm);
      L.cut = { mask: await keep(r.mask, 'cut-mask.png'), fg: await keep(r.fg, 'cut-colour.png'), on: true }; if (opts.trim !== false) await C.trimToSubject(L); status('');
      say('Background removed in ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s' + (Cutout.how === 'wasm' ? ' (on the processor: no graphics card was available)' : '') + '. Fix by hand if anything is wrong.'); changed(true);
    } catch (e) { status(''); say('Background removal failed: ' + (e.message || e)); } }
  // Fix by hand: paint Keep or Remove on the mask; the removed parts show in red
  async function startBrush(L) { if (W.edit) endEdit(); if (W.crop) endCrop(true); const m = await CutMedia.bitmap(L.cut.mask), src = await CutMedia.bitmap(L.asset), c = FX.mk(m.width, m.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0);
    W.brush = { id: L.id, L, mask: c, g, src, mode: 'keep', size: 40, soft: 0.5, undo: [], down: false }; W.sel = [L.id]; P().panels(); P().bar(); redraw(); }
  function paintBrush(g, k, ox, oy) { const B = W.brush, L = B.L; g.save(); g.setTransform(k, 0, 0, k, ox, oy); g.translate(L.x, L.y); if (L.rot) g.rotate(L.rot * Math.PI / 180); g.scale(L.flipH ? -1 : 1, L.flipV ? -1 : 1);
    const c = L.crop || {}, sw = B.src.width, sh = B.src.height, sx = (c.l || 0) * sw, sy = (c.t || 0) * sh, cw = sw * (1 - (c.l || 0) - (c.r || 0)), ch = sh * (1 - (c.t || 0) - (c.b || 0));
    g.globalAlpha = 0.35; g.drawImage(B.src, sx, sy, cw, ch, -L.w / 2, -L.h / 2, L.w, L.h); g.globalAlpha = 1;
    const t = B.tmp || (B.tmp = FX.mk(B.mask.width, B.mask.height)), tg = t.getContext('2d'); tg.globalCompositeOperation = 'copy'; tg.drawImage(B.src, 0, 0, t.width, t.height); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(B.mask, 0, 0);
    const mx = sx / sw * t.width, my = sy / sh * t.height, mw = cw / sw * t.width, mh = ch / sh * t.height; g.drawImage(t, mx, my, mw, mh, -L.w / 2, -L.h / 2, L.w, L.h);
    const red = B.red || (B.red = FX.mk(t.width, t.height)), rg = red.getContext('2d'); rg.globalCompositeOperation = 'copy'; rg.fillStyle = 'rgba(255,40,60,0.45)'; rg.fillRect(0, 0, red.width, red.height); rg.globalCompositeOperation = 'destination-out'; rg.drawImage(B.mask, 0, 0); g.drawImage(red, mx, my, mw, mh, -L.w / 2, -L.h / 2, L.w, L.h);
    g.restore(); if (B.at) { g.save(); g.setTransform(k, 0, 0, k, ox, oy); g.strokeStyle = B.mode === 'keep' ? '#5cff8a' : '#ff4d5e'; g.lineWidth = 2 / W.k; g.beginPath(); g.arc(B.at[0], B.at[1], B.size / 2, 0, Math.PI * 2); g.stroke(); g.restore(); } }
  const brushPt = p => { const B = W.brush, L = B.L, q = C.local(L, p), c = L.crop || {}, u = (q[0] * (L.flipH ? -1 : 1) + L.w / 2) / L.w, v = (q[1] * (L.flipV ? -1 : 1) + L.h / 2) / L.h; return [((c.l || 0) + u * (1 - (c.l || 0) - (c.r || 0))) * B.mask.width, ((c.t || 0) + v * (1 - (c.t || 0) - (c.b || 0))) * B.mask.height, B.mask.width * (1 - (c.l || 0) - (c.r || 0)) / L.w]; };
  function dab(p) { const B = W.brush, [x, y, s] = brushPt(p), r = Math.max(1, B.size * s / 2), g = B.g, gr = g.createRadialGradient(x, y, r * (1 - B.soft) * 0.98, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.globalCompositeOperation = B.mode === 'keep' ? 'source-over' : 'destination-out'; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.restore(); }
  function brushDown(ev) { const B = W.brush; W.ov.setPointerCapture(ev.pointerId); W.drag = { k: 'brush' }; B.undo.push(B.g.getImageData(0, 0, B.mask.width, B.mask.height)); if (B.undo.length > 25) B.undo.shift(); B.down = true; const p = toPic(ev); B.last = p; dab(p); B.at = p; redraw(); }
  function brushMove(ev) { const B = W.brush, p = toPic(ev); B.at = p; if (B.down) { const d = Math.hypot(p[0] - B.last[0], p[1] - B.last[1]), st = Math.max(1, B.size / 6), n = Math.ceil(d / st); for (let i = 1; i <= n; i++) dab([B.last[0] + (p[0] - B.last[0]) * i / n, B.last[1] + (p[1] - B.last[1]) * i / n]); B.last = p; } redraw(); }
  function brushUp() { if (W.brush) W.brush.down = false; }
  async function endBrush(keepIt) { const B = W.brush; if (!B) return; W.brush = null; if (!keepIt || !B.undo.length) { P().panels(); P().bar(); redraw(); return; }
    try { status('Tidying the edges…'); const blob = await new Promise(r => B.mask.toBlob(r, 'image/png')), mk = await keep(blob, 'cut-mask.png'), mb = await CutMedia.bitmap(mk);
      let fgId = B.L.cut.fg; try { const r = await Cutout.refine(B.src, mb); fgId = await keep(r.fg, 'cut-colour.png'); } catch (e) { }
      B.L.cut = { mask: mk, fg: fgId, on: true }; status(''); changed(true); } catch (e) { status(''); say(e.message || String(e)); } }
  // keep the main body: specks and islands smaller than a twentieth of the biggest part go
  async function tidySpecks(L) { const m = await CutMedia.bitmap(L.cut.mask), c = FX.mk(m.width, m.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), w = c.width, h = c.height, lab = new Int32Array(w * h), sizes = [0]; let n = 0; const st = [];
    for (let i = 0; i < w * h; i++) { if (lab[i] || d.data[i * 4 + 3] < 100) continue; n++; let s = 0; st.push(i); lab[i] = n; while (st.length) { const j = st.pop(); s++; const x = j % w, y = (j / w) | 0; for (const q of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1]) if (q >= 0 && !lab[q] && d.data[q * 4 + 3] >= 100) { lab[q] = n; st.push(q); } } sizes.push(s); }
    let big = 0; for (const s of sizes) if (s > big) big = s; let gone = 0; for (let i = 0; i < w * h; i++) { const l = lab[i]; if (l && sizes[l] < big / 20) { d.data[i * 4 + 3] = 0; gone++; } else if (!l && d.data[i * 4 + 3] > 0) { const x = i % w, y = (i / w) | 0; let nr = false; for (let dy = -2; dy <= 2 && !nr; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { const l2 = lab[yy * w + xx]; if (l2 && sizes[l2] >= big / 20) { nr = true; break; } } } if (!nr) d.data[i * 4 + 3] = 0; } }
    g.putImageData(d, 0, 0); const blob = await new Promise(r => c.toBlob(r, 'image/png')); L.cut = Object.assign({}, L.cut, { mask: await keep(blob, 'cut-mask.png') }); changed(true); say(gone ? 'Tidied away the stray bits.' : 'Nothing stray to tidy.'); }

  /* ---------- doing things to what is chosen ---------- */
  function addLayer(L, opts = {}) { const [PW, PH] = dims(W.cfg); if (L.x == null || L.x === 640) L.x = PW / 2; if (L.y == null || L.y === 360) L.y = PH / 2; if (W.edit) endEdit(); if (opts.at != null) W.cfg.layers.splice(opts.at, 0, L); else W.cfg.layers.push(L); if (L.k === 'text') C.sizeOf(L); W.sel = [L.id]; changed(true); return L; }
  function cloneLayers(S, dx = 0, dy = 0) { const gmap = {}, out = [], a = W.cfg.layers; S.slice().sort((x, y) => a.indexOf(x) - a.indexOf(y)).forEach(L => { const n = JSON.parse(JSON.stringify(L)); n.id = nid(); n.x += dx; n.y += dy; delete n.box; if (n.group) n.group = gmap[n.group] || (gmap[n.group] = 'G' + nid()); out.push(n); });
    const top = Math.max(...S.map(L => a.indexOf(L))); a.splice(top + 1, 0, ...out); return out; }
  function dup() { const S = selLs(); if (!S.length) return; if (W.edit) endEdit(); const c = cloneLayers(S, 24, 24); W.sel = c.map(L => L.id); changed(true); }
  function del() { const S = selLs().filter(L => !L.lock); if (!S.length) return; if (W.edit) { W.edit = null; clearInterval(blink); } W.crop = null; W.cfg.layers = Ls().filter(L => !S.includes(L)); W.sel = W.sel.filter(id => byId(id)); changed(true); }
  // forward or back one place, or right to the front or the back, keeping the order among those chosen
  function order(d) { const a = W.cfg.layers, S = selLs().sort((x, y) => a.indexOf(x) - a.indexOf(y)); if (!S.length) return; const rest = a.filter(L => !S.includes(L));
    let at; if (d === 'front') at = rest.length; else if (d === 'back') at = 0; else { const lo = a.indexOf(S[0]), hi = a.indexOf(S[S.length - 1]); at = d > 0 ? Math.min(rest.length, rest.filter(L => a.indexOf(L) < hi).length + 1) : Math.max(0, rest.filter(L => a.indexOf(L) < lo).length - 1); }
    rest.splice(at, 0, ...S); if (rest.every((L, i) => L === a[i])) return; W.cfg.layers = rest; changed(true); }
  function align(how) { const S = selLs().filter(L => !L.lock); if (!S.length) return; const [PW, PH] = dims(W.cfg), all = C.boxOf(S), ref = S.length > 1 ? all : { x0: 0, y0: 0, x1: PW, y1: PH, cx: PW / 2, cy: PH / 2 }, units = unitsOf(S);
    units.forEach(U => { const b = C.boxOf(U); let dx = 0, dy = 0; if (how === 'left') dx = ref.x0 - b.x0; if (how === 'center') dx = ref.cx - b.cx; if (how === 'right') dx = ref.x1 - b.x1; if (how === 'top') dy = ref.y0 - b.y0; if (how === 'middle') dy = ref.cy - b.cy; if (how === 'bottom') dy = ref.y1 - b.y1; U.forEach(L => { L.x = r1(L.x + dx); L.y = r1(L.y + dy); delete L.box; }); }); changed(true); }
  // a group counts as one thing when lining up and spacing out
  const unitsOf = S => { const m = new Map(); S.forEach(L => { const k = L.group || L.id; if (!m.has(k)) m.set(k, []); m.get(k).push(L); }); return [...m.values()]; };
  function distribute(axis) { const U = unitsOf(selLs().filter(L => !L.lock)).map(u => ({ u, b: C.boxOf(u) })); if (U.length < 3) return say('Choose three or more things to space them evenly.'); const h = axis === 'x'; U.sort((a, b) => h ? a.b.cx - b.b.cx : a.b.cy - b.b.cy);
    const first = U[0].b, last = U[U.length - 1].b, total = U.reduce((s, q) => s + (h ? q.b.w : q.b.h), 0), gap = ((h ? last.x1 - first.x0 : last.y1 - first.y0) - total) / (U.length - 1); let at = h ? first.x0 : first.y0;
    U.forEach(q => { const d = at - (h ? q.b.x0 : q.b.y0); q.u.forEach(L => { if (h) L.x = r1(L.x + d); else L.y = r1(L.y + d); delete L.box; }); at += (h ? q.b.w : q.b.h) + gap; }); changed(true); }
  function group() { const S = selLs(); if (S.length < 2) return; const g = 'G' + nid(); S.forEach(L => { L.group = g; }); changed(true); say('Grouped. They now move as one; click one again to change it alone.'); }
  function ungroup() { const S = selLs().filter(L => L.group); if (!S.length) return; S.forEach(L => { delete L.group; }); changed(true); }
  function toggleLock() { const S = selLs(); if (!S.length) return; const v = !S.every(L => L.lock); S.forEach(L => { L.lock = v; }); changed(true); }
  function flip(ax) { const S = selLs().filter(L => !L.lock); if (!S.length) return; const b = C.boxOf(S); S.forEach(L => { if (ax === 'h') { L.flipH = !L.flipH; if (S.length > 1) { L.x = r1(2 * b.cx - L.x); L.rot = -(L.rot || 0); } } else { L.flipV = !L.flipV; if (S.length > 1) { L.y = r1(2 * b.cy - L.y); L.rot = -(L.rot || 0); } } }); changed(true); }
  function nudge(dx, dy) { const S = selLs().filter(L => !L.lock); if (!S.length) return false; S.forEach(L => { L.x = r1(L.x + dx); L.y = r1(L.y + dy); delete L.box; }); clearTimeout(nudge.t); nudge.t = setTimeout(() => changed(true), 350); redraw(); return true; }
  function copy(cut) { const S = selLs(); if (!S.length) return false; W.clip = JSON.parse(JSON.stringify(S)); W.clipN = 0; if (cut) del(); else say(S.length > 1 ? 'Copied ' + S.length + ' things. Ctrl+V puts copies in.' : 'Copied. Ctrl+V puts a copy in.'); return true; }
  function paste() { if (!W.clip || !W.clip.length) return false; if (W.edit) endEdit(); W.clipN = (W.clipN || 0) + 1; const gmap = {}, out = W.clip.map(L => { const n = JSON.parse(JSON.stringify(L)); n.id = nid(); n.x += 24 * W.clipN; n.y += 24 * W.clipN; delete n.box; if (n.group) n.group = gmap[n.group] || (gmap[n.group] = 'G' + nid()); return n; }); W.cfg.layers.push(...out); W.sel = out.map(L => L.id); changed(true); return true; }
  // the look of one layer on to others of its kind: colours, outline, shadow, font
  const STYLE = { text: ['font', 'weight', 'italic', 'cols', 'upper', 'ls', 'lh', 'stroke', 'stroke2', 'depth', 'slant', 'grit', 'box', 'fill2', 'gang', 'hollow', 'echo', 'split', 'shadow', 'glow', 'op'], shape: ['fill', 'fill2', 'fillOn', 'stroke', 'sw', 'depth', 'depthC', 'shine', 'grit', 'shadow', 'glow', 'op'], image: ['adj', 'look', 'lookAmt', 'outline', 'edge', 'frame', 'shadow', 'glow', 'op'] };
  function copyStyle() { const L = one(); if (!L) return say('Choose one thing to copy its look.'); const o = {}; STYLE[L.k].forEach(k => { if (L[k] !== undefined) o[k] = JSON.parse(JSON.stringify(L[k])); }); W.style = { k: L.k, o }; say('Look copied. Choose something else and paste the look (Ctrl+Alt+V).'); }
  function pasteStyle() { const St = W.style; if (!St) return say('Copy a look first (Ctrl+Alt+C).'); const S = selLs().filter(L => !L.lock); let n = 0; S.forEach(L => { const keys = L.k === St.k ? STYLE[L.k] : ['shadow', 'glow', 'op']; keys.forEach(k => { if (St.o[k] !== undefined) L[k] = JSON.parse(JSON.stringify(St.o[k])); else if (L.k === St.k) delete L[k]; }); if (L.k === 'text' && St.k === 'text') L.marks = []; n++; }); if (n) changed(true); }
  // a picture layer becomes the thumbnail's background, and back
  function toBackground(L) { if (!L || L.k !== 'image' || !L.asset) return; W.cfg.bg = Object.assign(C.BG0(), W.cfg.bg || {}, { k: 'image', asset: L.asset }); W.cfg.layers = Ls().filter(x => x !== L); W.sel = []; changed(true); say('That picture is now the background. Click the empty stage to change it.'); }
  function fromBackground() { const B = W.cfg.bg; if (!B || B.k !== 'image' || !B.asset) return; const [PW, PH] = dims(W.cfg), L = C.newImage({ name: 'Background picture', asset: B.asset, x: PW / 2, y: PH / 2, w: PW, h: PH, cover: true, box: { x: PW / 2, y: PH / 2, w: PW, h: PH } }); C.fitImage(L); delete L.box; W.cfg.bg = Object.assign({}, B, { k: 'colour', asset: '' }); W.cfg.layers.unshift(L); W.sel = [L.id]; changed(true); }
  // every colour in the thumbnail, for the colour picker
  function docColours() { const out = [], add = c => { if (typeof c === 'string' && /^#[0-9a-f]{3,6}$/i.test(c)) out.push(c); }, B = W.cfg.bg || {}; add(B.c1); if (B.k === 'grad' || B.k === 'radial') add(B.c2);
    Ls().forEach(L => { if (L.k === 'text') { (L.cols || []).forEach(add); (L.marks || []).forEach(m => add(m && m[2])); if ((L.stroke || {}).w) add(L.stroke.c); if ((L.stroke2 || {}).w) add(L.stroke2.c); if ((L.box || {}).on) add(L.box.c); add(L.fill2); } else if (L.k === 'shape') { add(L.fill); add(L.fill2); if (L.sw) add(L.stroke); } else if ((L.outline || {}).on) add(L.outline.c); if ((L.glow || {}).on) add(L.glow.c); }); return out; }

  /* ---------- the bar that floats by what is chosen, and the right click menu ---------- */
  function placeFloat(B) { const el = W.float; if (!el) return; if (!B || W.drag || W.edit || W.pen || W.feed || W.shiftHeld) { el.hidden = true; return; }   /* out of the way too while Shift is held: that is for clicking more things, and the bar sat on some of them */ const pts = B.pts.map(toScr), r = stageBox(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; pts.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    const key = W.sel.join() + (B.lock ? 'l' : '') + (B.one ? B.one.k + (B.one.group || '') : 'm' + selLs().some(L => L.group)); if (el._key !== key) { el._key = key; P().floatBar(el, B); } el.hidden = false; const w = el.offsetWidth || 180, h = el.offsetHeight || 36; let x = (x0 + x1) / 2 - w / 2, y = y0 - h - 46; if (y < 6) y = y1 + 16; if (y + h > r.height - 6) y = Math.max(6, r.height - h - 6); x = cl(x, 6, Math.max(6, r.width - w - 6)); el.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'; }
  function closeMenu() { if (W.menu) { W.menu.remove(); W.menu = null; document.removeEventListener('pointerdown', menuAway, true); } }
  const menuAway = e => { if (W.menu && !W.menu.contains(e.target)) closeMenu(); };
  function openMenu(x, y) { closeMenu(); const H = UI.H, S = selLs(), L = one(), items = [], it = (label, fn, key, off) => items.push(H('button', { type: 'button', disabled: !!off, on: { click: () => { closeMenu(); fn(); } } }, H('span', { textContent: label }), key ? H('kbd', { textContent: key }) : '')), sep = () => items.push(H('hr', {}));
    if (S.length) { if (L && L.k === 'text') it('Change the words', () => startEdit(L), 'Enter'); if (L && L.k === 'image' && L.asset) it('Crop', () => startCrop(L), 'Enter');
      it('Copy', () => copy(false), 'Ctrl+C'); it('Cut', () => copy(true), 'Ctrl+X'); it('Paste', paste, 'Ctrl+V', !W.clip); it('Duplicate', dup, 'Ctrl+D'); it('Delete', del, 'Del'); sep();
      it('Copy the look', copyStyle, 'Ctrl+Alt+C', !L); it('Paste the look', pasteStyle, 'Ctrl+Alt+V', !W.style); sep();
      it('Bring to the front', () => order('front'), 'Ctrl+Alt+]'); it('Bring forward', () => order(1), 'Ctrl+]'); it('Send back', () => order(-1), 'Ctrl+['); it('Send to the back', () => order('back'), 'Ctrl+Alt+['); sep();
      if (S.length > 1) it('Group', group, 'Ctrl+G'); if (S.some(q => q.group)) it('Ungroup', ungroup, 'Ctrl+Shift+G');
      it(S.every(q => q.lock) ? 'Unlock' : 'Lock in place', toggleLock, 'Alt+Shift+L'); it('Centre on the thumbnail', () => { align('center'); align('middle'); });
      if (L && L.k === 'image' && L.asset) it('Use as the background', () => toBackground(L)); }
    else { it('Paste', paste, 'Ctrl+V', !W.clip); it('Add words', () => P().quickText(), 'T'); it('Choose everything', () => setSel(Ls().filter(q => !q.lock && !q.hide).map(q => q.id)), 'Ctrl+A'); if ((W.cfg.bg || {}).k === 'image' && W.cfg.bg.asset) it('Lift the background picture off as a layer', fromBackground); sep(); it(W.grid ? 'Hide the thirds grid' : 'Show the thirds grid', () => { W.grid = !W.grid; redraw(); }); it(W.safe ? 'Hide where YouTube puts the length' : 'Show where YouTube puts the length', () => { W.safe = !W.safe; try { localStorage.setItem('patter-thumb-safe', W.safe ? '1' : '0'); } catch (e) { } redraw(); }); it('Fit the thumbnail to the window', zoomFit, 'Ctrl+0'); }
    const m = H('div', { className: 'th-menu', role: 'menu' }, ...items); document.body.append(m); W.menu = m; const w = m.offsetWidth, h = m.offsetHeight; m.style.left = Math.max(6, Math.min(x, innerWidth - w - 6)) + 'px'; m.style.top = Math.max(6, Math.min(y, innerHeight - h - 6)) + 'px'; setTimeout(() => document.addEventListener('pointerdown', menuAway, true), 0); }

  /* ---------- keys ---------- */
  function key(e) {
    W.lastIn = performance.now(); const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), S = selLs(), L = one();
    if (typeof ThumbColor !== 'undefined' && ThumbColor.isOpen() && k === 'escape') { ThumbColor.close(); return true; }
    if (W.menu && k === 'escape') { closeMenu(); return true; }
    if (W.brush) { if (k === 'escape') { endBrush(false); return true; } if (k === 'enter') { endBrush(true); return true; } if (ctrl && k === 'z') { const u = W.brush.undo.pop(); if (u) { W.brush.g.putImageData(u, 0, 0); redraw(); } return true; } if (k === '[' || k === ']') { W.brush.size = cl(W.brush.size * (k === ']' ? 1.2 : 1 / 1.2), 4, 300); P().panels(); redraw(); return true; } if (k === 'x') { W.brush.mode = W.brush.mode === 'keep' ? 'remove' : 'keep'; P().panels(); redraw(); return true; } return e.code !== 'Space' ? false : spaceDown(e); }
    if (W.crop) { if (k === 'escape') { endCrop(false); return true; } if (k === 'enter') { endCrop(true); return true; } return e.code === 'Space' ? spaceDown(e) : true; }
    if (W.pen) { if (k === 'escape' || k === 'enter') { endPen(); return true; } if (ctrl && k === 'z') return false; return e.code === 'Space' ? spaceDown(e) : false; }
    const ae = document.activeElement, onStage = !ae || ae === document.body || (W.stage && W.stage.contains(ae));
    if (e.code === 'Space') return onStage ? spaceDown(e) : false;
    if (ae && ae.tagName === 'INPUT' && /^arrow/.test(k)) return false;
    if (k === 'escape') { if (W.feed) { P().feed(false); return true; } if (S.length) { setSel([]); return true; } return false; }
    if (ctrl && (k === '0' || k === '1' || k === '=' || k === '+' || k === '-')) { if (k === '0') zoomFit(); else if (k === '1') zoomTo(1 / fitK()); else zoomTo(W.view.z * (k === '-' ? 1 / 1.25 : 1.25)); return true; }
    if (ctrl && k === 'v' && !e.altKey) return false;   // the paste event takes it
    if (ctrl && k === 'a') { setSel(Ls().filter(q => !q.lock && !q.hide).map(q => q.id)); return true; }
    if (!ctrl && !e.altKey && k === 't' && onStage) { P().quickText(); return true; }
    if (!ctrl && !e.altKey && onStage && (k === 'r' || k === 'o' || k === 'l') && !S.length) { const [PW, PH] = dims(W.cfg); addLayer(C.newShape(k === 'r' ? { name: 'Box', shape: 'rect', w: 300, h: 180, x: PW / 2, y: PH / 2 } : k === 'o' ? { name: 'Circle', shape: 'circle', w: 220, h: 220, x: PW / 2, y: PH / 2 } : { name: 'Line', shape: 'line', w: 400, h: 60, fill: '#ffffff', x: PW / 2, y: PH / 2 })); return true; }
    if (k === 'tab') { if (!onStage) return false; const a = Ls().filter(q => C.okLayer(q) && !q.lock); if (!a.length) return false; const i = L ? a.indexOf(L) : -1; setSel(groupOf(a[(i + (e.shiftKey ? -1 : 1) + a.length) % a.length])); return true; }
    if (!S.length) return false;
    if (k === 'delete' || k === 'backspace') { del(); return true; }
    if (k === 'enter' && L && onStage) { if (L.k === 'text') startEdit(L); else if (L.k === 'image' && L.asset) startCrop(L); return true; }
    if (ctrl && e.altKey && k === 'c') { copyStyle(); return true; } if (ctrl && e.altKey && k === 'v') { pasteStyle(); return true; }
    if (ctrl && k === 'd') { dup(); return true; } if (ctrl && k === 'c') return copy(false); if (ctrl && k === 'x') return copy(true);
    if (ctrl && k === 'g') { if (e.shiftKey) ungroup(); else group(); return true; } if (e.altKey && e.shiftKey && k === 'l') { toggleLock(); return true; }
    if (ctrl && (k === ']' || k === '[')) { order(e.altKey || e.shiftKey ? (k === ']' ? 'front' : 'back') : (k === ']' ? 1 : -1)); return true; }
    if (ctrl && k === 'b' && L && L.k === 'text') { P().toggleBold(L); return true; } if (ctrl && k === 'i' && L && L.k === 'text') { L.italic = !L.italic; changed(true); return true; }
    if (/^arrow/.test(k)) { const s = e.shiftKey ? 10 : 1; return nudge(k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0); }
    return false;
  }
  function spaceDown(e) { if (!W.space) { W.space = true; if (W.ov) W.ov.style.cursor = 'grab'; } return true; }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && typeof window !== 'undefined' && !window.PATTER_WORKER) {
    document.addEventListener('keyup', e => { if (e.code === 'Space' && W.space) { W.space = false; if (W.ov) W.ov.style.cursor = ''; } });
    window.addEventListener('blur', () => { W.space = false; });
    // Ctrl+V: a picture from the clipboard as a new layer, else what was copied with Ctrl+C
    document.addEventListener('paste', e => { if (!document.body.classList.contains('thb') || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
      const f = [...((e.clipboardData && e.clipboardData.files) || [])].find(f => /^image\//.test(f.type)); if (f) { e.preventDefault(); addPicture(f, null); return; } if (paste()) e.preventDefault(); });
    document.addEventListener('selectionchange', () => { if (W.edit) syncCaret(); });
  }

  /* ---------- saving ---------- */
  // the pictures a thumbnail needs; resolves to whether any had still to be read (then pictures drawn without them must be made again)
  async function waitImages() { const ids = new Set(); Ls().forEach(L => { if (L.k === 'image' && L.asset) { ids.add(L.asset); if (L.cut && L.cut.mask) { ids.add(L.cut.mask); ids.add(L.cut.fg); } } }); if (W.cfg.bg && W.cfg.bg.asset) ids.add(W.cfg.bg.asset);
    const missing = [...ids].filter(id => !C.bmOf(id)); if (!missing.length) return false; await Promise.all(missing.map(id => CutMedia.bitmap(id).catch(() => null))); return true; }
  async function blobOf(o) {
    await waitImages(); if (typeof FontLib !== 'undefined') { await Promise.all(Ls().filter(L => L && L.k === 'text' && FontLib.has(L.font)).map(L => FontLib.ensure(L.font, L.weight || TT.weightOf(L.font), L.italic))); } try { await document.fonts.ready; } catch (e) { }
    const [PW, PH] = dims(W.cfg), w = Math.round(PW * (o.scale || 1)), h = Math.round(PH * (o.scale || 1)), c = FX.mk(w, h), g = c.getContext('2d');
    if (o.fmt === 'jpg') { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); } C.render(g, W.cfg, w, h, { clean: true, noBg: !!(o.clear && o.fmt !== 'jpg') });
    if (o.fmt !== 'jpg') return new Promise(r => c.toBlob(r, 'image/png'));
    for (const q of [0.95, 0.92, 0.88, 0.84, 0.8, 0.75, 0.7, 0.62]) { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (b.size < 1.95e6 || q === 0.62) return b; } }
  async function save(o) { const b = await blobOf(o), name = (W.fileBase ? W.fileBase() : 'thumbnail') + (o.fmt === 'jpg' ? '.jpg' : '.png');
    const ok = await E.saveBlob(b, name, [o.fmt === 'jpg' ? { description: 'JPG picture', accept: { 'image/jpeg': ['.jpg'] } } : { description: 'PNG picture', accept: { 'image/png': ['.png'] } }]);
    return ok ? 'Saved (' + (b.size / 1e6).toFixed(2) + ' MB).' : 'Save cancelled.'; }

  /* ---------- the tab ---------- */
  function form(root0, cfg, changedFn) {
    if (!W.safeRead) { W.safeRead = true; try { const v = localStorage.getItem('patter-thumb-safe'); if (v === '0') W.safe = false; else if (v === '1') W.safe = true; } catch (e) { } }   // whether the YouTube length box shows is remembered
    const H = UI.H; P().install(T); P().linkFonts(); if (typeof Cutout !== 'undefined') Cutout.hooks.status = t => status(t);
    const fresh = W.cfg !== cfg; W.cfg = cfg; W.changed = changedFn; C.mend(cfg);    // only a damaged thumbnail is changed by this: a good one is left exactly as it is
    W.sel = (Array.isArray(W.sel) ? W.sel : []).filter(id => byId(id)); if (W.brush && !byId(W.brush.id)) W.brush = null; if (W.crop && !byId(W.crop.id)) W.crop = null; if (W.edit) { W.edit = null; clearInterval(blink); } W.pen = null; W.drag = null; closeMenu();
    let ws = document.getElementById('thumbWs'); if (!ws) { ws = H('div', { id: 'thumbWs' }); document.querySelector('main').append(ws); } W.root = ws; ws.innerHTML = '';
    W.stage = H('div', { className: 'th-stage' }); W.cv = H('canvas', { className: 'th-cv' }); W.ov = H('canvas', { className: 'th-ov', tabIndex: 0, 'aria-label': 'The thumbnail: click to choose, drag to move, double click words to type' });
    W.ime = H('textarea', { className: 'th-ime', wrap: 'off', spellcheck: false, autocapitalize: 'off', 'aria-label': 'Typing on the thumbnail', tabIndex: -1 }); W.float = H('div', { className: 'th-float', hidden: true });
    W.page = H('div', { className: 'th-page' }); W.flat = null; W.stage.append(W.page, W.cv, W.ov, W.ime, W.float, H('div', { className: 'th-say', 'aria-live': 'polite' }), H('div', { className: 'th-feed', hidden: true }), P().zoomBox());
    ws.append(P().top(), H('div', { className: 'th-body' + (W.shut ? ' nod' : '') }, P().rail(), H('div', { className: 'th-drawer' }), W.stage, P().side()));
    W.zl = null;      // the zoom box is new: its figure is written again by the next paint
    wireStage(); wireIme(); P().drawer(); P().panels(); P().layersList(); P().bar();
    if (!W._ro) W._ro = new ResizeObserver(() => redraw()); W._ro.disconnect(); W._ro.observe(W.stage);
    // pictures that are still loading draw when they arrive
    /* The kept layer pictures outlive the editor being rebuilt (undo, redo and coming back to the tab rebuild it): they are
       found again by what each layer looks like. Only when a picture had still to be read are they made again (undo was a
       quarter of a second on a busy thumbnail while everything was). */
    waitImages().then(had => { if (had) { W.cache = C.makeCache(); W.picTick = (W.picTick || 0) + 1; redraw(); } P().layersList(); }); if (typeof Cutout !== 'undefined') Cutout.check().then(() => { if (!W.brush) P().panels(); }).catch(() => { });
    if (fresh) W.view = { z: 1, cx: null, cy: null }; redraw();
  }
  function activate(on) { document.body.classList.toggle('thb', !!on); const ws = document.getElementById('thumbWs'); if (ws) ws.hidden = !on; clearTimeout(W.warmT); clearTimeout(W.restT);
    if (on) { P().linkFonts(); redraw(); if (typeof Cutout !== 'undefined') W.warmT = setTimeout(() => { if (document.body.classList.contains('thb')) Cutout.warm(); }, 1500); }
    else { if (W.edit) endEdit(); W.brush = null; W.crop = null; W.pen = null; W.pf = W.pz = null; W.flat = null; closeMenu(); if (typeof ThumbColor !== 'undefined') ThumbColor.close(); if (typeof Cutout !== 'undefined' && Cutout.rest) W.restT = setTimeout(() => Cutout.rest(), 120000); } }   // two minutes away from thumbnails lets the remover go
  const duration = () => 1;
  // the app's small previews (project list) draw the thumbnail itself
  function draw(g, t, cfg, look, Wd, Hd) { g.fillStyle = '#000'; g.fillRect(0, 0, Wd, Hd); try { const [PW, PH] = dims(cfg), s = Math.min(Wd / PW, Hd / PH), c = FX.mk(PW * s, PH * s); C.render(c.getContext('2d'), cfg, c.width, c.height, { clean: true }); g.drawImage(c, (Wd - c.width) / 2, (Hd - c.height) / 2); } catch (e) { } }
  // how much the editor is holding, in millions of pixels (4 bytes each), for the checks: kept layer pictures, their stages and halos, and the flats
  function held() { const seen = new Set(); let px = 0, fl = 0; const add = c => { if (c && c.width && !seen.has(c)) { seen.add(c); px += c.width * c.height; } };
    for (const e of W.cache.m.values()) { add(e.art && e.art.cv); for (const M of [e.img, e.imgLo]) if (M) { [M.a, M.b, M.c, M.d, M.o].forEach(add); if (M.f) fl += M.f.length; } for (const h of [e.sh, e.gl]) if (h) { add(h.h && h.h.cv); add(h.r && h.r.cv); } }
    add(W.cache.bg && W.cache.bg.cv); const layers = px; if (W.flat) { add(W.flat.below); add(W.flat.above); } add(W.pf && W.pf.cv); add(W.pz && W.pz.cv);
    return { sprites: W.cache.m.size, layersMpx: +(layers / 1e6).toFixed(1), flatsMpx: +((px - layers) / 1e6).toFixed(1), distanceMpx: +(fl / 1e6).toFixed(1), megabytes: Math.round((px * 4 + fl * 4) / 1048576) }; }
  const fontsChanged = () => { W.cache = C.makeCache(); W.picTick = (W.picTick || 0) + 1; redraw(); };
  const T = { W, C, fontsChanged, Ls, byId, selLs, one, setSel, redraw, live, settle, changed, say, status, addLayer, dup, del, order, align, distribute, group, ungroup, toggleLock, flip, copy, paste, copyStyle, pasteStyle, toBackground, fromBackground, docColours, startEdit, endEdit, textColour, startCrop, endCrop, startPen, endPen, startBrush, endBrush, tidySpecks, removeBg, addPicture, pickPicture, grabVideo, zoomTo, zoomFit, fitK, openMenu, save, blobOf, meas, toScr, groupOf, paintOverlay };
  return { id: 'thumb', name: 'Thumbnail', noWorkers: true, defaults: C.defaults, mend: C.mend, duration, draw, form, key, activate, exportDialog: () => P().exportDialog(), hooks, render: C.render, dims, TEMPLATES: C.TEMPLATES, applyTemplate: C.applyTemplate, _W: W, _T: T, _blob: blobOf, _removeBg: removeBg, _addPicture: addPicture, _key: key, _held: held, _fit: C.fitImage, _toScr: p => { const r = W.stage.getBoundingClientRect(); return [r.left + W.ox + p[0] * W.k, r.top + W.oy + p[1] * W.k]; } };
})();
