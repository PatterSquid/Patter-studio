/* Picture work for the Thumbnail tab, on plain pixels so it is quick and the same in the editor and in the saved file:
   soft shadows and glows (a layer's outline blurred at a size where the blur is only a few pixels, then enlarged: the cost
   does not grow with the softness), the exact distance to a picture's edge (sticker outlines, pulling an edge in), colour
   adjustments and ready made looks in one pass over the pixels, blur, sharpen, a vignette, and dry brush edges.
   Nothing here touches the page: every function takes a canvas or pixels and gives one back. */
const ThumbFX = (() => {
  const cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const hexRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()), s = /^#?([0-9a-f]{3})$/i.exec(String(h || '').trim()); const n = m ? parseInt(m[1], 16) : s ? parseInt(s[1].replace(/./g, '$&$&'), 16) : 0xffffff; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgbHex = (r, g, b) => '#' + [r, g, b].map(v => cl(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');

  // exact squared distance transform (Felzenszwalb and Huttenlocher), in place: 0 inside, 1e9 outside
  function edt(f, w, h) {
    const n = Math.max(w, h), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
    const pass = (off, step, len) => { let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 0; q < len; q++) g[q] = f[off + q * step];
      for (let q = 1; q < len; q++) { let s; for (;;) { const p = v[k]; s = ((g[q] + q * q) - (g[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k]) { k--; if (k < 0) { k = 0; break; } continue; } break; } k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
      k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + g[p]; } for (let q = 0; q < len; q++) f[off + q * step] = d[q]; };
    for (let x = 0; x < w; x++) pass(x, w, h);
    for (let y = 0; y < h; y++) pass(y * w, 1, w);
    return f;
  }

  /* Three box blurs of one channel, in place: the browser's own way of blurring (Skia: a box of d = sigma * 1.88 pixels
     three times; an even box sits half a pixel to one side, so the first two lean opposite ways and the third is one
     wider), copied so that shadows, glows and soft edges made here land where the published editor's did when it used
     the browser's blur. sigmaOf says how soft the result really is (the boxes are whole pixels). */
  const boxOf = sigma => Math.floor(sigma * 1.8799712059732503 + 0.5);
  const sigmaOf = sigma => { const d = boxOf(sigma); return d < 2 ? 0 : d % 2 ? Math.sqrt((d * d - 1) / 4) : Math.sqrt((2 * (d * d - 1) + (d + 1) * (d + 1) - 1) / 12); };
  function blur1(a, w, h, sigma) {
    const d = Math.min(boxOf(+sigma || 0), 2 * Math.max(w, h) + 1); if (!(d >= 2)) return a; const t = new Float32Array(Math.max(w, h)), m = d >> 1, P = d % 2 ? [[m, m], [m, m], [m, m]] : [[m, m - 1], [m - 1, m], [m, m]];
    const line = (off, step, len, rl, rr) => { const inv = 1 / (rl + rr + 1); let s = 0; for (let i = -rl; i <= rr; i++) s += i >= 0 && i < len ? a[off + i * step] : 0;
      for (let i = 0; i < len; i++) { t[i] = s * inv; const o = i - rl, n = i + rr + 1; if (o >= 0 && o < len) s -= a[off + o * step]; if (n >= 0 && n < len) s += a[off + n * step]; }
      for (let i = 0; i < len; i++) a[off + i * step] = t[i]; };
    for (const [rl, rr] of P) { for (let y = 0; y < h; y++) line(y * w, 1, w, rl, rr); for (let x = 0; x < w; x++) line(x, w, h, rl, rr); }
    return a;
  }

  // A halo is made small: HR is what shrinking and enlarging add to the blur (measured, in small pixels squared) and HS
  // the blur aimed at there (three boxes of 7 plus HR)
  const HR = 1.2, HS = Math.sqrt(12 + HR);
  function halo(src, colour, sigma, double, maxS) {
    sigma = cl(+sigma || 0, 0, 2000); const aim = sigmaOf(sigma) || sigma, s = cl(sigma > 6 ? HS / aim : 1, 0.04, maxS || 1), ss = s < 1 ? Math.sqrt(Math.max(0.3, aim * s * aim * s - HR)) : sigma, pad = Math.ceil(aim * s * 3) + 2;
    const w = Math.max(1, Math.round(src.width * s)), h = Math.max(1, Math.round(src.height * s)), W = w + pad * 2, H = h + pad * 2; if (W * H > 16e6) return null;
    const c = mk(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = s < 0.5 && !maxS ? 'high' : 'low'; g.drawImage(src, pad, pad, w, h);
    const im = g.getImageData(0, 0, W, H), d = im.data, a = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    blur1(a, W, H, ss); const [r, gg, b] = hexRgb(colour);
    for (let i = 0; i < a.length; i++) { let v = a[i] / 255; if (double) v = 1 - (1 - v) * (1 - v); d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = v * 255 + 0.5; }
    g.putImageData(im, 0, 0); return { cv: c, s, sx: w / src.width, sy: h / src.height, pad };
  }

  /* Ready made looks for a picture: each is a set of the same adjustments the sliders make (so a look can be tuned after),
     some with a wash of colour. amount fades a look in. */
  const LOOKS = [
    ['none', 'None', {}],
    ['punchy', 'Punchy', { br: 0.04, co: 0.2, sa: 0.32, sh: 0.3 }],
    ['vivid', 'Vivid', { co: 0.12, sa: 0.55, br: 0.02 }],
    ['drama', 'Drama', { co: 0.42, sa: -0.12, br: -0.04, vi: 0.45, sh: 0.4 }],
    ['warm', 'Warm', { wa: 0.55, sa: 0.12, co: 0.06 }],
    ['cool', 'Cool', { wa: -0.55, sa: 0.06, co: 0.08 }],
    ['tealor', 'Teal and orange', { co: 0.16, sa: 0.2, split: ['#0b6a78', '#ff9a3c', 0.26] }],
    ['fade', 'Faded', { fa: 0.32, co: -0.12, sa: -0.18 }],
    ['matte', 'Matte', { fa: 0.2, co: 0.1, sa: -0.1, wa: 0.12 }],
    ['mono', 'Black and white', { sa: -1, co: 0.14 }],
    ['noir', 'Noir', { sa: -1, co: 0.5, br: -0.05, vi: 0.5 }],
    ['sepia', 'Sepia', { sa: -1, co: 0.08, tone: ['#704a1e', 0.42] }],
    ['red', 'Red wash', { sa: -1, co: 0.3, tone: ['#e8322c', 0.6] }],
    ['blue', 'Blue wash', { sa: -1, co: 0.25, tone: ['#1d5bbd', 0.6] }],
    ['glowy', 'Dreamy', { br: 0.08, co: -0.06, sa: 0.15, bloom: 0.5 }]];
  const lookOf = k => (LOOKS.find(q => q[0] === k) || LOOKS[0])[2];
  // the adjustments of a layer with its look folded in
  function settings(adj, look, amt) {
    const A = adj || {}, K = lookOf(look), m = look && look !== 'none' ? cl(amt == null ? 1 : +amt, 0, 1) : 0, o = {};
    for (const k of ['br', 'co', 'sa', 'wa', 'ti', 'fa', 'vi', 'sh', 'bl', 'bloom']) o[k] = (+A[k] || 0) + (+K[k] || 0) * m;
    o.split = K.split && m ? [K.split[0], K.split[1], K.split[2] * m] : null; o.tone = K.tone && m ? [K.tone[0], K.tone[1] * m] : null; return o;
  }
  const plain = S => !S || !(S.br || S.co || S.sa || S.wa || S.ti || S.fa || S.vi || S.sh || S.bl || S.bloom || S.split || S.tone);

  /* Colour adjustments in one pass over the pixels (the same sums the browser's brightness, contrast and saturate filters
     make, so pictures adjusted before look as they did), then warmth, tint, fade, a two tone wash or a single tint. */
  function adjust(im, S) {
    const d = im.data, n = d.length, lut = new Uint8ClampedArray(256), br = 1 + (S.br || 0), co = 1 + (S.co || 0), fa = cl(S.fa || 0, 0, 1);
    for (let i = 0; i < 256; i++) { let v = i * br; v = (v - 127.5) * co + 127.5; if (fa) v = v * (1 - fa * 0.55) + fa * 0.55 * 150; lut[i] = v; }
    const sa = 1 + (S.sa || 0), k = (S.wa || 0) * 0.18, ti = (S.ti || 0) * 0.14, doSat = sa !== 1, doWarm = !!k || !!ti;
    const sp = S.split, tn = S.tone, c0 = sp ? hexRgb(sp[0]) : null, c1 = sp ? hexRgb(sp[1]) : null, ct = tn ? hexRgb(tn[0]) : null;
    for (let i = 0; i < n; i += 4) { if (!d[i + 3]) continue; let r = lut[d[i]], g = lut[d[i + 1]], b = lut[d[i + 2]];
      if (doSat) { const l = 0.213 * r + 0.715 * g + 0.072 * b; r = l + (r - l) * sa; g = l + (g - l) * sa; b = l + (b - l) * sa; }
      if (doWarm) { r = r * (1 + k) + ti * 18; g = g * (1 + k * 0.25) - ti * 26; b = b * (1 - k) + ti * 18; }
      if (sp) { const l = cl((0.213 * r + 0.715 * g + 0.072 * b) / 255, 0, 1), m = sp[2], u = 1 - l; r += ((c0[0] - r) * u * u + (c1[0] - r) * l * l) * m; g += ((c0[1] - g) * u * u + (c1[1] - g) * l * l) * m; b += ((c0[2] - b) * u * u + (c1[2] - b) * l * l) * m; }
      if (tn) { const l = cl((0.213 * r + 0.715 * g + 0.072 * b) / 255, 0, 1), m = tn[1]; r += (ct[0] * l * 1.25 + 255 * l * l * 0.2 - r) * m; g += (ct[1] * l * 1.25 + 255 * l * l * 0.2 - g) * m; b += (ct[2] * l * 1.25 + 255 * l * l * 0.2 - b) * m; }
      d[i] = r; d[i + 1] = g; d[i + 2] = b; }
    return im;
  }
  // a blurred copy of a canvas: shrunk until the blur is small, blurred there, enlarged (sigma in the canvas's own pixels)
  function blurred(src, sigma) { sigma = cl(+sigma || 0, 0, 600);
    const s = cl(sigma > 2.5 ? 2.5 / sigma : 1, 0.03, 1), w = Math.max(1, Math.round(src.width * s)), h = Math.max(1, Math.round(src.height * s)), c = mk(w, h), g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h); const im = g.getImageData(0, 0, w, h), d = im.data, ch = new Float32Array(w * h);
    // colours are blurred weighted by how solid they are, so a see through edge never drags in black
    for (let i = 0; i < ch.length; i++) ch[i] = d[i * 4 + 3]; blur1(ch, w, h, sigma * s); const al = Float32Array.from(ch);
    for (let c2 = 0; c2 < 3; c2++) { for (let i = 0; i < ch.length; i++) ch[i] = d[i * 4 + c2] * d[i * 4 + 3]; blur1(ch, w, h, sigma * s); for (let i = 0; i < ch.length; i++) d[i * 4 + c2] = al[i] > 0.01 ? ch[i] / al[i] : 0; }
    for (let i = 0; i < ch.length; i++) d[i * 4 + 3] = al[i]; g.putImageData(im, 0, 0); return c;
  }
  /* Everything a picture's Colour card can do, to a canvas, in place. px: canvas pixels per picture pixel of the layer (so a
     blur of 6 is the same softness at any size it is drawn). */
  function grade(cv, S, px) {
    if (plain(S)) return cv; const w = cv.width, h = cv.height, g = cv.getContext('2d', { willReadFrequently: true });
    if (S.bl > 0.05) { const b = blurred(cv, S.bl * px); g.save(); g.globalCompositeOperation = 'copy'; g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, w, h); g.restore(); }
    if (S.sh > 0.02) { const b = blurred(cv, Math.max(0.8, 1.6 * px)), a = g.getImageData(0, 0, w, h), bc = mk(w, h), bg = bc.getContext('2d', { willReadFrequently: true }); bg.imageSmoothingQuality = 'high'; bg.drawImage(b, 0, 0, w, h); const q = bg.getImageData(0, 0, w, h).data, d = a.data, m = cl(S.sh, 0, 1.5) * 1.2;
      for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; d[i] = d[i] + (d[i] - q[i]) * m; d[i + 1] = d[i + 1] + (d[i + 1] - q[i + 1]) * m; d[i + 2] = d[i + 2] + (d[i + 2] - q[i + 2]) * m; } g.putImageData(a, 0, 0); }
    if (S.br || S.co || S.sa || S.wa || S.ti || S.fa || S.split || S.tone) { const im = g.getImageData(0, 0, w, h); adjust(im, S); g.putImageData(im, 0, 0); }
    if (S.bloom > 0.02) { const b = blurred(cv, 7 * px); g.save(); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = cl(S.bloom, 0, 1) * 0.6; g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.globalAlpha = cl(S.bloom, 0, 1) * 0.18; const t = mk(w, h), tg = t.getContext('2d'); tg.drawImage(b, 0, 0, w, h); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(cv, 0, 0); g.drawImage(t, 0, 0); g.restore(); }
    if (S.vi > 0.02) { g.save(); g.globalCompositeOperation = 'source-atop'; const r = Math.hypot(w, h) / 2, gr = g.createRadialGradient(w / 2, h / 2, r * 0.42, w / 2, h / 2, r); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + cl(S.vi, 0, 1) * 0.85 + ')'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.restore(); }
    return cv;
  }

  /* Dry brush edges: the edge is moved in and out by a noise field stretched along the stroke (the slant of the words),
     so edges go ragged and thin streaks break through near them, like paint dragged across with a stiff brush. */
  function gritty(cv, amt, k, L, ox, oy) { ox = +ox || 0; oy = +oy || 0;      // ox, oy: where the noise starts from (see makeArt), so the same edges come out whatever room is left round the drawing
    const w = cv.width, h = cv.height; if (w * h > 9e6) return; const g = cv.getContext('2d', { willReadFrequently: true }), src = g.getImageData(0, 0, w, h), d = src.data;
    const r = Math.max(1.5, (L.k === 'text' ? (+L.size || 100) * 0.05 : Math.min(L.w, L.h) * 0.07) * k * (0.4 + amt)), b = new Float32Array(w * h); for (let i = 0; i < b.length; i++) b[i] = d[i * 4 + 3]; blur1(b, w, h, r);
    let seed = 0; const sid = String(L.seed != null ? L.seed : L.id || 'g'); for (let i = 0; i < sid.length; i++) seed = (seed * 31 + sid.charCodeAt(i)) | 0;
    const hash = (x, y) => { let n = (x * 374761393 + y * 668265263 + seed * 2654435761) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v; };
    const sk = Math.tan((+L.slant || 0) * Math.PI / 180), sc = (L.k === 'text' ? (+L.size || 100) / 200 : Math.min(L.w, L.h) / 150) * k, sx = 1 / (60 * sc), sy = 1 / (3.2 * sc), s2 = 1 / (14 * sc);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, a = d[i + 3]; if (!a) continue; const bb = b[y * w + x] / 255; if (bb > 0.985) continue;
      const yy = y - oy, xx = x - ox + yy * sk, n = vn(xx * sx, yy * sy) * 0.65 + vn(xx * s2, yy * s2) * 0.35, edge = 1 - Math.abs(bb - 0.5) * 2, t = bb + (n - 0.5) * amt * 2.3 * (0.3 + edge);
      d[i + 3] = Math.round(a * Math.max(0, Math.min(1, (t - 0.42) * 7))); }
    g.putImageData(src, 0, 0);
  }
  return { mk, cl, hexRgb, rgbHex, edt, blur1, sigmaOf, halo, LOOKS, lookOf, settings, plain, adjust, blurred, grade, gritty };
})();
