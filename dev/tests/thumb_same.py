"""Thumbnails made before still look the same: a set of thumbnails that use everything the published editor could do (every
layout with a cut out photograph in it, outlines, shadows, glows, dry brush edges, slant, 3D depth, boxes, turned and
flipped and see through layers, every background, crops, edges softened and pulled in, colour sliders) is drawn at
1280 by 720 by the build on one port and by the build on another, and compared pixel by pixel.

  python3 tests/thumb_same.py OUT_FOLDER [portA=8766 the published build, from a worktree] [portB=8765]
  needs dev/tmp_thumb/ in both builds' dev folders (python3 tests/thumb_fixtures.py; link it into the other).

For each: the mean difference in levels (of 255), how many pixels in a hundred differ by more than 8 and more than 32,
and the worst. Soft shadows and glows are blurred by our own sums now (the browser's blur before), and a photograph is
made at the size it shows rather than half as big again, so small differences along soft edges are expected; a sheet of
the three most different (before, after, the difference times 6) is saved to look at."""
import asyncio, base64, io, json, os, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
OUT = sys.argv[1]; A = sys.argv[2] if len(sys.argv) > 2 else '8766'; B = sys.argv[3] if len(sys.argv) > 3 else '8765'; os.makedirs(OUT, exist_ok=True)
JS = """async (extra) => {
  const blob = async n => await (await fetch('/tmp_thumb/' + n)).blob(), imp = async (n, t) => { const m = await CutMedia.importFile(new File([await blob(n)], n, { type: t || 'image/png' }), null, { builtin: true }); await CutMedia.bitmap(m.id); return m.id; };
  const me = await imp('me.png'), mask = await imp('me_mask.png'), fg = await imp('me_fg.png'), room = await imp('room.jpg', 'image/jpeg'), card = await imp('card.png'); try { await document.fonts.ready; } catch (e) { }
  let idn = 0;
  const fx = (s, g) => ({ shadow: Object.assign({ on: false, c: '#000000', b: 24, x: 0, y: 8, o: 0.7 }, s || {}), glow: Object.assign({ on: false, c: '#ffffff', b: 30 }, g || {}) });
  const base = (k, o, s, g) => Object.assign({ id: 'Lsame' + (++idn), k, name: '', rot: 0, op: 1, flipH: false, flipV: false, hide: false, lock: false }, fx(s, g), o);
  const img = (o, s, g) => base('image', Object.assign({ asset: me, crop: { l: 0, t: 0, r: 0, b: 0 }, adj: { br: 0, co: 0, sa: 0, wa: 0 }, cut: { mask, fg, on: true }, edge: { feather: 0, shrink: 0 }, outline: { on: false, c: '#ffffff', w: 12 } }, o), s, g);
  const txt = (o, s, g) => base('text', Object.assign({ text: 'WORDS', font: 'Oswald', size: 120, weight: 0, italic: false, cols: ['#ffffff'], align: 'center', lh: 1, ls: 0, upper: true, fit: false, stroke: { w: 0, c: '#000000' }, stroke2: { w: 0, c: '#ffffff' }, box: { on: false, c: '#e8322c', pad: 18, r: 10, op: 1 } }, o), s, g);
  const shp = (o, s, g) => base('shape', Object.assign({ shape: 'rect', fill: '#e8322c', fillOn: true, stroke: '#ffffff', sw: 0, r: 0 }, o), s, g);
  const bg = o => Object.assign({ k: 'colour', c1: '#000000', c2: '#1d2b4f', ang: 90, asset: '', blur: 0, dim: 0 }, o), cases = [];
  // every layout the published editor has, a photograph in each place
  for (const k of ['split', 'shock', 'word', 'versus', 'news']) for (const fmt of ['16:9', '9:16']) { const c = { v: 1, fmt, bg: bg({}), layers: [] }; Thumb.applyTemplate(c, k); c.layers.forEach((L, i) => { L.id = 'Ltpl' + i; if (L.k === 'image') { L.asset = me; if (L.autoCut) L.cut = { mask, fg, on: true }; Thumb._fit(L); } }); cases.push(['layout ' + k + ' ' + fmt, c]); }
  cases.push(['plain words, as typed', { v: 1, fmt: '16:9', bg: bg({ c1: '#12233f' }), layers: [txt({ text: 'ONE LINE', x: 400, y: 150, w: 600 }), txt({ text: 'Mixed Case\\nand a second', upper: false, x: 880, y: 430, w: 700, size: 90, cols: ['#ffe14d', '#ffffff'], align: 'left' }), txt({ text: 'RIGHT\\nSIDE', x: 300, y: 500, w: 500, size: 100, align: 'right', ls: 6, lh: 1.2 })] }]);
  cases.push(['outlines, depth, slant, boxes', { v: 1, fmt: '16:9', bg: bg({ k: 'grad', c1: '#0b1530', c2: '#3a0f2e', ang: 120 }), layers: [txt({ text: 'DOUBLE', x: 380, y: 160, w: 640, size: 150, font: 'Anton', stroke: { w: 12, c: '#000000' }, stroke2: { w: 14, c: '#ffffff' }, cols: ['#ffe14d'] }), txt({ text: 'DEPTH', x: 930, y: 180, w: 520, size: 140, font: 'Archivo Black', stroke: { w: 6, c: '#000000' }, depth: { d: 18, c: '#7a0d0d' }, cols: ['#ff3b30'] }), txt({ text: 'SLANT', x: 360, y: 440, w: 560, size: 150, font: 'Archivo Black', slant: 14, stroke: { w: 4, c: '#000000' }, cols: ['#ffffff'] }), txt({ text: 'IN A BOX', x: 930, y: 470, w: 520, size: 80, box: { on: true, c: '#e8322c', pad: 22, r: 14, op: 0.9 } }), txt({ text: 'FIT ME\\nTO THE WIDTH', x: 640, y: 630, w: 420, size: 60, fit: true, cols: ['#ffffff', '#4cc3ff'] })] }]);
  cases.push(['shadows and glows', { v: 1, fmt: '16:9', bg: bg({ k: 'radial', c1: '#ffd21f', c2: '#ff7a00' }), layers: [txt({ text: 'SHADOW', x: 360, y: 150, w: 600, size: 140, font: 'Anton' }, { on: true, b: 30, x: 10, y: 14, o: 0.8 }), txt({ text: 'HARD', x: 940, y: 150, w: 400, size: 140, font: 'Anton', cols: ['#111111'] }, { on: true, c: '#ffffff', b: 0, x: 8, y: 8, o: 1 }), txt({ text: 'GLOW', x: 360, y: 420, w: 500, size: 160, font: 'Bebas Neue', cols: ['#ffffff'], stroke: { w: 4, c: '#ff2bd6' } }, null, { on: true, c: '#ff2bd6', b: 50 }), shp({ shape: 'boom', x: 950, y: 440, w: 300, h: 270, fill: '#ffd21f', fill2: '#ff8a00', stroke: '#000000', sw: 8, depth: 8, depthC: '#c0392b' }, { on: true, b: 40, y: 16 }, { on: true, c: '#ffffff', b: 30 })] }]);
  cases.push(['dry brush edges', { v: 1, fmt: '16:9', bg: bg({ c1: '#101010' }), layers: [shp({ shape: 'swipe', seed: 5, x: 660, y: 470, w: 760, h: 170, fill: '#ff1a1a', grit: 0.6, bend: 0.3, thick: 0.6 }), txt({ id: 'Lgrit01', text: 'FULL', x: 640, y: 300, w: 640, size: 240, font: 'Archivo Black', slant: 12, grit: 0.6, stroke: { w: 3, c: '#000000' }, cols: ['#ff1a1a'] }), shp({ shape: 'brush', seed: 9, x: 640, y: 640, w: 700, h: 110, fill: '#ffd21f', grit: 0.4 })] }]);
  cases.push(['shapes', { v: 1, fmt: '16:9', bg: bg({ c1: '#1d2b4f' }), layers: ['carrow', 'swoosh', 'loop', 'harrow', 'arrow', 'darrow', 'scribble', 'ring', 'underline', 'xmark', 'tick', 'bubble', 'shout', 'thought', 'burst', 'star', 'heart', 'banner', 'tri', 'circle', 'round', 'line'].map((s, i) => shp({ shape: s, seed: i + 3, x: 110 + (i % 6) * 212, y: 100 + Math.floor(i / 6) * 175, w: 180, h: 140, fill: i % 2 ? '#ffd21f' : '#e8322c', stroke: i % 2 ? '#000000' : '#ffffff', sw: i % 3 ? 5 : 0, depth: i % 4 === 0 ? 8 : 0, shine: i % 5 === 0, fill2: i % 7 === 0 ? '#7a0d0d' : '', thick: 0.18, rough: i % 2 ? 0.4 : 0, tail: 0.3, bend: 0.5 })) }]);
  cases.push(['photograph: outline, edge, colour, crop', { v: 1, fmt: '16:9', bg: bg({ k: 'grad', c1: '#c4161c', c2: '#0b3d91', ang: 90 }), layers: [img({ x: 330, y: 380, w: 620, h: 361.5, outline: { on: true, c: '#ffffff', w: 14 } }, { on: true, b: 30, y: 10, o: 0.6 }), img({ x: 960, y: 200, w: 560, h: 326.5, edge: { feather: 6, shrink: 4 }, adj: { br: 0.1, co: 0.3, sa: 0.5, wa: 0.6 } }, null, { on: true, c: '#4cc3ff', b: 40 }), img({ x: 980, y: 540, w: 400, h: 265, crop: { l: 0.25, t: 0.1, r: 0.25, b: 0.12 }, adj: { br: -0.2, co: 0.2, sa: -1, wa: 0 }, outline: { on: true, c: '#ffd21f', w: 8 } })] }]);
  cases.push(['photograph not cut out, turned, flipped, see through', { v: 1, fmt: '16:9', bg: bg({ c1: '#222222' }), layers: [base('image', { asset: card, x: 420, y: 250, w: 640, h: 360, rot: -8, crop: { l: 0, t: 0, r: 0, b: 0 }, adj: { br: 0, co: 0, sa: 0, wa: 0 }, cut: null, edge: { feather: 0, shrink: 0 }, outline: { on: true, c: '#ffffff', w: 10 } }, { on: true, b: 30, y: 12 }), img({ x: 900, y: 420, w: 640, h: 373, flipH: true, rot: 6, op: 0.85 }), txt({ text: 'TURNED', x: 640, y: 620, w: 600, size: 110, rot: -4, op: 0.7, stroke: { w: 8, c: '#000000' } }), shp({ shape: 'carrow', x: 1080, y: 150, w: 250, h: 190, rot: 30, flipV: true, sw: 7, depth: 8, thick: 0.2, bend: 0.5 })] }]);
  cases.push(['picture background, blurred and darkened', { v: 1, fmt: '16:9', bg: bg({ k: 'image', asset: room, blur: 8, dim: 0.35 }), layers: [img({ x: 400, y: 440, w: 760, h: 443, outline: { on: true, c: '#ffffff', w: 10 } }, { on: true, b: 40, y: 16 }), txt({ text: 'IN MY ROOM', x: 900, y: 200, w: 640, size: 120, font: 'Anton', stroke: { w: 10, c: '#000000' } })] }]);
  cases.push(['picture background, sharp', { v: 1, fmt: '1:1', bg: bg({ k: 'image', asset: room, blur: 0, dim: 0 }), layers: [txt({ text: 'SQUARE', x: 540, y: 540, w: 700, size: 180, font: 'Anton', stroke: { w: 12, c: '#000000' } })] }]);
  // thumbnails made by random clicking in the editor as it was published (tests/fixtures/thumb_old_*.json)
  (extra || []).forEach((cfg, i) => cases.push(['made in the published editor ' + (i + 1), cfg]));
  // once through so every font is asked for, a wait for them all to arrive, then the pictures that are compared
  const draw = (cfg) => { const [PW, PH] = Thumb.dims(cfg), c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, PW, PH); Thumb.render(g, JSON.parse(JSON.stringify(cfg)), PW, PH, { clean: true }); return c; };
  cases.forEach(q => draw(q[1])); for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 150)); const fonts = [...new Set(cases.flatMap(q => q[1].layers.filter(L => L.k === 'text').map(L => L.font)))]; if (fonts.every(f => document.fonts.check('700 40px "' + f + '"') || document.fonts.check('400 40px "' + f + '"')) && i > 6) break; } try { await document.fonts.ready; } catch (e) { }
  cases.forEach(q => draw(q[1])); await new Promise(r => setTimeout(r, 300));
  return cases.map(([name, cfg]) => [name, draw(cfg).toDataURL('image/png')]); }"""
FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures'); EXTRA = [json.load(open(os.path.join(FIX, f))) for f in sorted(os.listdir(FIX)) if f.startswith('thumb_old_')] if os.path.isdir(FIX) else []
ONLY = os.environ.get('ONLY', '')
if ONLY: JS = JS.replace('  // once through so every font', '  cases.splice(0, cases.length, ...cases.filter(q => q[0].indexOf(' + json.dumps(ONLY) + ') >= 0));\n  // once through so every font')
async def shots(p, port):
    b = await p.chromium.launch(args=['--no-proxy-server']); pg = await b.new_page(viewport={'width': 1300, 'height': 800}); await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    await pg.goto('http://127.0.0.1:' + port + '/dist/test.html'); await pg.wait_for_timeout(2500); await pg.evaluate("document.querySelector('#tabs button[data-mod=thumb]').click()"); await pg.wait_for_timeout(800)
    r = await pg.evaluate(JS, EXTRA); await b.close(); return [(n, Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB')) for n, d in r]
async def main():
    async with async_playwright() as p: a = await shots(p, A); b = await shots(p, B)
    rows = []
    for (n, ia), (_, ib) in zip(a, b):
        d = ImageChops.difference(ia, ib).convert('L'); h = d.histogram(); N = ia.size[0] * ia.size[1]; mean = sum(i * c for i, c in enumerate(h)) / N; o8 = 100 * sum(h[9:]) / N; o32 = 100 * sum(h[33:]) / N; worst = max(i for i, c in enumerate(h) if c)
        rows.append((mean, n, ia, ib, d)); print(f"{n:52s} mean {mean:5.2f}  over 8 levels {o8:5.2f} in a hundred  over 32 {o32:5.2f}  worst {worst}", flush=True)
    rows.sort(key=lambda r: -r[0])
    for i, (mean, n, ia, ib, d) in enumerate(rows[:3]):
        w = 640; h = round(w * ia.size[1] / ia.size[0]); sheet = Image.new('RGB', (w * 3, h)); sheet.paste(ia.resize((w, h)), (0, 0)); sheet.paste(ib.resize((w, h)), (w, 0)); sheet.paste(d.point(lambda v: min(255, v * 6)).resize((w, h)).convert('RGB'), (w * 2, 0)); sheet.save(os.path.join(OUT, 'worst%d.png' % (i + 1))); print('saved', 'worst%d.png' % (i + 1), n)
    nm = lambda n: n.replace(' ', '_').replace(':', 'x').replace(',', '')
    for (n, ia), (_, ib) in zip(a, b): ib.save(os.path.join(OUT, nm(n) + '.png')); ia.save(os.path.join(OUT, nm(n) + '_was.png'))
asyncio.run(main())
