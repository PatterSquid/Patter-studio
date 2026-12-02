"""How quickly the Thumbnail tab answers the hand, on a busy thumbnail (a cut out photograph with a sticker edge, shadow,
glow and a look; outlined, slanted, brush edged words; shapes with depth, glow and dry brush edges), measured the same
way on any build (so the published one on another port can be compared): every frame the stage draws is timed with its
painting done (a canvas only paints when it is read), while a real mouse drags a picture, drags words, pulls a corner,
and while sliders and the words box are worked.

  python3 tests/thumb_perf.py OUT.json [port=8765] [screen scale=2] [processor slowdown=1]
  needs dev/tmp_thumb/ (python3 tests/thumb_fixtures.py), linked into the other build's dev folder too."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
OUT = sys.argv[1]; PORT = sys.argv[2] if len(sys.argv) > 2 else '8765'; DSF = float(sys.argv[3]) if len(sys.argv) > 3 else 2; THR = float(sys.argv[4]) if len(sys.argv) > 4 else 1
PROBE = """(()=>{ const raf = window.requestAnimationFrame.bind(window); window.__ft = []; window.__drew = false; const cr = CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect = function () { if (this.canvas && this.canvas.classList && this.canvas.classList.contains('th-cv')) window.__drew = true; return cr.apply(this, arguments); };
  window.requestAnimationFrame = f => raf(t => { const a = performance.now(); window.__drew = false; f(t); if (window.__rec && window.__drew) { const cv = document.querySelector('.th-cv'); try { cv.getContext('2d').getImageData(0, 0, 1, 1); } catch (e) { } window.__ft.push(performance.now() - a); } }); })()"""
SETUP = """async () => {
  const mk = async n => await (await fetch('/tmp_thumb/' + n)).blob(), mask = await mk('me_mask.png'), fg = await mk('me_fg.png'); Cutout.check = async () => 'ready'; Cutout.cut = async () => ({ mask, fg }); Cutout.refine = async () => ({ fg }); Cutout.warm = () => { };
  const W = Thumb._W, c = W.cfg, id = () => 'L' + Math.random().toString(36).slice(2, 8), fx = (s, g) => ({ shadow: Object.assign({ on: false, c: '#000000', b: 24, x: 0, y: 8, o: 0.7 }, s || {}), glow: Object.assign({ on: false, c: '#ffffff', b: 30 }, g || {}) });
  const base = (k, o, s, g) => Object.assign({ id: id(), k, name: '', rot: 0, op: 1, flipH: false, flipV: false, hide: false, lock: false }, fx(s, g), o);
  c.fmt = '16:9'; c.bg = { k: 'grad', c1: '#0b1530', c2: '#3a0f2e', ang: 120, asset: '', blur: 0, dim: 0 };
  const pic = base('image', { name: 'Picture', x: 380, y: 420, w: 700, h: 408, asset: '', crop: { l: 0, t: 0, r: 0, b: 0 }, adj: { br: 0.04, co: 0.18, sa: 0.3, wa: 0.2 }, cut: null, edge: { feather: 1, shrink: 0 }, outline: { on: true, c: '#ffffff', w: 12 } }, { on: true, b: 30, y: 10 }, { on: true, c: '#4cc3ff', b: 40 });
  c.layers = [pic,
    base('shape', { name: 'Swipe', shape: 'swipe', x: 900, y: 330, w: 620, h: 150, fill: '#ff1a1a', fillOn: true, stroke: '#ffffff', sw: 0, r: 0, grit: 0.6, bend: 0.3, thick: 0.6 }),
    base('shape', { name: 'Boom', shape: 'boom', x: 1100, y: 560, w: 260, h: 240, fill: '#ffd21f', fill2: '#ff8a00', fillOn: true, stroke: '#000000', sw: 8, r: 0, depth: 8, depthC: '#c0392b' }, null, { on: true, c: '#ffd21f', b: 50 }),
    base('shape', { name: 'Arrow', shape: 'carrow', x: 700, y: 600, w: 250, h: 190, fill: '#e8322c', fillOn: true, stroke: '#ffffff', sw: 7, r: 0, depth: 8, thick: 0.2, bend: 0.5 }, { on: true, b: 20, y: 8 }),
    base('shape', { name: 'Ring', shape: 'scribble', x: 300, y: 250, w: 300, h: 220, fill: '#ff2a1f', fillOn: true, stroke: '#ffffff', sw: 0, r: 0, thick: 0.06, rough: 0.5 }, { on: true, b: 14, y: 4 }),
    base('text', { name: 'Big', text: 'HE SAID\\nWHAT?!', x: 930, y: 190, w: 600, h: 200, font: 'Oswald', size: 130, weight: 0, italic: false, cols: ['#ffffff', '#ffe14d'], align: 'center', lh: 1, ls: 0, upper: true, fit: true, stroke: { w: 12, c: '#000000' }, stroke2: { w: 10, c: '#e8322c' }, box: { on: false, c: '#e8322c', pad: 18, r: 10, op: 1 } }, { on: true, b: 24, y: 10 }),
    base('text', { name: 'Slam', text: 'FULL', x: 900, y: 330, w: 520, h: 200, font: 'Archivo Black', size: 170, weight: 0, italic: false, cols: ['#ff1a1a'], align: 'center', lh: 1, ls: 0, upper: true, fit: false, slant: 12, grit: 0.6, stroke: { w: 3, c: '#000000' }, stroke2: { w: 0, c: '#ffffff' }, box: { on: false, c: '#e8322c', pad: 18, r: 10, op: 1 } }),
    base('text', { name: 'Label', text: 'YOU WILL NOT BELIEVE THIS', x: 420, y: 80, w: 700, h: 80, font: 'Oswald', size: 48, weight: 0, italic: false, cols: ['#ffffff'], align: 'center', lh: 1, ls: 0, upper: true, fit: false, stroke: { w: 0, c: '#000000' }, stroke2: { w: 0, c: '#ffffff' }, box: { on: true, c: '#e8322c', pad: 14, r: 8, op: 1 } }, { on: true, b: 18, y: 6 })];
  document.querySelector('#tabs button[data-mod=thumb]').click(); await new Promise(r => setTimeout(r, 300));
  await Thumb._addPicture(new File([await mk('me.png')], 'me.png', { type: 'image/png' }), Thumb._W.cfg.layers[0]); await Thumb._removeBg(Thumb._W.cfg.layers[0], { trim: false }); await new Promise(r => setTimeout(r, 900));
  document.querySelector('#tabs button[data-mod=thumb]').click(); await new Promise(r => setTimeout(r, 900)); return Thumb._W.cfg.layers.length; }"""
# where a point of the picture is on the screen, on either build
SCR = """(p) => { if (Thumb._toScr) return Thumb._toScr(p); const r = document.querySelector('.th-ov').getBoundingClientRect(), k = r.width / Thumb.dims(Thumb._W.cfg)[0]; return [r.left + p[0] * k, r.top + p[1] * k]; }"""
def stat(a):
    if not a: return {'n': 0}
    s = sorted(a); q = lambda f: round(s[min(len(s) - 1, int(len(s) * f))], 1); return {'n': len(a), 'median': q(0.5), 'p90': q(0.9), 'max': round(s[-1], 1), 'over 16.7 ms': sum(1 for x in a if x > 16.7), 'over 33 ms': sum(1 for x in a if x > 33.4)}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server']); pg = await b.new_page(viewport={'width': 1366, 'height': 768}, device_scale_factor=DSF); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300])); await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg.add_init_script(PROBE); await pg.goto('http://127.0.0.1:' + PORT + '/dist/test.html'); await pg.wait_for_timeout(2500)
        await pg.evaluate("document.querySelector('#tabs button[data-mod=thumb]').click()"); await pg.wait_for_timeout(900); n = await pg.evaluate(SETUP); res = {'layers': n, 'scale': DSF, 'slowdown': THR}
        cdp = await pg.context.new_cdp_session(pg); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': THR})
        scr = lambda x, y: pg.evaluate(SCR, [x, y]); L = lambda i: pg.evaluate("(i)=>JSON.parse(JSON.stringify(Thumb._W.cfg.layers[i]))", i)
        rec = lambda on: pg.evaluate("(on)=>{ if (on) window.__ft = []; window.__rec = on; return window.__ft.slice(); }", on)
        async def drag(name, a, bpt, steps=40, alt=False):
            ax, ay = await scr(*a); bx, by = await scr(*bpt); await pg.mouse.click(ax, ay); await pg.wait_for_timeout(350); await pg.mouse.move(ax, ay); await pg.mouse.down(); await rec(True)
            for i in range(1, steps + 1): await pg.mouse.move(ax + (bx - ax) * i / steps, ay + (by - ay) * i / steps); await pg.wait_for_timeout(18)
            ft = await rec(False); await pg.mouse.up(); await pg.wait_for_timeout(400); res[name] = stat(ft); print(f"{name:34s}", json.dumps(res[name]), flush=True)
        async def slider(name, label, lo, hi, steps=24):
            ok = await pg.evaluate("""(o)=>{ const s=[...document.querySelectorAll('.th-insp .au-sl')].find(l=>o.label.some(t=>l.textContent.startsWith(t))); if(!s) return false; window.__sl = s.querySelector('input'); window.__sl.scrollIntoView({block:'center'}); return true; }""", {'label': label})
            if not ok: res[name] = {'missing': True}; print(name, 'not found'); return
            await rec(True)
            for i in range(steps + 1): await pg.evaluate("(v)=>{ __sl.value = v; __sl.dispatchEvent(new Event('input', { bubbles: true })); }", lo + (hi - lo) * i / steps); await pg.wait_for_timeout(22)
            ft = await rec(False); await pg.evaluate("__sl.dispatchEvent(new Event('change', { bubbles: true }))"); await pg.wait_for_timeout(400); res[name] = stat(ft); print(f"{name:34s}", json.dumps(res[name]), flush=True)
        pic = await L(0); big = await L(5)
        await drag('drag the photograph', (pic['x'], pic['y'] + pic['h'] * 0.3), (pic['x'] + 420, pic['y'] + pic['h'] * 0.3 - 80))
        await drag('drag the photograph back', (pic['x'] + 420, pic['y'] + pic['h'] * 0.3 - 80), (pic['x'], pic['y'] + pic['h'] * 0.3))
        await drag('drag the big words', (big['x'], big['y']), (big['x'] - 300, big['y'] + 200))
        await drag('drag the big words back', (big['x'] - 300, big['y'] + 200), (big['x'], big['y']))
        slam = await L(6); await drag('drag the brush edged word', (slam['x'], slam['y']), (slam['x'] - 250, slam['y'] + 150)); await drag('drag it back', (slam['x'] - 250, slam['y'] + 150), (slam['x'], slam['y']))
        # a corner of the photograph pulled in and out
        pic = await L(0); c = (pic['x'] + pic['w'] / 2, pic['y'] + pic['h'] / 2); cx, cy = await scr(*c); px, py = await scr(pic['x'], pic['y'] + pic['h'] * 0.3); await pg.mouse.click(px, py); await pg.wait_for_timeout(350); await pg.mouse.move(cx, cy); await pg.mouse.down(); await rec(True)
        for i in range(1, 31): await pg.mouse.move(cx - i * 4, cy - i * 2.4); await pg.wait_for_timeout(18)
        ft = await rec(False); await pg.mouse.up(); await pg.wait_for_timeout(500); res['resize the photograph'] = stat(ft); print(f"{'resize the photograph':34s}", json.dumps(res['resize the photograph']), flush=True)
        # sliders of the photograph
        pic = await L(0); px, py = await scr(pic['x'], pic['y'] + pic['h'] * 0.3); await pg.mouse.click(px, py); await pg.wait_for_timeout(400)
        await slider('slider: sticker edge width', ['Edge width', 'Width'], 4, 40); await slider('slider: brightness', ['Brightness'], -0.3, 0.3); await slider('slider: shadow softness', ['Softness'], 0, 70); await slider('slider: see through', ['See through'], 0, 0.6)
        # sliders of the words, and typing
        big = await L(5); bx, by = await scr(big['x'], big['y']); await pg.mouse.click(bx, by); await pg.wait_for_timeout(400)
        await slider('slider: words outline', ['Outline'], 2, 30); await slider('slider: words size', ['Size'], 90, 180)
        await pg.evaluate("(()=>{ const t=document.querySelector('.th-insp .th-text'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); })()"); await rec(True)
        for ch in ' AND THEN SOME':
            await pg.keyboard.type(ch); await pg.wait_for_timeout(40)
        ft = await rec(False); res['typing in the words'] = stat(ft); print(f"{'typing in the words':34s}", json.dumps(res['typing in the words']), flush=True)
        # the new editor only: zooming in on a point with Ctrl and the wheel, panning there with the wheel, typing on the picture, and turning
        if await pg.evaluate("!!Thumb._toScr"):
            await pg.keyboard.press('Escape'); big = await L(5); bx, by = await scr(big['x'], big['y']); await pg.mouse.move(bx, by); await pg.wait_for_timeout(500)
            async def wheel(name, dx, dy, steps, ctrl):
                if ctrl: await pg.keyboard.down('Control')
                await rec(True)
                for i in range(steps): await pg.mouse.wheel(dx, dy); await pg.wait_for_timeout(24)
                ft = await rec(False)
                if ctrl: await pg.keyboard.up('Control')
                await pg.wait_for_timeout(600); res[name] = stat(ft); print(f"{name:34s}", json.dumps(res[name]), flush=True)
            await wheel('zoom in (Ctrl and the wheel)', 0, -60, 24, True); await wheel('pan while zoomed in', 30, 24, 24, False); await wheel('zoom back out', 0, 60, 30, True)
            await pg.keyboard.press('Control+0'); await pg.wait_for_timeout(600); big = await L(5); bx, by = await scr(big['x'], big['y']); await pg.mouse.dblclick(bx, by); await pg.wait_for_timeout(400); await pg.keyboard.press('End'); await rec(True)
            for ch in ' OH AYE':
                await pg.keyboard.type(ch); await pg.wait_for_timeout(45)
            ft = await rec(False); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500); res['typing on the picture'] = stat(ft); print(f"{'typing on the picture':34s}", json.dumps(res['typing on the picture']), flush=True)
            # the orange dot above the photograph, dragged round
            pic = await L(0); px, py = await scr(pic['x'], pic['y'] + pic['h'] * 0.3); await pg.mouse.click(px, py); await pg.wait_for_timeout(400)
            h = await pg.evaluate("(()=>{ const W=Thumb._W, L=W.cfg.layers[0], r=W.stage.getBoundingClientRect(); return [r.left + W.ox + L.x * W.k, r.top + W.oy + (L.y - L.h / 2) * W.k - 30]; })()")
            await pg.mouse.move(h[0], h[1]); await pg.mouse.down(); await rec(True)
            for i in range(1, 31): await pg.mouse.move(h[0] + i * 6, h[1] + i * 2); await pg.wait_for_timeout(18)
            ft = await rec(False); await pg.mouse.up(); await pg.wait_for_timeout(500); res['turning the photograph'] = stat(ft); print(f"{'turning the photograph':34s}", json.dumps(res['turning the photograph']), flush=True)
            await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(500)
        # nothing touched: the stage should draw nothing
        await pg.evaluate("document.activeElement && document.activeElement.blur()"); await pg.wait_for_timeout(800); await rec(True); await pg.wait_for_timeout(2000); ft = await rec(False); res['frames drawn in 2 s untouched'] = len(ft); print('frames drawn in 2 s untouched', len(ft))
        print('errors', errs[:4]); json.dump(res, open(OUT, 'w'), indent=1); await b.close()
asyncio.run(main())
