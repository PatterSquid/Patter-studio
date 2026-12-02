/* Words for the Thumbnail tab: laying lines out (every line stretched to the box, or wrapped to it, or as typed), drawing
   them (outlines, 3D depth, slant, a fade between two colours, hollow letters, echoes, a colour split, words bent round an
   arc, and a colour of its own for any run of letters), and the sums the editor needs to type straight onto the picture:
   where the caret stands for a place in the text, which place a point on the picture is, and the boxes of a selection.
   A text layer: text, font, size, weight, italic, cols (a colour a line), marks ([[from, to, colour]] over the text as
   typed), align, lh, ls, upper, fit, wrap, stroke, stroke2, depth { d, c }, slant, fill2 (fade to this colour), hollow,
   echo { on, n, x, y, o, c }, split { on, d, c1, c2 }, curve (-100..100), box { on, c, pad, r, op }. */
const ThumbText = (() => {
  const cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const FONTS = [
    ['Oswald', 700, 'g'], ['Anton', 400, 'g'], ['Bebas Neue', 400, 'g'], ['Archivo Black', 400, 'g'], ['Roboto Condensed', 900, 'g'], ['Barlow Condensed', 800, 'g'], ['Montserrat', 900, 'g'], ['Poppins', 900, 'g'],
    ['Rubik', 900, 'g'], ['Bangers', 400, 'g'], ['Luckiest Guy', 400, 'g'], ['Permanent Marker', 400, 'g'], ['Bowlby One', 400, 'g'], ['Black Ops One', 400, 'g'],
    ['Big Shoulders', 700, 'b'], ['Erica One', 400, 'b'], ['Boldonse', 400, 'b'], ['Bricolage Grotesque', 700, 'b'], ['Impact', 400, 's'], ['Arial Black', 900, 's']];
  const lib = () => typeof FontLib !== 'undefined' ? FontLib : null;
  const weightOf = f => { const x = FONTS.find(q => q[0] === f); return x ? x[1] : (lib() && lib().has(f)) ? lib().near(f, 700) : 700; };
  // a library font is loaded the first time it is drawn; the picture draws again when it arrives
  const want = L => { const F = lib(); if (F && F.has(L.font)) { const w = L.weight || weightOf(L.font); if (!F.isReady(L.font, w, L.italic)) F.ensure(L.font, w, L.italic); } };
  const fontStr = (L, size) => (L.italic ? 'italic ' : '') + (L.weight || weightOf(L.font)) + ' ' + Math.max(1, size) + 'px "' + (L.font || 'Oswald') + '", "Arial Black", Impact, sans-serif';
  // capitals letter for letter, so a place in the text as typed is the same place in the text as shown
  const up = s => { let o = ''; for (const ch of s) { const u = ch.toUpperCase(); o += u.length === ch.length ? u : ch; } return o; };
  const shown = L => { const s = String(L.text == null ? '' : L.text); return L.upper ? up(s) : s; };
  const padOf = L => { const B = L.box || {}; return B.on ? +B.pad || 0 : 0; };

  /* The lines of a piece of text are measured once for each wording, font and size and kept (and again when its font
     arrives): dragging anything redraws on every move. */
  const laid = new Map();
  function layout(g, L) {
    want(L); let lk = null;
    try { lk = [L.text, L.upper ? 1 : 0, L.ls || 0, L.size, L.fit ? 1 : 0, L.wrap ? 1 : 0, L.w, padOf(L), L.lh, fontStr(L, 100), typeof E !== 'undefined' ? E.fontVersion || 0 : 0, lib() ? lib().version : 0, typeof document !== 'undefined' && document.fonts && document.fonts.check ? document.fonts.check(fontStr(L, 40)) : 0].join('\u0001'); } catch (e) { lk = null; }
    if (lk != null) { const hit = laid.get(lk); if (hit) return hit; }
    const res = layout0(g, L); if (lk != null) { if (laid.size > 500) laid.clear(); laid.set(lk, res); } return res;
  }
  function layout0(g, L) {
    const disp = shown(L), pad = padOf(L), inner = Math.max(10, (+L.w || 100) - pad * 2), base = +L.size || 100, out = []; let y = 0;
    g.letterSpacing = (L.ls || 0) + 'px'; g.font = fontStr(L, base); const mH = g.measureText('H'), ascH = mH.actualBoundingBoxAscent || base * 0.72;
    // paragraphs as typed, each cut into lines that fit the box when wrapping is on
    const segs = []; let a = 0; for (let i = 0; i <= disp.length; i++) if (i === disp.length || disp[i] === '\n') { segs.push([a, i]); a = i + 1; }
    const lines = [];
    for (const [pa, pb] of segs) {
      if (!(L.wrap && !L.fit) || pb - pa < 2) { lines.push([pa, pb]); continue; }
      let la = pa, lastSp = -1; g.font = fontStr(L, base);
      for (let i = pa; i <= pb; i++) { if (i < pb && disp[i] !== ' ') continue;
        if (g.measureText(disp.slice(la, i)).width > inner && lastSp > la) { lines.push([la, lastSp]); la = lastSp + 1; while (la < i && disp[la] === ' ') la++; }
        lastSp = i; }
      lines.push([la, pb]);
    }
    for (const [sa, sb] of lines) { const s = disp.slice(sa, sb); let size = base; g.font = fontStr(L, size); let w = g.measureText(s || ' ').width;
      if (L.fit && s.trim()) { size = size * inner / Math.max(1, w); size = Math.min(size, base * 3); g.font = fontStr(L, size); w = g.measureText(s).width; }
      const m = g.measureText(s || 'H'), asc0 = m.actualBoundingBoxAscent || size * 0.72, desc = m.actualBoundingBoxDescent || size * 0.05, asc = L.fit ? asc0 : Math.max(asc0, ascH * size / base), cap = L.fit ? asc + desc : size;
      out.push({ s, a: sa, b: sb, size, w: s ? w : 0, asc, desc, y, hgt: cap, xs: null }); y += cap + (L.lh != null ? (L.lh - 1) * size : 0) + (L.fit ? size * 0.08 : size * 0.18); }
    const total = out.length ? out[out.length - 1].y + out[out.length - 1].hgt : 0; return { lines: out, total, pad, wmax: out.reduce((m2, q) => Math.max(m2, q.w), 1) };
  }
  // where each letter of a line starts, from the line's left end (measured once a line)
  function xsOf(g, L, q) { if (q.xs) return q.xs; g.font = fontStr(L, q.size); g.letterSpacing = (L.ls || 0) + 'px'; const n = q.s.length, xs = new Float32Array(n + 1); for (let i = 1; i <= n; i++) xs[i] = g.measureText(q.s.slice(0, i)).width; q.xs = xs; return xs; }
  const leftOf = (L, T, q) => { const al = L.align || 'center'; return al === 'left' ? -L.w / 2 + T.pad : al === 'right' ? L.w / 2 - T.pad - q.w : -q.w / 2; };
  const colsOf = L => Array.isArray(L.cols) && L.cols.length ? L.cols : ['#ffffff'];
  // the runs of one colour along a line: [[from, to, colour]] in the line's own letters
  function runs(L, q, base) { const M = Array.isArray(L.marks) ? L.marks.filter(m => Array.isArray(m)) : []; let cuts = null;
    for (const m of M) { if (!m || !(m[1] > q.a) || !(m[0] < q.b) || !m[2]) continue; (cuts || (cuts = [])).push([Math.max(m[0], q.a) - q.a, Math.min(m[1], q.b) - q.a, m[2]]); }
    if (!cuts) return null; cuts.sort((x, y) => x[0] - y[0]); const out = []; let at = 0, n = q.s.length;
    for (const c of cuts) { const a = Math.max(c[0], at); if (a > at) out.push([at, a, base]); if (c[1] > a) { out.push([a, c[1], c[2]]); at = c[1]; } } if (at < n) out.push([at, n, base]); return out; }

  // how much room the look needs round the words (so nothing is cut off the layer's own picture)
  const DEPTH_MAX = 200;      // the 3D depth is drawn a copy every pixel and a half: never more than this far
  function margin(L) { const S1 = L.stroke || {}, S2 = L.stroke2 || {}, D = L.depth || {}, Ec = L.echo || {}, Sp = L.split || {};
    return 2 * ((+S1.w || 0) + (+S2.w || 0)) + (+L.size || 100) * (L.curve ? 0.7 : 0.4) + (+D.d || 0) * 1.2 + (Ec.on ? (Math.abs(+Ec.x || 0) + Math.abs(+Ec.y || 0)) * (+Ec.n || 2) : 0) + (Sp.on ? Math.abs(+Sp.d || 0) * 2 : 0) + Math.abs(Math.tan((+L.slant || 0) * Math.PI / 180)) * (+L.size || 100) * 0.5; }

  /* Draws the words about 0, 0 and returns the height of the block. measureOnly: just the height. flat: an arc is left
     out (while typing on the picture the words are straight). */
  function draw(g, L, measureOnly, flat) {
    const T = layout(g, L), B = L.box || {}, pad = T.pad, curved = !flat && +L.curve && T.lines.length ? arc(g, L, T) : null;
    const H2 = curved ? curved.h + pad * 2 : T.total + pad * 2; if (measureOnly) return H2;
    const top = -H2 / 2 + pad, al = L.align || 'center'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.miterLimit = 2;
    if (B.on) { g.save(); g.globalAlpha *= B.op == null ? 1 : +B.op; g.fillStyle = B.c || '#e8322c'; const bw = L.fit ? L.w : (curved ? curved.w : T.wmax) + pad * 2, bx = curved ? -bw / 2 : al === 'left' ? -L.w / 2 : al === 'right' ? L.w / 2 - bw : -bw / 2; rr(g, bx, -H2 / 2, bw, H2, +B.r || 0); g.fill(); g.restore(); }
    const cols = colsOf(L), sk = curved ? 0 : Math.tan((+L.slant || 0) * Math.PI / 180), S2 = L.stroke2 || {}, S1 = L.stroke || {}, D = L.depth || {}, Ec = L.echo || {}, Sp = L.split || {};
    // one pass over the lines: fn(line, its number, x of its left end, y of its baseline, draw(text, x, y, how))
    const pass = (fn, ox, oy) => { ox = ox || 0; oy = oy || 0;
      if (curved) { curved.each((q, i, ch, x, y, rot, j) => { g.save(); g.translate(x + ox, y - curved.cy + oy); g.rotate(rot); g.font = fontStr(L, q.size); fn(q, i, ch.x0, 0, ch.s, j); g.restore(); }); return; }
      T.lines.forEach((q, i) => { g.font = fontStr(L, q.size); g.letterSpacing = (L.ls || 0) + 'px'; const y = top + q.y + q.asc, x = leftOf(L, T, q); g.save();
        if (sk) { g.translate(0, y - q.asc * 0.4); g.transform(1, 0, -sk, 1, 0, 0); g.translate(0, -(y - q.asc * 0.4)); } if (ox || oy) g.translate(ox, oy); fn(q, i, x, y, q.s, 0); g.restore(); }); };
    const baseCol = i => cols[Math.min(i, cols.length - 1)];
    if (curved) g.letterSpacing = '0px';
    const dd = cl(+D.d || 0, 0, DEPTH_MAX); if (dd > 0) { const n = Math.ceil(dd / 1.5); for (let k = n; k >= 1; k--) { const o = dd * k / n; pass((q, i, x, y, s) => { const ow = 2 * ((+S1.w || 0) + (+S2.w || 0)); if (ow > 0) { g.strokeStyle = (+S2.w > 0 ? S2.c : S1.c) || '#000'; g.lineWidth = ow; g.strokeText(s, x, y); } g.fillStyle = D.c || '#7a0d0d'; g.fillText(s, x, y); }, o * 0.45, o); } }
    if (Ec.on) { const n = cl(Math.round(+Ec.n || 2), 1, 6); for (let k = n; k >= 1; k--) pass((q, i, x, y, s) => { g.globalAlpha *= Math.pow(cl(Ec.o == null ? 0.5 : +Ec.o, 0.05, 1), k); g.fillStyle = Ec.c || baseCol(i); g.fillText(s, x, y); }, (+Ec.x || 0) * k, (+Ec.y || 0) * k); }
    if (+S2.w > 0) pass((q, i, x, y, s) => { g.strokeStyle = S2.c || '#fff'; g.lineWidth = (2 * (+S1.w || 0) + 2 * +S2.w); g.strokeText(s, x, y); });
    if (+S1.w > 0) pass((q, i, x, y, s) => { g.strokeStyle = S1.c || '#000'; g.lineWidth = 2 * +S1.w; g.strokeText(s, x, y); });
    if (Sp.on) { const d = +Sp.d || 6; pass((q, i, x, y, s) => { g.fillStyle = Sp.c1 || '#00e5ff'; g.fillText(s, x, y); }, -d, -d * 0.3); pass((q, i, x, y, s) => { g.fillStyle = Sp.c2 || '#ff2bd6'; g.fillText(s, x, y); }, d, d * 0.3); }
    if (L.hollow) { g.save(); g.globalCompositeOperation = 'destination-out'; pass((q, i, x, y, s) => { g.fillStyle = '#000'; g.fillText(s, x, y); }); g.restore(); return H2; }
    pass((q, i, x, y, s, j) => { let f = baseCol(i);
      if (L.fill2) { const a = ((L.gang == null ? 90 : +L.gang) % 360) * Math.PI / 180, hh = (q.asc + q.desc) / 2, cy = y - q.asc + hh, hw = (curved ? g.measureText(s).width : q.w) / 2, cx = x + hw, dx = Math.cos(a) * hw, dy = Math.sin(a) * hh, gr = g.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy); gr.addColorStop(0, f); gr.addColorStop(1, L.fill2); f = gr; }
      if (curved) { const mc = markAt(L, q.a + j); g.fillStyle = mc || f; g.fillText(s, x, y); return; }
      const R = runs(L, q, f); if (!R) { g.fillStyle = f; g.fillText(s, x, y); return; }
      const xs = xsOf(g, L, q); for (const [a, b, c] of R) { g.fillStyle = c; g.fillText(s.slice(a, b), x + xs[a], y); } });
    return H2;
  }
  const markAt = (L, idx) => { const M = Array.isArray(L.marks) ? L.marks : []; for (const m of M) if (m && idx >= m[0] && idx < m[1]) return m[2]; return null; };
  /* Words round an arc. curve 100 is a full ring bowing up, -100 a full ring bowing down. Each letter stands on the arc
     of its own line (the lines share a centre), turned to it, and is spaced along a ring part of the way up the letters
     (rm): spaced along the ring they stand on, the tops of letters bowing down ran into each other. */
  function arc(g, L, T) {
    const c = cl(+L.curve || 0, -100, 100), th = Math.abs(c) / 100 * Math.PI * 2, Wm = Math.max(10, T.wmax), R = Math.max(Wm / th, Wm / (Math.PI * 2) * 1.02 + T.total), upw = c > 0, mid = T.total / 2;
    const items = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    T.lines.forEach((q, i) => { g.font = fontStr(L, q.size); g.letterSpacing = '0px'; const yb = q.y + q.asc - mid, r = Math.max(q.size * 0.6, upw ? R - yb : R + yb), rm = Math.max(q.size * 0.45, upw ? r + q.asc * 0.25 : r - q.asc * 0.6), ls = +L.ls || 0; let x = 0, j = 0; const chars = Array.from(q.s), ws = chars.map(ch => g.measureText(ch).width + ls), tot = ws.reduce((a, b) => a + b, 0);
      chars.forEach((ch, n) => { const u = x + ws[n] / 2 - tot / 2, ph = u / rm, px = r * Math.sin(ph), py = upw ? R - r * Math.cos(ph) : -R + r * Math.cos(ph), rot = upw ? ph : -ph;
        items.push({ q, i, s: ch, x0: -(ws[n] - ls) / 2, x: px, y: py, rot, j }); const e = q.size * 0.75; x0 = Math.min(x0, px - e); x1 = Math.max(x1, px + e); y0 = Math.min(y0, py - q.asc - 4); y1 = Math.max(y1, py + q.desc + q.size * 0.25); x += ws[n]; j += ch.length; }); });
    if (!items.length) return null; return { h: y1 - y0, w: x1 - x0, cy: (y0 + y1) / 2, each: fn => items.forEach(it => fn(it.q, it.i, it, it.x, it.y, it.rot, it.j)) };
  }
  function rr(g, x, y, w, h, r) { w = Math.abs(w) || 0; h = Math.abs(h) || 0; r = Math.max(0, Math.min(+r || 0, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  /* ---------- typing on the picture ---------- */
  // the line a place in the text belongs to (the end of a line is still that line)
  function lineOf(T, idx) { const Ls = T.lines; for (let i = 0; i < Ls.length; i++) if (idx <= Ls[i].b) return i; return Ls.length - 1; }
  // the caret for a place in the text, in the layer's own space (about its middle): a line from [x0, y0] to [x1, y1]
  function caret(g, L, idx) { const T = layout(g, L); if (!T.lines.length) return null; const H2 = T.total + T.pad * 2, top = -H2 / 2 + T.pad, i = lineOf(T, idx), q = T.lines[i], xs = xsOf(g, L, q), k = cl(idx - q.a, 0, q.s.length);
    const x = leftOf(L, T, q) + xs[k], ya = top + q.y - q.size * 0.06, yb = top + q.y + q.asc + Math.max(q.desc, q.size * 0.12), sk = Math.tan((+L.slant || 0) * Math.PI / 180), py = top + q.y + q.asc - q.asc * 0.4;
    return { x0: x - sk * (ya - py), y0: ya, x1: x - sk * (yb - py), y1: yb, line: i }; }
  // the place in the text nearest a point (in the layer's own space)
  function indexAt(g, L, px, py) { const T = layout(g, L); if (!T.lines.length) return 0; const H2 = T.total + T.pad * 2, top = -H2 / 2 + T.pad; let best = 0, bd = 1e9;
    T.lines.forEach((q, i) => { const c = top + q.y + q.hgt / 2, d = Math.abs(py - c); if (d < bd) { bd = d; best = i; } });
    const q = T.lines[best], xs = xsOf(g, L, q), sk = Math.tan((+L.slant || 0) * Math.PI / 180), piv = top + q.y + q.asc - q.asc * 0.4, x = px + sk * (py - piv) - leftOf(L, T, q); let k = 0; while (k < q.s.length && (xs[k] + xs[k + 1]) / 2 < x) k++; return q.a + k; }
  // the boxes of a selection, each four corners in the layer's own space
  function selBoxes(g, L, a, b) { if (a > b) { const t = a; a = b; b = t; } const T = layout(g, L), out = []; if (!T.lines.length || a === b) return out; const H2 = T.total + T.pad * 2, top = -H2 / 2 + T.pad, sk = Math.tan((+L.slant || 0) * Math.PI / 180);
    T.lines.forEach(q => { if (b < q.a || a > q.b) return; const xs = xsOf(g, L, q), ka = cl(a - q.a, 0, q.s.length), kb = cl(b - q.a, 0, q.s.length), lx = leftOf(L, T, q); let xa = lx + xs[ka], xb = lx + xs[kb]; if (b > q.b) xb += q.size * 0.25; if (xb - xa < 0.5) return;
      const ya = top + q.y - q.size * 0.06, yb = top + q.y + q.asc + Math.max(q.desc, q.size * 0.12), piv = top + q.y + q.asc - q.asc * 0.4, sa = -sk * (ya - piv), sb = -sk * (yb - piv); out.push([[xa + sa, ya], [xb + sa, ya], [xb + sb, yb], [xa + sb, yb]]); });
    return out; }
  // up or down a line from a place, keeping as near the same way along as it can
  function vertical(g, L, idx, dir) { const T = layout(g, L), i = lineOf(T, idx), j = i + dir; if (j < 0) return 0; if (j >= T.lines.length) return String(L.text || '').length; const c = caret(g, L, idx), q = T.lines[j], H2 = T.total + T.pad * 2, top = -H2 / 2 + T.pad; return indexAt(g, L, (c.x0 + c.x1) / 2, top + q.y + q.hgt / 2); }
  const wordAt = (text, idx) => { const s = String(text || ''); let a = idx, b = idx; while (a > 0 && /\S/.test(s[a - 1])) a--; while (b < s.length && /\S/.test(s[b])) b++; return [a, b]; };

  /* ---------- colours on runs of letters ---------- */
  // the marks after the text changed from one wording to another (typing, deleting, pasting anywhere)
  function shiftMarks(marks, old, neu) { if (!Array.isArray(marks) || !marks.length) return Array.isArray(marks) ? marks : []; marks = marks.filter(q => Array.isArray(q)); old = String(old == null ? '' : old); neu = String(neu == null ? '' : neu); let p = 0; const n0 = old.length, n1 = neu.length, m = Math.min(n0, n1); while (p < m && old[p] === neu[p]) p++; let s = 0; while (s < m - p && old[n0 - 1 - s] === neu[n1 - 1 - s]) s++;
    const cutEnd = n0 - s, grow = n1 - n0, map = (i, end) => i <= p ? i : i >= cutEnd ? i + grow : (end ? p + Math.max(0, n1 - s - p) : p);
    return tidy(marks.map(q => [map(q[0], false), map(q[1], true), q[2]])); }
  const tidy = marks => { const out = []; marks.filter(q => q && q[1] > q[0] && q[2]).sort((x, y) => x[0] - y[0]).forEach(q => { const l = out[out.length - 1]; if (l && l[2] === q[2] && l[1] >= q[0]) l[1] = Math.max(l[1], q[1]); else out.push([q[0], q[1], q[2]]); }); return out; };
  // one colour over a run (colour null takes marks off it)
  function setMark(marks, a, b, colour) { if (a > b) { const t = a; a = b; b = t; } const out = []; (Array.isArray(marks) ? marks : []).forEach(q => { if (!q) return; if (q[1] <= a || q[0] >= b) { out.push(q.slice()); return; } if (q[0] < a) out.push([q[0], a, q[2]]); if (q[1] > b) out.push([b, q[1], q[2]]); }); if (colour && b > a) out.push([a, b, colour]); return tidy(out); }
  return { FONTS, weightOf, want, fontStr, shown, layout, draw, margin, caret, indexAt, selBoxes, vertical, wordAt, lineOf, shiftMarks, setMark, markAt, rr, colsOf };
})();
