"""Damaged thumbnails: a thumbnail with every kind of layer and every setting the editor can make, with one to four values
swapped for junk each time (missing, null, not a number, huge, the wrong type, an empty list), then drawn the way an
export draws it, the way the editor draws it (kept sprites, quick and settled), measured, hit tested, and opened in the
editor with each layer chosen so every panel is built from it. Nothing may throw, hang or take seconds. Each case runs
on its own so one that hangs is named (the page is opened again and the rest carry on).
python3 tests/thumb_damaged.py [cases=120] [repair=1] [seed=11] [port=8765]   (repair: mended by Repair.clip first, as loading does)"""
import asyncio, sys, json
from playwright.async_api import async_playwright
N = int(sys.argv[1]) if len(sys.argv) > 1 else 120; REPAIR = (sys.argv[2] if len(sys.argv) > 2 else '1') == '1'; SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 11; PORT = sys.argv[4] if len(sys.argv) > 4 else '8765'
SETUP = r"""async () => {
  const C = ThumbCore, TT = ThumbText, pic = async (w, h, hue, alpha) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!alpha) { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'hsl(' + hue + ',70%,45%)'); gr.addColorStop(1, 'hsl(' + (hue + 80) + ',70%,25%)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); } g.fillStyle = alpha ? '#fff' : '#f2c89b'; g.beginPath(); g.ellipse(w / 2, h * 0.55, w * 0.28, h * 0.4, 0, 0, 7); g.fill();
    const b = await new Promise(r => c.toBlob(r, 'image/png')), m = await CutMedia.importFile(new File([b], 'd' + hue + '.png', { type: 'image/png' }), null, { builtin: true }); await CutMedia.bitmap(m.id); return m.id; };
  const a1 = await pic(640, 360, 20), mask = await pic(640, 360, 0, true), fg = await pic(640, 360, 20), a2 = await pic(300, 400, 200);
  const whole = () => ({ v: 1, fmt: '16:9', bg: C.BG0 ? Object.assign(C.BG0(), { k: 'image', asset: a2, blur: 6, dim: 0.3 }) : { k: 'colour', c1: '#000' }, layers: [
    C.newImage({ id: 'i1', asset: a1, cut: { mask, fg, on: true }, x: 400, y: 380, w: 620, h: 349, outline: { on: true, c: '#ffffff', w: 12 }, edge: { feather: 4, shrink: 2 }, adj: { br: 0.1, co: 0.2, sa: 0.3, wa: 0.2, ti: 0.1, fa: 0.1, vi: 0.3, sh: 0.4, bl: 2 }, look: 'punchy', lookAmt: 0.8, shadow: { on: true, c: '#000000', b: 30, x: 4, y: 10, o: 0.6 }, glow: { on: true, c: '#4cc3ff', b: 30 }, group: 'g1' }),
    C.newImage({ id: 'i2', asset: a2, x: 1050, y: 200, w: 260, h: 260, frame: { k: 'circle', r: 0.2 }, crop: { l: 0.1, t: 0.1, r: 0.1, b: 0.2 }, outline: { on: true, c: '#ffe14d', w: 8 }, rot: 8, flipH: true, op: 0.9 }),
    C.newImage({ id: 'i3', x: 1100, y: 560, w: 240, h: 200, slot: true, autoCut: true }),
    C.newText({ id: 't1', text: 'THEY\nLIED to you', cols: ['#ffffff', '#ffe14d'], fit: true, size: 150, x: 380, y: 200, w: 520, stroke: { w: 10, c: '#000000' }, stroke2: { w: 6, c: '#ffffff' }, depth: { d: 8, c: '#7a0d0d' }, marks: [[5, 9, '#ff3b30']], shadow: { on: true, c: '#000000', b: 0, x: 6, y: 6, o: 0.9 }, group: 'g1' }),
    C.newText({ id: 't2', text: 'round the bend', upper: false, font: 'Oswald', size: 60, x: 900, y: 420, w: 420, curve: 40, echo: { on: true, n: 3, x: 5, y: 5, o: 0.5, c: '' }, split: { on: true, d: 5, c1: '#00e5ff', c2: '#ff2bd6' }, fill2: '#ff9d00', gang: 45, ls: 2, lh: 1.1 }),
    C.newText({ id: 't3', text: 'A longer line of words that wraps inside its box', upper: false, wrap: true, size: 40, x: 300, y: 620, w: 420, slant: 10, grit: 0.5, hollow: true, stroke: { w: 3, c: '#ffffff' }, box: { on: true, c: '#e8322c', pad: 14, r: 8, op: 0.9 }, italic: true, weight: 700, align: 'left', rot: -4 }),
    C.newShape({ id: 's1', shape: 'carrow', x: 700, y: 560, w: 260, h: 190, fill: '#e8322c', stroke: '#ffffff', sw: 7, depth: 8, depthC: '#7a0d0d', thick: 0.2, bend: 0.5, shine: true, fill2: '#7a0d0d', rough: 0.3, seed: 4, tail: 0.3, grit: 0.3 }),
    C.newShape({ id: 's2', shape: 'pen', x: 900, y: 640, w: 240, h: 90, fill: '#ffe14d', pts: [[-0.5, -0.3], [-0.2, 0.3], [0.1, 0.1], [0.5, -0.4]], pw: 12, head: true, taper: true, sw: 0 }),
    C.newShape({ id: 's3', shape: 'bubble', x: 1120, y: 80, w: 220, h: 120, fill: '#ffffff', stroke: '#000000', sw: 5, r: 20, tail: 0.4, glow: { on: true, c: '#ffffff', b: 20 } }),
    C.newShape({ id: 's4', shape: 'blob', x: 120, y: 620, w: 160, h: 140, fill: '#1f5fbf', seed: 9, lock: true, hide: false })] });
  const paths = o => { const L = []; const w = (v, p) => { if (p.length) L.push(p); if (v && typeof v === 'object' && p.length < 6) for (const k of Object.keys(v)) w(v[k], p.concat(k)); }; w(o, []); return L; };
  const junk = (v, R) => { const r = R(); if (r < 0.14) return undefined; if (r < 0.26) return null; if (r < 0.36) return typeof v === 'number' ? NaN : ''; if (r < 0.46) return typeof v === 'number' ? -1e6 : 'x'; if (r < 0.56) return Array.isArray(v) ? [] : {}; if (r < 0.66) return typeof v === 'string' ? 12 : '12'; if (r < 0.76) return typeof v === 'number' ? 1e9 : []; if (r < 0.86) return Array.isArray(v) ? [null] : true; if (r < 0.93) return typeof v === 'number' ? Infinity : 0; return 'Ach 💥 <b>'; };
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d', { willReadFrequently: true });
  // the same case every time for the same number: made from its own seed
  const make = (i, seed0) => { let seed = (seed0 * 7919 + i * 104729) % 2147483647 || 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const cfg = whole(), ps = paths(cfg), nm = 1 + Math.floor(R() * 4), what = [];
    for (let j = 0; j < nm; j++) { const p = ps[Math.floor(R() * ps.length)]; let o = cfg; for (let q = 0; q < p.length - 1; q++) o = o && o[p[q]]; if (!o || typeof o !== 'object') continue; const last = p[p.length - 1], nv = junk(o[last], R); if (nv === undefined) delete o[last]; else o[last] = nv; what.push(p.join('.') + '=' + String(nv).slice(0, 10)); } return { cfg, what }; };
  window.__dmg = { what: (i, seed0) => make(i, seed0).what, run: (i, seed0, repair) => { const { cfg, what } = make(i, seed0), errs = [], note = (e, what, where) => errs.push(where + ': ' + (e.message || String(e)).slice(0, 110) + ' @' + ((e.stack || '').split('\n')[1] || '').trim().slice(0, 100));
    if (repair) { try { Repair.clip('thumb', cfg, { thumb: Thumb }); } catch (e) { note(e, what, 'repair'); } }
    let ok = true; const t0 = performance.now(), step = (where, fn) => { try { fn(); } catch (e) { note(e, what, where); } };
    step('export', () => { Thumb.render(g, cfg, 640, 360, { clean: true }); g.getImageData(0, 0, 1, 1); });
    step('twice the size', () => { const c2 = document.createElement('canvas'); c2.width = 320; c2.height = 180; Thumb.render(c2.getContext('2d'), cfg, 320, 180, {}); });
    step('editor', () => { const cache = C.makeCache(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 640, 360); C.renderAt(g, cfg, 0.45, 20, 20, { cache, fast: true, dpr: 2 }); C.renderAt(g, cfg, 0.45, 20, 20, { cache, dpr: 2 }); C.renderAt(g, cfg, 0.45, 20, 20, { cache, fast: true, dpr: 1, hide: new Set(['i1']) }); g.getImageData(0, 0, 1, 1);
      for (const L of Array.isArray(cfg.layers) ? cfg.layers : []) { if (!L || typeof L !== 'object') continue; C.corners(L); C.boxOf(L); C.local(L, [100, 100]); C.sigOf(L); C.sigOf(L, true); C.okLayer(L); const e = cache.m && cache.m.get(L.id); if (e) C.paintAt(e, L, [0, 0]); } });
    step('words', () => { for (const L of Array.isArray(cfg.layers) ? cfg.layers : []) { if (!L || typeof L !== 'object' || L.k !== 'text') continue; const n2 = String(L.text == null ? '' : L.text).length; TT.layout(g, L); TT.margin(L); for (const i of [0, 1, n2 >> 1, n2]) { TT.caret(g, L, i); TT.vertical(g, L, i, 1); TT.vertical(g, L, i, -1); TT.wordAt(L, i); } TT.indexAt(g, L, 10, 10); TT.selBoxes(g, L, 0, n2); TT.shiftMarks(L.marks, String(L.text || ''), 'x' + String(L.text || '')); TT.setMark(L.marks, 1, 3, '#ffffff'); } });
    step('the editor opened', () => { Thumb.form(null, cfg, () => { }); const ids = (Array.isArray(cfg.layers) ? cfg.layers : []).filter(L => L && typeof L === 'object' && L.id).map(L => L.id); for (const id of ids) Thumb._T.setSel([id]); Thumb._T.setSel(ids); Thumb._T.setSel([]); document.querySelectorAll('.th-rail button').forEach(b => b.click()); const lt = document.querySelector('.th-tabs button[data-tab=layers]'); if (lt) lt.click(); });
    step('length', () => { const d = Thumb.duration ? Thumb.duration(cfg) : 1; if (!(d > 0 && isFinite(d))) throw new Error('bad duration ' + d); });
    return { errs, ms: Math.round(performance.now() - t0), what }; } }; return true; }"""
