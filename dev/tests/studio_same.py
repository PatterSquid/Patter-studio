"""Exports from two builds, compared: the Studio's export frames (not the preview) for every weather, every outside event
at several moments, every decoration, the states of the flats, the stings, a video avatar and (CHAR=1) his character,
drawn by the build on one port and by the build on another, pixel by pixel.

  python3 tests/studio_same.py [portA=8766 the published build, from a worktree] [portB=8765] [cases, comma separated]
  CHAR=1 his character too (needs dev/tmp_puppet.puppet in both builds' dev folders)   W=960 the frame's width

For each case: "the same" when not one pixel differs, else the worst difference in levels (of 255), the mean, and how
many pixels in a hundred differ by more than 2 and more than 8 levels.
"""
import asyncio, base64, json, os, sys
from playwright.async_api import async_playwright
A = sys.argv[1] if len(sys.argv) > 1 else '8766'; B = sys.argv[2] if len(sys.argv) > 2 else '8765'; ONLY = [x for x in (sys.argv[3].split(',') if len(sys.argv) > 3 else []) if x]
CHAR = os.environ.get('CHAR') == '1'; W = int(os.environ.get('W', '960'))
EV = ['plane', 'demolish', 'squid', 'telly', 'bonfire', 'polis', 'carfire', 'ufo', 'gull', 'summer', 'spell', 'strike']
CASES = [('wx:' + w, {'weather': w}, [0.5, 3.3, 7.1]) for w in ['dry', 'drizzle', 'rain', 'downpour', 'storm', 'snow']]
CASES += [('ev:' + k, {'weather': 'rain', 'events': [{'id': 'e1', 'k': k, 'start': 0.5, 'dur': 0, 'text': 'PATTER'}]}, 'ev') for k in EV]
CASES += [('ev:plane in snow', {'weather': 'snow', 'events': [{'id': 'e1', 'k': 'plane', 'start': 0.5, 'dur': 0}]}, 'ev'), ('storm, lightning', {'weather': 'storm', 'lightning': 3}, 'flash')]
CASES += [('tower:' + s, {'weather': 'rain', 'tower': s}, [1.0, 4.0]) for s in ['rubble', 'leaning', 'scaffold', 'patched']]
CASES += [('decor:' + d, {'weather': 'snow' if d in ('christmas', 'hogmanay') else 'rain', 'decor': d}, [0.7, 2.9, 5.3]) for d in ['halloween', 'bonfire', 'standrew', 'christmas', 'hogmanay', 'burns', 'valentine', 'easter', 'match']]
CASES += [('stings', {'weather': 'storm', 'stings': [{'id': 's1', 'k': 'thunder', 'start': 1, 'dur': 1.5}, {'id': 's2', 'k': 'flicker', 'start': 3, 'dur': 1.5}, {'id': 's3', 'k': 'blackout', 'start': 5, 'dur': 2}]}, [1.05, 1.3, 3.4, 5.5, 7.2]),
          ('9:16', {'weather': 'rain', 'events': [{'id': 'e1', 'k': 'carfire', 'start': 0.5, 'dur': 0}]}, [2.0, 7.0])]
