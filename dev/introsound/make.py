#!/usr/bin/env python3
"""The intro's sound, made from real recordings laid on the picture's own beats.

  python3 introsound/make.py            builds dev/assets/intro-sound/{base,ep,bonk}.ogg (and WAVs in /tmp/introsound)
  python3 introsound/make.py --collect  also copies every recording it used into introsound/src/ (run where the
                                        whole libraries are: INTRO_SFX=/path/to/them)

Every recording is CC0 or public domain (who made each one is in introsound/NOTICE.md), so nothing has to be credited
in a video. The beats are read from src/intro_scenes.js through node, so when the animation's timing changes this is
run again and the sound follows. Three stems, 48 kHz stereo, the same length:
  base  everything that is always there
  ep    the episode line thumping down (only when there is an episode)
  bonk  the loose word bouncing and landing squint (only when the episode has more than one word)
Nothing here is in the app: build.py embeds the three Ogg Opus files and intro.js adds them up."""
import numpy as np, soundfile as sf, scipy.signal as sg, subprocess, json, os, sys, math, shutil
SR = 48000; EPLEN = 3.2
HERE = os.path.dirname(os.path.abspath(__file__)); DEV = os.path.dirname(HERE)
ROOTS = [os.path.join(HERE, 'src')] + ([os.environ['INTRO_SFX']] if os.environ.get('INTRO_SFX') else [])
OUT = os.path.join(DEV, 'assets', 'intro-sound'); TMP = os.environ.get('INTRO_TMP', '/tmp/introsound')
LV = 'lavender-cc0-sounds/'; KI = LV + 'kenney_impactsounds/Audio/'; KR = LV + 'kenney_rpgaudio/Audio/'; SP = LV + '40-cc0-water-splash-slime-sfx/'; CR = LV + '80-CC0-creature-SFX/'; CR2 = LV + '80-CC0-creature-sfx-2/'
BF = LV + '75-cc0-breaking-falling-hit-sfx/'; C1 = LV + '100-CC0-SFX/'; C2 = LV + '100-cc0-sfx-2/'; WO = LV + 'Micro Pack - Organic Wooshes/'; WH = LV + 'bb - Slide Whistle (Aug 2021)/'; ST = 'stargate-sample-pack/'; ES = 'esc50/'; MP = 'meta-piano/'
used = set(); _c = {}

def load(name, norm=True):
    if name in _c: return _c[name]
    for r in ROOTS:
        p = os.path.join(r, name)
        if os.path.exists(p): break
    else: raise SystemExit('missing recording: ' + name)
    used.add(name); x, r = sf.read(p, always_2d=True, dtype='float32'); x = x.mean(axis=1)
    if r != SR: g = math.gcd(SR, r); x = sg.resample_poly(x, SR // g, r // g).astype(np.float32)
    pk = np.abs(x).max(); x = x / pk if (norm and pk > 0) else x; _c[name] = x; return x
db = lambda d: 10 ** (d / 20)
def cut(x, a=0, b=None): return x[int(a * SR):(None if b is None else int(b * SR))].copy()
def head(x, thr=0.03):      # from where the sound starts
    i = int(np.argmax(np.abs(x) > thr * np.abs(x).max())); return x[max(0, i - 96):].copy()
def fade(x, a=0.002, r=0.03):
    x = x.copy(); na = min(len(x), int(a * SR)); nr = min(len(x), int(r * SR))
    if na > 1: x[:na] *= np.linspace(0, 1, na) ** 2
    if nr > 1: x[-nr:] *= np.linspace(1, 0, nr) ** 2
    return x
def filt(x, kind, fc, order=2): return sg.sosfilt(sg.butter(order, fc, kind, fs=SR, output='sos'), x).astype(np.float32)
lp = lambda x, fc, o=2: filt(x, 'low', fc, o); hp = lambda x, fc, o=2: filt(x, 'high', fc, o)
def speed(x, k):            # faster and higher (k > 1) or slower and lower, as a tape would
    if k > 1.15: x = lp(x, min(22000, 21000 / k), 4)
    n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), x).astype(np.float32)
pitch = lambda x, semi: speed(x, 2 ** (semi / 12))
def shelf(x, fc, d): return (x + (db(d) - 1) * hp(x, fc, 1)).astype(np.float32)   # the top lifted (or cut) from fc up
def rms(x): return float(np.sqrt(np.mean(x ** 2)) + 1e-12)
def level(x, d): return x * (db(d) / rms(x))          # a bed set by its average level
def loop(x, n, xf=0.25):    # a bed made long enough by laying it end to end with crossfades
    xf = int(xf * SR); out = np.zeros(n + len(x), np.float32); i = 0; w = np.linspace(0, 1, xf)
    while i < n: seg = x.copy(); seg[:xf] *= w; seg[-xf:] *= w[::-1]; out[i:i + len(seg)] += seg; i += len(x) - xf
    return out[:n]
