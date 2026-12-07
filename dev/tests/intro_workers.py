"""The intro drawn by the export helpers against the page: the same frames? usage: intro_workers.py [port]
A video that is only the intro (with an episode title) is exported as PNG frames twice, with the helpers and without,
and the frames at its blurred moments (the squeeze, the boot, the flight, the road, getting up, the ned, the spew, the
episode line, the cone) are compared. Also says how long each export took."""
import asyncio, sys, json
from playwright.async_api import async_playwright
PORT = sys.argv[1] if len(sys.argv) > 1 else '8765'
JS = """async()=>{ await Intro.ready(); const cfg = Object.assign(Intro.defaults(), { episode: 'The Great Buckfast Shortage' }), d = Intro.duration(cfg);
  const v = { v: 2, items: [{ id: 'i1', kind: 'clip', mod: 'intro', cfg, inPt: 0, outPt: d, hold: 0 }], tracks: [] }, look = { scheme: 'saltire', format: '16:9' }, fps = 30, keep = [13, 55, 61, 75, 123, 214, 330, 355, 396, 420];
  const run = async workers => { const files = {}, dir = { getFileHandle: async name => ({ createWritable: async () => { const parts = []; return { write: async b => parts.push(b), close: async () => { files[name] = new Blob(parts); } }; } }) };
    const r = await CutExport.run(v, look, { fps, res: '720', png: true, dir, workers, blur: 'off' }), shots = {};
    for (const i of keep) { const b = files['frame_' + String(i).padStart(5, '0') + '.png']; if (!b) continue; const bm = await createImageBitmap(b), cv = new OffscreenCanvas(640, 360); cv.getContext('2d').drawImage(bm, 0, 0, 640, 360); shots[i] = cv.getContext('2d').getImageData(0, 0, 640, 360).data; }
    return { r, shots, count: Object.keys(files).length }; };
  const A = await run(undefined), B = await run(false), diff = {};
  for (const i of keep) { const X = A.shots[i], Y = B.shots[i]; if (!X || !Y) { diff[i] = 'missing'; continue; } let s = 0, big = 0; for (let k = 0; k < X.length; k += 4) { const q = Math.abs(X[k] - Y[k]) + Math.abs(X[k + 1] - Y[k + 1]) + Math.abs(X[k + 2] - Y[k + 2]); s += q; if (q > 60) big++; } diff[i] = +(s / (X.length / 4)).toFixed(2) + (big ? ' (' + big + ' px far off)' : ''); }
  return { helpers: A.r.helpers, frames: A.count, secsWith: +A.r.secs.toFixed(1), secsWithout: +B.r.secs.toFixed(1), diff }; }"""
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--no-proxy-server', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.goto(f'http://127.0.0.1:{PORT}/dist/test.html'); await pg.wait_for_timeout(2500)
    print(json.dumps(await pg.evaluate(JS)), 'page errors', errs[:3]); await b.close()
asyncio.run(main())
