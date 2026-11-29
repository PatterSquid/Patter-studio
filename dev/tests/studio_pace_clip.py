"""A before and after clip of the Studio's preview as it plays: two builds side by side, each picture held on screen for
exactly as long as it was in the real app (so a stutter is a stutter and thirty pictures a second look like thirty), at
the size the preview had dropped to at that moment (so a soft picture is soft), with a close up underneath.

Each build is played in the real app (screen scale 1.5, which gives the preview the pixels it has on his laptop; frames
started only on a 60 a second screen's refreshes) and every picture's moment, clip time and size are noted; then the
same pictures are drawn again one by one and saved, and the clip is put together at 60 frames a second.

  python3 tests/studio_pace_clip.py OUT.mp4 [case=plane+storm] [before: a port or a build's dev folder =8766] [after =8765]
  CHAR=1 his character (needs dev/tmp_puppet.puppet in both builds' dev folders), SLOW=1 processor slowdown, REST=5,
  SCALE=1.5 the screen's scale; the pictures' moments, times and sizes are also saved as OUT.mp4.json
  cases as in tests/studio_play.py
"""
import asyncio, base64, bisect, io, json, os, subprocess, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); DEV = os.path.dirname(HERE)
OUT = sys.argv[1]; CASE = sys.argv[2] if len(sys.argv) > 2 else 'plane+storm'; PA = sys.argv[3] if len(sys.argv) > 3 else '8766'; PB = sys.argv[4] if len(sys.argv) > 4 else '8765'
def served(x):   # a port as it is; a folder (a build's dev folder) is served from here for as long as this runs
    if x.isdigit(): return x
    import functools, http.server, threading
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=x)); threading.Thread(target=srv.serve_forever, daemon=True).start(); return str(srv.server_address[1])
PA = served(PA); PB = served(PB)
CHAR = os.environ.get('CHAR') == '1'; DSF = float(os.environ.get('SCALE', '1.5')); SLOW = float(os.environ.get('SLOW', '1')); REST = float(os.environ.get('REST', '5'))
src = open(os.path.join(HERE, 'studio_play.py')).read(); ns = {}; sys.argv = ['x', '/dev/null']; exec(compile(src.split('async def main')[0], 'sp', 'exec'), ns); CFG, SECS = ns['CASES'][CASE]
HOOK = """()=>{ const od = Studio.draw; window.__log = []; Studio.draw = function (ctx, t, cfg, look, W, H) { if (window.__rec && look && look.preview && !look.paused && !look.thumb && !look.dry && ctx.canvas) window.__log.push([window.__frameT || performance.now(), t, ctx.canvas.width, ctx.canvas.height]); return od.apply(this, arguments); }; }"""
SET = """(o)=>{ const c = Studio.hooks.cfg(), d = Studio.defaults(); ['weather','events','decor','stings','tower','avatar'].forEach(k => { c[k] = d[k]; }); delete c.decor; Object.assign(c, JSON.parse(JSON.stringify(o.cfg)));
  (c.events || []).forEach(e => { if (!e.dur) e.dur = StudioEvents.LEN[e.k] || 8; }); if (o.char) c.avatar = { kind: 'char', x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 }; c.len = o.secs;
  const s = document.getElementById('scrub'); s.value = 0; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); window.dispatchEvent(new Event('keyup')); }"""
DRAW = """async (o) => { const cfg = Studio.hooks.cfg(), look = { format: '16:9', scheme: 'saltire', preview: true, paused: false }, out = []; window.__cv = window.__cv || document.createElement('canvas'); const cv = window.__cv, big = window.__big || (window.__big = document.createElement('canvas')); big.width = o.W; big.height = o.H; const bg = big.getContext('2d');
  for (const [t, w, h] of o.pics) { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const g = cv.getContext('2d', { willReadFrequently: true }); g.setTransform(w / 1920, 0, 0, w / 1920, 0, 0); Studio.draw(g, t, cfg, look, 1920, 1080);
    bg.imageSmoothingQuality = 'low'; bg.drawImage(cv, 0, 0, o.W, o.H); out.push(big.toDataURL('image/jpeg', 0.93).split(',')[1]); }
  return out; }"""
