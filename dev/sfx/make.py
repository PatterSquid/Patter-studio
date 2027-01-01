"""The editor's sound effects (January 2027), made from real recordings instead of noise and beeps.
Every recording is CC0 or public domain (NOTICE.md). Each effect is one or more recordings laid together: pitch, filters, a
start, a length. Run this after a change, then build.py (it embeds assets/sfx/*.ogg as src/sfx_lib.js).
  SFX_LIB=/path/to/CC0-Public-Domain-Sounds python3 make.py --collect     copies what it uses into src/ the first time"""
import os, sys, subprocess, shutil, json, numpy as np, soundfile as sf
from scipy import signal
H = os.path.dirname(os.path.abspath(__file__)); DEV = os.path.dirname(H); SR = 48000; LIB = os.environ.get('SFX_LIB', ''); OUT = f'{DEV}/assets/sfx'; used = []
def load(p):
    q = f'{H}/src/{p}'
    if not os.path.exists(q):
        for base in (f'{DEV}/introsound/src/{p}', f'{DEV}/introsound/src/lavender-cc0-sounds/{p}', f'{LIB}/{p}'):
            if os.path.exists(base):
                if '--collect' in sys.argv and base.startswith(LIB or '///'): os.makedirs(os.path.dirname(q), exist_ok=True); shutil.copy(base, q)
                q = base; break
    used.append(p); x, sr = sf.read(q, always_2d=True); x = x.mean(1)
    if sr != SR: x = signal.resample_poly(x, SR, sr)
    a = np.abs(x); th = a.max() * 0.012; i = np.nonzero(a > th)[0]; return x[max(0, i[0] - 120):i[-1] + 2400]
def lay(p, db=0, st=0, at=0, lo=None, hi=None, frm=0, dur=None, fin=0.0, fout=0.03, rev=False, verb=0):
    x = load(p); x = x[int(frm * SR):]; 
    if st: k = 2 ** (st / 12); n = int(len(x) / k); x = np.interp(np.arange(n) * k, np.arange(len(x)), x)
    if dur: x = x[:int(dur * SR)]
    if rev: x = x[::-1].copy()
    if lo: x = signal.sosfilt(signal.butter(2, lo, 'hp', fs=SR, output='sos'), x)
    if hi: x = signal.sosfilt(signal.butter(2, hi, 'lp', fs=SR, output='sos'), x)
    x = x / (np.abs(x).max() + 1e-9) * 10 ** (db / 20); a, b = min(len(x), int(fin * SR)), min(len(x), int(fout * SR))
    if a: x[:a] *= np.linspace(0, 1, a) ** 1.5
    if b: x[-b:] *= np.linspace(1, 0, b) ** 1.5
    if verb:
        n = int(verb * SR); r = np.random.default_rng(3).standard_normal(n) * np.exp(-np.arange(n) / n * 6.5); r = signal.sosfilt(signal.butter(1, [150, 4200], 'bp', fs=SR, output='sos'), r); w = signal.fftconvolve(x, r); w *= 0.35 * np.abs(x).max() / (np.abs(w).max() + 1e-9); w[:len(x)] += x; x = w
    return at, x
def sub(f0, f1, d, db=0, at=0):
    t = np.arange(int(d * SR)) / SR; f = f1 + (f0 - f1) * np.exp(-t * 9 / d); return at, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4.5 / d) * np.minimum(1, t / 0.004) * 10 ** (db / 20)
