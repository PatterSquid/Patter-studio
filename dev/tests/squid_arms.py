"""The intro's squid alone, big, at chosen moments of the intro, for looking at where his arms meet his body.
usage: squid_arms.py OUT.jpg [port]
AT=5.62,6.6 (moments; a spread by default), K (pixels a picture pixel, 3), COLS (2), BOX=x0,y0,x1,y1 (the part of his
picture shown, in the picture's own 302 by 401: the shoulders by default), PLAIN=1 (without the comic outline),
POSE='{"armA":0.4}' (settings laid over each moment's pose), BG (a colour)."""
import asyncio, sys, os, json, base64, io
from playwright.async_api import async_playwright
OUT = sys.argv[1]; PORT = sys.argv[2] if len(sys.argv) > 2 else '8765'
AT = [float(x) for x in os.environ.get('AT', '0.95,2.4,3.2,4.9,5.2,5.45,5.62,6.6,8.2,9.05').split(',')]; K = float(os.environ.get('K', '3')); COLS = int(os.environ.get('COLS', '2'))
BOX = [float(x) for x in os.environ.get('BOX', '-30,150,332,330').split(',')]; PLAIN = bool(os.environ.get('PLAIN')); POSE = json.loads(os.environ.get('POSE', '{}')); BG = os.environ.get('BG', '#587aa3')
JS = """async([ts, K, B, plain, over, bg])=>{ await Intro.ready(); await Squid.ready(); const out = [], w = Math.round((B[2] - B[0]) * K), h = Math.round((B[3] - B[1]) * K), H = 401 * K;
  for (const t of ts) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const p = Object.assign(IntroScenes._pose(t), { rot: 0 }, over), x = (151 - B[0]) * K, y = (396 - B[1]) * K; if (plain) Squid.draw(g, x, y, H, p); else IntroScenes._comic(g, x, y, H, p, 1); out.push(c.toDataURL('image/jpeg', 0.93)); }
  return out; }"""
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--no-proxy-server', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort())
    await pg.goto(f'http://127.0.0.1:{PORT}/dist/test.html'); await pg.wait_for_timeout(2000)
    await pg.evaluate(JS, [[5.6], 1, BOX, PLAIN, POSE, BG]); await pg.wait_for_timeout(800)
    r = await pg.evaluate(JS, [AT, K, BOX, PLAIN, POSE, BG])
    from PIL import Image, ImageDraw
    pics = [Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))) for u in r]; w, h = pics[0].size; cols = min(COLS, len(pics)); rows = (len(pics) + cols - 1) // cols; sh = Image.new('RGB', (cols * w, rows * h)); dr = ImageDraw.Draw(sh)
    for i, im in enumerate(pics):
      x, y = (i % cols) * w, (i // cols) * h; sh.paste(im, (x, y)); dr.rectangle([x, y, x + 40, y + 12], fill=(0, 0, 0)); dr.text((x + 3, y + 1), f'{AT[i]:.2f}', fill=(255, 255, 0))
    sh.save(OUT, quality=90); print('pictures', len(pics), sh.size, 'page errors', errs[:3]); await b.close()
asyncio.run(main())
