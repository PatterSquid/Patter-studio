"""Where a Studio frame's time goes. Every painting call on every canvas (the preview and all the scratch pictures) is
painted on its own and timed, and charged to the functions that made it; then the same frames with the painting calls
switched off, which leaves the script's own share.

  python3 tests/studio_opcost.py CASE [t=3] [width=1100] [preview|export]

  CASE is a name from tests/studio_bench.py (ev:plane, wx:storm, decor:christmas ...) or settings as JSON.
  CHAR=1 his character in the room, N=8 frames averaged (a thirtieth of a second apart), DEPTH=3 names in a chain,
  PORT=8766 another build, FMT=9:16.
"""
import asyncio, json, os, sys, importlib.util
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
CASE = sys.argv[1]; T = float(sys.argv[2]) if len(sys.argv) > 2 else 3.0; CW = int(sys.argv[3]) if len(sys.argv) > 3 else 1100; MODE = sys.argv[4] if len(sys.argv) > 4 else 'preview'
PORT = os.environ.get('PORT', '8765'); CHAR = os.environ.get('CHAR') == '1'; N = int(os.environ.get('N', '8')); DEPTH = int(os.environ.get('DEPTH', '3')); FMT = os.environ.get('FMT', '16:9')
def case_cfg(name):
    if name.strip().startswith('{'): return json.loads(name)
    sys.argv = ['x', '/dev/null']; spec = importlib.util.spec_from_file_location('sb', os.path.join(HERE, 'studio_bench.py')); src = open(os.path.join(HERE, 'studio_bench.py')).read().split('SETUP = ')[0]
    ns = {}; exec(compile(src, 'sb', 'exec'), ns); return next(c['cfg'] for c in ns['CASES'] if c['name'] == name)
