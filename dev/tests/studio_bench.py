"""How long the Studio takes to draw, moment by moment, as the preview draws it (a processor canvas at the preview's size,
playing) or as an export does (1920 by 1080). Every weather, every outside event, the decorations and the states of the
flats, with or without his character. For each case: the first run through (cold: anything made on the way shows as one
long frame, which is a hitch he would see) and a second run (warm: the steady cost).

  python3 tests/studio_bench.py OUT.json [width=1100] [preview|export] [case names, comma separated]

  CHAR=1   his character sits in the room (needs dev/tmp_puppet.puppet)      PORT=8766  another build
  FPS=60   how many moments a second are drawn                               FMT=9:16   the tall frame
  REST=6   one paused picture and a rest of that many seconds before the first run through (as when he sets a clip up and
           then presses Play: the Studio gets ready ahead while it rests)
"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
OUT = sys.argv[1]; CW = int(sys.argv[2]) if len(sys.argv) > 2 else 1100; MODE = sys.argv[3] if len(sys.argv) > 3 else 'preview'
ONLY = [x for x in (sys.argv[4].split(',') if len(sys.argv) > 4 else []) if x]
PORT = os.environ.get('PORT', '8765'); CHAR = os.environ.get('CHAR') == '1'; FPS = int(os.environ.get('FPS', '60')); FMT = os.environ.get('FMT', '16:9'); REST = float(os.environ.get('REST', '0'))
EVENTS = ['plane', 'demolish', 'squid', 'telly', 'bonfire', 'polis', 'carfire', 'ufo', 'gull', 'summer', 'spell', 'strike']
CASES = [{'name': 'wx:' + w, 'cfg': {'weather': w}, 't0': 0, 't1': 6} for w in ['dry', 'drizzle', 'rain', 'downpour', 'storm', 'snow']]
CASES += [{'name': 'ev:' + k, 'cfg': {'weather': 'rain', 'events': [{'id': 'e1', 'k': k, 'start': 0.5, 'dur': 0, 'text': 'PATTER'}]}, 'ev': k} for k in EVENTS]
CASES += [{'name': 'ev:plane+storm', 'cfg': {'weather': 'storm', 'events': [{'id': 'e1', 'k': 'plane', 'start': 0.5, 'dur': 0}]}, 'ev': 'plane'},
          {'name': 'ev:plane+snow', 'cfg': {'weather': 'snow', 'events': [{'id': 'e1', 'k': 'plane', 'start': 0.5, 'dur': 0}]}, 'ev': 'plane'},
          {'name': 'ev:many', 'cfg': {'weather': 'storm', 'events': [{'id': 'a', 'k': 'plane', 'start': 0.5, 'dur': 0}, {'id': 'b', 'k': 'carfire', 'start': 2, 'dur': 0}, {'id': 'c', 'k': 'polis', 'start': 6, 'dur': 0}]}, 't0': 0, 't1': 18}]
CASES += [{'name': 'tower:' + s, 'cfg': {'weather': 'rain', 'tower': s}, 't0': 0, 't1': 4} for s in ['rubble', 'leaning', 'scaffold', 'patched']]
CASES += [{'name': 'decor:' + d, 'cfg': {'weather': 'rain' if d not in ('christmas', 'hogmanay') else 'snow', 'decor': d}, 't0': 0, 't1': 6} for d in ['halloween', 'bonfire', 'standrew', 'christmas', 'hogmanay', 'burns', 'valentine', 'easter', 'match']]
CASES += [{'name': 'stings', 'cfg': {'weather': 'storm', 'stings': [{'id': 's1', 'k': 'thunder', 'start': 1, 'dur': 1.5}, {'id': 's2', 'k': 'flicker', 'start': 3, 'dur': 1.5}, {'id': 's3', 'k': 'blackout', 'start': 5, 'dur': 2}]}, 't0': 0, 't1': 8}]

SETUP = """async (o) => {
  if (o.char) { const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet'));
    const ch = Object.assign(Character.defaults(), { puppet: rig.id }); await Character.prepare(ch); Studio.hooks.char = () => ch; window.__ch = ch; }
  await Studio.ready(); const d = E.dims(o.fmt); window.__W = d.W; window.__H = d.H;
  const w = o.mode === 'export' ? d.W : Math.round(o.cw * (d.W > d.H ? 1 : d.W / d.H)), h = Math.round(w * d.H / d.W);
  window.__cv = document.createElement('canvas'); __cv.width = w; __cv.height = h; window.__g = __cv.getContext('2d', o.mode === 'export' ? {} : { willReadFrequently: true }); window.__k = w / d.W; return [w, h]; }"""
RUN = """async (o) => {
  const c = Object.assign(Studio.defaults(), JSON.parse(JSON.stringify(o.cfg)));
  if (o.char) c.avatar = { kind: 'char', x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 };
  (c.events || []).forEach(e => { if (!e.dur) e.dur = StudioEvents.LEN[e.k] || 8; });
  await Studio.prepare(c);
  let t0 = o.t0, t1 = o.t1; if (o.ev) { const e = c.events[0]; t0 = 0; t1 = e.start + e.dur + 1.5; }
  const look = { format: o.fmt, scheme: 'saltire', preview: o.mode !== 'export', paused: false }, n = Math.round((t1 - t0) * o.fps);
  const pass = () => { const ts = new Float32Array(n); for (let i = 0; i < n; i++) { const t = t0 + i / o.fps, a = performance.now(); __g.setTransform(__k, 0, 0, __k, 0, 0); Studio.draw(__g, t, c, look, __W, __H); __g.getImageData(0, 0, 1, 1); ts[i] = performance.now() - a; } return ts; };
  const st = ts => { const s = Array.from(ts).sort((a, b) => a - b), q = f => +s[Math.min(n - 1, Math.floor(n * f))].toFixed(1); let im = 0; ts.forEach((x, i) => { if (x > ts[im]) im = i; }); return { med: q(0.5), p90: q(0.9), p99: q(0.99), max: +s[n - 1].toFixed(1), at: +(t0 + im / o.fps).toFixed(2), mean: +(s.reduce((a, b) => a + b, 0) / n).toFixed(1) }; };
  if (o.rest) { __g.setTransform(__k, 0, 0, __k, 0, 0); Studio.draw(__g, t0, c, Object.assign({}, look, { paused: true }), __W, __H); __g.getImageData(0, 0, 1, 1); await new Promise(r => setTimeout(r, o.rest * 1000)); }   // a paused picture, then a rest: the Studio gets ready ahead
  const cold = pass(); await new Promise(r => setTimeout(r, 300)); const warm = pass();
  return { n, t0, t1, cold: st(cold), warm: st(warm), series: Array.from(warm).map(x => +x.toFixed(1)), coldSeries: Array.from(cold).map(x => +x.toFixed(1)) }; }"""

async def main():
    async with async_playwright() as p:
        res = {}
        for cs in CASES:
            if ONLY and not any(cs['name'] == o or cs['name'].startswith(o) for o in ONLY): continue
            # a fresh page for every case, so "cold" really is the first time it is drawn
            b = await p.chromium.launch(args=['--no-proxy-server']); pg = await b.new_page(viewport={'width': 1600, 'height': 1000}); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
            await pg.goto('http://127.0.0.1:' + PORT + '/dist/test.html'); await pg.wait_for_timeout(1200)
            size = await pg.evaluate(SETUP, {'char': CHAR, 'cw': CW, 'mode': MODE, 'fmt': FMT})
            r = await pg.evaluate(RUN, {'cfg': cs['cfg'], 'char': CHAR, 'mode': MODE, 'fmt': FMT, 'fps': FPS, 't0': cs.get('t0', 0), 't1': cs.get('t1', 6), 'ev': cs.get('ev'), 'rest': REST})
            res[cs['name']] = r; w, c = r['warm'], r['cold']
            print(f"{cs['name']:16s} {size[0]}x{size[1]}  warm med {w['med']:5.1f} p90 {w['p90']:5.1f} max {w['max']:6.1f} at {w['at']:5.2f}s | cold max {c['max']:6.1f} at {c['at']:5.2f}s" + (('  ERR ' + errs[0][:80]) if errs else ''), flush=True)
            await b.close()
        json.dump(res, open(OUT, 'w'))
asyncio.run(main())
