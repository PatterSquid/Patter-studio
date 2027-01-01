"""Any tab's clip looked at as a contact sheet with the real fonts and map.
  python3 claude/look.py OUT.jpg TAB [settings.json or '{...}']      N=12 COLS=4 W=480 FROM= TO= FMT=16:9 SCHEME= OLD=/path/to/other/dev"""
import asyncio, sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rig
async def main():
    e = os.environ.get; out, tab = sys.argv[1:3]; c = sys.argv[3] if len(sys.argv) > 3 else '{}'; cfg = json.load(open(c)) if os.path.exists(c) else json.loads(c)
    async with rig.open_app(dev=e('OLD') or rig.DEV) as a:
        for t in tab.split(','):
            o = out if out.lower().endswith(('.jpg', '.png')) else os.path.join(out, t + '.jpg'); f = lambda k: float(e(k)) if e(k) else None
            d = await a.sheet(t, cfg, o, n=int(e('N') or 12), cols=int(e('COLS') or 4), width=int(e('W') or 480), frm=f('FROM'), to=f('TO'), fmt=e('FMT') or '16:9', look={'scheme': e('SCHEME')} if e('SCHEME') else {}); print(t, 'length %.2f' % d, 'errors', a.errs[:2])
asyncio.run(main())
