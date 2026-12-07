# the first two formants of the loud voiced parts of a clip (a rough guide to the size of the speaker: a man's "ah" sits near
# 700 and 1150 Hz, a woman's near 900 and 1400) and how far the clip's quiet parts are under its loud ones. usage: formants.py files...
import sys, subprocess, numpy as np
SR = 11025
def lpc(s, p):
    r = np.correlate(s, s, 'full')[len(s) - 1:len(s) + p]; a = np.zeros(p + 1); a[0] = 1; e = r[0] + 1e-9
    for i in range(1, p + 1):
        k = -(r[i] + np.dot(a[1:i], r[i - 1:0:-1])) / e; a[1:i + 1] += k * np.concatenate([a[i - 1:0:-1], [1]]); e *= 1 - k * k
    return a
for f in sys.argv[1:]:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout; x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    W = int(0.03 * SR); e = np.array([np.sqrt((x[i:i + W] ** 2).mean()) for i in range(0, len(x) - W, W // 2)]); idx = np.argsort(-e)[:max(4, len(e) // 6)]; F1 = []; F2 = []
    for i in idx:
        s = x[i * (W // 2):i * (W // 2) + W]; s = np.append(s[0], s[1:] - 0.95 * s[:-1]) * np.hamming(W); a = lpc(s, 12); rt = np.roots(a); rt = rt[(np.imag(rt) > 0.01)]; fr = np.sort(np.angle(rt) * SR / 2 / np.pi); bw = -np.log(np.abs(rt[np.argsort(np.angle(rt))])) * SR / np.pi
        c = [v for v, b in zip(fr, bw) if 250 < v < 3500 and b < 500]
        if len(c) >= 2: F1.append(c[0]); F2.append(c[1])
    print('%-36s F1 %4.0f  F2 %4.0f  (from %d frames)   quiet parts %.0f dB under the loud' % (f.split('/')[-1][:36], np.median(F1) if F1 else 0, np.median(F2) if F2 else 0, len(F1), 20 * np.log10(np.percentile(e, 90) / (np.percentile(e, 8) + 1e-9))))
