# a track bar by bar: exact tempo and where its bars fall (from the kick), then the level of its bass, middle and top in each
# bar, and where it "drops" (the bass comes in hard after bars without it). usage: bars.py file [bpm guess]
import sys, subprocess, numpy as np
from scipy import signal
SR = 22050
def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)
def band(x, lo, hi): return signal.sosfilt(signal.butter(4, [lo, hi], btype='band', fs=SR, output='sos'), x)
def grid(f, guess=None):
    x = load(f); n = len(x); hop = 64; fr = SR / hop
    low = band(x, 35, 140) ** 2; env = np.sqrt(np.add.reduceat(low, np.arange(0, n - hop, hop)) / hop); flux = np.maximum(0, np.diff(env, prepend=env[0])); flux = flux / (flux.max() + 1e-12)
    if guess is None:
        ac = signal.correlate(flux, flux, mode='full', method='fft')[len(flux) - 1:]; lags = np.arange(1, len(ac)); bpm = 60 * fr / lags; m = (bpm >= 100) & (bpm <= 180); guess = bpm[m][np.argmax(ac[1:][m])]
    best = (-1, guess, 0); tt = np.arange(len(flux)) / fr
    for bpm in np.arange(guess - 2.5, guess + 2.5, 0.01):
        per = 60 / bpm; ph = (tt % per) / per; h = np.bincount((ph * 48).astype(int) % 48, weights=flux, minlength=48); k = int(np.argmax(h)); sc = h[k] / (h.sum() + 1e-12)
        if sc > best[0]: best = (sc, bpm, (k + 0.5) / 48 * per)
    return x, best[1], best[2], best[0]
if __name__ == '__main__':
    f = sys.argv[1]; x, bpm, ph, sc = grid(f, float(sys.argv[2]) if len(sys.argv) > 2 else None); beat = 60 / bpm; bar = 4 * beat; n = len(x)
    lo = band(x, 35, 140) ** 2; mid = band(x, 200, 2000) ** 2; hi = band(x, 4000, 10000) ** 2
    # which beat of four is the bar's first: the one the biggest changes fall on
    nb = int((n / SR - ph) / beat); eb = np.array([lo[int((ph + i * beat) * SR):int((ph + (i + 1) * beat) * SR)].mean() + mid[int((ph + i * beat) * SR):int((ph + (i + 1) * beat) * SR)].mean() for i in range(nb)])
    ch = np.abs(np.diff(10 * np.log10(eb + 1e-12), prepend=0)); off = int(np.argmax([ch[k::4].sum() for k in range(4)])); ph += off * beat
    nbar = int((n / SR - ph) / bar); rows = []
    for i in range(nbar):
        a, b = int((ph + i * bar) * SR), int((ph + (i + 1) * bar) * SR); rows.append([10 * np.log10(v[a:b].mean() + 1e-12) for v in (lo, mid, hi)])
    rows = np.array(rows); sp = lambda v, a, b: ''.join(' ▁▂▃▄▅▆▇█'[int(np.clip((q - a) / (b - a) * 8.99, 0, 8))] for q in v)
    print(f"{f.split('/')[-1][:60]}  bpm {bpm:.2f}  first bar at {ph:.3f} s  grid score {sc:.2f}  bars {nbar} of {bar:.3f} s")
    for nm, c in (('bass', 0), ('mid ', 1), ('top ', 2)): print('  ', nm, sp(rows[:, c], rows[:, c].max() - 30, rows[:, c].max()))
    print('   bar  ', ''.join(str((i // 10) % 10) if i % 10 == 0 else '·' for i in range(nbar)))
    drops = [i for i in range(2, nbar - 3) if rows[i, 0] - rows[i - 2:i, 0].mean() > 8 and rows[i:i + 4, 0].min() > rows[:, 0].max() - 8]
    print('   drops at bars', [(i, round(ph + i * bar, 3)) for i in drops])
