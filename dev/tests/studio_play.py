"""The Studio playing in the real app, as he sees it: how evenly the preview's pictures arrive, the stutters and when in
the clip they fall, whether the Smooth preview's helpers were started, for the busy cases (the plane into the flats in a
storm, several things at once, decorations) with or without his character.

Frames are started only on a 60 a second screen's refreshes (headless Chromium otherwise starts the next frame at any
gap), on a screen at scale 2 with the processor slowed, the stand in for his laptop used by tests/pacing.py.

  python3 tests/studio_play.py OUT.json [screen scale=2] [processor slowdown=1] [cases, comma separated]

  CHAR=1     his character sits in the room (needs dev/tmp_puppet.puppet)
  REST=5     seconds the preview rests before Play (when the Studio gets ready ahead); REST=0 presses Play at once
  PATTERN=1  also prints how many refreshes each picture was held, a line a second (22222 is an even thirty a second)
  PORT=8766  another build (the published one, from a worktree)
  cases: rain storm snow plane plane+storm many squid christmas standrew
"""
import asyncio, json, os, statistics, sys
from playwright.async_api import async_playwright
OUT = sys.argv[1]; DSF = float(sys.argv[2]) if len(sys.argv) > 2 else 2; THR = float(sys.argv[3]) if len(sys.argv) > 3 else 1
ONLY = [x for x in (sys.argv[4].split(',') if len(sys.argv) > 4 else []) if x]
PORT = os.environ.get('PORT', '8765'); CHAR = os.environ.get('CHAR') == '1'; REST = float(os.environ.get('REST', '5'))
ev = lambda k, st=0.5, i='e1': {'id': i, 'k': k, 'start': st, 'dur': 0}
CASES = {'rain': ({'weather': 'rain'}, 8), 'storm': ({'weather': 'storm'}, 8), 'snow': ({'weather': 'snow'}, 8),
         'plane': ({'weather': 'rain', 'events': [ev('plane')]}, 17), 'plane+storm': ({'weather': 'storm', 'events': [ev('plane')]}, 17),
         'many': ({'weather': 'storm', 'events': [ev('plane', 0.5, 'a'), ev('carfire', 2, 'b'), ev('polis', 6, 'c')]}, 18), 'squid': ({'weather': 'rain', 'events': [ev('squid')]}, 15),
         'christmas': ({'weather': 'snow', 'decor': 'christmas'}, 8), 'standrew': ({'weather': 'rain', 'decor': 'standrew'}, 8)}
VSYNC = """(()=>{ const P=1000/60, t0=performance.now(), slot=now=>Math.floor((now-t0+2)/P); let q=[], timer=0, id=0, lastK=-1;
  const pump=()=>{ timer=0; const now=performance.now(); let k=slot(now); if(k<=lastK){ timer=setTimeout(pump, Math.max(0,(lastK+1)*P+t0-now)); return; } lastK=k; const b=k*P+t0, run=q; q=[]; window.__frameT=b; run.forEach(([i,f])=>{ try{ f(b); }catch(e){ console.error(e); } }); };
  window.requestAnimationFrame=f=>{ const i=++id; q.push([i,f]); if(!timer){ const now=performance.now(), next=(Math.max(slot(now),lastK)+1)*P+t0; timer=setTimeout(pump, Math.max(0,next-now)); } return i; }; window.cancelAnimationFrame=i=>{ q=q.filter(x=>x[0]!==i); }; })()"""
COUNT = """(()=>{ const c=CanvasRenderingContext2D.prototype.clearRect; window.__draws=[]; window.__work=[]; CanvasRenderingContext2D.prototype.clearRect=function(){ if(this.canvas&&this.canvas.id==='prev'&&window.__rec){ const el=document.querySelector('#time b'); window.__draws.push([window.__frameT||performance.now(), el?el.textContent:'', performance.now(), this.canvas.width]); } return c.apply(this,arguments); };
  const W=window.Worker; window.Worker=function(...a){ window.__work.push(performance.now()); return new W(...a); }; window.Worker.prototype=W.prototype; })()"""
