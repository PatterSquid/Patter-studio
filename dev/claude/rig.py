"""The app opened in a headless browser with everything it needs, for Claude: real fonts, the real world map, the listening
helper, his puppet when it is here. Everything else in this folder uses it.

  async with rig.open_app(port=0, build='dev') as app:      # serves the build itself, on its own port
      r = await app.js("async (x) => ...", arg)              # run code in the page
      await app.frame('charts', cfg, 1.2, 'out.jpg')         # any tab's clip, one moment
"""
import asyncio, os, base64, io, json, functools, threading, http.server, contextlib, subprocess, urllib.parse
DEV = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); REPO = os.path.dirname(DEV)
FONTS = [('Anton', 400, 'normal', 'anton-400', 'anton@latest/latin-400-normal'), ('Archivo Narrow', 400, 'normal', 'archivonarrow-400', 'archivo-narrow@latest/latin-400-normal'),
         ('Archivo Narrow', 700, 'normal', 'archivonarrow-700', 'archivo-narrow@latest/latin-700-normal'), ('Archivo Narrow', 400, 'italic', 'archivonarrow-400i', 'archivo-narrow@latest/latin-400-italic'),
         ('Lora', 400, 'normal', 'lora-400', 'lora@latest/latin-400-normal'), ('Lora', 500, 'italic', 'lora-500i', 'lora@latest/latin-500-italic'), ('Kalam', 700, 'normal', 'kalam-700', 'kalam@latest/latin-700-normal'),
         ('Gochi Hand', 400, 'normal', 'gochi-400', 'gochi-hand@latest/latin-400-normal'), ('Archivo', 400, 'normal', 'archivo-400', 'archivo@latest/latin-400-normal'), ('Archivo', 600, 'normal', 'archivo-600', 'archivo@latest/latin-600-normal')]

def _get(url, path):
    if not os.path.exists(path) or os.path.getsize(path) < 1000:
        os.makedirs(os.path.dirname(path), exist_ok=True); subprocess.run(['curl', '-sSf', '-m', '90', '-o', path, url], check=False)
def fixtures():
    """Fonts and the world map, fetched once into dev/tmp_fonts and dev/tmp_map (gitignored)"""
    for _, _, _, f, u in FONTS: _get('https://cdn.jsdelivr.net/fontsource/fonts/' + u + '.woff2', f'{DEV}/tmp_fonts/{f}.woff2')
    for r in ('110m', '50m'): _get(f'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-{r}.json', f'{DEV}/tmp_map/countries-{r}.json')

class _H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Cache-Control', 'no-store'); super().end_headers()
def _serve(root, extra):
    class H(_H):
        def translate_path(self, p):
            q = urllib.parse.unquote(p.split('?')[0])
            for k, v in extra.items():
                if q.startswith(k): return os.path.join(v, q[len(k):].lstrip('/'))
            return super().translate_path(p)
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=root)); threading.Thread(target=s.serve_forever, daemon=True).start(); return s

