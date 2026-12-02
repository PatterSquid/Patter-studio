/* The Thumbnail tab's picture: what a thumbnail is made of, the ready made layouts, and drawing it.
   cfg: { v, fmt ('16:9' 1280x720, '9:16' 1080x1920, '1:1' 1080x1080), bg: { k: colour|grad|radial|image, c1, c2, ang,
   asset, blur, dim }, layers: [...] } drawn first to last. Every layer has id, k, name, x, y (its middle, in picture
   pixels), w, h, rot (degrees), op, flipH, flipV, hide, lock, group (layers with the same one move as one),
   shadow { on, c, b, x, y, o }, glow { on, c, b }.
   image: asset (a CutMedia picture, '' is an empty slot to drop one into), crop { l, t, r, b } (fractions), adj { br, co,
   sa, wa, ti, fa, vi, sh, bl }, look (a ready made look) and lookAmt, cut { mask, fg, on } (from Cutout), edge
   { feather, shrink }, outline { on, c, w }, frame { k (a shape the picture is cut to), r }.
   text: see thumb_text.js.   shape: see thumb_shapes.js.
   Pictures live in CutMedia (IndexedDB); the cfg only holds their ids, so undo and saving stay small.

   Drawing. Every layer is first made as a picture of its own, kept until something about how it LOOKS changes (not where
   it is, how it is turned or how see through it is), with its shadow and glow kept beside it. A frame while something is
   dragged is then the background and one copy a layer: a millisecond or two however many effects are on. While a thing is
   being dragged or a slider moved (opts.fast) the heavy pictures (photographs with a cut out, an outline or a look, dry
   brush edges) may be an older one stretched, or made at half size; the frame after the hand lets go puts them right. */