W, K, B, I = 'Micro Pack - Organic Wooshes/', 'kenney_impactsounds/Audio/', 'bb - Books, Paper, Writing (Jan 2021)/', 'kenney_interfacesounds/Audio/'
FX = {   # key: (name, icon, [layers])
  'whoosh': ('Whoosh', '〰', lambda: [lay(W + 'Classic Swish 1.wav', 0, -3, hi=9000), lay(W + 'Gentle Swish.wav', -7, -7, 0.02)]),
  'swoosh': ('Quick swish', '↗', lambda: [lay(W + 'Swish 3.wav')]),
  'whoomp': ('Heavy whoosh', '≋', lambda: [lay(W + 'Classic Swish 2.wav', 0, -9, hi=5000), lay(W + 'Combo 1.wav', -9, -12, dur=1.0, fout=0.3), sub(70, 38, 0.8, -6, 0.22)]),
  'boom': ('Boom', '💥', lambda: [lay('100-CC0-SFX/explosion.ogg', -3, -4, hi=2600, fout=0.6, verb=1.2), lay(K + 'impactSoft_heavy_002.ogg', -2, -9), sub(95, 32, 1.5, 0)]),
  'hit': ('Title hit', '▮', lambda: [lay(K + 'impactPlank_medium_001.ogg', -6, -7, verb=0.9), lay(K + 'impactSoft_heavy_000.ogg', 0, -5), sub(110, 42, 0.7, -2)]),
  'punch': ('Punch', '👊', lambda: [lay(K + 'impactPunch_heavy_001.ogg'), sub(140, 55, 0.22, -6)]),
  'slap': ('Slap', '✋', lambda: [lay('Micro Pack - CaptSubtle - Melon/Slap the Melon 2.wav', lo=180)]),
  'stamp': ('Stamp', '▣', lambda: [lay(K + 'impactWood_heavy_001.ogg', 0, -3), lay(B + 'Hardcover Tap 2.wav', -5, -2)]),
  'ding': ('Ding', '🔔', lambda: [lay(K + 'impactBell_heavy_001.ogg', 0, 12, fout=0.3, verb=1.1)]),
  'pop': ('Pop', '○', lambda: [lay('100-CC0-SFX/plop_01.ogg', 0, 3)]),
  'click': ('Click', '·', lambda: [lay(B + 'Mech Pencil Click 1.wav', lo=300, dur=0.16)]),
  'type': ('Typing', '⌨', lambda: [lay('bb - Keyboard Sounds (Mar 2021)/Keyboard - Typing 1.wav', lo=120, dur=2.2, fout=0.1)]),
  'pen': ('Marker pen', '✎', lambda: [lay(B + 'Thicc Tip Lines 1.wav', lo=200, dur=0.7, fout=0.08)]),
  'paper': ('Paper', '▤', lambda: [lay(B + 'Page Turn 1.wav', lo=120)]),
  'rip': ('Cut paper', '✂', lambda: [lay('Micro Pack - Paper Cutter/Cut Paper 3.wav', lo=150)]),
  'ching': ('Money', '£', lambda: [lay('100-CC0-SFX/bell_01.ogg', -4, 5, 0.03, lo=500, fout=0.3), lay('kenney_rpgaudio/Audio/handleCoins2.ogg', 0), lay(B + 'Hardcover Tap 1.wav', -8)]),
  'shutter': ('Camera', '📷', lambda: [lay(B + 'Mech Pencil Click 2.wav', 0, -2, dur=0.1), lay(B + 'Pen Cap Clicks 1.wav', -2, 1, 0.07, lo=400, dur=0.14), lay('100-cc0-sfx-2/sfx100v2_switch_01.ogg', -6, 2, 0.1, lo=500)]),
  'scratch': ('Record scratch', '◎', lambda: [lay('Micro Pack - Record Fuzzies/Needle Breaker.wav', dur=1.1, fout=0.15)]),
  'glitch': ('Glitch', '▥', lambda: [lay(I + 'glitch_001.ogg', 0, -3), lay(I + 'glitch_003.ogg', -3, 0, 0.1), lay(I + 'glitch_004.ogg', -2, -5, 0.2)]),
  'buzzer': ('Wrong', '✗', lambda: [lay(I + 'error_006.ogg', 0, -8), lay(I + 'error_006.ogg', -3, -15)]),
  'right': ('Right', '✓', lambda: [lay(I + 'confirmation_002.ogg')]),
  'riser': ('Riser', '⤴', lambda: [lay('100-CC0-SFX/gong_01.ogg', 0, -12, 'end', lo=160, fout=0.012, fin=1.6, rev=True), lay('100-CC0-SFX/gong_01.ogg', -4, -4, 'end', lo=400, fout=0.012, fin=0.8, rev=True)]),
  'gong': ('Gong', '◍', lambda: [lay('100-CC0-SFX/gong_01.ogg', 0, -4, fout=0.5, verb=1.8)]),
  'drop': ('Bass drop', '▼', lambda: [sub(160, 30, 1.9, 0), lay(K + 'impactSoft_heavy_004.ogg', -6, -7)]),
  'heart': ('Heartbeat', '♥', lambda: [q for a in (0, 0.85) for q in (lay(K + 'impactSoft_heavy_000.ogg', 0, -8, a, hi=220), lay(K + 'impactSoft_medium_001.ogg', -4, -6, a + 0.24, hi=260))]),
  'boing': ('Boing', '➰', lambda: [lay('100-CC0-SFX/spring_05.ogg')]),
  'whistle': ('Slide whistle', '⌒', lambda: [lay('bb - Slide Whistle (Aug 2021)/Fast Rise Fall.wav', fout=0.1)]),
  'glass': ('Glass smash', '✶', lambda: [lay('100-cc0-sfx-2/sfx100v2_glass_06.ogg', fout=0.2)]),
  'clap': ('Applause', '👏', lambda: [lay('esc50/clapping/5-221567-A-22.wav', dur=3.6, fin=0.05, fout=1.2)]),
  'gasp': ('Gasp', '!', lambda: [lay('warfork-cc0/sounds/players/male/gasp.ogg')]),
  'ping': ('Message', '✉', lambda: [lay(I + 'question_003.ogg')]),
}
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); info = {}
    for k, (name, ic, fn) in FX.items():
        used.clear(); L = fn(); m = max(len(x) for a, x in L) / SR; L = [(m - len(x) / SR if a == 'end' else a, x) for a, x in L]; n = max(int(a * SR) + len(x) for a, x in L); y = np.zeros(n)
        for a, x in L: i = int(a * SR); y[i:i + len(x)] += x
        y = np.tanh(y / max(1e-9, np.abs(y).max()) * 1.15) ; y *= 0.84 / np.abs(y).max(); th = np.abs(y).max() * 0.004; e = np.nonzero(np.abs(y) > th)[0][-1] + 480; y = y[:e]; f = min(len(y), 480); y[-f:] *= np.linspace(1, 0, f)
        pk = int(np.argmax(signal.lfilter([0.002], [1, -0.998], np.abs(y)))) / SR; sf.write('/tmp/_s.wav', y, SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_s.wav', '-c:a', 'libopus', '-b:a', '64k', f'{OUT}/{k}.ogg'], check=True)
        info[k] = dict(label=name, icon=ic, d=round(len(y) / SR, 2), hit=round(pk, 2), src=sorted(set(used))); rms = 20 * np.log10(np.sqrt(np.mean(y ** 2)) + 1e-9); print(f'{k:9s} {len(y)/SR:5.2f}s loudest {pk:.2f}s rms {rms:6.1f}')
    json.dump(info, open(f'{OUT}/info.json', 'w'), ensure_ascii=False, indent=1); print(sum(os.path.getsize(f'{OUT}/{k}.ogg') for k in FX) // 1024, 'KB')
