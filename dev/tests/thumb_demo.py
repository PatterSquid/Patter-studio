"""A walk through the Thumbnail tab as a short clip, for a look at the editor in use: a real mouse and keyboard work it
while the screen is captured a frame at a time (so the clip shows what it does, not how fast: tests/thumb_perf.py times it).
python3 tests/thumb_demo.py OUT.mp4 [port]   needs dev/tmp_thumb/ (tests/thumb_fixtures.py) and ffmpeg."""
import asyncio, os, shutil, subprocess, sys, tempfile
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(__file__))
from thumb_kit import open_tab
OUT = sys.argv[1]; PORT = sys.argv[2] if len(sys.argv) > 2 else '8765'; FPS = 10
EXTRA = """(()=>{ const s = document.createElement('style'); s.textContent = '#demoCur{position:fixed;left:0;top:0;width:22px;height:22px;z-index:99999;pointer-events:none;transform:translate(-100px,-100px)}#demoCap{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99998;pointer-events:none;background:rgba(8,12,24,.92);color:#fff;font:600 19px/1.3 Archivo Narrow,Arial,sans-serif;padding:10px 20px;border-radius:10px;border:1px solid rgba(255,255,255,.25);box-shadow:0 8px 30px rgba(0,0,0,.5);max-width:900px;text-align:center}'; document.head.append(s);
  const c = document.createElement('div'); c.id = 'demoCur'; c.innerHTML = '<svg viewBox="0 0 22 22" width="22" height="22"><path d="M3 2l14 8-6 1.6L8.4 18z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg>'; document.body.append(c);
  const cap = document.createElement('div'); cap.id = 'demoCap'; cap.hidden = true; document.body.append(cap);
  document.addEventListener('pointermove', e => { c.style.transform = 'translate(' + (e.clientX - 3) + 'px,' + (e.clientY - 2) + 'px)'; }, true); window.__cap = t => { cap.hidden = !t; cap.textContent = t || ''; }; })()"""
