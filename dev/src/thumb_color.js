/* The colour picker of the Thumbnail tab: a square to pick the shade in, a strip for the colour, the code to type, a
   dropper that takes a colour from anywhere on the screen, the colours already in the thumbnail, his own saved colours and
   the ones used lately. It opens beside the swatch that was pressed and closes on a press anywhere else or Escape.
   ThumbColor.chip(value, { onInput, onChange, doc }) makes a swatch button; doc() gives the colours in the thumbnail. */
const ThumbColor = (() => {
  const cl = (v, a, b) => v < a ? a : v > b ? b : v, LS = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const norm = h => { const s = String(h || '').trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase(); if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + s.slice(1).replace(/./g, '$&$&')).toLowerCase(); return null; };
  const toHsv = hex => { const n = parseInt((norm(hex) || '#ffffff').slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; } return [h, mx ? d / mx : 0, mx]; };
  const toHex = (h, s, v) => { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return '#' + [f(5), f(3), f(1)].map(x => Math.round(cl(x, 0, 1) * 255).toString(16).padStart(2, '0')).join(''); };
  const BASE = ['#ffffff', '#000000', '#e8322c', '#ff3b30', '#ffd21f', '#ffe14d', '#f5821f', '#2ecc40', '#7cff4d', '#1d5bbd', '#4cc3ff', '#8e44ad', '#ff2d55', '#f4eedf', '#111111', '#6b7a90'];
  let pop = null, cur = null;
  function close(commit) { if (!pop) return; const c = cur; pop.remove(); pop = null; cur = null; document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true);
    if (c) { if (c.anchor) c.anchor.classList.remove('open'); if (commit !== false && c.val !== c.first) { const r = LS('patter-thumb-cols').filter(x => x !== c.val); r.unshift(c.val); put('patter-thumb-cols', r.slice(0, 14)); if (c.o.onChange) c.o.onChange(c.val); } } }
  const away = e => { if (pop && !pop.contains(e.target) && !(cur && cur.anchor && cur.anchor.contains(e.target))) close(); };
  const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
  function open(anchor, value, o = {}) {
    if (pop && cur && cur.anchor === anchor) { close(); return; } close();
    const H = UI.H, first = norm(value) || '#ffffff'; let [h, s, v] = toHsv(first); cur = { anchor, o, val: first, first }; if (anchor) anchor.classList.add('open');
    const sq = H('div', { className: 'tc-sq' }, H('i', {})), hue = H('div', { className: 'tc-hue' }, H('i', {})), hex = H('input', { type: 'text', className: 'tc-hex', maxLength: 7, spellcheck: false, 'aria-label': 'Colour code' }), sw = H('span', { className: 'tc-now' });
    const lists = H('div', { className: 'tc-lists' });
    const show = (fromHex) => { const c = toHex(h, s, v); cur.val = c; sq.style.background = 'linear-gradient(to top,#000,rgba(0,0,0,0)),linear-gradient(to right,#fff,' + toHex(h, 1, 1) + ')'; sq.firstChild.style.left = s * 100 + '%'; sq.firstChild.style.top = (1 - v) * 100 + '%'; hue.firstChild.style.left = h / 360 * 100 + '%'; sw.style.background = c; if (!fromHex) hex.value = c.toUpperCase(); if (anchor && anchor.firstChild && anchor.firstChild.style) anchor.firstChild.style.background = c; };
    const live = () => { show(); if (o.onInput) o.onInput(cur.val); };
    const set = c => { const n = norm(c); if (!n) return; [h, s, v] = toHsv(n); live(); };
    const drag = (el, fn) => el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); const mv = ev => { const r = el.getBoundingClientRect(); fn(cl((ev.clientX - r.left) / r.width, 0, 1), cl((ev.clientY - r.top) / r.height, 0, 1)); live(); }; mv(e); el.onpointermove = mv; el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; }; });
    drag(sq, (x, y) => { s = x; v = 1 - y; }); drag(hue, x => { h = x * 359.9; });
    hex.addEventListener('input', () => { const n = norm(hex.value); if (n) { [h, s, v] = toHsv(n); show(true); if (o.onInput) o.onInput(cur.val); } }); hex.addEventListener('keydown', e => { if (e.key === 'Enter') close(); e.stopPropagation(); });
    const row = (title, cols, extra, remove) => { if (!cols.length && !extra) return; const r = H('div', { className: 'tc-row' });
      cols.forEach(c => { const b = H('button', { type: 'button', className: 'tc-sw', title: c.toUpperCase() + (remove ? ' (right click takes it out)' : ''), style: 'background:' + c, on: { click: () => set(c) } }); if (remove) b.addEventListener('contextmenu', e => { e.preventDefault(); remove(c); }); r.append(b); });
      if (extra) r.append(extra); lists.append(H('span', { className: 'tc-h', textContent: title }), r); };
    const fill = () => { lists.innerHTML = ''; const doc = [...new Set(((o.doc && o.doc()) || []).map(norm).filter(Boolean))].slice(0, 16), mine = LS('patter-thumb-pal').map(norm).filter(Boolean);
      row('In this thumbnail', doc);
      row('My colours', mine, H('button', { type: 'button', className: 'tc-sw tc-add', title: 'Keep this colour in My colours', textContent: '+', on: { click: () => { const m = LS('patter-thumb-pal').filter(x => x !== cur.val); m.unshift(cur.val); put('patter-thumb-pal', m.slice(0, 24)); fill(); } } }), c => { put('patter-thumb-pal', LS('patter-thumb-pal').filter(x => norm(x) !== c)); fill(); });
      row('Used lately', LS('patter-thumb-cols').map(norm).filter(Boolean).slice(0, 14)); row('Colours', BASE); };
    const tools = H('div', { className: 'tc-tools' }, sw, hex, typeof window.EyeDropper === 'function' ? H('button', { type: 'button', className: 'tc-drop', title: 'Pick a colour from anywhere on the screen', 'aria-label': 'Pick a colour from the screen', innerHTML: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l4 4M12 8l-8.5 8.5V20H7l8.5-8.5M16 4a2.1 2.1 0 013 0l1 1a2.1 2.1 0 010 3l-2.5 2.5-4-4z"/></svg>', on: { click: async () => { try { const r = await new window.EyeDropper().open(); if (r && r.sRGBHex) set(r.sRGBHex); } catch (e) { } } } }) : '');
    pop = H('div', { className: 'tc-pop', role: 'dialog', 'aria-label': o.title || 'Colour' }, sq, hue, tools, lists); document.body.append(pop); fill(); show();
    const r = anchor ? anchor.getBoundingClientRect() : { left: 200, bottom: 200, top: 200, right: 240 }, pw = pop.offsetWidth, ph = pop.offsetHeight; let x = r.right - pw, y = r.bottom + 6; if (x < 8) x = Math.min(r.left, innerWidth - pw - 8); if (y + ph > innerHeight - 8) y = Math.max(8, r.top - ph - 6); if (x + pw > innerWidth - 8) x = innerWidth - pw - 8; pop.style.left = Math.max(8, x) + 'px'; pop.style.top = y + 'px';
    setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc, true); }, 0);
  }
  // a swatch that opens the picker
  function chip(value, o = {}) { const b = UI.H('button', { type: 'button', className: 'tc-chip' + (o.cls ? ' ' + o.cls : ''), title: o.title || 'Change the colour', 'aria-label': o.title || 'Colour' }, UI.H('i', { style: 'background:' + (norm(value) || '#ffffff') })); b.addEventListener('click', () => open(b, o.get ? o.get() : value, o)); return b; }
  return { open, close, chip, norm, BASE, isOpen: () => !!pop };
})();
