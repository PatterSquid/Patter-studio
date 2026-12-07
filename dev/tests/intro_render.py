"""The intro drawn frame by frame. usage: intro_render.py OUT_DIR [port]
FPS (30), W (960), FROM, TO (seconds; the whole intro by default), EP (an episode title), HOLD (seconds held at the end),
SHEET=cols makes one contact sheet OUT_DIR/sheet.jpg instead of frames (STEP seconds between pictures, default 0.1),
WAV=1 also saves the intro's sound as OUT_DIR/sound.wav. Frames are OUT_DIR/f00000.jpg and on."""
import asyncio, sys, os, json, base64, io
from playwright.async_api import async_playwright
OUT = sys.argv[1]; PORT = sys.argv[2] if len(sys.argv) > 2 else '8765'
FPS = float(os.environ.get('FPS', '30')); W = int(os.environ.get('W', '960')); EP = os.environ.get('EP', ''); HOLD = float(os.environ.get('HOLD', '0.8'))
FROM = float(os.environ['FROM']) if os.environ.get('FROM') else 0; TO = float(os.environ['TO']) if os.environ.get('TO') else None
SHEET = int(os.environ['SHEET']) if os.environ.get('SHEET') else 0; STEP = float(os.environ.get('STEP', '0.1')); Q = float(os.environ.get('Q', '0.9'))
JS = """async([ts, W, ep, hold])=>{ await Intro.ready(); const cfg = Object.assign(Intro.defaults(), { episode: ep, hold }); const H = Math.round(W * 9 / 16);
  const c = window.__ic || (window.__ic = document.createElement('canvas')); c.width = W; c.height = H; const g = c.getContext('2d'), out = [];
  for (const t of ts) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.save(); g.scale(W / 1920, W / 1920); Intro.draw(g, t, cfg, { exporting: true }, 1920, 1080); g.restore(); out.push(c.toDataURL('image/jpeg', %Q%)); }
  return { d: Intro.duration(cfg), out }; }""".replace('%Q%', str(Q))
WAVJS = """async([ep, hold])=>{ await Intro.ready(); const cfg = Object.assign(Intro.defaults(), { episode: ep, hold }); if (Intro.soundReady) await Intro.soundReady(); const b = await Intro.wav(cfg); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }"""
async def main():
  os.makedirs(OUT, exist_ok=True)
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--no-proxy-server', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort())
    await pg.goto(f'http://127.0.0.1:{PORT}/dist/test.html'); await pg.wait_for_timeout(2000)
    r = await pg.evaluate(JS, [[0.5], 64, EP, HOLD]); d = r['d']; await pg.wait_for_timeout(1200); to = d if TO is None else TO
    if os.environ.get('WAV'):
      open(OUT + '/sound.wav', 'wb').write(base64.b64decode(await pg.evaluate(WAVJS, [EP, HOLD])))
    dt = STEP if SHEET else 1 / FPS; n = int(round((to - FROM) / dt)) + (1 if SHEET else 0); ts = [FROM + i * dt for i in range(n)]; ims = []
    if os.environ.get('AT'): ts = [float(x) for x in os.environ['AT'].split(',')]; n = len(ts)   # AT=0.36,1.85 picks the moments
    for i in range(0, n, 24):
      r = await pg.evaluate(JS, [ts[i:i + 24], W, EP, HOLD])
      for j, u in enumerate(r['out']):
        raw = base64.b64decode(u.split(',')[1])
        if SHEET: ims.append(raw)
        else: open(f'{OUT}/f{i + j:05d}.jpg', 'wb').write(raw)
    if SHEET:
      from PIL import Image, ImageDraw
      pics = [Image.open(io.BytesIO(x)) for x in ims]; w, h = pics[0].size; rows = (len(pics) + SHEET - 1) // SHEET; sh = Image.new('RGB', (SHEET * w, rows * h)); dr = ImageDraw.Draw(sh)
      for i, im in enumerate(pics):
        x, y = (i % SHEET) * w, (i // SHEET) * h; sh.paste(im, (x, y)); dr.rectangle([x, y, x + 40, y + 12], fill=(0, 0, 0)); dr.text((x + 3, y + 1), f'{ts[i]:.2f}', fill=(255, 255, 0))
      sh.save(OUT + '/sheet.jpg', quality=88)
    print('length', round(d, 3), 'pictures', n, 'page errors', errs[:3]); await b.close()
asyncio.run(main())
