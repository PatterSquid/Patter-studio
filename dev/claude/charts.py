"""Every kind of chart as one picture: python3 claude/charts.py OUT.jpg   STYLE=sleek|light|comic FMT=16:9|9:16 AT=0.45,0.95 W=640"""
import asyncio, sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rig
async def main():
    e = os.environ.get; at = [float(x) for x in (e('AT') or '0.45,0.9').split(',')]; ims, lab = [], []
    async with rig.open_app(dev=e('OLD') or rig.DEV) as a:
        for k in ['bar', 'hbar', 'grouped', 'stacked', 'line', 'area', 'pie', 'donut', 'race', 'number', 'percent']:
            cfg = await a.js("k => JSON.parse(JSON.stringify(ChartKit.EXAMPLES[k]))", k); cfg.update(type=k, style=e('STYLE') or 'sleek'); fmt = e('FMT') or '16:9'
            d, _ = await a.draw('charts', cfg, [0], width=64, fmt=fmt); _, p = await a.draw('charts', cfg, [d * x for x in at], width=int(e('W') or 640), fmt=fmt); ims += p; lab += [f'{k} {d * x:.1f}/{d:.1f}' for x in at]
        rig.contact(ims, lab, sys.argv[1], int(e('COLS') or 4)); print(a.errs)
asyncio.run(main())
