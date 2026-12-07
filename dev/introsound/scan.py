# measures a track for a dance beat: tempo, how regular the kick is, where it is loudest and fullest. usage: scan.py files...
import sys, subprocess, numpy as np
from scipy import signal
SR = 22050
def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)
def band(x, lo, hi):
    sos = signal.butter(4, [lo, hi], btype='band', fs=SR, output='sos'); return signal.sosfilt(sos, x)
for f in sys.argv[1:]:
    x = load(f); n = len(x); dur = n / SR
    hop = 256; fr = SR / hop
    lowe = band(x, 35, 140) ** 2; env = np.sqrt(np.add.reduceat(lowe, np.arange(0, n - hop, hop)) / hop)
    flux = np.maximum(0, np.diff(env)); flux -= flux.mean()
    # tempo from the kick's own rhythm, over the loudest two thirds
    ac = signal.correlate(flux, flux, mode='full', method='fft')[len(flux) - 1:]; ac /= ac[0] + 1e-12
    lags = np.arange(len(ac)); bpm = np.where(lags > 0, 60 * fr / np.maximum(lags, 1), 0); m = (bpm >= 85) & (bpm <= 180)
    k = np.argmax(np.where(m, ac, -1)); tempo = bpm[k]; reg = ac[k]
    # sections of 4 s: loudness, bass share, top share
    w = int(4 * SR); rows = []
    hi = band(x, 4000, 10000)
    for i in range(0, n - w, w):
        s = x[i:i + w]; r = np.sqrt((s ** 2).mean()) + 1e-9; rows.append((i / SR, 20 * np.log10(r), 10 * np.log10(lowe[i:i + w].mean() / r ** 2 + 1e-9), 10 * np.log10((hi[i:i + w] ** 2).mean() / r ** 2 + 1e-9)))
    rows = np.array(rows); best = rows[np.argsort(-rows[:, 1])[:5], 0]
    prof = ''.join('▁▂▃▄▅▆▇█'[int(np.clip((v + 34) / 26 * 7.99, 0, 7))] for v in rows[:, 1])
    print(f"{f.split('/')[-1][:28]:28s} {dur:5.0f}s  bpm {tempo:5.1f}  kick {reg:4.2f}  loud {np.median(rows[:,1]):5.1f} dB  bass {np.median(rows[:,2]):5.1f}  top {np.median(rows[:,3]):5.1f}  loudest at {sorted(int(b) for b in best)}")
    print('   ', prof)