async def page(p):
    b = await p.chromium.launch(args=['--no-proxy-server']); pg = await b.new_page(viewport={'width': 1366, 'height': 768}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    await pg.goto('http://127.0.0.1:' + PORT + '/dist/test.html'); await pg.wait_for_timeout(2500); await pg.evaluate("document.querySelector('#tabs button[data-mod=thumb]').click()"); await pg.wait_for_timeout(700); await pg.evaluate(SETUP); return b, pg, errs
async def main():
    async with async_playwright() as p:
        b, pg, perr = await page(p); fine = 0; kinds = {}; hung = []; slow = []
        for i in range(N):
            what = await pg.evaluate("([i, s]) => __dmg.what(i, s)", [i, SEED])
            try: r = await asyncio.wait_for(pg.evaluate("([i, s, r]) => __dmg.run(i, s, r)", [i, SEED, REPAIR]), 25)
            except asyncio.TimeoutError:
                hung.append((i, what)); print('HUNG  case', i, what, flush=True)
                try: await asyncio.wait_for(b.close(), 5)
                except Exception: pass
                b, pg, perr = await page(p); continue
            if r['errs']:
                for e in r['errs']: kinds.setdefault(e, []).append((i, what))
            else: fine += 1
            if r['ms'] > 2500: slow.append((r['ms'], i, what))   # all the drawings of one case together: a freak shape (a sliver a pixel wide with a sticker edge) may take a second, nothing may take several
        for e, cases in sorted(kinds.items(), key=lambda q: -len(q[1])): print('ERROR', len(cases), 'times:', e); print('      for example', cases[:2])
        for s in sorted(slow, reverse=True)[:8]: print('SLOW ', s)
        print('fine', fine, 'of', N, '| kinds of error', len(kinds), '| hung', len(hung), '| slow', len(slow), '| page errors', perr[:3]); print('ALL OK' if fine == N and not hung and not slow else 'PROBLEMS')
        await b.close()
asyncio.run(main())
