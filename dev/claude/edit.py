"""Edit a whole video from the command line (Claude's side of the Video tab). The guide is EDITING.md.

  python3 claude/edit.py words  FOLDER            what is said in the voice, with times (media/ voice file)
  python3 claude/edit.py make   FOLDER            edit.json onto the timeline: out/NAME.patter.json, notes and a check
  python3 claude/edit.py sheet  FOLDER [from to]  pictures of every shot (start, middle, end) with the time and the words
  python3 claude/edit.py frame  FOLDER 12.5 [..]  single moments, big
  python3 claude/edit.py render FOLDER [from to]  the finished MP4 with its sound (H.264 and AAC), FPS= RES= to choose
  python3 claude/edit.py help                     how to write edit.json (the same guide the app copies for any Claude)

FOLDER holds edit.json and media/ (voice, footage, pictures, music). A words file beside the voice (name.words.json) is used
if it is there, else the app's listener writes one. HEADLESS Chromium has no H.264 or AAC, so footage is given to it as VP9."""
import asyncio, sys, os, json, glob, subprocess, hashlib, base64, io
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rig
DEV = rig.DEV; AUD = ('.wav', '.mp3', '.m4a', '.aac', '.ogg', '.flac', '.opus'); VID = ('.mp4', '.mov', '.webm', '.mkv', '.m4v'); PIC = ('.png', '.jpg', '.jpeg', '.webp')