def events(x, gap=0.45, thr=0.22, pre=0.05, length=0.42):   # the separate sounds in a recording (each gulp, each drip)
    e = lp(np.abs(x), 25); e = e / e.max(); on = []; i = 0; g = int(gap * SR)
    while i < len(e):
        if e[i] > thr: on.append(i); i += g
        else: i += 32
    return [fade(x[max(0, i - int(pre * SR)):i + int(length * SR)], 0.01, 0.08) for i in on]
def smear(x, k, grain=0.05, seed=1):   # a texture made k times as long from overlapping grains (for scrapes)
    r = np.random.default_rng(seed); g = int(grain * SR); n = int(len(x) * k); out = np.zeros(n + g, np.float32); w = np.hanning(g).astype(np.float32)
    for o in range(0, n, g // 3):
        s = int(min(len(x) - g - 1, max(0, o / k + r.integers(-g, g)))); out[o:o + g] += x[s:s + g] * w
    return out[:n] * 0.6

class Bus:
    def __init__(s, n): s.L = np.zeros(n, np.float32); s.R = np.zeros(n, np.float32)
    def add(s, x, t, gain=0.0, pan=0.5):
        i = int(round(t * SR))
        if i < 0: x = x[-i:]; i = 0
        n = min(len(x), len(s.L) - i)
        if n <= 0: return
        g = db(gain); a = min(1, max(0, pan)) * math.pi / 2; s.L[i:i + n] += x[:n] * g * math.cos(a); s.R[i:i + n] += x[:n] * g * math.sin(a)
    def moving(s, x, t, gain, pan, rate=None):   # gain (linear), pan and rate given a sample (arrays as long as the sound lasts)
        n = len(gain); i = int(round(t * SR)); n = min(n, len(s.L) - i)
        ph = np.cumsum(rate[:n]) if rate is not None else np.arange(n, dtype=np.float64); y = np.interp(ph, np.arange(len(x)), x, right=0).astype(np.float32) * gain[:n]
        a = np.clip(pan[:n], 0, 1) * math.pi / 2; s.L[i:i + n] += y * np.cos(a); s.R[i:i + n] += y * np.sin(a)
    def mix(s, o, g=0.0): s.L += o.L * db(g); s.R += o.R * db(g)

def room(bus, rt, wet, pre=0.012, bright=5000, taps=(), seed=3):
    """the place the sound is in: a few early echoes off the walls and a tail that dies away in rt seconds"""
    r = np.random.default_rng(seed); n = int((rt * 1.3 + pre) * SR); out = Bus(len(bus.L))
    for ch, src in ((0, bus.L), (1, bus.R)):
        ir = r.standard_normal(n).astype(np.float32) * np.exp(-6.9 * np.arange(n) / (rt * SR)); ir = lp(ir, bright); ir[:int(pre * SR)] = 0; ir *= 0.5 / np.sqrt(np.sum(ir ** 2))
        for (d, g) in taps: ir[int((d + 0.003 * ch) * SR)] += g
        y = sg.fftconvolve(src, ir)[:len(src)].astype(np.float32) * db(wet)
        if ch == 0: out.L = y
        else: out.R = y
    return out

def beats():
    js = ("const fs=require('fs');globalThis.Squid={hand:()=>({x:0,y:0,tip:[0,0]}),point:()=>[0,0],headAngle:()=>0};"
          "const S=new Function(fs.readFileSync(process.argv[1],'utf8')+';return IntroScenes;')();console.log(JSON.stringify(S.B));")
    return json.loads(subprocess.run(['node', '-e', js, os.path.join(DEV, 'src', 'intro_scenes.js')], capture_output=True, text=True, check=True).stdout)

def build():
    B = beats(); TAIL = 3.0; D = B['end'] + TAIL; N = int(D * SR); t = np.arange(N) / SR
    scene, pubdry, amb, title, ep, bonk = Bus(N), Bus(N), Bus(N), Bus(N), Bus(N), Bus(N)
    sm = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))

    # ---------- the street at night: the city a long way off ----------
    c = hp(load('redeclipse-ambience/city_15.ogg'), 70); amb.add(level(cut(c, 8, 8 + D), -33), 0, 0, 0.42); amb.add(level(cut(c, 31, 31 + D), -33), 0, 0, 0.58)

    # ---------- the pub: a piano, a kick and the whole bar clapping along; the crowd; all heard from the street ----------
    beat = (B['logo'] - B['open']) / 24.0; bar = 2 * beat          # twelve bars from the door bursting to the ink hitting the lens
    P3 = lambda n: head(load(MP + 'INSPiano_Vel03_%s_01.ogg' % n)); P4 = lambda n: head(load(MP + 'INSPiano_Vel04_%s_01.ogg' % n))
    CH = {'G': ('G2', 'D2', ['G3', 'B3', 'D4']), 'C': ('C3', 'G2', ['E3', 'G3', 'C4']), 'D': ('D3', 'A2', ['Fs3', 'A3', 'C4'])}
    FORM = ['G', 'G', 'C', 'G', 'D', 'D', 'G', 'G', 'C', 'G', 'D', 'D']
    TUNE = [['D5', 'B4', 'G4', 'B4'], ['D5', 'E5', 'D5', 'B4'], ['E5', 'G5', 'E5', 'C5'], ['D5', 'B4', 'G4', 'A4'], ['Fs4', 'A4', 'C5', 'A4'], ['D5', 'C5', 'A4', 'Fs4'],
            ['G4', 'B4', 'D5', 'G5'], ['G5', None, 'D5', 'B4'], ['E5', 'G5', 'E5', 'C5'], ['D5', 'B4', 'G4', 'B4'], ['A4', 'C5', 'D5', 'Fs5'], ['A5', 'Fs5', 'D5', 'A4']]
    up = {'Fs4': 'Fs5', 'G4': 'G5', 'A4': 'A5', 'B4': 'B5', 'C5': 'C6', 'D5': 'D6', 'E5': 'E6', 'Fs5': 'Fs6', 'G5': 'G6', 'A5': 'A6'}
    note = lambda n, d: fade(cut(P3(n), 0, d), 0.001, 0.09)
    kick = head(load(ST + 'karoryfer/kicks/kick_Szpaderski_24_dampened.wav')); hat = head(load(ST + 'karoryfer/hihats/hihat_BRD_closed.wav')); clap = head(load(ST + 'freesound/drums/clap/493707__bastianpusch__handclap01.wav'))
    r = np.random.default_rng(7)
    for b in range(-3, 12):                                              # three bars before the door opens, then the twelve
        t0 = B['open'] + b * bar; ch = CH[FORM[b % 12]]
        for k in range(2):
            tb = t0 + k * beat; pubdry.add(note(ch[k], beat * 1.3), tb, -8, 0.45); pubdry.add(kick, tb, -7, 0.5); pubdry.add(hat, tb, -24, 0.6)
            for cn in ch[2]: pubdry.add(note(cn, beat * 0.55), tb + beat / 2 + r.uniform(0, 0.006), -13, 0.5)
            pubdry.add(hat, tb + beat / 2, -20, 0.6)
            for q in range(3): pubdry.add(pitch(clap, r.uniform(-2, 2)), tb + beat / 2 + r.uniform(-0.02, 0.03), -17 + r.uniform(-3, 0), r.uniform(0.2, 0.8))
        for i, n in enumerate(TUNE[b % 12]):
            if n: tn = t0 + i * beat / 2 + r.uniform(-0.004, 0.004); pubdry.add(note(n, beat * 0.9), tn, -9, 0.55); pubdry.add(note(up[n], beat * 0.7), tn + 0.004, -17, 0.6)
    # the bar: a crowd cheering and clapping, and folk laughing
    cheer = [level(load(ES + 'clapping/5-221567-A-22.wav'), -24), level(load(ES + 'clapping/5-221568-A-22.wav'), -24)]
    pubdry.add(loop(lp(cheer[0], 3500), N, 0.6), 0, -11, 0.35); pubdry.add(loop(lp(cheer[1], 3500), N, 0.6)[::1], 1.7, -11, 0.65)
    pubdry.add(fade(cheer[1], 0.05, 1.2), B['open'] + 0.05, 0, 0.5)       # a cheer goes up as he is flung out
    for (f, tl, g, p) in [('laughing/3-119459-A-26.wav', 0.9, 2, 0.4), ('laughing/1-33658-A-26.wav', 2.6, -8, 0.6), ('laughing/3-118487-A-26.wav', 4.6, -9, 0.3), ('laughing/3-119459-A-26.wav', 6.4, -4, 0.55), ('laughing/1-33658-A-26.wav', 8.3, -9, 0.4)]:
        pubdry.add(fade(level(load(ES + f), -24), 0.05, 0.4), tl, g, p)
    pubdry.mix(room(pubdry, 0.45, -9, 0.008, 3500, seed=5))                # the room inside
    # through the wall it is a thump and a murmur; through the open door it is the bar itself
    op = sm((t - B['open']) / 0.09) * (1 - sm((t - B['stop']) / (B['slam'] - B['stop'] + 0.03))); far = 1 - 0.4 * sm((t - B['glare']) / 1.0)
    cutoff = 1 - sm((t - B['splat'] + 0.05) / 0.12)                        # the ink on the lens ends the scene's sound
    pub = Bus(N)
    for chn in 'LR':
        d = getattr(pubdry, chn); wall = lp(lp(d, 300, 2), 420, 2) * db(-7); door = hp(lp(d, 5200, 2), 140) * db(-6.5)
        setattr(pub, chn, ((wall * (1 - op) * far + door * op) * cutoff).astype(np.float32))
    pan = 0.5 - 0.13 * sm(t / 4.0)                                         # the pub is left behind to the left as the camera follows him
    Lm = pub.L.copy(); pub.L = (pub.L * np.cos(pan * math.pi / 2) * 1.3 + pub.R * 0.25).astype(np.float32); pub.R = (pub.R * np.sin(pan * math.pi / 2) * 1.3 + Lm * 0.1).astype(np.float32)

    K = lambda f, i=0: head(load(KI + '%s_%03d.ogg' % (f, i)))
    # ---------- the door: two thumps from inside, then it bursts ----------
    thud = head(load(BF + 'bfh1_hit_02.ogg'))
    for i, tr in enumerate(B['rat']): scene.add(lp(K('impactWood_heavy', i), 900), tr, -13, 0.3); scene.add(thud, tr, -12, 0.3)
    scene.add(head(load(C1 + 'slam_03.ogg')), B['open'] - 0.01, -6, 0.3); scene.add(K('impactWood_heavy', 3), B['open'], -9, 0.3); scene.add(pitch(head(load(KR + 'doorOpen_1.ogg')), -3), B['open'] + 0.02, -15, 0.3)
    # squeezed through it and out: a wet squeeze and a pop
    scene.add(fade(speed(head(load(SP + 'slime_09.ogg')), 1.6), 0.005, 0.1), B['open'] + 0.03, -10, 0.36); scene.add(pitch(head(load(C1 + 'plop_01.ogg')), -2), B['open'] + 0.115, -6, 0.38)
    # ---------- the shove: three heaves from the bouncer, the squid scrabbling at the pavement ----------
    wet = [head(load(C2 + 'sfx100v2_footstep_wet_0%d.ogg' % i)) for i in (1, 2, 3)]; cloth = [head(load(KR + 'cloth%d.ogg' % i)) for i in (1, 2, 3)]
    for i, ts in enumerate(B['sh']):
        scene.add(pitch(head(load(CR2 + 'grunt_0%d.ogg' % (6, 9, 6)[i])), (0, 1, 3)[i]), ts - 0.05, -15, 0.3)          # his effort, half inside the door
        scene.add(K('impactSoft_medium', i), ts, -9, 0.36); scene.add(cloth[i], ts - 0.02, -13, 0.36)
        for q in range(4): scene.add(pitch(wet[(i + q) % 3], r.uniform(-3, 4)), ts + 0.04 + q * 0.055 + r.uniform(0, 0.02), -13 - q * 1.5, 0.38 + 0.01 * q)
        scene.add(pitch(head(load(SP + 'slime_%02d.ogg' % (2, 13, 16)[i])), 3), ts + 0.02, -15, 0.4)
    # ---------- the boot ----------
    sw = [head(load(WO + 'Swish %d.wav' % i)) for i in (1, 2, 3, 4, 6)]
    scene.add(pitch(cloth[1], -2), B['shove'] + 0.04, -14, 0.38); scene.add(wet[0], B['shove'] + 0.1, -15, 0.4); scene.add(wet[2], B['cock'], -16, 0.4)
    scene.add(sw[0], B['kick'] - 0.13, -7, 0.34)                                                         # the leg coming through
    scene.add(K('impactPunch_heavy', 1), B['kick'], -3, 0.4); scene.add(K('impactSoft_heavy', 2), B['kick'], -4, 0.4); scene.add(head(load(BF + 'bfh1_hit_07.ogg')), B['kick'], -5, 0.4)
    scene.add(hp(head(load(LV + 'BB_Retail Therapy Sample Pack/Beefy Thud 2.wav')), 32), B['kick'], -6, 0.5)
    # ---------- the flight: a slide whistle up and over, the air going past ----------
    wh = load(WH + 'Fast Rise Fall.wav'); pkw = int(np.argmax(lp(np.abs(wh), 30))) / SR; apex = B['fly'] + (B['land'] - B['fly']) * 0.42
    scene.moving(wh, apex - pkw, db(-7.5) * np.ones(len(wh)), np.linspace(0.36, 0.56, len(wh)))
    scene.add(pitch(head(load(C2 + 'sfx100v2_air_03.ogg')), -4), B['fly'] - 0.02, -14, 0.42); scene.add(pitch(sw[2], -3), B['land'] - 0.3, -12, 0.5)
    # ---------- face first into the road, and along it ----------
    L = B['land']
    scene.add(K('impactSoft_heavy', 0), L, -2, 0.5); scene.add(K('impactPunch_heavy', 3), L, -4, 0.5); scene.add(head(load(BF + 'bfh1_hit_06.ogg')), L, -4, 0.5); scene.add(head(load(C1 + 'slam_04.ogg')), L, -6, 0.5)
    scene.add(hp(head(load(LV + 'BB_Retail Therapy Sample Pack/Beefy Thud 1.wav')), 32), L, -5, 0.5); scene.add(K('footstep_concrete', 1), L + 0.005, -8, 0.5)
    grav = load(ES + 'footsteps/3-94344-A-25.wav'); gr = events(grav, 0.3, 0.3, 0.02, 0.3); roll = load(LV + 'MissLavs Sounds/chairwheel.ogg')
    TS = B['stop'] - L; sc = smear(cut(roll, 0.4, 1.4), TS / 1.0 * 1.05, 0.06); sc = hp(pitch(sc, -4), 120)[:int(TS * SR)]; sc *= np.linspace(1, 0.15, len(sc)) ** 1.5
    scene.moving(fade(sc, 0.01, 0.08), L + 0.03, db(-7) * np.ones(len(sc)), np.linspace(0.5, 0.58, len(sc)))
    if gr:
        g2 = smear(np.concatenate(gr[:4]), TS / (sum(len(g) for g in gr[:4]) / SR), 0.045, 4)[:int(TS * SR)]; g2 *= np.linspace(1, 0.1, len(g2)); scene.add(fade(g2, 0.01, 0.06), L + 0.03, -10, 0.54)
    for i in range(5): scene.add(pitch(head(load(BF + 'bfh1_rock_falling_0%d.ogg' % (i + 1))), r.uniform(0, 6)), L + 0.1 + i * 0.11 + r.uniform(0, 0.04), -19 - i, 0.5 + 0.02 * i)
    scene.add(pitch(cloth[2], 4), L + 0.02, -15, 0.56)                                                    # the cap coming off
    scene.add(pitch(K('impactSoft_medium', 4), 5), B['capRest'] - 0.14, -20, 0.62); scene.add(pitch(K('impactSoft_medium', 3), 8), B['capRest'], -24, 0.63)   # and landing
    # his legs come over the top and he slaps down flat; the pub door slams behind it all
    scene.add(head(load(WO + 'Gentle Swish.wav')), B['stop'] + 0.1, -6, 0.56)
    F = B['flop'] + 0.14; scene.add(head(load(LV + '25-CC0-mud-sfx/mud_07.ogg')), F, -8, 0.56); scene.add(K('impactSoft_medium', 1), F, -6, 0.56); scene.add(head(load(SP + 'slime_16.ogg')), F, -9, 0.56); scene.add(K('impactSoft_heavy', 4), F, -9, 0.56)
    S = B['slam']; scene.add(head(load(C1 + 'slam_02.ogg')), S, -5, 0.2); scene.add(head(load(C1 + 'door_close_04.ogg')), S, -7, 0.2); scene.add(head(load(C2 + 'sfx100v2_door_03.ogg')), S, -8, 0.22); scene.add(K('impactGlass_light', 1), S + 0.03, -22, 0.22)
    # ---------- he peels himself off the road and springs up ----------
    scene.add(head(load(SP + 'slime_03.ogg')), B['peel'] + 0.02, -9, 0.55); scene.add(pitch(head(load(C1 + 'plop_02.ogg')), 3), B['peel'] + 0.15, -9, 0.55)
    scene.add(fade(cut(head(load(C1 + 'spring_02.ogg')), 0, 0.7), 0.002, 0.3), B['peel'] + 0.17, -11, 0.55); scene.add(sw[3], B['peel'] + 0.2, -13, 0.55)
    scene.add(K('footstep_concrete', 3), B['up'] - 0.02, -12, 0.54); scene.add(pitch(wet[1], 2), B['up'], -13, 0.54)
    # the cap back on, the bottle out from behind him, the finger
    scene.add(head(load(KR + 'handleSmallLeather.ogg')), B['grab'] - 0.03, -13, 0.6); scene.add(cloth[0], B['capOn'] - 0.12, -15, 0.56); scene.add(pitch(K('impactSoft_medium', 2), 6), B['capOn'], -16, 0.55)
    shake = load(LV + 'bb - Bottle Plops (Apr 2021)/Bottle - Shake 1.wav'); glass = [head(load(C1 + 'glass_0%d.ogg' % i)) for i in (2, 3)]
    scene.add(fade(cut(shake, 0.3, 0.75), 0.02, 0.15), B['bout'] + 0.1, -16, 0.56); scene.add(pitch(glass[0], 5), B['bout'] + 0.14, -20, 0.56)
    scene.add(pitch(sw[3], 5), B['finger'] - 0.06, -12, 0.46); scene.add(pitch(cloth[2], 6), B['finger'], -19, 0.46)
    # ---------- the ned on his BMX: the freewheel ticking nearer, his bell, his laugh, through the puddle and away ----------
    ND = (B['splash'] - B['ned']) / ((8 - 236 / 190) / 7.55); tp = B['ned'] + ND; n1 = int((tp + 2.6 - B['ned']) * SR); tt = B['ned'] + np.arange(n1) / SR; u = (tt - B['ned']) / ND
    z = np.maximum(0.45, 8 - 7.55 * u); near = np.minimum(1, 1.25 / z); gone = np.exp(-np.maximum(0, tt - tp) * 1.6); g = near * gone
    pn = np.where(u < 1, 0.6 + 0.3 * np.clip((1 / z - 0.4) / 1.8, 0, 1), 0.93); rate = 1.04 - 0.1 * sm((tt - tp + 0.08) / 0.16)
    rat = hp(load(LV + 'bb - Smol Mechanisms (May 2021)/Ratchet Harsh 2.wav'), 1500); rat = np.concatenate([cut(rat, 0, 1.1), cut(rat, 0.05, 1.0), cut(rat, 0, 1.1)])
    scene.moving(rat, B['ned'], g * db(-17) * sm((tt - B['ned']) / 0.3), pn, rate * 1.25)
    hiss = lp(load(C2 + 'sfx100v2_air_01.ogg')[::-1].copy(), 6000); scene.moving(hiss, tp - len(hiss) / SR + 0.05, np.linspace(0, 1, len(hiss)) ** 3 * db(-11), np.linspace(0.62, 0.9, len(hiss)))
    bell = pitch(head(load(KI + 'impactBell_heavy_003.ogg')), 14)
    for i, tb in enumerate((B['ned'] + 0.22, B['ned'] + 0.39)): scene.add(fade(bell, 0.001, 0.25), tb, -19 + i, 0.64)
    lg = pitch(fade(level(load(ES + 'laughing/5-263775-B-26.wav'), -20), 0.05, 0.5), 2); scene.moving(np.concatenate([np.zeros(int(0.45 * SR), np.float32), lg]), B['ned'], g * db(-1.5), pn, rate)
    scene.moving(pitch(sw[2], -6), tp - 0.22, db(-6) * np.ones(len(sw[2]) * 2), np.linspace(0.7, 1.0, len(sw[2]) * 2))        # past the camera
    Sp = B['splash']; pp = 0.6
    for (f, d0, g0) in [('splash_05', 0, -3), ('splash_07', 0.01, -5), ('splash_11', 0.03, -7), ('splash_03', 0, -6), ('splash_14', 0.16, -10), ('splash_15', 0.24, -12), ('splash_13', 0.1, -9)]:
        scene.add(head(load(SP + f + '.ogg')), Sp + d0, g0, pp + r.uniform(-0.08, 0.08))
    scene.add(head(load(ES + 'water_drops/3-164594-A-15.wav')), Sp, -6, 0.55); scene.add(thud, Sp - 0.01, -9, 0.6)
    # water running off him: drips that thin out until he has other things on his mind
    dr = events(load(ES + 'water_drops/4-188293-A-15.wav'), 0.12, 0.25, 0.01, 0.16) + events(load(ES + 'water_drops/3-156907-A-15.wav'), 0.12, 0.25, 0.01, 0.16)
    td = Sp + 0.45; k = 0
    while td < B['spew'] - 0.3 and dr: scene.add(pitch(dr[k % len(dr)], r.uniform(-3, 5)), td, -17 - 9 * (td - Sp) / (B['spew'] - Sp), 0.5 + r.uniform(-0.07, 0.07)); td += r.uniform(0.09, 0.2) * (1 + 1.6 * (td - Sp)); k += 1
    # ---------- the swally: the bottle up, three gulps, a breath out ----------
    scene.add(fade(cut(shake, 1.2, 1.7), 0.02, 0.2), B['lift'] + 0.05, -17, 0.52); scene.add(pitch(glass[1], 3), B['lift'] + 0.22, -22, 0.52)
    gu = events(load(ES + 'drinking_sipping/1-87565-A-29.wav'), 0.5, 0.3, 0.07, 0.4) + events(load(ES + 'drinking_sipping/4-210593-A-29.wav'), 0.5, 0.3, 0.07, 0.4)
    plop = load(LV + 'bb - Bottle Plops (Apr 2021)/Plop - Viscous 3.wav')
    for i, tg in enumerate(B['gl']):
        if gu: scene.add(gu[i % len(gu)], tg - 0.07, -4, 0.5)
        scene.add(fade(cut(plop, 0.02 + 0.5 * i, 0.3 + 0.5 * i), 0.01, 0.1), tg + 0.02, -15, 0.52)
    scene.add(head(load(CR + 'breath.ogg')), B['ahh'] + 0.02, -10, 0.5); scene.add(fade(cut(shake, 2.0, 2.3), 0.02, 0.12), B['down'] + 0.05, -20, 0.53)
    # ---------- his belly, two heaves, and up it comes ----------
    gro = load(LV + 'beast_or_animal/Growl 2.wav'); scene.add(fade(pitch(cut(gro, 0.1, 1.5), 7), 0.08, 0.3), B['green'] + 0.02, -8, 0.5); scene.add(head(load(CR + 'burble_02.ogg')), B['green'] + 0.16, -9, 0.5)
    scene.add(head(load(CR + 'burble_01.ogg')), B['hurk1'] - 0.42, -12, 0.5)
    for i, th in enumerate((B['hurk1'], B['hurk2'])):
        scene.add(head(load(CR2 + 'breath_02.ogg')), th - 0.16, -14, 0.5); scene.add(pitch(head(load(CR + 'burp_0%d.ogg' % (i + 1))), -3 + i), th - 0.03, -5 + 2 * i, 0.5); scene.add(pitch(head(load(SP + 'slime_%02d.ogg' % (15, 9)[i])), -3), th + 0.02, -13, 0.5)
    scene.add(pitch(head(load(CR + 'cough_03.ogg')), -4), B['hurk2'] + 0.05, -12, 0.5); scene.add(head(load(CR2 + 'breath_02.ogg')), B['spew'] - 0.2, -9, 0.5)
    V = B['spew']; scene.add(speed(head(load(CR + 'burp_02.ogg')), 0.62), V - 0.03, -1, 0.5); scene.add(head(load(CR + 'spit_02.ogg')), V, -6, 0.5); scene.add(head(load(SP + 'splash_02.ogg')), V + 0.01, -5, 0.5)
    scene.add(pitch(head(load(SP + 'slime_10.ogg')), -4), V + 0.02, -7, 0.5); scene.add(pitch(sw[4], -7), V, -9, 0.5)

    # ---------- the ink hits the lens: the title ----------
    T = B['splat']
    for (f, d0, g0, pt) in [(SP + 'slime_04.ogg', 0, -2, -3), (SP + 'slime_10.ogg', 0.005, -4, -6), (SP + 'splash_03.ogg', 0, -3, -4), (LV + '25-CC0-mud-sfx/mud_03.ogg', 0.01, -5, -2), (LV + '25-CC0-mud-sfx/mud_12.ogg', 0.03, -7, -5), (SP + 'slime_05.ogg', 0.22, -13, -2), (SP + 'slime_08.ogg', 0.55, -17, -4)]:
        title.add(pitch(head(load(f)), pt), T + d0, g0, 0.5 + r.uniform(-0.12, 0.12))
    title.add(thud, T, -3, 0.5); title.add(lp(K('impactGlass_medium', 2), 2500), T, -15, 0.5)
    for i, tdp in enumerate((T + 0.95, T + 1.5, T + 2.3, T + 3.4)): title.add(pitch(head(load(C1 + 'plop_01.ogg')), -7 - i), tdp, -22 - i, 0.3 + 0.13 * i)      # ink still dripping
    # the tune's last chord lands with it, on the piano the bar was singing to, and is left to ring
    for i, n in enumerate(['G1', 'G2', 'D3', 'G3', 'B3', 'D4', 'G4', 'B4', 'D5', 'G5']): title.add(fade(cut(P4(n), 0, 3.6), 0.001, 1.6), B['logo'] + i * 0.004, -11 if i > 1 else -8, 0.3 + 0.04 * i)
    title.add(head(load(ST + 'sgossner/VCSL/Membranophones/Bass Drum 1/' + sorted(os.listdir(next(os.path.join(rt, ST + 'sgossner/VCSL/Membranophones/Bass Drum 1') for rt in ROOTS if os.path.isdir(os.path.join(rt, ST + 'sgossner/VCSL/Membranophones/Bass Drum 1')))))[0])), B['logo'], -8, 0.5)
    # the cone: whistling down, and a hollow bonk on the squid's heid
    drop = load(WH + 'Fast Drop 2.wav'); pd = int(np.argmax(lp(np.abs(drop), 30))) / SR; e0 = B['bonk'] - min(len(drop) / SR, pd + 0.2)
    title.add(fade(cut(drop, 0, pd + 0.2), 0.01, 0.03), e0, -9, 0.56)
    VP = ST + 'sgossner/VCSO-2-CE/Percussion/'; CG = ST + 'sgossner/VCSL/Membranophones/Conga/'
    title.add(pitch(head(load(VP + 'LogDrumHi_MedM_v2_rr1_Sum.wav')), -3), B['bonk'], -3, 0.52); title.add(pitch(head(load(CG + 'Conga_HitN_v3_rr1_Sum.wav')), 4), B['bonk'], -6, 0.52); title.add(head(load(WO + 'Thunk 2.wav')), B['bonk'], -6, 0.52)
    title.add(pitch(head(load(VP + 'LogDrumHi_MedM_v1_rr2_Sum.wav')), 2), B['bonk'] + 0.3, -14, 0.52); title.add(pitch(K('impactWood_light', 2), 5), B['bonk'] + 0.42, -22, 0.52)
    title.add(fade(cut(load(VP + 'BellTree_Stroke1_v1_Sum.wav'), 0, 1.6), 0.02, 0.9), B['bonk'] + 0.5, -21, 0.5)                    # the light crossing the logo
    # the episode line thumps down (its own stem), and the loose word bounces and lands squint (another)
    E = B['epFall'] + 0.3
    ep.add(pitch(sw[1], -2), E - 0.2, -10, 0.5); ep.add(K('impactPlank_medium', 1), E, -4, 0.5); ep.add(pitch(K('impactWood_heavy', 2), -6), E, -5, 0.5); ep.add(thud, E, -7, 0.5)
    bonk.add(fade(cut(head(load(C1 + 'spring_05.ogg')), 0, 0.4), 0.002, 0.2), E + 0.01, -10, 0.58); bonk.add(pitch(head(load(VP + 'LogDrumHi_MedM_v2_rr1_Sum.wav')), 5), B['epFall'] + 0.66, -9, 0.58); bonk.add(K('impactWood_light', 0), B['epFall'] + 0.66, -14, 0.58)

    # ---------- the places the sounds are in, and the mix ----------
    street = dict(rt=0.75, wet=-15, pre=0.018, bright=4200, taps=((0.031, 0.16), (0.052, -0.11), (0.083, 0.07)), seed=11)
    for bx, d in ((scene, 3.0), (title, 3.5), (ep, 2.5), (bonk, 2.5)): bx.L = shelf(bx.L, 2600, d); bx.R = shelf(bx.R, 2600, d)    # a little air, so the hits read on a laptop's speakers
    scene.L *= cutoff; scene.R *= cutoff; scene.mix(room(scene, **street)); amb.L *= (1 - 0.55 * (1 - cutoff)); amb.R *= (1 - 0.55 * (1 - cutoff))
    small = dict(rt=0.38, wet=-17, pre=0.006, bright=6000, seed=21)
    for bx in (title, ep, bonk): bx.mix(room(bx, **small))
    if os.environ.get('INTRO_DEBUG'):       # where the energy is, bus by bus
        for nm, bx in (('amb', amb), ('pub', pub), ('scene', scene), ('title', title)):
            m = (bx.L + bx.R) / 2; X = np.abs(np.fft.rfft(m)) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR); print('%-6s rms %5.1f dB |' % (nm, 20 * math.log10(rms(m))), ' '.join('%d-%d: %4.1f' % (a0, b0, 10 * math.log10(X[(f >= a0) & (f < b0)].sum() / len(m) ** 2 + 1e-20)) for a0, b0 in ((60, 150), (150, 400), (400, 1000), (1000, 3000), (3000, 8000), (8000, 20000))))
    base = Bus(N); base.mix(amb); base.mix(pub); base.mix(scene); base.mix(title)
    return B, D, base, ep, bonk