class App:
    def __init__(s, page, url, errs): s.page, s.url, s.errs = page, url, errs
    async def js(s, code, arg=None): return await s.page.evaluate(code, arg)
    async def draw(s, mod, cfg, times, width=960, look=None, fmt='16:9', preview=False):
        """Pictures (PIL) of a tab's clip at some moments; cfg is laid over the tab's own example. Returns (length, pictures)"""
        from PIL import Image
        r = await s.js(DRAW, [mod, cfg or {}, times, width, look or {}, fmt, preview])
        return r['d'], [Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB') for u in r['out']]
    async def frame(s, mod, cfg, t, path, **k): d, im = await s.draw(mod, cfg, [t], **k); im[0].save(path, quality=92); return d
    async def sheet(s, mod, cfg, path, n=12, cols=4, width=480, frm=None, to=None, **k):
        """A contact sheet of a clip with the time on each picture"""
        d, _ = await s.draw(mod, cfg, [0], width=64, **k); a, b = frm or 0, to if to is not None else d
        ts = [a + (b - a) * (i + 0.5) / n for i in range(n)]; _, ims = await s.draw(mod, cfg, ts, width=width, **k); contact(ims, ['%.2f' % t for t in ts], path, cols); return d

def contact(ims, labels, path, cols=4):
    from PIL import Image, ImageDraw
    w, h = ims[0].size; sh = Image.new('RGB', (cols * w, ((len(ims) + cols - 1) // cols) * h), (20, 22, 28)); d = ImageDraw.Draw(sh)
    for i, im in enumerate(ims):
        x, y = (i % cols) * w, (i // cols) * h; sh.paste(im, (x, y))
        if labels: d.rectangle([x, y, x + 7 * len(labels[i]) + 8, y + 15], fill=(0, 0, 0)); d.text((x + 4, y + 2), labels[i], fill=(255, 255, 255))
    sh.save(path, quality=88)

DRAW = """async ([m, cfgIn, ts, W, lookIn, fmt, pv]) => { const raw = ClaudeRig.mod(m), Mo = Layers.wrap(raw), cfg = cfgIn.__exact ? cfgIn.__exact : Object.assign(raw.defaults(), JSON.parse(JSON.stringify(cfgIn)));
  const look = Object.assign({ scheme: 'saltire', format: fmt, texture: true, exporting: !pv, paused: true, preview: !!pv }, lookIn); if (m === 'story' || m === 'broll') look.scheme = 'chalk';
  if (raw.ready) await raw.ready(); if (raw.prepare) await raw.prepare(cfg).catch(() => 0); if (typeof Repair !== 'undefined') Repair.clip(m, cfg, { [m]: raw });
  if (typeof Media !== 'undefined' && raw.mediaFor) { try { await Media.ensure(raw.mediaFor(cfg)); } catch (e) { } }
  const dm = E.dims(fmt), H = Math.round(W * dm.H / dm.W), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }), out = [];
  for (const t of ts) { const p = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.save(); g.scale(W / dm.W, W / dm.W); Mo.draw(g, t, cfg, look, dm.W, dm.H); g.restore(); }; p(); const w = typeof Puppet !== 'undefined' && Puppet.steady ? Puppet.steady() : null; if (w) { await w; p(); } out.push(c.toDataURL('image/jpeg', 0.92)); }
  return { d: Mo.duration(cfg, look), out }; }"""
HOOK = """() => { window.ClaudeRig = { mod: k => ({ charts: Charts, timeline: Timeline, map: MapMod, flights: Flights, flyover: Flyover, picto: Picto, news: News, story: Story, broll: typeof Broll !== 'undefined' ? Broll : Video.raw('broll'), studio: Studio, char: Character, video: Video, intro: Intro })[k] || Video.raw(k) }; }"""

@contextlib.asynccontextmanager
async def open_app(dev=DEV, viewport=(1500, 900), real_map=True, scale=1, puppet=False, voice=None):
    from playwright.async_api import async_playwright
    fixtures(); extra = {'/repo/': REPO, '/rigfonts/': f'{DEV}/tmp_fonts', '/rigmap/': f'{DEV}/tmp_map', '/listen_home/listen/': f'{REPO}/listen', '/listen_home/cutout/': f'{REPO}/cutout'}
    srv = _serve(dev, extra); port = srv.server_address[1]; base = f'http://127.0.0.1:{port}'
    css = ''.join(f"@font-face{{font-family:'{f}';font-weight:{w};font-style:{s};src:url({base}/rigfonts/{n}.woff2) format('woff2')}}" for f, w, s, n, _ in FONTS)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server', '--autoplay-policy=no-user-gesture-required']); ctx = await b.new_context(viewport={'width': viewport[0], 'height': viewport[1]}, device_scale_factor=scale); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        async def route(r):
            u = r.request.url
            if u.startswith(base) or u.startswith(('data:', 'blob:')): return await r.continue_()
            if 'fonts.googleapis' in u: return await r.fulfill(status=200, content_type='text/css', body=css, headers={'Access-Control-Allow-Origin': '*'})
            if u.endswith('/d3.min.js'): return await r.fulfill(path=f'{DEV}/d3.min.js', content_type='text/javascript')
            if u.endswith('fixture.json') and real_map: return await r.abort()
            if u.endswith('fixture.json'): return await r.fulfill(path=f'{DEV}/test/fixture.json', headers={'Access-Control-Allow-Origin': '*'})
            if 'world-atlas' in u: return await r.fulfill(path=f"{DEV}/tmp_map/countries-{'110m' if '110m' in u else '50m'}.json", content_type='application/json', headers={'Access-Control-Allow-Origin': '*'})
            await r.abort()
        await ctx.route('**/*', route)
        if real_map: await ctx.add_init_script("Object.defineProperty(window, 'PATTER_MAP_URL', { get: () => '%s/rigmap/countries-50m.json', set() {} }); Object.defineProperty(window, 'PATTER_MAP_URL_LO', { get: () => '%s/rigmap/countries-110m.json', set() {} });" % (base, base))
        await ctx.add_init_script("window.PATTER_LISTEN = '%s/listen_home/listen/'; window.PATTER_CUTOUT = '%s/listen_home/cutout/';" % (base, base))
        await pg.goto(base + '/dist/test.html'); await pg.evaluate("async () => { await document.fonts.ready; for (const f of document.fonts) { try { await f.load(); } catch (e) {} } E.fontVersion = (E.fontVersion || 0) + 1; if (typeof GeoData !== 'undefined') { await GeoData.load(); if (GeoData.full) await GeoData.full; } }")
        await pg.evaluate(HOOK); app = App(pg, base, errs)
        try: yield app
        finally: await b.close(); srv.shutdown()
