"""How long the intro's frames take to draw at full HD, as an export draws them. usage: intro_time.py [port] [fps]
Prints the average, the slowest frames and how many frames were drawn through the motion blur (they cost more)."""
import asyncio, sys, json
from playwright.async_api import async_playwright
PORT = sys.argv[1] if len(sys.argv) > 1 else '8765'; FPS = float(sys.argv[2]) if len(sys.argv) > 2 else 30
JS = """async(fps)=>{ await Intro.ready(); const cfg = Object.assign(Intro.defaults(), { episode: 'The Great Buckfast Shortage' }), c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const g = c.getContext('2d'), d = Intro.duration(cfg), ms = [];
  const one = t => { g.setTransform(1, 0, 0, 1, 0, 0); const t0 = performance.now(); Intro.draw(g, t, cfg, { exporting: true }, 1920, 1080); g.getImageData(0, 0, 1, 1); return performance.now() - t0; };
  one(1); one(12); await new Promise(r => setTimeout(r, 800)); for (let i = 0; i < d * fps; i++) ms.push([+(i / fps).toFixed(3), one(i / fps)]);
  const v = ms.map(m => m[1]), mean = v.reduce((a, b) => a + b, 0) / v.length, top = ms.slice().sort((a, b) => b[1] - a[1]).slice(0, 6).map(m => m[0] + 's ' + m[1].toFixed(0) + 'ms');
  const sec = []; for (let s0 = 0; s0 < d; s0++) { const q = ms.filter(m => m[0] >= s0 && m[0] < s0 + 1).map(m => m[1]); sec.push(Math.round(q.reduce((a, b) => a + b, 0) / Math.max(1, q.length))); }
  return { sec, frames: v.length, mean: +mean.toFixed(1), total: +(v.reduce((a, b) => a + b, 0) / 1000).toFixed(1), over50: v.filter(x => x > 50).length, over100: v.filter(x => x > 100).length, top }; }"""
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--no-proxy-server', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.goto(f'http://127.0.0.1:{PORT}/dist/test.html'); await pg.wait_for_timeout(2000)
    print(json.dumps(await pg.evaluate(JS, FPS)), 'page errors', errs[:3]); await b.close()
asyncio.run(main())
