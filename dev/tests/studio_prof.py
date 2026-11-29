"""Where the processor's time goes while the Studio plays in the real app (a processor profile, the browser's own calls
charged to the function that made them), for one of the cases of tests/studio_play.py.

  python3 tests/studio_prof.py CASE [seconds=5] [from=1.0 seconds into the clip] [top=24]
  CHAR=1 his character, PORT=8766 another build, SCALE=2 the screen's scale, SMOOTH=0 the Smooth preview switched off
"""
import asyncio, collections, json, os, sys
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
CASE = sys.argv[1]; SECS = float(sys.argv[2]) if len(sys.argv) > 2 else 5; FROM = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0; TOP = int(sys.argv[4]) if len(sys.argv) > 4 else 24
PORT = os.environ.get('PORT', '8765'); CHAR = os.environ.get('CHAR') == '1'; DSF = float(os.environ.get('SCALE', '2')); SMOOTH = os.environ.get('SMOOTH', '1') != '0'
src = open(os.path.join(HERE, 'studio_play.py')).read(); ns = {}; sys.argv = ['x', '/dev/null']; exec(compile(src.split('async def main')[0], 'sp', 'exec'), ns); CFG, LEN = ns['CASES'][CASE]
def summarise(prof, top):
    nodes = {n['id']: n for n in prof['nodes']}; dt = prof['timeDeltas']; self_t = collections.Counter(); tot = 0; parent = {}
    for n in prof['nodes']:
        for c in n.get('children', []): parent[c] = n['id']
    by = collections.Counter(); idle = 0
    for nid, d in zip(prof['samples'], dt):
        cf = nodes[nid]['callFrame']; nm = cf['functionName'] or '(anon)'
        if nm in ('(idle)',): idle += d; continue
        if nm == '(program)': continue
        tot += d
        if cf['url'] or nm == '(garbage collector)': self_t[f"{nm}:{cf['lineNumber'] + 1}"] += d; continue
        q = parent.get(nid); chain = []
        while q and len(chain) < 2:
            pc = nodes[q]['callFrame']
            if pc['url'] and pc['functionName']: chain.append(pc['functionName'])
            q = parent.get(q)
        by[f"{nm} < {' < '.join(chain) or '?'}"] += d
    return tot, idle, by, self_t
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server', '--autoplay-policy=no-user-gesture-required']); pg = await b.new_page(viewport={'width': 1366, 'height': 768}, device_scale_factor=DSF); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg.add_init_script(ns['VSYNC']); await pg.add_init_script(ns['COUNT'])
        await pg.goto('http://127.0.0.1:' + PORT + '/dist/test.html'); await pg.wait_for_timeout(2500)
        click = lambda sel: pg.evaluate("(s)=>document.querySelector(s).click()", sel)
        await click('button[data-group=anim]')
        if CHAR: await click('#animRail button[data-mod=char]'); await pg.wait_for_timeout(1200)
        await click('#animRail button[data-mod=studio]'); await pg.wait_for_timeout(1500)
        if CHAR: await pg.evaluate("""async()=>{ const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet')); const ch = Studio.hooks.char(); ch.puppet = rig.id; await Character.prepare(ch); }""")
        if not SMOOTH: await pg.evaluate("()=>{ const s = document.getElementById('smooth'); if (s.checked) s.click(); }")
        await pg.evaluate("""(o)=>{ const c = Studio.hooks.cfg(), d = Studio.defaults(); ['weather','events','decor','stings','tower','avatar'].forEach(k => { c[k] = d[k]; }); delete c.decor; Object.assign(c, JSON.parse(JSON.stringify(o.cfg)));
          (c.events || []).forEach(e => { if (!e.dur) e.dur = StudioEvents.LEN[e.k] || 8; }); if (o.char) c.avatar = { kind: 'char', x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 }; c.len = o.secs;
          const s = document.getElementById('scrub'); s.value = Math.round(1000 * o.at / o.secs); s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); window.dispatchEvent(new Event('keyup')); }""", {'cfg': CFG, 'char': CHAR, 'secs': LEN, 'at': max(0, FROM - 1)})
        await pg.wait_for_timeout(5000); await click('#playBtn'); await pg.wait_for_timeout(1000)
        cdp = await pg.context.new_cdp_session(pg); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {'interval': 250})
        await pg.evaluate("()=>{ window.__draws=[]; window.__rec=true; }"); await cdp.send('Profiler.start'); await pg.wait_for_timeout(int(SECS * 1000)); prof = (await cdp.send('Profiler.stop'))['profile']
        d = await pg.evaluate("()=>{ window.__rec=false; return { n: window.__draws.length, w: window.__work.length, px: document.getElementById('prev').width + 'x' + document.getElementById('prev').height }; }")
        tot, idle, by, self_t = summarise(prof, TOP); n = max(1, d['n'])
        print(f"{CASE}{' with his character' if CHAR else ''} from {FROM}s for {SECS}s, preview {d['px']}: {d['n'] / SECS:.1f} pictures a second, the page busy {tot / 1000 / SECS / 10:.0f} in a hundred of the time ({tot / 1000 / n:.1f} ms a picture), helpers started {d['w']}")
        rows = [(v, k) for k, v in by.items()] + [(v, k) for k, v in self_t.items()]; rows.sort(reverse=True)
        for v, k in rows[:TOP]: print(f"  {v / 1000 / n:6.2f} ms a picture  {k}")
        if errs: print('errors', errs[:3])
        await b.close()
asyncio.run(main())
