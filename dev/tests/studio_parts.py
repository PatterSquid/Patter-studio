"""Where a Studio frame's time goes, part by part (the room, each thing in the window, the lights, him): Studio's own
marks (Studio._dbg) time each part with the canvas made to finish its painting at the part's end. Averages over a run of
frames a sixtieth of a second apart (FPS=30 for a thirtieth).

  python3 tests/studio_parts.py CASE [t=3] [width=1100] [preview|export]     CASE as in tests/studio_opcost.py
  CHAR=1 his character, N=60 frames, PORT=8766 another build (one with the marks), FMT=9:16, PAUSED=1 a paused preview
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
CASE = sys.argv[1]; T = float(sys.argv[2]) if len(sys.argv) > 2 else 3.0; CW = int(sys.argv[3]) if len(sys.argv) > 3 else 1100; MODE = sys.argv[4] if len(sys.argv) > 4 else 'preview'
PORT = os.environ.get('PORT', '8765'); CHAR = os.environ.get('CHAR') == '1'; N = int(os.environ.get('N', '60')); FMT = os.environ.get('FMT', '16:9'); FPS = int(os.environ.get('FPS', '60')); PAUSED = os.environ.get('PAUSED') == '1'
def case_cfg(name):
    if name.strip().startswith('{'): return json.loads(name)
    src = open(os.path.join(HERE, 'studio_bench.py')).read().split('SETUP = ')[0]; sys.argv = ['x', '/dev/null']; ns = {}; exec(compile(src, 'sb', 'exec'), ns); return next(c['cfg'] for c in ns['CASES'] if c['name'] == name)
CFG = case_cfg(CASE)
JS = """async (o) => {
  if (o.char) { const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet'));
    const ch = Object.assign(Character.defaults(), { puppet: rig.id }); await Character.prepare(ch); Studio.hooks.char = () => ch; }
  await Studio.ready(); const d = E.dims(o.fmt), W = d.W, H = d.H, w = o.mode === 'export' ? W : Math.round(o.cw * (W > H ? 1 : W / H)), h = Math.round(w * H / W);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', o.mode === 'export' ? {} : { willReadFrequently: true }), k = w / W;
  const c = Object.assign(Studio.defaults(), o.cfg); if (o.char) c.avatar = { kind: 'char', x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 };
  (c.events || []).forEach(e => { if (!e.dur) e.dur = StudioEvents.LEN[e.k] || 8; }); await Studio.prepare(c);
  const look = { format: o.fmt, scheme: 'saltire', preview: o.mode !== 'export', paused: !!o.paused }, D = Studio._dbg;
  const frame = i => { g.setTransform(k, 0, 0, k, 0, 0); Studio.draw(g, o.t + i / o.fps, c, look, W, H); g.getImageData(0, 0, 1, 1); };
  for (let r = 0; r < 2; r++) for (let i = 0; i < o.n; i++) frame(i); await new Promise(r => setTimeout(r, 300)); for (let i = 0; i < o.n; i++) frame(i);
  const ts = []; for (let i = 0; i < o.n; i++) { const a = performance.now(); frame(i); ts.push(performance.now() - a); } const series = ts.map(x => +x.toFixed(1)); ts.sort((x, y) => x - y);
  D.acc = {}; D.on = true; let tot = performance.now(); for (let i = 0; i < o.n; i++) frame(i); tot = performance.now() - tot; D.on = false;
  return { series, size: [w, h], plain: +ts[o.n >> 1].toFixed(1), worst: +ts[o.n - 1].toFixed(1), marked: +(tot / o.n).toFixed(1), parts: Object.entries(D.acc || {}).map(([n2, ms]) => [n2, +(ms / o.n).toFixed(2)]).sort((x, y) => y[1] - x[1]) }; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server']); pg = await b.new_page(viewport={'width': 1600, 'height': 1000}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg.goto('http://127.0.0.1:' + PORT + '/dist/test.html'); await pg.wait_for_timeout(1200)
        r = await pg.evaluate(JS, {'cfg': CFG, 'char': CHAR, 'cw': CW, 'mode': MODE, 'fmt': FMT, 't': T, 'n': N, 'paused': PAUSED, 'fps': FPS})
        print(f"{CASE} from {T}s, {r['size'][0]}x{r['size'][1]} {MODE}{' paused' if PAUSED else ''}{' with his character' if CHAR else ''}: a frame {r['plain']} ms (worst {r['worst']}); timed part by part {r['marked']} ms")
        print('   ' + '   '.join(f"{n} {ms}" for n, ms in r['parts'] if ms >= 0.03))
        if os.environ.get('SERIES'): print('   frames:', ' '.join(str(x) for x in r['series']))
        if errs: print('errors', errs[:3])
        await b.close()
asyncio.run(main())
