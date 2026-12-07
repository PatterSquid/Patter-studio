# a laugh burst by burst: when each "ha" starts, how long, its pitch and loudness. usage: laugh_shape.py file [from to]
import sys, subprocess, numpy as np
SR = 16000
f = sys.argv[1]; raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout; x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
if len(sys.argv) > 3: x = x[int(float(sys.argv[2]) * SR):int(float(sys.argv[3]) * SR)]
w = int(0.02 * SR); env = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same')); th = env.max() * 0.22; on = env > th; ed = np.diff(on.astype(int)); st = list(np.where(ed == 1)[0]); en = list(np.where(ed == -1)[0])
if on[0]: st = [0] + st
if on[-1]: en = en + [len(x) - 1]
out = []
for a, b in zip(st, en):
    if b - a < 0.03 * SR: continue
    s = x[a:b] * np.hanning(b - a); ac = np.correlate(s, s, 'full')[len(s) - 1:]; ac /= ac[0] + 1e-12; lo, hi = SR // 600, min(len(ac) - 1, SR // 70); k = lo + int(np.argmax(ac[lo:hi])) if hi > lo else 0
    out.append('%.2f+%.2f:%s/%.0f' % (a / SR, (b - a) / SR, ('%3.0f' % (SR / k)) if k and ac[k] > 0.35 else '  -', 20 * np.log10(env[a:b].max() + 1e-9)))
print(f.split('/')[-1][:40], 'length %.2f s, %d bursts (start+length:pitch Hz/level dB):' % (len(x) / SR, len(out))); print('  ', ' '.join(out[:60]))