async def main():
    tmp = tempfile.mkdtemp(prefix='thdemo'); n = [0]
    async with async_playwright() as p:
        b, pg, errs = await open_tab(p, PORT); await pg.evaluate(EXTRA); await pg.evaluate("__kit.stubCut()"); pos = [683, 400]
        async def shot(k=1):
            for _ in range(k): await pg.screenshot(path=os.path.join(tmp, 'f%05d.jpg' % n[0]), type='jpeg', quality=90); n[0] += 1
        async def cap(t, hold=6): await pg.evaluate("(t)=>__cap(t)", t); await shot(hold)
        async def move(x, y, steps=7):
            x0, y0 = pos
            for i in range(1, steps + 1): t = i / steps; t = t * t * (3 - 2 * t); await pg.mouse.move(x0 + (x - x0) * t, y0 + (y - y0) * t); await shot()
            pos[0], pos[1] = x, y
        async def el(js):   # the middle of an element found by a line of script
            r = await pg.evaluate("(()=>{ const e = (" + js + "); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")
            if not r: print('not found:', js[:90])
            return r
        async def click(js, hold=4, steps=7):
            r = await el(js)
            if not r: return
            await move(r[0], r[1], steps); await pg.mouse.click(r[0], r[1]); await pg.wait_for_timeout(250); await shot(hold)
        at = lambda x, y: pg.evaluate("(p)=>Thumb._toScr(p)", [x, y]); L = lambda f: pg.evaluate("(f)=>{ const L = Thumb._W.cfg.layers.find(new Function('l', 'return ' + f)); return L ? JSON.parse(JSON.stringify(L)) : null; }", f)
        btn = lambda t: "[...document.querySelectorAll('#thumbWs button, .th-menu button, .th-dlg button')].find(b => b.offsetParent && (b.textContent.trim() === %r || b.title === %r || b.getAttribute('aria-label') === %r))" % (t, t, t)
        await pg.mouse.move(*pos); await cap('The Thumbnail tab is a full editor now. A layout to start from, on the left.', 14)
        # a picture into the layout's place, cut out
        await cap('A picture dropped in: its background is taken off and it sits in its place.', 3); await pg.evaluate("__kit.addPic('me.png', Thumb._W.cfg.layers.find(l => l.k === 'image'))"); await pg.wait_for_timeout(1500); await shot(14)
        # type on the picture
        T = await L("l.k === 'text'"); x, y = await at(T['x'], T['y']); await cap('Double click any words and type straight onto the thumbnail.', 2); await move(x, y); await pg.mouse.dblclick(x, y); await pg.wait_for_timeout(300); await shot(4); await pg.keyboard.press('Control+a')
        for ch in 'HE SAID\nWHAT?!':
            await pg.keyboard.press('Enter') if ch == '\n' else await pg.keyboard.type(ch); await pg.wait_for_timeout(60); await shot()
        await shot(6); await cap('Pick some letters and give just those a colour.', 2); await pg.keyboard.press('Shift+Home'); await pg.wait_for_timeout(150); await shot(3)
        await click("document.querySelector('.th-bar .tc-chip')", 5); await click("[...document.querySelectorAll('.tc-pop button')].find(b => /ffe14d|FFE14D|ffd21f|FFD21F/.test(b.title + b.getAttribute('aria-label') + b.style.background + b.dataset.c))", 6)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(250); await shot(5)
        # one press effects
        T = await L("l.k === 'text'"); x, y = await at(T['x'], T['y']); await move(x, y); await pg.mouse.click(x, y); await pg.wait_for_timeout(250); await cap('One press looks for words: outline, double outline, 3D, neon, echo, hollow.', 4)
        await pg.evaluate("document.querySelector('.th-insp').scrollTop = 520"); await shot(3)
        for name in ['Echo', 'Neon', '3D', 'Double']: await click("[...document.querySelectorAll('.th-etile')].find(b => b.title === %r)" % name, 7)
        # drag the photograph: guides
        await cap('Drag anything. It snaps to the middle, the edges and the other things, with a line to show it.', 3)
        I = await L("l.k === 'image'"); x, y = await at(I['x'], I['y'] + 60); await move(x, y); await pg.mouse.down(); await move(x + 150, y - 30, 12); await move(x + 60, y + 20, 8); await pg.mouse.up(); await pg.wait_for_timeout(200); await shot(5)
        # sticker edge and a look
        await cap('Photographs: sticker edge, shadow, glow, frames, ready made colour looks and every slider.', 3); await pg.evaluate("document.querySelector('.th-insp').scrollTop = 0"); await shot(2)
        await click("[...document.querySelectorAll('.th-insp label')].find(l => /Sticker edge/.test(l.textContent))", 6); await pg.evaluate("document.querySelector('.th-insp').scrollTop = 560"); await shot(3)
        for name in ['Punchy', 'Black and white', 'Teal and orange', 'Vivid']: await click("[...document.querySelectorAll('.th-ltile')].find(b => b.title === %r)" % name, 6)
        # a shape from the drawer, turned
        await cap('Arrows, circles, bubbles, stickers and freehand drawing, on the left.', 3); await click("[...document.querySelectorAll('.th-rail button')].find(b => /Shapes/.test(b.textContent))", 4); await click("[...document.querySelectorAll('.th-drawer .th-tile')].find(b => /Curved arrow/.test(b.textContent))", 6)
        S = await L("l.k === 'shape'"); x, y = await at(S['x'], S['y']); await move(x, y); await pg.mouse.down(); await move(x + 150, y + 150, 10); await pg.mouse.up(); await shot(3)
        S = await L("l.k === 'shape'"); h = await at(S['x'], S['y'] - S['h'] / 2); await move(h[0], h[1] - 30); await pg.mouse.down(); await move(h[0] + 34, h[1] - 22, 9); await pg.mouse.up(); await pg.wait_for_timeout(200); await shot(5)
        # several at once
        await cap('Shift and click to choose several: line them up, space them out, group them.', 3); T = await L("l.k === 'text'"); x, y = await at(T['x'] - T['w'] * 0.25, T['y'] - T['h'] * 0.2); await pg.keyboard.down('Shift'); await move(x, y); await pg.mouse.click(x, y); await pg.keyboard.up('Shift'); await pg.wait_for_timeout(250); await shot(6)
        await click("[...document.querySelectorAll('.th-bar button')].find(b => /Line up their left edges/.test(b.title + b.getAttribute('aria-label')))", 6); await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(500); await shot(4); await pg.keyboard.press('Escape'); await shot(2)
        # zoom and pan
        await cap('Ctrl and scroll zooms in on where the pointer is. Space and drag, or scroll, moves about.', 3); I = await L("l.k === 'image'"); x, y = await at(I['x'], I['y'] - I['h'] * 0.2); await move(x, y); await pg.keyboard.down('Control')
        for i in range(9): await pg.mouse.wheel(0, -70); await shot()
        await pg.keyboard.up('Control'); await pg.wait_for_timeout(900); await shot(6)
        for i in range(8): await pg.mouse.wheel(60, 25); await shot()
        await pg.wait_for_timeout(900); await shot(5); await pg.keyboard.press('Control+0'); await pg.wait_for_timeout(900); await shot(6)
        # right click, layers, the YouTube look, export
        await cap('Right click for everything else. Every shortcut you would expect works.', 3); T = await L("l.k === 'text'"); x, y = await at(T['x'], T['y']); await move(x, y); await pg.mouse.click(x, y, button='right'); await pg.wait_for_timeout(300); await shot(14); await pg.keyboard.press('Escape'); await shot(2)
        await cap('Layers: drag to reorder, hide, lock, rename.', 3); await click("[...document.querySelectorAll('.th-tabs button')].find(b => b.dataset.tab === 'layers')", 12)
        await cap('How it looks on YouTube, at the sizes people see it.', 3); await click(btn('How it looks on YouTube'), 16); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(250); await shot(2)
        await cap('Export: a JPG kept under the 2 MB YouTube allows, or a PNG, up to twice the size.', 3); await click("document.querySelector('#hdrExport')", 16); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(250); await cap('', 4)
        print('frames', n[0], 'errors', errs[:5]); await b.close()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(tmp, 'f%05d.jpg'), '-vf', 'scale=1366:768:flags=lanczos,format=yuv420p', '-r', '30', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart', OUT], check=True)
    shutil.rmtree(tmp, ignore_errors=True); print('saved', OUT, os.path.getsize(OUT), 'bytes')
asyncio.run(main())