CFG = case_cfg(CASE)
JS = """async (o) => {
  if (o.char) { const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet'));
    const ch = Object.assign(Character.defaults(), { puppet: rig.id }); await Character.prepare(ch); Studio.hooks.char = () => ch; }
  await Studio.ready(); const d = E.dims(o.fmt), W = d.W, H = d.H, w = o.mode === 'export' ? W : Math.round(o.cw * (W > H ? 1 : W / H)), h = Math.round(w * H / W);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', o.mode === 'export' ? {} : { willReadFrequently: true }), k = w / W;
  const c = Object.assign(Studio.defaults(), o.cfg); if (o.char) c.avatar = { kind: 'char', x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 };
  (c.events || []).forEach(e => { if (!e.dur) e.dur = StudioEvents.LEN[e.k] || 8; }); await Studio.prepare(c);
  const look = { format: o.fmt, scheme: 'saltire', preview: o.mode !== 'export', paused: false };
  const frame = i => { g.setTransform(k, 0, 0, k, 0, 0); Studio.draw(g, o.t + i / 30, c, look, W, H); };
  for (let r = 0; r < 2; r++) for (let i = 0; i < o.n; i++) { frame(i); g.getImageData(0, 0, 1, 1); }
  const plainT = []; for (let i = 0; i < o.n; i++) { const a = performance.now(); frame(i); g.getImageData(0, 0, 1, 1); plainT.push(performance.now() - a); }
  const protos = [CanvasRenderingContext2D.prototype].concat(typeof OffscreenCanvasRenderingContext2D !== 'undefined' ? [OffscreenCanvasRenderingContext2D.prototype] : []);
  const names = ['fill', 'stroke', 'fillRect', 'strokeRect', 'drawImage', 'fillText', 'strokeText', 'clearRect', 'putImageData'], agg = {}, skip = /^(Array\\.|new |Object\\.forEach|forEach|map|frame$|eval|async |Promise)/;
  const saved = protos.map(P => { const s = {}; names.concat(['getImageData']).forEach(n => { s[n] = P[n]; }); return s; });
  protos.forEach((P, pi) => { const s = saved[pi]; names.forEach(n => { P[n] = function (...a) { try { s.getImageData.call(this, 0, 0, 1, 1); } catch (e) { }
    const t0 = performance.now(); const r = s[n].apply(this, a); try { s.getImageData.call(this, 0, 0, 1, 1); } catch (e) { } const dt = performance.now() - t0;
    const st = new Error().stack.split('\\n').slice(2).map(l => { const m = /at (?:async )?([^ (]+) \\(/.exec(l); return m ? m[1].replace(/^Object\\./, '') : ''; }).filter(x => x && !skip.test(x) && x !== 'draw' && x !== 'drawAt');
    const key = n + ' < ' + st.slice(0, o.depth).join(' < '), e = agg[key] || (agg[key] = { n: 0, ms: 0 }); e.n++; e.ms += dt;
    const top = st[st.length - 1] || '?', e2 = agg['# ' + top] || (agg['# ' + top] = { n: 0, ms: 0 }); e2.n++; e2.ms += dt; return r; }; }); });
  let paint = performance.now(); for (let i = 0; i < o.n; i++) frame(i); paint = performance.now() - paint;
  // what the timing itself costs a call (a dot drawn 400 times through the same wrapper), taken off every line
  const cal = (function calib() { const c2 = document.createElement('canvas'); c2.width = c2.height = 8; const g2 = c2.getContext('2d', { willReadFrequently: true }); for (let i = 0; i < 400; i++) g2.fillRect(0, 0, 1, 1); const e = agg['fillRect < calib']; delete agg['fillRect < calib']; delete agg['# calib']; return e ? e.ms / e.n : 0; })();
  // the script alone: the painting calls do nothing
  protos.forEach((P, pi) => { names.forEach(n => { P[n] = function () { }; }); });
  const scr = []; for (let i = 0; i < o.n; i++) { const a = performance.now(); frame(i); scr.push(performance.now() - a); }
  protos.forEach((P, pi) => { names.forEach(n => { P[n] = saved[pi][n]; }); });
  const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const rows = Object.entries(agg).map(([k2, v]) => [+(Math.max(0, v.ms - v.n * cal) / o.n).toFixed(2), +(v.n / o.n).toFixed(1), k2]).sort((x, y) => y[0] - x[0]);
  return { cal: +cal.toFixed(4), size: [w, h], plain: +med(plainT).toFixed(1), script: +med(scr).toFixed(1), painted: +(rows.filter(r => r[2][0] !== '#').reduce((a, r) => a + r[0], 0)).toFixed(1), calls: +(rows.filter(r => r[2][0] !== '#').reduce((a, r) => a + r[1], 0)).toFixed(0),
    groups: rows.filter(r => r[2][0] === '#').slice(0, 24), top: rows.filter(r => r[2][0] !== '#').slice(0, o.top) }; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server']); pg = await b.new_page(viewport={'width': 1600, 'height': 1000}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg.goto('http://127.0.0.1:' + PORT + '/dist/test.html'); await pg.wait_for_timeout(1200)
        r = await pg.evaluate(JS, {'cfg': CFG, 'char': CHAR, 'cw': CW, 'mode': MODE, 'fmt': FMT, 't': T, 'n': N, 'depth': DEPTH, 'top': int(os.environ.get('TOP', '34'))})
        print(f"{CASE} at {T}s {r['size'][0]}x{r['size'][1]} {MODE}{' with his character' if CHAR else ''}: frame {r['plain']} ms as it is, script alone {r['script']} ms, {r['calls']} painting calls a frame (painted one by one they add up to {r['painted']} ms, the timing's own {r['cal']} ms a call taken off)")
        print(' by part:'); [print(f"   {x[0]:6.2f} ms  {x[1]:6.1f} calls  {x[2][2:]}") for x in r['groups']]
        print(' by call:'); [print(f"   {x[0]:6.2f} ms  {x[1]:6.1f}  {x[2]}") for x in r['top']]
        if errs: print('errors', errs[:3])
        await b.close()
asyncio.run(main())