def proxy(path, cache):
    e = os.path.splitext(path)[1].lower()
    if e in VID or e in ('.m4a', '.aac'):
        out = f'{cache}/{hashlib.sha1((path + str(os.path.getmtime(path))).encode()).hexdigest()[:12]}{".webm" if e in VID else ".wav"}'
        if not os.path.exists(out): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path] + (['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '6', '-b:v', '6M', '-vf', "scale='min(1920,iw)':-2", '-c:a', 'libopus'] if e in VID else []) + [out], check=True)
        return out
    return path
class Session:
    def __init__(s, app, folder): s.a, s.dir, s.media, s.r = app, folder, {}, None; s.cache = f'{folder}/out/cache'; s.sheetjson = json.load(open(f'{folder}/edit.json')) if os.path.exists(f'{folder}/edit.json') else {}; os.makedirs(s.cache, exist_ok=True)
    async def put(s, paths):
        """Files into the app, kept under their own names"""
        pg = s.a.page; await pg.evaluate("() => { if (!document.getElementById('rigIn')) { const i = document.createElement('input'); i.type = 'file'; i.id = 'rigIn'; i.hidden = true; document.body.append(i); } }")
        for p in paths:
            await pg.set_input_files('#rigIn', proxy(p, s.cache)); s.media[os.path.basename(p)] = await pg.evaluate("async name => { const f = document.getElementById('rigIn').files[0], m = await CutMedia.importFile(new File([f], name, { type: f.type }), null, {}); return m.id; }", os.path.basename(p))
    async def puppet(s):
        """His own character, when his files are here (never in the repo)"""
        if not os.path.exists(f'{DEV}/tmp_puppet.puppet'): return False
        return await s.a.js("""async () => { let { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet')); try { rig = await Puppet.setHands(rig.id, await (await fetch('/tmp_hands/sheet.png')).blob()); } catch (e) { } const st = PatterApp.state(); st.cfg.char = Object.assign(Character.defaults(), { puppet: rig.id }); const S = st.cfg.studio || (st.cfg.studio = Studio.defaults()); S.avatar = Object.assign({ x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 }, S.avatar || {}, { kind: 'char', name: 'My character' }); return true; }""")
    async def start(s, me=None):
        for p in json.load(open(f'{rig.REPO}/packs/index.json')).get('packs', []):
            f = f"{rig.REPO}/packs/{p.get('file') or p['id'] + '.json'}"
            if os.path.exists(f): await s.a.js('j => { Story.packs.install(j); }', json.load(open(f)))
        files = sorted(f for f in glob.glob(f'{s.dir}/media/*') if f.lower().endswith(AUD + VID + PIC)); await s.put(files); V = s.sheetjson.get('voice'); vf = V if isinstance(V, str) else (V or {}).get('file')
        if vf:
            w = f'{s.dir}/media/{os.path.splitext(vf)[0]}.words.json'; id = s.media.get(vf)
            if not id: raise SystemExit(f'media/{vf} is not there')
            if os.path.exists(w): await s.a.js("([id, w]) => { Listen.keepHeard(id, w.words, 0, w.text || ''); }", [id, json.load(open(w))])
            else:
                await s.a.js("async id => { await Listen.check(); if (Listen.state !== 'ready') await Listen.download(); await Listen.forMedia(id); }", id); h = await s.a.js("id => Listen.heard(id)", id); json.dump(h, open(w, 'w'))
        t = json.dumps(s.sheetjson)
        if me is not False and '"me"' in t: await s.puppet()
    async def make(s, sheet=None):
        if sheet is not None: s.sheetjson = sheet
        s.r = await s.a.js("""async sh => { const r = await PatterApp.applyEdit(JSON.stringify(sh)); window.__look = PatterApp.state().look; return { notes: r.notes, found: r.found, length: r.length, words: r.words, rows: (await PatterClaude.describe(r.cfg, window.__look)).main_track }; }""", s.sheetjson); return s.r
    async def project(s, name, note=''):
        """The project file he opens: his files are named in it, not carried"""
        p = await s.a.js("""([name, note]) => { const q = PatterApp.project(), v = q.cfg.video, keep = { video: v }; if (v.items.some(i => i.kind === 'avatar')) { keep.studio = q.cfg.studio; keep.char = Object.assign({}, q.cfg.char, { puppet: '' }); } return { module: 'video', look: q.look, cfg: keep, assets: q.assets || {}, range: {}, name, note }; }""", [name, note]); return p
    async def draw(s, times, width=960, clean=False):
        from PIL import Image
        r = await s.a.js("""async ([ts, W]) => { const st = PatterApp.state(), cfg = st.cfg.video, look = Object.assign({}, st.look, { exporting: true, paused: true, preview: false }); if (Studio.prepare) await Studio.prepare(cfg.studio || st.cfg.studio).catch(() => 0); await Intro.ready().catch(() => 0); if (st.cfg.char && st.cfg.char.puppet) await Character.prepare(st.cfg.char); const ids = Video.mediaFor ? Video.mediaFor(cfg) : []; try { await Media.ensure(ids); } catch (e) { }
          const out = []; for (const t of ts) { let c = await CutExport.still(cfg, look, t, 1); if (c && c.blob) c = c.blob; if (c instanceof Blob) { c = await createImageBitmap(c); } const H = Math.round(W * c.height / c.width), o = document.createElement('canvas'); o.width = W; o.height = H; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H); out.push(o.toDataURL('image/jpeg', 0.9).split(',')[1]); } return out; }""", [times, width])
        return [Image.open(io.BytesIO(base64.b64decode(x))).convert('RGB') for x in r]
    async def sheet(s, path, t0=0, t1=1e9, cols=6, width=360, per=3):
        """Every shot, left to right: its start, middle and end"""
        ts, lab = [], []
        for q in s.r['rows']:
            a, b = q['at'], q['to']
            if b < t0 or a > t1: continue
            n = per if b - a > 0.9 else 1
            if b - a > 6: n = per + 1 + int((b - a) / 5)
            for i in range(n): t = a + 0.12 + (b - a - 0.24) * (i / max(1, n - 1)) if n > 1 else (a + b) / 2; ts.append(round(t, 2)); lab.append(f'{t:.2f}' + ('  ' + q['shows'][:34] if i == 0 else ''))
        ims = []
        for i in range(0, len(ts), 12): ims += await s.draw(ts[i:i + 12], width)
        rig.contact(ims, lab, path, cols); return len(ts)
    async def render(s, path, t0=None, t1=None, fps=30, res='1080'):
        """The finished video. Headless Chromium encodes VP9 and Opus, ffmpeg turns that into the H.264 and AAC everything plays"""
        tmp = path + '.vp9.mp4'
        async with s.a.page.expect_download(timeout=0) as d:
            inf = await s.a.js("""async ([a, b, fps, res]) => { const st = PatterApp.state(), r = await CutExport.run(st.cfg.video, Object.assign({}, st.look), { fps, res, range: a == null ? null : [a, b], quality: 'high', onProgress: (p, m) => { window.__prog = [p, m]; } }); const l = document.createElement('a'); l.href = URL.createObjectURL(r.blob); l.download = 'v.mp4'; l.click(); return { frames: r.frames, secs: r.secs, bytes: r.blob.size, helpers: r.helpers }; }""", [t0, t1, fps, res])
        await (await d.value).save_as(tmp); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', path], check=True); os.remove(tmp); return inf

class session:
    """async with edit.session(folder) as s: await s.make(); await s.sheet('x.jpg')"""
    def __init__(s, folder, **k): s.f, s.k = os.path.abspath(folder), k
    async def __aenter__(s): s.cm = rig.open_app(**s.k); a = await s.cm.__aenter__(); s.s = Session(a, s.f); await s.s.start(); return s.s
    async def __aexit__(s, *e): return await s.cm.__aexit__(*e)
def report(r):
    print(f"length {r['length']:.2f} s, {len(r['rows'])} shots, {len(r['words'])} words"); [print('NOTE ', n) for n in r['notes']]; [print(f"{x['level']:6s} {x['t']:7.2f}  {x['what']}") for x in r['found']]
async def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'help'
    if cmd == 'help':
        async with rig.open_app() as a: print(await a.js('() => PatterClaude.help()')); return
    folder = os.path.abspath(sys.argv[2]); nums = [float(x) for x in sys.argv[3:]]; out = f'{folder}/out'
    async with session(folder) as s:
        if cmd == 'words':
            id = list(s.media.values())[0]; V = s.sheetjson.get('voice'); h = await s.a.js('id => Listen.heard(id)', s.media[V if isinstance(V, str) else V['file']]); print('\n'.join(f'{a:7.2f} {b:7.2f}  {w}' for w, a, b in h['words'])); return
        r = await s.make(); report(r); name = s.sheetjson.get('name') or os.path.basename(folder)
        if cmd == 'make': json.dump(await s.project(name, s.sheetjson.get('note', '')), open(f'{out}/{name}.patter.json', 'w'), ensure_ascii=False); print('wrote', f'{out}/{name}.patter.json')
        if cmd == 'sheet': print(await s.sheet(f'{out}/sheet.jpg', *nums), 'pictures in', f'{out}/sheet.jpg')
        if cmd == 'frame':
            for t, im in zip(nums, await s.draw(nums, 1920)): im.save(f'{out}/frame_{t:g}.jpg', quality=92); print(f'{out}/frame_{t:g}.jpg')
        if cmd == 'render': print(await s.render(f'{out}/{name}.mp4', *(nums or [None, None]), fps=int(os.environ.get('FPS', 30)), res=os.environ.get('RES', '1080'))); print(f'{out}/{name}.mp4')
        if s.a.errs: print('PAGE ERRORS', s.a.errs[:5])
if __name__ == '__main__': asyncio.run(main())
