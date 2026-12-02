"""A finished thumbnail from every layout, saved as the JPG the Save button makes, with his character cut out in each
picture place (the stand in remover from tests/thumb_kit.py gives the cut out made by tests/thumb_fixtures.py):
python3 tests/thumb_preview.py OUT [port]. For a look at the layouts, old and new, as he would get them."""
import asyncio, sys, os, base64
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(__file__))
from thumb_kit import open_tab
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/thumb_prev'; PORT = sys.argv[2] if len(sys.argv) > 2 else '8765'; os.makedirs(OUT, exist_ok=True)
WORDS = {'split': 'TOO WEE\nTO FAIL', 'shock': 'NAE\nCHANCE', 'word': 'RAGING'}
async def main():
  async with async_playwright() as p:
    b, pg, errs = await open_tab(p, PORT); await pg.evaluate("__kit.stubCut()")
    keys = await pg.evaluate("Object.keys(Thumb.TEMPLATES)"); print('layouts', keys)
    for k in keys:
      for fmt in ['16:9', '9:16']:
        data = await pg.evaluate("""async ([k, fmt, words]) => { const W = Thumb._W; W.cfg.fmt = fmt; W.cfg.layers = []; Thumb.applyTemplate(W.cfg, k); Thumb._T.changed(true);
          for (const L of W.cfg.layers.filter(L => L.k === 'image' && L.slot)) { await __kit.addPic('me.png', L); await __kit.wait(700); }
          if (words) { const T = W.cfg.layers.find(L => L.k === 'text'); if (T) T.text = words; } Thumb._T.changed(true); await __kit.wait(500); if (typeof FontLib !== 'undefined' && FontLib.idle) await FontLib.idle(); try { await document.fonts.ready; } catch (e) { } await __kit.wait(300);
          const b = await Thumb._blob({ fmt: 'jpg', scale: 1 }); const r = new FileReader(); return await new Promise(res => { r.onload = () => res([r.result.split(',')[1], b.size]); r.readAsDataURL(b); }); }""", [k, fmt, WORDS.get(k)])
        open(f"{OUT}/thumb_{k}_{fmt.replace(':', 'x')}.jpg", 'wb').write(base64.b64decode(data[0])); print(k, fmt, data[1], 'bytes', flush=True)
    print('errors', errs[:6]); await b.close()
asyncio.run(main())
