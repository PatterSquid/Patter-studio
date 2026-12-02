"""Builds Patter Studio from the source in this folder.

  python3 build.py          builds dist/Patter-Studio.html (the app), dist/test.html (for local testing)
                            and dist/Patter-Studio-Launcher.html (the self-updating file that gets installed)

Story is kept as chunks in story/ (joined in the order listed in story/ORDER) because it is large.
"""
import os, base64

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'src')
DIST = os.path.join(ROOT, 'dist')
os.makedirs(DIST, exist_ok=True)

# His studio, built in: the room picture and what is marked in it
open(os.path.join(SRC, 'studio_room.js'), 'w').write('const STUDIO_ROOM = ' + repr('data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(ROOT, 'assets', 'studio-room.jpg'), 'rb').read()).decode()) + ';\nconst STUDIO_LOGO = ' + repr('data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(ROOT, 'assets', 'pattersquid.jpg'), 'rb').read()).decode()) + ';\nconst STUDIO_PLATE = ' + repr('data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(ROOT, 'assets', 'studio-plate.jpg'), 'rb').read()).decode()) + ';\nconst STUDIO_SQUID = ' + repr('data:image/png;base64,' + base64.b64encode(open(os.path.join(ROOT, 'assets', 'studio-squid.png'), 'rb').read()).decode()) + ';\nconst STUDIO_MARKS = ' + open(os.path.join(ROOT, 'assets', 'studio-marks.json')).read() + ';\n')
# Open licence display fonts (SIL OFL, licences in assets/fonts), loaded with FontFace so titles look the same everywhere
def _font(f): return 'data:font/ttf;base64,' + base64.b64encode(open(os.path.join(ROOT, 'assets', 'fonts', f), 'rb').read()).decode()
open(os.path.join(SRC, 'fonts.js'), 'w').write('const PATTER_FONTS = ' + repr({'Bricolage Grotesque|700': _font('BricolageGrotesque-Bold.ttf'), 'Bricolage Grotesque|400': _font('BricolageGrotesque-Regular.ttf'), 'Boldonse|400': _font('Boldonse-Regular.ttf'), 'Erica One|400': _font('EricaOne-Regular.ttf'), 'Big Shoulders|700': _font('BigShoulders-Bold.ttf'), 'Instrument Serif|400|italic': _font('InstrumentSerif-Italic.ttf'), 'Instrument Sans|700': _font('InstrumentSans-Bold.ttf')}) + ';\n'
  + 'const PatterFonts = (() => { let p = null; return { ready() { return p || (p = Promise.all(Object.entries(PATTER_FONTS).map(([k, u]) => { const [fam, w, st] = k.split("|"); try { const f = new FontFace(fam, "url(" + u + ")", { weight: w, style: st || "normal" }); (typeof document !== "undefined" ? document.fonts : self.fonts).add(f); return f.load().catch(() => null); } catch (e) { return null; } })).catch(() => null)); } }; })();\n')
open(os.path.join(SRC, 'mug_logo.js'), 'w').write('const MUG_LOGO = ' + repr('data:image/png;base64,' + base64.b64encode(open(os.path.join(ROOT, 'assets', 'pattersquid-mug.png'), 'rb').read()).decode()) + ';\n')   # his logo for the mug on his desk
open(os.path.join(SRC, 'fonts.js'), 'a').write('const COAT_STREET = ' + repr('data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(ROOT, 'assets', 'coatbridge-street.jpg'), 'rb').read()).decode()) + ';\n')
order = open(os.path.join(ROOT, 'story', 'ORDER')).read().split()
open(os.path.join(SRC, 'story.js'), 'w').write(''.join(open(os.path.join(ROOT, 'story', f)).read() for f in order))

# RNNoise (AI noise removal for the Audio tab): the loader as a plain script plus its WebAssembly, embedded
_rn = open(os.path.join(ROOT, 'assets', 'rnnoise', 'rnnoise.js')).read().replace('export default createRNNWasmModule;', '')
open(os.path.join(SRC, 'rnnoise_lib.js'), 'w').write(_rn + '\nconst RNNOISE_WASM = ' + repr(base64.b64encode(open(os.path.join(ROOT, 'assets', 'rnnoise', 'rnnoise.wasm'), 'rb').read()).decode()) + ';\n')
FILES = ['fonts.js', 'mp4mux.js', 'engine.js', 'ui.js', 'gfonts.js', 'fontlib.js', 'charts2.js', 'charts.js', 'timeline.js', 'picto.js', 'geodata.js', 'globegl.js', 'globe.js', 'routes.js',
         'map.js', 'flights.js', 'flyover.js', 'news.js', 'media.js', 'packs.js', 'story.js', 'cut_mp4.js', 'cut_media.js', 'cut_gl.js', 'cut_audio.js', 'cut_intro.js', 'video.js', 'cut_export.js', 'cut_ui.js', 'cut_insp.js', 'hand_sheet.js', 'mug_logo.js', 'puppet.js', 'private_art.js', 'prosody.js', 'semantics.js', 'lexicon.js', 'lipsync.js', 'listen.js', 'rhubarb.js', 'character.js', 'rnnoise_lib.js', 'deepfilter.js', 'audio_fx.js', 'voice_fx.js', 'audio_ui.js', 'studio_room.js', 'studio_events.js', 'studio_decor.js', 'studio.js', 'g3.js', 'squid.js', 'intro_scenes.js', 'intro.js', 'layers.js', 'editor.js', 'render.js', 'repair.js', 'cutout.js', 'thumb_shapes.js', 'thumb_fx.js', 'thumb_text.js', 'thumb_core.js', 'thumb_color.js', 'thumb_panels.js', 'thumb.js', 'app.js']
VERSION = open(os.path.join(ROOT, 'VERSION')).read().strip()
html = open(os.path.join(SRC, 'index.html')).read()
css = open(os.path.join(SRC, 'style.css')).read()
js = '\n'.join(open(os.path.join(SRC, f)).read() for f in FILES)
app = html.replace('/*CSS*/', css).replace('/*JS*/', 'window.PATTER_APP_VERSION=' + repr(VERSION) + ';\n' + js)
open(os.path.join(DIST, 'Patter-Studio.html'), 'w').write(app)

# Local test copy: the map library and a small world map served from this folder (python3 -m http.server 8765 here)
test = app.replace('https://cdnjs.cloudflare.com/ajax/libs/d3/7.8.5/d3.min.js', 'http://127.0.0.1:8765/d3.min.js')
test = test.replace('<script src="http://127.0.0.1:8765/d3.min.js">', '<script>window.PATTER_MAP_URL="http://127.0.0.1:8765/test/fixture.json";window.PATTER_MAP_URL_LO="http://127.0.0.1:8765/test/fixture.json"</script><script src="http://127.0.0.1:8765/d3.min.js">')
open(os.path.join(DIST, 'test.html'), 'w').write(test)

def launcher(app_html, home=None):
    L = open(os.path.join(SRC, 'launcher.html')).read().replace('/*VERSION*/', VERSION).replace('/*EMBED*/', base64.b64encode(app_html.encode('utf-8')).decode())
    if home:
        L = L.replace('<script>\n/* Patter Studio launcher', '<script>window.PATTER_HOME=' + repr(home) + ';</script>\n<script>\n/* Patter Studio launcher', 1)
    return L

open(os.path.join(DIST, 'Patter-Studio-Launcher.html'), 'w').write(launcher(app))
open(os.path.join(DIST, 'test-launcher.html'), 'w').write(launcher(test, 'http://127.0.0.1:8765/fakehome/'))
print('Built version', VERSION, len(app), 'bytes')
