"""Shared by the Thumbnail tab's tests: opens the tab in the test page, puts stand ins in place of the background remover
(the real one needs a graphics card; the stand in gives the cut out made by tests/thumb_fixtures.py), and small helpers."""
import asyncio, json, os
KIT = r"""window.__kit = {
  stubCut: async () => { const mk = async n => await (await fetch('/tmp_thumb/' + n)).blob(); const mask = await mk('me_mask.png'), fg = await mk('me_fg.png'); Cutout.check = async () => 'ready'; Cutout.cut = async () => ({ mask, fg }); Cutout.refine = async () => ({ fg }); Cutout.warm = () => {}; Cutout.download = async () => {}; },
  addPic: async (name, slot, at) => Thumb._addPicture(new File([await (await fetch('/tmp_thumb/' + name)).blob()], name, { type: name.endsWith('jpg') ? 'image/jpeg' : 'image/png' }), slot, at),
  wait: ms => new Promise(r => setTimeout(r, ms)), cfg: () => JSON.parse(JSON.stringify(Thumb._W.cfg)),
  hash: () => { const c = Thumb._W.cv, g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; } };"""
async def open_tab(p, port='8765', dsf=1, size=(1366, 768), args=None):
    b = await p.chromium.launch(args=['--no-proxy-server'] + (args or [])); pg = await b.new_page(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=dsf); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e) + ' ' + (e.stack or '')[:500]))
    pg.on('console', lambda m: errs.append('console: ' + m.text[:300]) if m.type == 'error' and 'net::' not in m.text and 'Failed to load' not in m.text else None)
    await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
    await pg.goto('http://127.0.0.1:' + port + '/dist/test.html'); await pg.wait_for_timeout(2500)
    await pg.evaluate("document.querySelector('#tabs button[data-mod=thumb]').click()"); await pg.wait_for_timeout(900); await pg.evaluate(KIT)
    return b, pg, errs
class Kit:
    def __init__(self, pg): self.pg = pg; self.bad = []
    async def at(self, x, y): return await self.pg.evaluate("(p)=>Thumb._toScr(p)", [x, y])
    async def cfg(self): return await self.pg.evaluate("__kit.cfg()")
    async def layer(self, sel): return await self.pg.evaluate("(f)=>{ const L = Thumb._W.cfg.layers.find(new Function('l', 'return ' + f)); return L ? JSON.parse(JSON.stringify(L)) : null; }", sel)
    async def sel(self): return await self.pg.evaluate("Thumb._W.sel.slice()")
    async def js(self, code, arg=None): return await self.pg.evaluate(code, arg)
    async def wait(self, ms=200): await self.pg.wait_for_timeout(ms)
    def check(self, ok, what):
        print(('ok   ' if ok else 'FAIL ') + what, flush=True)
        if not ok: self.bad.append(what)
    async def click_at(self, x, y, **kw): sx, sy = await self.at(x, y); await self.pg.mouse.click(sx, sy, **kw)
    async def drag(self, a, b, steps=8, mods=None, hold=0):
        ax, ay = await self.at(*a); bx, by = await self.at(*b)
        for m in (mods or []): await self.pg.keyboard.down(m)
        await self.pg.mouse.move(ax, ay); await self.pg.mouse.down(); await self.pg.mouse.move(bx, by, steps=steps)
        if hold: await self.pg.wait_for_timeout(hold)
        await self.pg.mouse.up()
        for m in (mods or []): await self.pg.keyboard.up(m)
        await self.pg.wait_for_timeout(120)
