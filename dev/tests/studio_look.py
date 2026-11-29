"""The playing preview against the exact picture, side by side: the same moment of a Studio clip drawn the way the
preview draws it while playing (the kept still part, the kept wet glass, his lighting at a little over half size) and
the way a paused frame and an export draw it, with the difference between the two made eight times stronger.
The moment is put on the start of a step of the camera (a twelfth of a second), so the camera is in the same place.

  python3 tests/studio_look.py OUT.png CASE [t=3] [width=1100]      CASE as in tests/studio_bench.py, or settings as JSON
  CHAR=1 his character, PORT=8766 another build, FMT=9:16, CROP=x,y,w,h a part of the picture at full size (in preview pixels)
Prints how far apart the two are.
"""
import asyncio, base64, io, json, os, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]; CASE = sys.argv[2]; T = float(sys.argv[3]) if len(sys.argv) > 3 else 3.0; CW = int(sys.argv[4]) if len(sys.argv) > 4 else 1100
PORT = os.environ.get('PORT', '8765'); CHAR = os.environ.get('CHAR') == '1'; FMT = os.environ.get('FMT', '16:9'); CROP = os.environ.get('CROP')
def case_cfg(name):
    if name.strip().startswith('{'): return json.loads(name)
    src = open(os.path.join(HERE, 'studio_bench.py')).read().split('SETUP = ')[0]; sys.argv = ['x', '/dev/null']; ns = {}; exec(compile(src, 'sb', 'exec'), ns); return next(c['cfg'] for c in ns['CASES'] if c['name'] == name)
CFG = case_cfg(CASE); T = round(T * 12) / 12
JS = """async (o) => {
  if (o.char) { const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet'));
    const ch = Object.assign(Character.defaults(), { puppet: rig.id }); await Character.prepare(ch); Studio.hooks.char = () => ch; }
  await Studio.ready(); const d = E.dims(o.fmt), W = d.W, H = d.H, w = Math.round(o.cw * (W > H ? 1 : W / H)), h = Math.round(w * H / W), k = w / W;
  const c = Object.assign(Studio.defaults(), o.cfg); if (o.char) c.avatar = { kind: 'char', x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 };
  (c.events || []).forEach(e => { if (!e.dur) e.dur = StudioEvents.LEN[e.k] || 8; }); await Studio.prepare(c);
  const mkc = () => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv.getContext('2d', { willReadFrequently: true }); }, A = mkc(), B = mkc();
  const draw = (g, t, paused) => { g.setTransform(k, 0, 0, k, 0, 0); Studio.draw(g, t, c, { format: o.fmt, scheme: 'saltire', preview: true, paused }, W, H); g.getImageData(0, 0, 1, 1); };
  // playing: run up to the moment as the player would, so everything kept is in place; paused: the moment itself
  for (let r = 0; r < 3; r++) { for (let i = 30; i >= 0; i--) draw(A, o.t - i / 60, false); draw(B, o.t, true); await new Promise(r2 => setTimeout(r2, 150)); }
  return [A.canvas.toDataURL('image/png'), B.canvas.toDataURL('image/png')]; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server']); pg = await b.new_page(viewport={'width': 1600, 'height': 1000}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg.goto('http://127.0.0.1:' + PORT + '/dist/test.html'); await pg.wait_for_timeout(1200)
        a, c = await pg.evaluate(JS, {'cfg': CFG, 'char': CHAR, 'cw': CW, 'fmt': FMT, 't': T})
        A = Image.open(io.BytesIO(base64.b64decode(a.split(',')[1]))).convert('RGB'); B = Image.open(io.BytesIO(base64.b64decode(c.split(',')[1]))).convert('RGB'); D = ImageChops.difference(A, B)
        px = list(D.getdata()); n = len(px); mx = [max(q) for q in px]
        print(f"{CASE} at {T:.3f}s {A.size[0]}x{A.size[1]}{' with his character' if CHAR else ''}: playing against exact: mean {sum(mx)/n:.2f} levels, over 8 levels {100*sum(1 for q in mx if q > 8)/n:.2f} in a hundred, over 24 {100*sum(1 for q in mx if q > 24)/n:.3f}, worst {max(mx)}")
        if CROP: x, y, w, h = [int(q) for q in CROP.split(',')]; A, B, D = [im.crop((x, y, x + w, y + h)) for im in (A, B, D)]
        D = D.point(lambda q: min(255, q * 8)); W2, H2 = A.size; sheet = Image.new('RGB', (W2 * 3 + 16, H2), (20, 20, 24)); sheet.paste(A, (0, 0)); sheet.paste(B, (W2 + 8, 0)); sheet.paste(D, (W2 * 2 + 16, 0)); sheet.save(OUT)
        if errs: print('errors', errs[:3])
        await b.close()
asyncio.run(main())