const ThumbCore = (() => {
  const FX = ThumbFX, TT = ThumbText, cl = FX.cl, mk = FX.mk, r1 = v => Math.round(v * 10) / 10;
  const DIMS = { '16:9': [1280, 720], '9:16': [1080, 1920], '1:1': [1080, 1080] };
  const dims = cfg => DIMS[cfg && cfg.fmt] || DIMS['16:9'];
  const nid = () => 'L' + Math.random().toString(36).slice(2, 8);

  /* ---------- new layers ---------- */
  const FX0 = () => ({ shadow: { on: false, c: '#000000', b: 24, x: 0, y: 8, o: 0.7 }, glow: { on: false, c: '#ffffff', b: 30 } });
  const base = (k, o) => Object.assign({ id: nid(), k, name: '', x: 640, y: 360, w: 400, h: 300, rot: 0, op: 1, flipH: false, flipV: false, hide: false, lock: false }, FX0(), o);
  const newImage = o => base('image', Object.assign({ asset: '', crop: { l: 0, t: 0, r: 0, b: 0 }, adj: { br: 0, co: 0, sa: 0, wa: 0 }, cut: null, edge: { feather: 0, shrink: 0 }, outline: { on: false, c: '#ffffff', w: 12 } }, o));
  const newText = o => base('text', Object.assign({ text: 'YOUR\nWORDS', font: 'Oswald', size: 120, weight: 0, italic: false, cols: ['#ffffff'], align: 'center', lh: 1, ls: 0, upper: true, fit: false, stroke: { w: 0, c: '#000000' }, stroke2: { w: 0, c: '#ffffff' }, box: { on: false, c: '#e8322c', pad: 18, r: 10, op: 1 } }, o));
  const newShape = o => base('shape', Object.assign({ shape: 'rect', fill: '#e8322c', fillOn: true, stroke: '#ffffff', sw: 0, r: 0 }, o));
  const BG0 = () => ({ k: 'colour', c1: '#000000', c2: '#1d2b4f', ang: 90, asset: '', blur: 0, dim: 0 });
  const defaults = () => ({ v: 1, fmt: '16:9', bg: BG0(), layers: slotify(TEMPLATES.split.make('16:9')) });

  /* ---------- ready made layouts ---------- */
  const T0 = (name, note, bg, make) => ({ name, note, bg, make: f => { const [W, H] = DIMS[f] || DIMS['16:9']; return make(W, H, W < H); } });
  const TEMPLATES = {
    split: T0('Head and two lines', 'Black, a cut out head on the left, two lines of capitals on the right: white, then the punchline in red.', { k: 'colour', c1: '#000000' }, (W, H, v) =>
      [newImage({ name: 'Picture', x: v ? W / 2 : W * 0.27, y: v ? H * 0.68 : H * 0.55, w: v ? W * 0.95 : W * 0.56, h: v ? H * 0.62 : H * 0.92, slot: true, autoCut: true }),
        newText({ name: 'Words', text: 'TWO WORD\nPUNCHLINE', x: v ? W / 2 : W * 0.73, y: v ? H * 0.2 : H * 0.42, w: v ? W * 0.86 : W * 0.48, size: v ? 170 : 132, font: 'Oswald', cols: ['#ffffff', '#ff3b30'], fit: true, lh: 1.02 })]),
    shock: T0('Shocked face and arrow', 'Bright background, your face with a white sticker edge, big outlined words and a red arrow.', { k: 'radial', c1: '#ffd21f', c2: '#ff7a00' }, (W, H, v) =>
      [newImage({ name: 'Picture', x: v ? W / 2 : W * 0.7, y: v ? H * 0.66 : H * 0.56, w: v ? W * 0.9 : W * 0.5, h: v ? H * 0.6 : H * 0.88, slot: true, autoCut: true, outline: { on: true, c: '#ffffff', w: 14 }, shadow: { on: true, c: '#000000', b: 30, x: 0, y: 10, o: 0.6 } }),
        newText({ name: 'Words', text: 'NO\nWAY', x: v ? W / 2 : W * 0.27, y: v ? H * 0.2 : H * 0.42, w: v ? W * 0.8 : W * 0.44, size: v ? 260 : 210, font: 'Anton', cols: ['#ffffff'], stroke: { w: 16, c: '#000000' }, fit: true }),
        newShape({ name: 'Curved arrow', shape: 'carrow', x: v ? W * 0.3 : W * 0.47, y: v ? H * 0.43 : H * 0.7, w: 250, h: 190, rot: v ? 40 : 0, fill: '#e8322c', stroke: '#ffffff', sw: 7, depth: 8, thick: 0.2, bend: 0.5 })]),
    word: T0('One big word', 'A dark gradient, one huge word with a thick outline, the picture in the corner.', { k: 'grad', c1: '#0b1530', c2: '#3a0f2e', ang: 120 }, (W, H, v) =>
      [newImage({ name: 'Picture', x: v ? W / 2 : W * 0.76, y: v ? H * 0.7 : H * 0.58, w: v ? W : W * 0.5, h: v ? H * 0.6 : H * 0.85, slot: true, autoCut: true, glow: { on: true, c: '#4cc3ff', b: 40 } }),
        newText({ name: 'Word', text: 'MADNESS', x: v ? W / 2 : W * 0.36, y: v ? H * 0.22 : H * 0.36, w: v ? W * 0.9 : W * 0.66, size: 190, font: 'Bebas Neue', cols: ['#ffe14d'], stroke: { w: 12, c: '#000000' }, stroke2: { w: 26, c: '#ffffff' }, fit: true }),
        newText({ name: 'Small words', text: 'YOU WILL NOT BELIEVE THIS', x: v ? W / 2 : W * 0.36, y: v ? H * 0.32 : H * 0.62, w: v ? W * 0.8 : W * 0.6, size: 48, font: 'Oswald', cols: ['#ffffff'], box: { on: true, c: '#e8322c', pad: 14, r: 8, op: 1 } })]),
    versus: T0('Versus', 'Two pictures face off with a VS burst in the middle.', { k: 'grad', c1: '#c4161c', c2: '#0b3d91', ang: 90 }, (W, H, v) =>
      [newImage({ name: 'Left picture', x: v ? W / 2 : W * 0.25, y: v ? H * 0.27 : H * 0.55, w: v ? W * 0.8 : W * 0.48, h: v ? H * 0.45 : H * 0.9, slot: true, autoCut: true, outline: { on: true, c: '#ffffff', w: 10 } }),
        newImage({ name: 'Right picture', x: v ? W / 2 : W * 0.75, y: v ? H * 0.75 : H * 0.55, w: v ? W * 0.8 : W * 0.48, h: v ? H * 0.45 : H * 0.9, slot: true, autoCut: true, flipH: true, outline: { on: true, c: '#ffffff', w: 10 } }),
        newShape({ name: 'Boom', shape: 'boom', x: W / 2, y: H / 2, w: 290, h: 270, fill: '#ffd21f', fill2: '#ff8a00', stroke: '#000000', sw: 8, depth: 8, depthC: '#c0392b' }),
        newText({ name: 'VS', text: 'VS', x: W / 2, y: H / 2, w: 220, size: 120, font: 'Anton', cols: ['#000000'] })]),
    news: T0('Breaking', 'Your picture full size with a red banner and a headline strip along the bottom.', { k: 'colour', c1: '#111111' }, (W, H, v) =>
      [newImage({ name: 'Picture', x: W / 2, y: H / 2, w: W, h: H, slot: true, cover: true }),
        newShape({ name: 'Strip', shape: 'rect', x: W / 2, y: v ? H * 0.82 : H * 0.84, w: W, h: v ? 260 : 170, fill: '#ffffff' }),
        newShape({ name: 'Banner', shape: 'rect', x: v ? W * 0.3 : W * 0.17, y: v ? H * 0.75 : H * 0.72, w: v ? 520 : 360, h: v ? 110 : 80, fill: '#e8322c' }),
        newText({ name: 'Banner words', text: 'BREAKING', x: v ? W * 0.3 : W * 0.17, y: v ? H * 0.75 : H * 0.72, w: v ? 480 : 330, size: v ? 80 : 58, font: 'Oswald', cols: ['#ffffff'], fit: true }),
        newText({ name: 'Headline', text: 'YOUR HEADLINE HERE', x: W / 2, y: v ? H * 0.84 : H * 0.865, w: W * 0.9, size: v ? 92 : 78, font: 'Oswald', cols: ['#111111'], fit: true })]),
    circle: T0('Circle the thing', 'A full size picture, darkened, with a red ring round the thing to look at, an arrow to it and a label.', { k: 'colour', c1: '#0a0a0a' }, (W, H, v) =>
      [newImage({ name: 'Picture', x: W / 2, y: H / 2, w: W, h: H, slot: true, cover: true, adj: { br: -0.12, co: 0.14, sa: 0.1, wa: 0 } }),
        newShape({ name: 'Ring', shape: 'scribble', x: v ? W * 0.5 : W * 0.66, y: v ? H * 0.55 : H * 0.48, w: v ? 520 : 360, h: v ? 420 : 290, fill: '#ff2a1f', sw: 0, thick: 0.06, rough: 0.5, shadow: { on: true, c: '#000000', b: 14, x: 0, y: 4, o: 0.6 } }),
        newShape({ name: 'Arrow', shape: 'carrow', x: v ? W * 0.3 : W * 0.4, y: v ? H * 0.36 : H * 0.72, w: 250, h: 180, rot: v ? 60 : -18, fill: '#ff2a1f', stroke: '#ffffff', sw: 6, thick: 0.2, bend: 0.5 }),
        newText({ name: 'Words', text: 'LOOK AT THIS', x: v ? W / 2 : W * 0.27, y: v ? H * 0.16 : H * 0.22, w: v ? W * 0.86 : W * 0.46, size: v ? 170 : 124, font: 'Anton', cols: ['#ffffff'], stroke: { w: 12, c: '#000000' }, fit: true, shadow: { on: true, c: '#000000', b: 20, x: 0, y: 8, o: 0.7 } })]),
    number: T0('Big number', 'A dark spotlight, one huge figure in yellow, a line of words under it and the picture beside it.', { k: 'radial', c1: '#253a6b', c2: '#060a14' }, (W, H, v) =>
      [newImage({ name: 'Picture', x: v ? W / 2 : W * 0.75, y: v ? H * 0.7 : H * 0.56, w: v ? W * 0.95 : W * 0.5, h: v ? H * 0.58 : H * 0.88, slot: true, autoCut: true, outline: { on: true, c: '#ffffff', w: 8 }, shadow: { on: true, c: '#000000', b: 34, x: 0, y: 12, o: 0.7 } }),
        newText({ name: 'Number', text: '£1.2M', x: v ? W / 2 : W * 0.29, y: v ? H * 0.17 : H * 0.38, w: v ? W * 0.9 : W * 0.52, size: v ? 280 : 230, font: 'Archivo Black', cols: ['#ffe14d'], fill2: '#ff9d00', stroke: { w: 12, c: '#000000' }, depth: { d: 10, c: '#7a4b00' }, fit: true }),
        newText({ name: 'Words', text: 'WHERE DID IT GO?', x: v ? W / 2 : W * 0.29, y: v ? H * 0.3 : H * 0.7, w: v ? W * 0.86 : W * 0.5, size: v ? 90 : 76, font: 'Oswald', cols: ['#ffffff'], stroke: { w: 8, c: '#000000' }, fit: true })]),
    slash: T0('Colour slash', 'Your picture on one side, a slab of red on the other with three lines of words.', { k: 'colour', c1: '#101010' }, (W, H, v) =>
      [newImage({ name: 'Picture', x: v ? W / 2 : W * 0.66, y: v ? H * 0.68 : H / 2, w: v ? W : W * 0.7, h: v ? H * 0.66 : H, slot: true, cover: true }),
        newShape({ name: 'Slab', shape: 'slab', x: v ? W / 2 : W * 0.26, y: v ? H * 0.2 : H / 2, w: v ? W * 1.1 : W * 0.6, h: v ? H * 0.44 : H * 1.05, fill: '#e8322c', fill2: '#8f0f0b', sw: 0, shadow: { on: true, c: '#000000', b: 40, x: 12, y: 0, o: 0.6 } }),
        newText({ name: 'Words', text: 'THEY\nLIED\nTO YOU', x: v ? W / 2 : W * 0.24, y: v ? H * 0.21 : H / 2, w: v ? W * 0.44 : W * 0.3, size: v ? 190 : 150, font: 'Anton', cols: ['#ffffff', '#ffe14d', '#ffffff'], fit: true, shadow: { on: true, c: '#000000', b: 12, x: 0, y: 6, o: 0.5 } })]),
    before: T0('Before and after', 'Two pictures side by side with a label on each and a white line between.', { k: 'colour', c1: '#000000' }, (W, H, v) =>
      [newImage({ name: 'Before', x: v ? W / 2 : W * 0.25, y: v ? H * 0.25 : H / 2, w: v ? W : W * 0.5, h: v ? H * 0.5 : H, slot: true, cover: true, adj: { br: -0.05, co: 0, sa: -0.6, wa: 0 } }),
        newImage({ name: 'After', x: v ? W / 2 : W * 0.75, y: v ? H * 0.75 : H / 2, w: v ? W : W * 0.5, h: v ? H * 0.5 : H, slot: true, cover: true, adj: { br: 0.04, co: 0.16, sa: 0.3, wa: 0 } }),
        newShape({ name: 'Line', shape: 'rect', x: W / 2, y: H / 2, w: v ? W : 10, h: v ? 10 : H, fill: '#ffffff' }),
        newText({ name: 'Before words', text: 'BEFORE', x: v ? W * 0.25 : W * 0.13, y: v ? H * 0.06 : H * 0.12, w: 300, size: 64, font: 'Oswald', cols: ['#ffffff'], box: { on: true, c: '#111111', pad: 14, r: 8, op: 1 } }),
        newText({ name: 'After words', text: 'AFTER', x: v ? W * 0.25 : W * 0.63, y: v ? H * 0.56 : H * 0.12, w: 300, size: 64, font: 'Oswald', cols: ['#ffffff'], box: { on: true, c: '#e8322c', pad: 14, r: 8, op: 1 } })]),
    quote: T0('Somebody said', 'Dark, a round picture of who said it, their words in a speech bubble.', { k: 'grad', c1: '#141a2b', c2: '#2b1030', ang: 60 }, (W, H, v) =>
      [newImage({ name: 'Picture', x: v ? W / 2 : W * 0.2, y: v ? H * 0.74 : H * 0.6, w: v ? 560 : 400, h: v ? 560 : 400, slot: true, cover: true, frame: { k: 'circle' }, outline: { on: true, c: '#ffffff', w: 10 }, shadow: { on: true, c: '#000000', b: 30, x: 0, y: 10, o: 0.6 } }),
        newShape({ name: 'Bubble', shape: 'bubble', x: v ? W / 2 : W * 0.63, y: v ? H * 0.27 : H * 0.44, w: v ? W * 0.9 : W * 0.64, h: v ? H * 0.42 : H * 0.72, fill: '#ffffff', stroke: '#000000', sw: 7, tail: v ? 0.4 : 0.08, depth: 10, depthC: '#0b0b0b' }),
        newText({ name: 'Words', text: '"I NEVER\nSAID THAT"', x: v ? W / 2 : W * 0.63, y: v ? H * 0.24 : H * 0.38, w: v ? W * 0.74 : W * 0.52, size: v ? 130 : 110, font: 'Anton', cols: ['#111111', '#e8322c'], fit: true })])
  };
  const slotify = Ls => { Ls.forEach(L => { if (L.k === 'image' && L.slot) { L.box = { x: L.x, y: L.y, w: L.w, h: L.h }; if (L.autoCut && L.sit == null) L.sit = 'bottom'; } }); return Ls; };
  function applyTemplate(cfg, k) { const T = TEMPLATES[k]; if (!T) return; const old = (cfg.layers || []).filter(L => L.k === 'image' && L.asset).map(L => ({ asset: L.asset, cut: L.cut, crop: L.crop }));
    cfg.bg = Object.assign(BG0(), T.bg); cfg.layers = slotify(T.make(cfg.fmt));
    // keep his pictures: they go into the new slots in order
    cfg.layers.filter(L => L.k === 'image' && L.slot).forEach((L, i) => { const o = old[i]; if (o) { L.asset = o.asset; if (L.autoCut || !L.cover) { L.cut = o.cut || null; L.crop = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, o.crop || {}); } fitImage(L); } }); }

  /* ---------- pictures ---------- */
  const bmOf = id => (id && typeof CutMedia !== 'undefined') ? CutMedia.image(id) : null;
  const aspectOf = L => { const b = bmOf(L.asset); if (!b) return L.w / Math.max(1, L.h); const c = L.crop || {}; return (b.width * (1 - (c.l || 0) - (c.r || 0))) / Math.max(1, b.height * (1 - (c.t || 0) - (c.b || 0))); };
  // a new picture fills the slot it went into (contain), keeping its shape; one that covers its slot is cropped to it
  function fitImage(L, cover) { const B = L.box || { x: L.x, y: L.y, w: L.w, h: L.h }, bw = B.w, bh = B.h, b = bmOf(L.asset);
    if ((cover || L.cover) && b && bw > 0 && bh > 0) { const ia = b.width / b.height, ba = bw / bh, c = { l: 0, t: 0, r: 0, b: 0 }; if (ia > ba) { const f = (1 - ba / ia) / 2; c.l = c.r = f; } else { const f = (1 - ia / ba) / 2; c.t = c.b = f; } L.crop = c; L.w = bw; L.h = bh; L.x = B.x; L.y = B.y; return; }
    const a = aspectOf(L); if (!isFinite(a) || a <= 0) return;
    if (bw / bh > a) { L.h = bh; L.w = bh * a; } else { L.w = bw; L.h = bw / a; }
    L.x = B.x; L.y = L.sit === 'bottom' ? B.y + B.h / 2 - L.h / 2 : B.y; }
  // after a cut out, the picture is cropped to the person (a little room left), so they fill their place in the layout
  async function trimToSubject(L) { try { const m = await CutMedia.bitmap(L.cut.mask), s = Math.min(1, 1024 / Math.max(m.width, m.height)), w = Math.max(1, Math.round(m.width * s)), h = Math.max(1, Math.round(m.height * s)), c = mk(w, h); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return; const mx = 0.015 * w, my = 0.015 * h, c0 = { l: Math.max(0, (x0 - mx) / w), t: Math.max(0, (y0 - my) / h), r: Math.max(0, (w - 1 - x1 - mx) / w), b: Math.max(0, (h - 1 - y1 - my) / h) };
      if (y1 >= h - 2) c0.b = 0; const old = L.crop || { l: 0, t: 0, r: 0, b: 0 }, ow = 1 - old.l - old.r, oh = 1 - old.t - old.b, nw = 1 - c0.l - c0.r, nh = 1 - c0.t - c0.b;
      if (L.box) { L.crop = c0; fitImage(L); return; }
      const k = L.w / ow, cx = L.x + ((c0.l + nw / 2) - (old.l + ow / 2)) * k * (L.flipH ? -1 : 1), cy = L.y + ((c0.t + nh / 2) - (old.t + oh / 2)) * (L.h / oh); L.crop = c0; L.w = nw * k; L.h = nh * L.h / oh; L.x = cx; L.y = cy; } catch (e) { } }

  /* A photograph as it is drawn, in stages that are each kept: cropped and cut out (with the edge softened or pulled in),
     then its colour, then the shape it is framed in, then its sticker edge. Moving a slider redoes only from its stage on. */
  function imageArt(L, k, M, half, budget, exact) {   // budget: the most pixels it may be (0: an export's sixteen million); exact: the sticker edge at full size whatever the budget
    const src = bmOf(L.asset); if (!src) return null; const cut = L.cut && L.cut.on !== false && L.cut.mask ? L.cut : null;
    const m = cut ? bmOf(cut.mask) : null, fg = cut ? bmOf(cut.fg) : null; if (cut && (!m || !fg)) return null;
    const c = L.crop || {}, E2 = L.edge || {}, O = L.outline || {}, F = L.frame && L.frame.k && L.frame.k !== 'none' ? L.frame : null;
    const sw = src.width, sh = src.height, sx = (c.l || 0) * sw, sy = (c.t || 0) * sh, cw = Math.max(1, sw * (1 - (c.l || 0) - (c.r || 0))), ch = Math.max(1, sh * (1 - (c.t || 0) - (c.b || 0)));
    // made at the very size it shows on the screen (so it is laid on with a plain copy), never past half as big again as the photograph itself
    let tw = Math.min(2880, Math.max(24, Math.round(L.w * k))); if (half) tw = Math.max(24, tw >> 1);
    const sc = Math.min(1.5, tw / cw), W0 = Math.max(1, Math.round(cw * sc)), H0 = Math.max(1, W0 * L.h / Math.max(1, L.w)), fit = Math.min(1, 8000 / H0, Math.sqrt((budget || 16e6) / (W0 * H0)));   // a freak shape (a sliver miles tall) is made smaller, never a canvas too big to make
    const W = Math.max(1, Math.round(W0 * fit)), H = Math.max(1, Math.round(H0 * fit)), px = W / Math.max(1, L.w);
    // 1: cropped, cut out
    const fe = cut ? r1(cl(+E2.feather || 0, 0, 100) * px) : 0, shr = cut ? r1(cl(+E2.shrink || 0, 0, 100) * px) : 0, aK = [L.asset, cut && cut.mask, cut && cut.fg, c.l, c.t, c.r, c.b, W, H, fe, shr].join('|');
    if (M.aK !== aK) { const cv = mk(W, H), g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
      if (cut) { g.drawImage(fg, sx / sw * fg.width, sy / sh * fg.height, cw / sw * fg.width, ch / sh * fg.height, 0, 0, W, H);
        const mc = mk(W, H), mg = mc.getContext('2d', { willReadFrequently: true }); mg.imageSmoothingQuality = 'high'; mg.drawImage(m, sx / sw * m.width, sy / sh * m.height, cw / sw * m.width, ch / sh * m.height, 0, 0, W, H);
        const im = g.getImageData(0, 0, W, H), d = im.data, md = mg.getImageData(0, 0, W, H).data, a = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = md[i * 4 + 3];
        if (fe > 0.2) FX.blur1(a, W, H, fe / 2);
        if (shr > 0.5) { const f = new Float32Array(W * H); for (let i = 0; i < f.length; i++) f[i] = a[i] < 128 ? 0 : 1e9; FX.edt(f, W, H); for (let i = 0; i < f.length; i++) a[i] *= cl((Math.sqrt(f[i]) - shr) / 1.5, 0, 1); }
        for (let i = 0; i < a.length; i++) d[i * 4 + 3] = d[i * 4 + 3] * a[i] / 255; g.putImageData(im, 0, 0); }
      else g.drawImage(src, sx, sy, cw, ch, 0, 0, W, H);
      M.aK = aK; M.a = cv; M.bK = M.cK = M.dK = M.fK = M.gK = M.oK2 = null; }
    // 2: colour
    const S = FX.settings(L.adj, L.look, L.lookAmt), bK = FX.plain(S) ? '' : JSON.stringify(S);
    if (M.bK !== bK) { if (!bK) M.b = M.a; else { const cv = mk(W, H), g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(M.a, 0, 0); FX.grade(cv, S, px); M.b = cv; } M.bK = bK; M.cK = M.dK = null; }
    // 3: the shape it is framed in
    const cK = F ? F.k + '|' + (+F.r || 0) : '';
    if (M.cK !== cK) { if (!F) M.c = M.b; else { const cv = mk(W, H), g = cv.getContext('2d'); g.save(); g.translate(W / 2, H / 2); const parts = ThumbShapes.geo({ id: 'frame', shape: F.k, w: W, h: H, r: (+F.r || 0) * px, thick: 0.2, tail: 0.25 }), u = new Path2D(); parts.forEach(q => u.addPath(q)); g.clip(u, parts.eo ? 'evenodd' : 'nonzero'); g.drawImage(M.b, -W / 2, -H / 2); g.restore(); M.c = cv; } M.cK = cK; M.dK = null;
      // its outline (for the sticker edge, the shadow and the glow) only changes with the cut out, the frame and a blur: a new colour or look keeps the distances and the halos
      const gK = aK + '|' + cK + '|' + (S.bl || 0); if (M.gK !== gK) { M.gK = gK; M.fK = M.oK2 = null; M.aver = (M.aver || 0) + 1; } }
    // 4: the sticker edge: everything within its width of the picture, in its colour, behind it. How far every pixel is from
    // the picture's edge is worked out once and kept (it only changes with the crop, the cut out and the frame), with room
    // for the widest edge, so a new width or colour is only a pass over the pixels
    const on = O.on && +O.w > 0, R = on ? cl(+O.w, 0, 60) * px : 0, pad = on ? Math.ceil(R) + 2 : 0, dK = on ? r1(R) + '|' + O.c : '';
    if (M.dK !== dK) { if (!on) M.d = M.c; else {
        // zoomed in in the editor the distances are worked out on a smaller copy and the edge enlarged (they are most of a big picture's cost); an export works at
        // full size unless the picture with its room is past six million pixels (twice a whole thumbnail is under five; only a freak shape is over)
        const q = Math.min(1, Math.sqrt((budget ? (exact ? 2.5e6 : 4e5) : 6e6) / ((W + 120 * px) * (H + 120 * px)))), sw2 = q < 1 ? Math.max(1, Math.round(W * q)) : W, sh2 = q < 1 ? Math.max(1, Math.round(H * q)) : H, qx = sw2 / W, qy = sh2 / H, big = Math.ceil(60 * px * q) + 2, fw = sw2 + big * 2, fh = sh2 + big * 2, fK = aK + '|' + cK + '|' + sw2;
        if (M.fK !== fK || !M.f) { const t = mk(fw, fh), tg = t.getContext('2d', { willReadFrequently: true }); tg.imageSmoothingQuality = 'high'; tg.drawImage(M.c, big, big, sw2, sh2); const d = tg.getImageData(0, 0, fw, fh).data, a = new Float32Array(fw * fh); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] >= 128 ? 0 : 1e9; FX.edt(a, fw, fh); for (let i = 0; i < a.length; i++) a[i] = Math.sqrt(a[i]); M.f = a; M.fK = fK; }
        // the edge alone is kept too (its width and colour decide it), so a new colour for the picture is only laying the picture on it again
        const Rq = R * Math.min(qx, qy), padq = q < 1 ? Math.ceil(Rq) + 2 : pad, w2 = sw2 + padq * 2, h2 = sh2 + padq * 2, oK2 = fK + '|' + r1(Rq) + '|' + (O.c || '');
        if (M.oK2 !== oK2 || !M.o) { const oc = mk(w2, h2), og = oc.getContext('2d', { willReadFrequently: true }), od = og.createImageData(w2, h2), col = FX.hexRgb(O.c || '#ffffff'), o = big - padq, a = M.f, qd = od.data, lim = Rq + 0.5;
          for (let y = 0; y < h2; y++) { let i = (y + o) * fw + o, j = y * w2 * 4; for (let x = 0; x < w2; x++, i++, j += 4) { const v = lim - a[i]; if (v <= 0) continue; qd[j] = col[0]; qd[j + 1] = col[1]; qd[j + 2] = col[2]; qd[j + 3] = v >= 1 ? 255 : v * 255; } }
          og.putImageData(od, 0, 0); M.o = oc; M.oK2 = oK2; }
        const full = mk(W + pad * 2, H + pad * 2), fg2 = full.getContext('2d', { willReadFrequently: true });
        if (q < 1) { fg2.imageSmoothingQuality = 'high'; fg2.drawImage(M.o, 0, 0, w2, h2, pad - padq / qx, pad - padq / qy, w2 / qx, h2 / qy); } else fg2.drawImage(M.o, 0, 0);
        fg2.drawImage(M.c, pad, pad); M.d = full; } if (M.oK !== r1(R)) { M.oK = r1(R); M.aver = (M.aver || 0) + 1; } M.dK = dK; M.pad = pad; }
    const P = on ? M.pad : 0; return { cv: M.d, x: -L.w / 2 - P / px, y: -L.h / 2 - P * L.h / H, w: M.d.width / px, h: M.d.height * L.h / H };
  }

  /* ---------- a layer's own picture ---------- */
  let measCv = null; const meas = () => (measCv || (measCv = mk(8, 8))).getContext('2d');
  // Height of a text layer follows its words; everything else keeps its own
  function sizeOf(L, g, flat) { if (L.k === 'text') { const h = r1(TT.draw(g || meas(), L, true, flat)); if (h !== L.h) L.h = h; } return [L.w, L.h]; }
  const LOOK_KEYS = { id: 1, name: 1, x: 1, y: 1, rot: 1, op: 1, hide: 1, lock: 1, group: 1, flipH: 1, flipV: 1, shadow: 1, glow: 1, box0: 1, sit: 1, slot: 1, autoCut: 1, cover: 1 };
  const GEO_KEYS = { w: 1, h: 1, size: 1 };
  // what a layer looks like, as a string: everything but where it is; loose leaves its size out too
  function sigOf(L, loose) { let s = ''; for (const k in L) { if (LOOK_KEYS[k] || (loose && GEO_KEYS[k])) continue; if (k === 'box' && L.k === 'image') continue; const v = L[k]; s += k + ':' + (v && typeof v === 'object' ? JSON.stringify(v) : v) + ';'; } return s; }
  const fontTick = () => (typeof E !== 'undefined' ? E.fontVersion || 0 : 0) + '.' + (typeof FontLib !== 'undefined' ? FontLib.version : 0);
  const heavyOf = L => L.k === 'image' ? !!L.asset : +L.grit > 0;
  function makeArt(L, k, ent, opts, half) {
    // in the editor a kept picture is never more than twice the pixels of the thumbnail as it shows (three times for a photograph): only a layer far
    // bigger than the thumbnail is over that, and it is drawn a little soft; an export may use twelve million
    const zm = !!opts.zoom, pp = opts.pagePx || 2.5e6, px = zm ? (L.k === 'image' ? ZOOM_PIC : +L.grit > 0 ? ZOOM_GRIT : ZOOM_VEC) : opts.cache ? Math.min(5e6, Math.max(4e5, 2 * pp)) : 12e6;
    // a photograph's stages are kept twice: at full size, and at the half size it is made at while the hand is on it, so the second time a slider is
    // touched or a look is tried the cut out and the distances for its edge are already there at that size (they were made again each time: a tenth of a second)
    if (L.k === 'image') { const M = half ? (ent.imgLo || (ent.imgLo = {})) : (ent.img || (ent.img = {})), A = imageArt(L, k, M, half, zm ? px : opts.cache ? Math.min(8e6, Math.max(1e6, 3 * pp)) : 0, !zm); if (A) { ent.imgCur = M; return A; } if (opts.clean) return null; }
    const m = L.k === 'text' ? TT.margin(L) : L.k === 'shape' ? (+L.sw || 0) + (+L.depth || 0) * 1.2 + 10 + Math.max(L.w, L.h) * 0.06 : 8;
    const pw = L.w + m * 2, ph = L.h + m * 2; if (!(pw > 0 && ph > 0)) return null; let kk = half ? k / 2 : k; kk = Math.min(kk, 4096 / Math.max(pw, ph), Math.sqrt(px / (pw * ph))); if (!(kk > 0)) return null;
    const cv = mk(Math.ceil(pw * kk / 2) * 2, Math.ceil(ph * kk / 2) * 2), g = cv.getContext('2d'); g.setTransform(kk, 0, 0, kk, cv.width / 2, cv.height / 2);
    if (L.k === 'text') TT.draw(g, L, false, opts.flatId === L.id);
    else if (L.k === 'shape') ThumbShapes.draw(g, L);
    else { // an empty picture slot
      g.setLineDash([18, 12]); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4; TT.rr(g, -L.w / 2, -L.h / 2, L.w, L.h, 18); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill(); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = '600 ' + Math.max(18, Math.min(34, L.w / 14)) + 'px Arial, sans-serif'; g.textAlign = 'center'; g.fillText(L.asset ? 'Loading…' : 'Drop a picture here', 0, -6);
      if (!L.asset) { g.font = Math.max(14, Math.min(24, L.w / 20)) + 'px Arial, sans-serif'; g.fillText('or double click to choose one', 0, 26); } }
    // brush edges come from a noise field counted from the corner of the picture the editor used to make for the layer
    // (less room round slanted words than now), so a thumbnail made before keeps the very edges it had
    if (+L.grit > 0) { const mo = L.k === 'text' ? 2 * ((+(L.stroke || {}).w || 0) + (+(L.stroke2 || {}).w || 0)) + (+L.size || 100) * 0.4 + (+(L.depth || {}).d || 0) * 1.2 : m; FX.gritty(cv, +L.grit, kk, L, cv.width / 2 - (L.w + mo * 2) * kk / 2, cv.height / 2 - (L.h + mo * 2) * kk / 2); }
    return { cv, x: -cv.width / kk / 2, y: -cv.height / kk / 2, w: cv.width / kk, h: cv.height / kk, slot: L.k === 'image' };
  }
  /* Mends a thumbnail in place so that one from a damaged or hand edited project file still opens: only values that are
     plainly wrong are touched (a layer that is not a layer, a number that is not a number or is absurd, a list where a
     value belongs), so a good thumbnail comes out exactly as it went in. Returns how many values it changed. Called as
     thumbnails load (Repair.clip) and when the editor opens one. */
  function mend(cfg) {
    let n = 0; if (!cfg || typeof cfg !== 'object') return 0; const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v), fin = v => typeof v === 'number' && isFinite(v);
    // a number: kept if it is one, read if it is one written as text, else dropped (or set to d when it has to be there); held between lo and hi
    const num = (o, k, lo, hi, d) => { if (!(k in o)) { if (d !== undefined) { o[k] = d; n++; } return; } let v = o[k]; if (!fin(v)) { const t = typeof v === 'string' && v.trim() !== '' ? +v : NaN; if (fin(t)) v = t; else { if (d === undefined) delete o[k]; else o[k] = d; n++; return; } o[k] = v; n++; } if (v < lo || v > hi) { o[k] = Math.max(lo, Math.min(hi, v)); n++; } };
    const str = (o, k, d) => { if (k in o && typeof o[k] !== 'string') { if (d === undefined) delete o[k]; else o[k] = d; n++; } };
    const grp = (o, k, nums, strs) => { if (!(k in o)) return; const v = o[k]; if (v == null && k === 'cut') return; if (!plain(v)) { delete o[k]; n++; return; } (nums || []).forEach(q => num(v, q[0], q[1], q[2])); (strs || []).forEach(q => str(v, q)); };
    if (!DIMS[cfg.fmt]) { cfg.fmt = '16:9'; n++; } const [PW, PH] = DIMS[cfg.fmt];
    if (!plain(cfg.bg)) { cfg.bg = BG0(); n++; } else { const B = cfg.bg; ['k', 'c1', 'c2', 'asset'].forEach(k => str(B, k, BG0()[k])); num(B, 'ang', -3600, 3600); num(B, 'blur', 0, 200); num(B, 'dim', 0, 1); }
    if (!Array.isArray(cfg.layers)) { cfg.layers = []; n++; }
    const keep = cfg.layers.filter(L => plain(L) && (L.k === 'image' || L.k === 'text' || L.k === 'shape')); if (keep.length !== cfg.layers.length) { cfg.layers = keep; n++; }
    const ids = new Set();
    for (const L of keep) {
      if (typeof L.id !== 'string' || !L.id || ids.has(L.id)) { L.id = nid(); n++; } ids.add(L.id);
      num(L, 'x', -1e5, 1e5, PW / 2); num(L, 'y', -1e5, 1e5, PH / 2); num(L, 'w', 1, 2e4, 400); if (L.k !== 'text') num(L, 'h', 1, 2e4, 300); else num(L, 'h', 0, 1e5);
      num(L, 'rot', -1e5, 1e5); num(L, 'op', 0, 1); str(L, 'group'); str(L, 'name'); num(L, 'grit', 0, 1);
      grp(L, 'shadow', [['b', 0, 400], ['x', -2000, 2000], ['y', -2000, 2000], ['o', 0, 1]], ['c']); grp(L, 'glow', [['b', 0, 400]], ['c']);
      if (L.k === 'image') { str(L, 'asset', ''); str(L, 'look'); num(L, 'lookAmt', 0, 1);
        if ('crop' in L) { const c = L.crop; if (!plain(c) || ['l', 't', 'r', 'b'].some(k => k in c && !(fin(c[k]) && c[k] >= 0 && c[k] < 1)) || (c.l || 0) + (c.r || 0) > 0.98 || (c.t || 0) + (c.b || 0) > 0.98) { L.crop = { l: 0, t: 0, r: 0, b: 0 }; n++; } }
        if ('cut' in L && L.cut !== null && !(plain(L.cut) && typeof L.cut.mask === 'string' && typeof L.cut.fg === 'string')) { L.cut = null; n++; }
        grp(L, 'adj', ['br', 'co', 'sa', 'wa', 'ti', 'fa', 'vi', 'sh'].map(k => [k, -1, 1]).concat([['bl', 0, 100]])); grp(L, 'edge', [['feather', 0, 100], ['shrink', 0, 100]]); grp(L, 'outline', [['w', 0, 60]], ['c']);
        if ('frame' in L && !(plain(L.frame) && typeof L.frame.k === 'string')) { delete L.frame; n++; } else if (L.frame) num(L.frame, 'r', 0, 1e4);
        if ('box' in L && !(plain(L.box) && ['x', 'y', 'w', 'h'].every(k => fin(L.box[k])))) { delete L.box; n++; } }
      else if (L.k === 'text') { if (typeof L.text !== 'string') { L.text = L.text == null || typeof L.text === 'object' ? '' : String(L.text); n++; } str(L, 'font', 'Oswald'); num(L, 'size', 4, 4000, 100); num(L, 'weight', 0, 1000); num(L, 'lh', 0.3, 4); num(L, 'ls', -200, 400); num(L, 'slant', -60, 60); num(L, 'curve', -100, 100); num(L, 'gang', -3600, 3600); str(L, 'align'); str(L, 'fill2');
        if ('cols' in L) { const c = Array.isArray(L.cols) ? L.cols.filter(v => typeof v === 'string' && v) : null; if (!c || !c.length) { L.cols = ['#ffffff']; n++; } else if (c.length !== L.cols.length) { L.cols = c; n++; } }
        if ('marks' in L) { if (!Array.isArray(L.marks)) { delete L.marks; n++; } else { const m = L.marks.filter(q => Array.isArray(q) && fin(q[0]) && fin(q[1]) && q[1] > q[0] && typeof q[2] === 'string'); if (m.length !== L.marks.length) { L.marks = m; n++; } } }
        grp(L, 'stroke', [['w', 0, 400]], ['c']); grp(L, 'stroke2', [['w', 0, 400]], ['c']); grp(L, 'box', [['pad', 0, 1000], ['r', 0, 1000], ['op', 0, 1]], ['c']); grp(L, 'depth', [['d', 0, 200]], ['c']);
        grp(L, 'echo', [['n', 1, 6], ['x', -500, 500], ['y', -500, 500], ['o', 0, 1]], ['c']); grp(L, 'split', [['d', 0, 500]], ['c1', 'c2']); }
      else { str(L, 'shape', 'rect'); ['fill', 'stroke', 'fill2', 'depthC'].forEach(k => str(L, k)); num(L, 'sw', 0, 400); num(L, 'depth', 0, 200); num(L, 'r', 0, 1e4); num(L, 'thick', 0, 1); num(L, 'bend', -3, 3); num(L, 'tail', 0, 1); num(L, 'rough', 0, 1); num(L, 'pw', 0, 2000);
        if ('seed' in L && !(fin(L.seed) || typeof L.seed === 'string')) { delete L.seed; n++; }
        if ('pts' in L) { const ok = Array.isArray(L.pts) ? L.pts.filter(q => Array.isArray(q) && fin(q[0]) && fin(q[1]) && Math.abs(q[0]) < 100 && Math.abs(q[1]) < 100) : null; if (!ok || ok.length < 2) { delete L.pts; n++; } else if (ok.length !== L.pts.length) { L.pts = ok; n++; } } }
    }
    return n;
  }
  const makeCache = () => ({ m: new Map(), tick: 0, stale: false, bg: null });
  const kq = k => Math.max(0.02, Math.round(k * 1e4) / 1e4);
  /* The layer's picture from the cache, made if what it looks like changed.
     Zoomed in (opts.zoom = { kz: pixels a picture pixel at the closest the editor goes }), a layer has a second kept
     picture beside the one for the fitted view, so going in and out makes nothing twice. A photograph's and a brush
     edged layer's zoomed picture is made once, as big as the closest view needs up to a number of pixels (ZOOM_PIC,
     ZOOM_GRIT: they cost a fifth of a second a million pixels), and is laid on smaller at every zoom in between; plain
     words and shapes are made again at each zoom, up to ZOOM_VEC pixels, and on a screen with more than one pixel to a
     point at one pixel a point (zoomed in is for placing things: a quarter of the painting, and nobody can tell).
     opts.budget (ms): once that long has gone on making pictures in this pass, a layer whose picture is only the wrong
     size (or that only has its picture from the other view) is drawn from that, stretched, and cache.stale is set: the
     editor paints again and the next few are made, so coming to rest after a zoom never holds a frame up for long. The
     slow ones (a photograph, brush edges) wait for opts.idle: the hand at rest a third of a second. opts.lazy: make
     nothing that can be drawn from what there is (the flat picture a moving view is drawn from). */
  const ZOOM_PIC = 0.8e6, ZOOM_GRIT = 0.5e6, ZOOM_VEC = 2e6, ZKEY = '\u0001z';
  const entryOf = (cache, id) => { const a = cache && cache.m.get(id), z = cache && cache.m.get(id + ZKEY); return a && a.art ? (z && z.art && (z.used || 0) > (a.used || 0) ? z : a) : z || a || null; };   // the picture a layer was last drawn from
  function artOf(L, k, cache, opts) {
    if (L.k === 'text') sizeOf(L, null, opts.flatId === L.id);
    const heavy = heavyOf(L), zm = !!opts.zoom, flat = opts.flatId === L.id ? 'f' : '', sig = sigOf(L, false) + fontTick() + flat, zd = zm && (opts.dpr || 1) > 1.4 ? (opts.dpr || 1) : 1, K = kq(zm && heavy ? Math.max(k, opts.zoom.kz || k) : k / zd), key = zm ? L.id + ZKEY : L.id;
    let e = cache.m.get(key); if (!e) { e = {}; cache.m.set(key, e); } e.tick = cache.tick; e.used = cache.now || 0;
    if (e.art && e.sig === sig && e.K === K && (!e.lo || opts.fast)) { if (e.lo) cache.stale = true; return e; }
    if (opts.fast && heavy && e.art) { const loose = sigOf(L, true) + flat;   // only its size changed: the picture it has, stretched, until the hand lets go
      if (e.loose === loose) { cache.stale = true; e.fx = L.w / e.w0; e.fy = L.h / e.h0; return e; } }
    if (opts.lazy || (opts.budget && !opts.fast && (cache.spent > opts.budget || cache.made >= (zm ? 1 : 2) || (heavy && zm && !opts.idle)))) {   // out of time this pass (or the slow ones are waiting for the hand to rest): what there is, stretched, and its own picture later
      if (e.art && e.sig === sig && !e.lo) { cache.stale = true; return e; }
      const o = cache.m.get(zm ? L.id : L.id + ZKEY); if (o && o.art && o.sig === sig && !o.lo) { cache.stale = true; o.tick = cache.tick; o.used = cache.now || 0; if (!e.art) cache.m.delete(key); return o; } }
    /* While the hand is on it a heavy picture is made at half size, and words and shapes at one pixel to a screen pixel on
       a screen with more (a quarter of the painting on his); the frame after it lets go makes them at full sharpness. */
    const t0 = opts.budget ? performance.now() : 0, dpr = opts.dpr || 1, lo = !!opts.fast && (heavy || dpr > 1.4), A = lo && !heavy ? makeArt(L, K / dpr, e, opts, false) : makeArt(L, K, e, opts, lo); if (lo) cache.stale = true;
    if (opts.budget) { cache.spent = (cache.spent || 0) + performance.now() - t0; cache.made = (cache.made || 0) + 1; }
    e.art = A; e.sig = sig; e.lo = lo; e.loose = sigOf(L, true) + flat; e.K = K; e.w0 = L.w; e.h0 = L.h; e.fx = e.fy = 1; e.ver = (e.ver || 0) + 1; e.alpha = null; return e;
  }
  // a shadow or a glow of a layer's picture, kept with it
  /* A shadow or a glow of a layer's picture, kept with it. It only depends on the picture's outline, not its colours, so
     for a photograph it is kept while its colour or its look is changed (the photograph says when its outline changed). */
  function haloOf(e, which, colour, soft, double, fast, L) { const A = e.art, ppu = A.cv.width / A.w, Mi = e.imgCur || e.img, shape = L.k === 'image' && Mi && A.cv !== undefined && !A.slot ? 'i' + Mi.aver + (Mi === e.imgLo ? 'h' : '') + '|' + r1(e.w0) + '|' + r1(e.h0) : 'v' + e.ver, key = shape + '|' + colour + '|' + r1(soft); let H = e[which];
    if (!H || H.key !== key || (H.rough && !fast)) { const h = FX.halo(A.cv, colour, Math.max(0.5, soft / 2 * ppu), double, fast ? 0.5 : 0);
      // settled, it is enlarged once to the size it shows (a whole number of pixels round the drawing, the small one laid in
      // at the fraction of a pixel it belongs at), so every frame after lays it on with a plain copy
      const py = A.cv.height / A.h; H = e[which] = { key, h, rough: !!fast || !!e.lo };
      if (h) { let r = null;
        if (!fast && h.s < 1) { const PX = Math.ceil(h.pad / h.sx), PY = Math.ceil(h.pad / h.sy), w = A.cv.width + PX * 2, hh = A.cv.height + PY * 2;
          if (w * hh < 5e6) { const big = mk(w, hh), bg = big.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(h.cv, PX - h.pad / h.sx, PY - h.pad / h.sy, h.cv.width / h.sx, h.cv.height / h.sy); H.h = { cv: big, s: 1, sx: 1, sy: 1, pad: PX }; r = { cv: big, x: A.x - PX / ppu, y: A.y - PY / py, w: w / ppu, h: hh / py }; } }
        H.r = r || { cv: h.cv, x: A.x - h.pad / (h.sx * ppu), y: A.y - h.pad / (h.sy * py), w: h.cv.width / (h.sx * ppu), h: h.cv.height / (h.sy * py) }; } }
    return H.h ? H.r : null; }

  function drawBg(g, cfg, W, H, k, cache) {
    const B = cfg.bg || {}; g.save();
    if (B.k === 'grad') { const a = (+B.ang || 0) * Math.PI / 180, dx = Math.cos(a) * W / 2, dy = Math.sin(a) * H / 2, gr = g.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy); gr.addColorStop(0, B.c1 || '#000'); gr.addColorStop(1, B.c2 || '#333'); g.fillStyle = gr; }
    else if (B.k === 'radial') { const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2); gr.addColorStop(0, B.c1 || '#fff'); gr.addColorStop(1, B.c2 || '#000'); g.fillStyle = gr; }
    else g.fillStyle = B.c1 || '#000000';
    g.fillRect(0, 0, W, H);
    if (B.k === 'image') { const b = bmOf(B.asset); if (b) { const bl = cl(+B.blur || 0, 0, 200), key = [B.asset, bl, Math.round(W * k), Math.round(H * k)].join('|'); let C = cache && cache.bg && cache.bg.key === key ? cache.bg : null;
        if (!C) { const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), s = Math.max(w / b.width, h / b.height), e = Math.ceil(bl * k * 3); let cv = mk(w + e * 2, h + e * 2); const cg = cv.getContext('2d', { willReadFrequently: true }); cg.imageSmoothingQuality = 'high'; cg.drawImage(b, (w - b.width * s) / 2 + e - e, (h - b.height * s) / 2 + e - e, b.width * s + e * 2, b.height * s + e * 2);
          if (bl > 0.1) { const q = FX.blurred(cv, bl * k); cg.globalCompositeOperation = 'copy'; cg.drawImage(q, 0, 0, cv.width, cv.height); cg.globalCompositeOperation = 'source-over'; } C = { key, cv, e }; if (cache) cache.bg = C; }
        g.imageSmoothingQuality = 'high'; g.drawImage(C.cv, C.e, C.e, C.cv.width - C.e * 2, C.cv.height - C.e * 2, 0, 0, W, H); }
      if (+B.dim) { g.fillStyle = 'rgba(0,0,0,' + cl(+B.dim, 0, 1) + ')'; g.fillRect(0, 0, W, H); } }
    g.restore();
  }
  const okLayer = L => L && typeof L === 'object' && !L.hide && ((+L.w > 0 && +L.h > 0 && +L.w < 2e4 && +L.h < 2e4) || L.k === 'text');
  /* Draws the thumbnail with its top left at ox, oy and k canvas pixels to a picture pixel. opts: cache (from makeCache;
     none: nothing is kept), fast (see the top), clean (no empty slots), hide (a set of layer ids left out), flatId (a text
     layer drawn straight while it is typed in), clip (false: layers show past the picture's edge). */
  function renderAt(g, cfg, k, ox, oy, opts = {}) {
    const [PW, PH] = dims(cfg), cache = opts.cache || makeCache(), all = Array.isArray(cfg.layers) ? cfg.layers : [], from = opts.from || 0, to = opts.to == null ? all.length - 1 : opts.to, part = opts.from != null || opts.to != null; if (opts.cache && !opts.pagePx) opts = Object.assign({}, opts, { pagePx: PW * PH * k * k }); if (!part) { cache.tick++; cache.spent = 0; cache.made = 0; cache.now = opts.cache && typeof performance !== 'undefined' ? performance.now() : 0; }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); if (opts.clip !== false) { g.beginPath(); g.rect(ox, oy, PW * k, PH * k); g.clip(); }
    if (!opts.noBg) { g.setTransform(k, 0, 0, k, ox, oy); drawBg(g, cfg, PW, PH, k, cache); }
    /* A layer's picture is made at the very size it shows, so one that is not turned or flipped is laid on with a plain
       copy at a whole pixel (a tenth of the cost of a resampled one, and as sharp as it can be); the rest go through the
       layer's own turn and flip. */
    const lay = (L, cv, R, e, dx, dy, alpha) => { const fx = e.fx || 1, fy = e.fy || 1; g.globalAlpha = alpha;
      if (!L.rot && !L.flipH && !L.flipV && fx === 1 && fy === 1 && Math.abs(cv.width - R.w * k) < 0.75 && Math.abs(cv.height - R.h * k) < 0.75) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cv, Math.round(ox + ((+L.x || 0) + dx + R.x) * k), Math.round(oy + ((+L.y || 0) + dy + R.y) * k)); return; }
      g.setTransform(k, 0, 0, k, ox, oy); g.translate((+L.x || 0) + dx, (+L.y || 0) + dy); if (L.rot) g.rotate(L.rot * Math.PI / 180); g.scale((L.flipH ? -1 : 1) * fx, (L.flipV ? -1 : 1) * fy); g.imageSmoothingQuality = opts.fast || opts.rough || opts.zoom ? 'low' : 'high'; g.drawImage(cv, R.x, R.y, R.w, R.h); };
    for (let i = from; i <= to; i++) { const L = all[i]; if (!okLayer(L) || (opts.hide && opts.hide.has(L.id))) continue;
      let e = null; try { e = artOf(L, k, cache, opts); } catch (err) { e = null; } const A = e && e.art; if (!A || !A.cv || !A.cv.width || !A.cv.height || !isFinite(A.w) || !isFinite(A.h)) continue; if (part) e.tick = cache.tick;
      const S = L.shadow || {}, G = L.glow || {}, op = cl(L.op == null ? 1 : +L.op, 0, 1);
      if (G.on && !A.slot) { const h = haloOf(e, 'gl', G.c || '#ffffff', +G.b || 20, true, opts.fast, L); if (h) lay(L, h.cv, h, e, 0, 0, op); }
      if (S.on && !A.slot) { const h = haloOf(e, 'sh', S.c || '#000000', +S.b > 0 ? +S.b : 0.01, false, opts.fast, L); if (h) lay(L, h.cv, h, e, +S.x || 0, +S.y || 0, op * (S.o == null ? 0.7 : cl(+S.o, 0, 1))); }
      lay(L, A.cv, A, e, 0, 0, op); }
    // pictures of layers that are gone are let go
    // pictures of layers that are gone are let go; the other view's picture of a layer still here is kept for a minute
    if (opts.cache && !part) { let ids = null; for (const [id, e] of cache.m) { if (e.tick === cache.tick) continue; if (!ids) { ids = new Set(); for (const L of all) if (L && L.id) ids.add(L.id); }
        const z = id.endsWith(ZKEY), own = z ? id.slice(0, -ZKEY.length) : id; if (!ids.has(own) || cache.now - (e.used || 0) > 60000) cache.m.delete(id); } }
    g.restore();
  }
  // the whole thumbnail into g at size W x H
  function render(g, cfg, W, H, opts = {}) { const [PW] = dims(cfg); renderAt(g, cfg, W / PW, 0, 0, opts); }

  /* ---------- where things are ---------- */
  function corners(L) { const a = (L.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), hw = L.w / 2, hh = L.h / 2; return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [L.x + x * c - y * s, L.y + x * s + y * c]); }
  function local(L, p) { const a = -(L.rot || 0) * Math.PI / 180, dx = p[0] - L.x, dy = p[1] - L.y; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; }
  function toPage(L, q) { const a = (L.rot || 0) * Math.PI / 180; return [L.x + q[0] * Math.cos(a) - q[1] * Math.sin(a), L.y + q[0] * Math.sin(a) + q[1] * Math.cos(a)]; }
  // the upright box round one layer, or round several
  function boxOf(Ls) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; (Array.isArray(Ls) ? Ls : [Ls]).forEach(L => corners(L).forEach(p => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; })); return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; }
  // is there paint at this point of a layer's own picture (so a click through the gap of a cut out reaches what is behind)
  function paintAt(e, L, q) { try { const A = e && e.art; if (!A || !A.cv) return true; if (!e.alpha) { const s = Math.min(1, 200 / Math.max(A.cv.width, A.cv.height)), c = mk(A.cv.width * s, A.cv.height * s), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(A.cv, 0, 0, c.width, c.height); e.alpha = { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; }
      const fx = e.fx || 1, fy = e.fy || 1, u = (q[0] * (L.flipH ? -1 : 1) / fx - A.x) / A.w, v = (q[1] * (L.flipV ? -1 : 1) / fy - A.y) / A.h, x = Math.floor(u * e.alpha.w), y = Math.floor(v * e.alpha.h);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < e.alpha.w && yy < e.alpha.h && e.alpha.d[(yy * e.alpha.w + xx) * 4 + 3] > 40) return true; } return false; } catch (err) { return true; } }
  return { DIMS, dims, nid, FX0, BG0, newImage, newText, newShape, defaults, TEMPLATES, slotify, applyTemplate, bmOf, aspectOf, fitImage, trimToSubject, sizeOf, makeCache, render, renderAt, corners, local, toPage, boxOf, paintAt, okLayer, sigOf, mend, entryOf };
})();
