# measures voice clips with no ears: length, pitch (a man's voice sits about 85 to 180 Hz, a woman's or a child's above 200), how
# much of it is voiced, brightness, and for laughs how many bursts a second. usage: voice_scan.py files...
import sys, subprocess, numpy as np
SR = 16000
def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)
def scan(f):
    x = load(f)
    if len(x) < SR // 10: return None
    pk = np.abs(x).max() + 1e-9; on = np.where(np.abs(x) > pk * 0.03)[0]; x = x[on[0]:on[-1] + 1]; n = len(x); W = int(0.04 * SR); H = int(0.01 * SR); f0 = []; vo = 0; tot = 0
    for i in range(0, n - W, H):
        s = x[i:i + W] * np.hanning(W); e = np.sqrt((s ** 2).mean())
        if e < pk * 0.04: continue
        tot += 1; ac = np.correlate(s, s, 'full')[W - 1:]; ac /= ac[0] + 1e-12; lo, hi = SR // 500, SR // 60; k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > 0.45: vo += 1; f0.append(SR / k)
    X = np.abs(np.fft.rfft(x * np.hanning(n))) ** 2; fr = np.fft.rfftfreq(n, 1 / SR); cen = (X * fr).sum() / (X.sum() + 1e-20)
    env = np.convolve(np.abs(x), np.ones(int(0.03 * SR)) / int(0.03 * SR), 'same'); th = env.max() * 0.35; up = np.sum((env[1:] > th) & (env[:-1] <= th))
    return dict(dur=n / SR, f0=np.median(f0) if f0 else 0, lo=np.percentile(f0, 15) if f0 else 0, hi=np.percentile(f0, 85) if f0 else 0, voiced=vo / max(1, tot), cen=cen, bursts=up / (n / SR), rms=20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9), peak=20 * np.log10(pk))
if __name__ == '__main__':
    for f in sys.argv[1:]:
        r = scan(f)
        if r: print('%-34s %5.2fs  pitch %3.0f (%3.0f to %3.0f) Hz  voiced %3.0f%%  bright %4.0f Hz  bursts %4.1f/s  rms %5.1f peak %5.1f' % (f.split('/')[-1][:34], r['dur'], r['f0'], r['lo'], r['hi'], r['voiced'] * 100, r['cen'], r['bursts'], r['rms'], r['peak']))