async def record(p, port):
    b = await p.chromium.launch(args=['--no-proxy-server', '--autoplay-policy=no-user-gesture-required']); pg = await b.new_page(viewport={'width': 1366, 'height': 768}, device_scale_factor=DSF)
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept())); await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    await pg.add_init_script(ns['VSYNC']); await pg.goto('http://127.0.0.1:' + port + '/dist/test.html'); await pg.wait_for_timeout(2500)
    click = lambda sel: pg.evaluate("(s)=>document.querySelector(s).click()", sel)
    await click('button[data-group=anim]')
    if CHAR: await click('#animRail button[data-mod=char]'); await pg.wait_for_timeout(1200)
    await click('#animRail button[data-mod=studio]'); await pg.wait_for_timeout(1500)
    if CHAR: await pg.evaluate("""async()=>{ const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet')); const ch = Studio.hooks.char(); ch.puppet = rig.id; await Character.prepare(ch); }""")
    cdp = await pg.context.new_cdp_session(pg); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': SLOW}); await pg.evaluate(HOOK)
    await pg.evaluate(SET, {'cfg': CFG, 'char': CHAR, 'secs': SECS}); await pg.wait_for_timeout(int(600 + REST * 1000))
    await pg.evaluate("()=>{ window.__log=[]; window.__rec=true; }"); await click('#playBtn'); await pg.wait_for_timeout(int(SECS * 1000 + 500))
    log = await pg.evaluate("()=>{ window.__rec=false; return window.__log; }")
    if await pg.evaluate("()=>document.getElementById('playBtn').dataset.s") == 'Pause': await click('#playBtn')
    await cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1}); await pg.wait_for_timeout(500)
    # the same pictures again, one by one, in the order they were shown
    full = (max(x[2] for x in log), max(x[3] for x in log)); pics = []
    for i in range(0, len(log), 12): pics += await pg.evaluate(DRAW, {'pics': [x[1:] for x in log[i:i + 12]], 'W': full[0], 'H': full[1]})
    await b.close(); return log, pics, full
def font(sz, bold=True): return ImageFont.truetype(os.path.join(DEV, 'assets', 'fonts', 'BricolageGrotesque-Bold.ttf' if bold else 'BricolageGrotesque-Regular.ttf'), sz)
async def main():
    async with async_playwright() as p:
        la, pa, fa = await record(p, PA); lb, pb, fb = await record(p, PB)
    W, H = 1920, 1080; PW, PH = 944, 531; pad = 8; top = 64; mid = top + PH + 54; t0a, t0b = la[0][0], lb[0][0]; dur = min(la[-1][0] - t0a, lb[-1][0] - t0b) / 1000; n = int(dur * 60)
    ta = [x[0] - t0a for x in la]; tb = [x[0] - t0b for x in lb]; cache = {}
    def pic(side, i):
        k = (side, i)
        if k not in cache:
            if len(cache) > 6: cache.clear()
            im = Image.open(io.BytesIO(base64.b64decode((pa if side == 0 else pb)[i]))).convert('RGB'); fw, fh = im.size
            cx0, cy0, cw, chh = int(fw * 0.36), int(fh * 0.02), fw // 2, fh // 2          # the close up: his head and the window
            cache[k] = (im.resize((PW, PH), Image.BILINEAR), im.crop((cx0, cy0, cx0 + cw, cy0 + chh)).resize((PW, int(PW * chh / cw)), Image.BILINEAR))
        return cache[k]
    f1, f2, f3 = font(34), font(24, False), font(22, False)
    ff = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '60', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], stdin=subprocess.PIPE)
    names = ['Before (what you have now)', 'After']; logs = [la, lb]; tt = [ta, tb]; sn = [[0, 0], [0, 0]]
    json.dump({'before': la, 'after': lb}, open(OUT + '.json', 'w'))
    for j in range(n):
        ms = j * 1000 / 60; fr = Image.new('RGB', (W, H), (16, 17, 22)); d = ImageDraw.Draw(fr)
        for s in (0, 1):
            i = max(0, bisect.bisect_right(tt[s], ms + 0.5) - 1); a, c = pic(s, i); x = pad + s * (PW + pad * 3)
            fr.paste(a, (x, top)); fr.paste(c.crop((0, 0, PW, min(c.size[1], H - mid - 8))), (x, mid))
            lo = bisect.bisect_left(tt[s], ms - 1000); persec = (i - lo + 1) if ms >= 1000 else round((i + 1) / max(0.2, ms / 1000))
            while sn[s][1] < i: sn[s][1] += 1; sn[s][0] += 1 if tt[s][sn[s][1]] - tt[s][sn[s][1] - 1] > 60 else 0     # a stutter: a picture held 60 ms or more
            d.text((x + 4, 12), names[s], font=f1, fill=(245, 240, 225))
            d.text((x + PW - 4, top + PH + 12), f"{persec} pictures a second, drawn at {logs[s][i][2]} by {logs[s][i][3]}, stutters so far: {sn[s][0]}", font=f2, fill=(255, 176, 60) if s == 0 else (140, 220, 160), anchor='ra')
            d.text((x + 4, top + PH + 14), 'Close up below', font=f3, fill=(170, 172, 184))
        ff.stdin.write(fr.tobytes())
    ff.stdin.close(); ff.wait()
    st = lambda lg, t: f"{len(lg) / ((lg[-1][0] - lg[0][0]) / 1000):.1f} pictures a second, longest gap {max(b2 - a2 for a2, b2 in zip(t, t[1:])):.0f} ms, {sum(1 for a2, b2 in zip(t, t[1:]) if b2 - a2 > 60)} stutters (60 ms or more), drawn from {min(x[2] for x in lg)} to {max(x[2] for x in lg)} wide"
    print('before:', st(la, ta)); print('after: ', st(lb, tb)); print(OUT, f'{dur:.1f} s')
asyncio.run(main())