def limit(L, R, ceil=0.84):     # peaks held under the ceiling by a gain that looks 4 ms ahead and lets go over 90 ms
    pk = np.maximum(np.abs(L), np.abs(R)); w = int(0.004 * SR); pk = np.maximum.reduce([np.roll(pk, -k) for k in range(0, w, 12)]); need = np.minimum(1, ceil / np.maximum(pk, 1e-9))
    g = need.copy(); rel = math.exp(-1 / (0.09 * SR))
    for i in range(1, len(g)):
        v = g[i - 1] + (1 - g[i - 1]) * (1 - rel)
        if v < g[i]: g[i] = v
    g = sg.filtfilt(np.ones(96) / 96, [1], np.minimum(g, need)); g = np.minimum(g, need); return L * g, R * g

def lufs(path):
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr.split('Summary:')[-1]
    I = float(out.split('I:')[1].split('LUFS')[0]); P = float(out.split('Peak:')[1].split('dBFS')[0]); return I, P

def main():
    os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True); B, D, base, ep, bonk = build()
    for b in (base, ep, bonk): b.L = hp(b.L, 28); b.R = hp(b.R, 28)
    # loudness: the three together (as with an episode) set to the level the old intro sound had, so his videos sit as before
    TARGET = float(os.environ.get('INTRO_LUFS', '-20.3')); full = np.stack([base.L + ep.L + bonk.L, base.R + ep.R + bonk.R], 1); gain = 1.0
    for _ in range(4):
        L, R = limit(full[:, 0] * gain, full[:, 1] * gain); sf.write(TMP + '/full.wav', np.stack([L, R], 1), SR, subtype='PCM_24'); I, P = lufs(TMP + '/full.wav'); gain *= db(TARGET - I)
        if abs(TARGET - I) < 0.15: break
    # the stems share the full mix's gain; the limiter's work is shared out by giving every stem the full mix's gain curve
    Lf, Rf = full[:, 0] * gain, full[:, 1] * gain; L2, R2 = limit(Lf, Rf); gl = np.where(np.abs(Lf) > 1e-6, L2 / np.where(np.abs(Lf) > 1e-6, Lf, 1), 1); gr = np.where(np.abs(Rf) > 1e-6, R2 / np.where(np.abs(Rf) > 1e-6, Rf, 1), 1)
    gc = sg.filtfilt(np.ones(48) / 48, [1], np.minimum(np.minimum(gl, gr), 1))
    for name, b in (('base', base), ('ep', ep), ('bonk', bonk)):
        y = np.stack([b.L * gain * gc, b.R * gain * gc], 1).astype(np.float32)
        if name != 'base': y = y[int(B['epFall'] * SR):int((B['epFall'] + EPLEN) * SR)]          # these two are a few seconds long: only that stretch is kept
        sf.write('%s/%s.wav' % (TMP, name), y, SR, subtype='PCM_24')
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', '%s/%s.wav' % (TMP, name), '-c:a', 'libopus', '-b:a', '128k' if name == 'base' else '64k', '-vbr', 'on', '%s/%s.ogg' % (OUT, name)], check=True)
    json.dump({'len': round(D, 4), 'end': B['end'], 'epAt': B['epFall'], 'epLen': EPLEN, 'lufs': round(I, 2), 'peak': round(P, 2), 'beats': {k: v for k, v in B.items()}}, open(OUT + '/info.json', 'w'))
    print('length %.3f s, loudness %.1f LUFS, peak %.1f dBFS, %d recordings, sizes %s' % (D, I, P, len(used), ' '.join('%s %d KB' % (n, os.path.getsize('%s/%s.ogg' % (OUT, n)) // 1024) for n in ('base', 'ep', 'bonk'))))
    if '--collect' in sys.argv:
        for n in sorted(used):
            src = next(os.path.join(rt, n) for rt in ROOTS if os.path.exists(os.path.join(rt, n))); dst = os.path.join(HERE, 'src', n)
            if os.path.abspath(src) != os.path.abspath(dst): os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copyfile(src, dst)
        open(os.path.join(HERE, 'used.txt'), 'w').write('\n'.join(sorted(used)) + '\n'); print('collected', len(used))
if __name__ == '__main__': main()