async def main():
    res = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server', '--autoplay-policy=no-user-gesture-required']); pg = await b.new_page(viewport={'width': 1366, 'height': 768}, device_scale_factor=DSF); errs = []
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg.add_init_script(VSYNC); await pg.add_init_script(COUNT)
        await pg.goto('http://127.0.0.1:' + PORT + '/dist/test.html'); await pg.wait_for_timeout(2500)
        click = lambda sel: pg.evaluate("(s)=>document.querySelector(s).click()", sel)
        await click('button[data-group=anim]')
        if CHAR: await click('#animRail button[data-mod=char]'); await pg.wait_for_timeout(1200)   # the Character tab once, so there is a character to sit in the room
        await click('#animRail button[data-mod=studio]'); await pg.wait_for_timeout(1500)
        if CHAR: await pg.evaluate("""async()=>{ const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet')); const ch = Studio.hooks.char(); ch.puppet = rig.id; await Character.prepare(ch); }""")
        cdp = await pg.context.new_cdp_session(pg); await cdp.send('Emulation.setCPUThrottlingRate', {'rate': THR})
        print('preview', await pg.evaluate("()=>({ processor: E.previewOnCpu(), scale: devicePixelRatio, pixels: document.getElementById('prev').width + 'x' + document.getElementById('prev').height })"), 'slowdown', THR, 'his character' if CHAR else 'no character', flush=True)
        for name, (cfg, secs) in CASES.items():
            if ONLY and name not in ONLY: continue
            await pg.evaluate("()=>{ window.__work=[]; }")
            await pg.evaluate("""(o)=>{ const c = Studio.hooks.cfg(), d = Studio.defaults(); ['weather','events','decor','stings','tower','avatar'].forEach(k => { c[k] = d[k]; }); delete c.decor; Object.assign(c, JSON.parse(JSON.stringify(o.cfg)));
              (c.events || []).forEach(e => { if (!e.dur) e.dur = StudioEvents.LEN[e.k] || 8; }); if (o.char) c.avatar = { kind: 'char', x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 }; c.len = o.secs;
              const s = document.getElementById('scrub'); s.value = 0; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); window.dispatchEvent(new Event('keyup')); }""", {'cfg': cfg, 'char': CHAR, 'secs': secs})
            await pg.wait_for_timeout(int(600 + REST * 1000))
            await pg.evaluate("()=>{ window.__draws=[]; window.__rec=true; }"); await click('#playBtn'); await pg.wait_for_timeout(int(secs * 1000 + 600))
            d = await pg.evaluate("()=>{ window.__rec=false; return { d: window.__draws, w: window.__work.length, playing: document.getElementById('playBtn').dataset.s, px: document.getElementById('prev').width + 'x' + document.getElementById('prev').height }; }")
            if d['playing'] == 'Pause': await click('#playBtn')
            dr = d['d']; iv = [(b2[0] - a[0], b2[1], b2[2] - a[2]) for a, b2 in zip(dr, dr[1:])]
            if len(iv) < 10: res[name] = {'n': len(iv)}; print(name, 'too few pictures', len(iv)); continue
            P = 1000 / 60; held = [max(1, round(x[0] / P)) for x in iv]; kinds = {}
            for h in held: kinds[h] = kinds.get(h, 0) + 1
            beat = max(kinds, key=kinds.get); n = len(iv); mean = sum(x[0] for x in iv) / n
            stut = [(x[1], round(x[0])) for x, h in zip(iv, held) if h >= beat + 2 or x[0] > 60]
            sizes = []
            for x in dr:
                if not sizes or sizes[-1][1] != x[3]: sizes.append((x[1], x[3]))
            if os.environ.get('PATTERN') == '1':   # how many refreshes each picture was held, a line a second
                for sec in range(int(secs) + 1): print('   ', f'{sec:2d}', ''.join(str(min(9, h)) for h, a in zip(held, dr) if sec * 1000 <= a[0] - dr[0][0] < (sec + 1) * 1000))
            r = {'pictures a second': round(1000 / mean, 1), 'beat': beat, 'held the same length in 100': round(100 * kinds[beat] / n), 'held': dict(sorted(kinds.items())), 'longest gap ms': round(max(x[0] for x in iv)), 'stutters': len(stut), 'at': stut[:8], 'helpers started': d['w'], 'preview ended at': d['px'], 'preview widths (from when)': sizes[:12]}
            res[name] = r; print(f"{name:12s}", json.dumps(r), flush=True)
        print('errors', errs[:5]); await b.close()
    json.dump(res, open(OUT, 'w'), indent=1)
asyncio.run(main())