AV = [('video avatar', {'weather': 'rain'}, [0.5, 1.4]), ('video avatar, storm', {'weather': 'storm', 'lightning': 3}, 'flash')]
CH = [('his character', {'weather': 'rain'}, [1.0, 2.6]), ('his character, lightning', {'weather': 'storm', 'lightning': 3}, 'flash'), ('his character, the plane', {'weather': 'rain', 'events': [{'id': 'e1', 'k': 'plane', 'start': 0.5, 'dur': 0}]}, [3.8, 5.0, 9.0])]
JS = """async (o) => {
  await Studio.ready(); const fmt = o.name === '9:16' ? '9:16' : '16:9', d = E.dims(fmt), w = fmt === '16:9' ? o.w : Math.round(o.w * 9 / 16), h = Math.round(w * d.H / d.W), k = w / d.W;
  const c = Object.assign(Studio.defaults(), JSON.parse(JSON.stringify(o.cfg))); (c.events || []).forEach(e => { if (!e.dur) e.dur = StudioEvents.LEN[e.k] || 8; });
  if (o.av === 'video') { if (!window.__av) { const src = []; for (let i = 0; i < 40; i++) { const n = 'av_' + String(i).padStart(4, '0') + '.png'; src.push(new File([await (await fetch('/tmp_avpng/' + n)).blob()], n, { type: 'image/png' })); } window.__av = await Media.importAvatar(src, { fps: 30 }); }
    c.avatar = { id: window.__av.id, name: 'a', x: 0.5, y: 0.5, h: 1, inPt: 0 }; }
  if (o.av === 'char') { if (!window.__ch) { const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet')); window.__ch = Object.assign(Character.defaults(), { puppet: rig.id }); await Character.prepare(window.__ch); Studio.hooks.char = () => window.__ch; }
    c.avatar = { kind: 'char', x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 }; }
  await Studio.prepare(c); let ts = o.ts;
  if (ts === 'ev') { const e = c.events[0]; ts = [0.02, 0.2, 0.3, 0.45, 0.6, 0.8, 0.97].map(f => e.start + e.dur * f).concat([e.start + e.dur + 0.5]); }
  if (ts === 'flash') { const f = Studio.flashTimes(c)[0]; ts = f ? [f.t + 0.02, f.t + 0.18, f.t + 0.45] : [1]; }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true }), look = { format: fmt, scheme: 'saltire' }, out = [];
  const draw = t => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(k, 0, 0, k, 0, 0); Studio.draw(g, t, c, look, d.W, d.H); };
  for (const t of ts) { if (o.av === 'video') await Media.prepare(Studio.mediaAt(c, t)); for (let i = 0; i < (o.av === 'char' ? 4 : 1); i++) { draw(t); if (o.av === 'char') await new Promise(r => setTimeout(r, 150)); } draw(t);
    const D = g.getImageData(0, 0, w, h).data; let s = ''; const CH = 0x8000; for (let i = 0; i < D.length; i += CH) s += String.fromCharCode.apply(null, D.subarray(i, i + CH)); out.push(btoa(s)); }
  return { w, h, ts, frames: out }; }"""
async def shots(pg, name, cfg, ts, av):
    return await pg.evaluate(JS, {'name': name, 'cfg': cfg, 'ts': ts, 'av': av, 'w': W})
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server']); pages = []
        for port in (A, B):
            pg = await b.new_page(viewport={'width': 1200, 'height': 800}); await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
            await pg.goto('http://127.0.0.1:' + port + '/dist/test.html'); await pg.wait_for_timeout(1500); pages.append(pg)
        allc = [(n, c, t, None) for n, c, t in CASES] + [(n, c, t, 'video') for n, c, t in AV] + ([(n, c, t, 'char') for n, c, t in CH] if CHAR else [])
        same = 0; diff = 0
        for name, cfg, ts, av in allc:
            if ONLY and not any(name == o or name.startswith(o) for o in ONLY): continue
            ra = await shots(pages[0], name, cfg, ts, av); rb = await shots(pages[1], name, cfg, ts, av); worst = 0; tot = 0; n2 = 0; n8 = 0; N = 0; at = None
            for t, fa, fb in zip(ra['ts'], ra['frames'], rb['frames']):
                da = base64.b64decode(fa); db = base64.b64decode(fb)
                if da == db: N += len(da) // 4; continue
                for i in range(0, len(da), 4):
                    d = max(abs(da[i] - db[i]), abs(da[i + 1] - db[i + 1]), abs(da[i + 2] - db[i + 2]))
                    if d:
                        tot += d
                        if d > 2: n2 += 1
                        if d > 8: n8 += 1
                        if d > worst: worst = d; at = round(t, 2)
                N += len(da) // 4
            if worst == 0: same += 1; print(f"{name:26s} the same ({len(ra['frames'])} frames)", flush=True)
            else: diff += 1; print(f"{name:26s} differs: worst {worst} levels (at {at}s), mean {tot / N:.3f}, over 2 levels {100 * n2 / N:.3f} in a hundred, over 8 levels {100 * n8 / N:.4f}", flush=True)
        print(f"{same} cases the same, {diff} differ"); await b.close()
asyncio.run(main())
