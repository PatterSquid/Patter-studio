"""Two builds of the intro side by side, close on the squid, for judging a change to how he is drawn.
usage: intro_side.py OUT.mp4 [old port] [new port]     (the build to compare with served on 8766, this one on 8765)
FROM, TO (seconds: 4.3 to 10.9 by default, while he stands in the road), BOX=x0,y0,x1,y1 (the part of the frame shown,
as fractions: 0.28,0.26,0.68,1 by default), FPS (30), SLOW (2: also adds the same stretch at half speed), LEFT and
RIGHT (the words over each side). Silent. Frames go in OUT.mp4.frames/ and are removed at the end."""
import os, sys, subprocess, shutil
from PIL import Image, ImageDraw, ImageFont
OUT = sys.argv[1]; OLDP = sys.argv[2] if len(sys.argv) > 2 else '8766'; NEWP = sys.argv[3] if len(sys.argv) > 3 else '8765'
HERE = os.path.dirname(os.path.abspath(__file__)); TMPD = OUT + '.frames'; FPS = os.environ.get('FPS', '30'); FROM = os.environ.get('FROM', '4.3'); TO = os.environ.get('TO', '10.9')
BOX = [float(v) for v in os.environ.get('BOX', '0.28,0.26,0.68,1').split(',')]; SLOW = float(os.environ.get('SLOW', '2')); FONT = os.path.join(HERE, '..', 'assets', 'fonts', 'BricolageGrotesque-Bold.ttf')
shutil.rmtree(TMPD, ignore_errors=True); os.makedirs(TMPD)
for name, port in (('a', OLDP), ('b', NEWP)):
  subprocess.run([sys.executable, os.path.join(HERE, 'intro_render.py'), os.path.join(TMPD, name), port], check=True, env=dict(os.environ, FPS=FPS, W='1920', FROM=FROM, TO=TO, Q='0.95'), stdout=subprocess.DEVNULL)
fa = sorted(f for f in os.listdir(os.path.join(TMPD, 'a')) if f.endswith('.jpg')); n = len(fa); f1 = ImageFont.truetype(FONT, 44); HEAD = 80; PW = 960; PH = 1080 - HEAD
box = (int(BOX[0] * 1920), int(BOX[1] * 1080), int(BOX[2] * 1920), int(BOX[3] * 1080))
for i, f in enumerate(fa):
  im = Image.new('RGB', (1920, 1080), (11, 10, 18)); d = ImageDraw.Draw(im)
  for k, (name, lab) in enumerate((('a', os.environ.get('LEFT', 'Before')), ('b', os.environ.get('RIGHT', 'Now')))):
    c = Image.open(os.path.join(TMPD, name, f)).crop(box); s = min(PW / c.width, PH / c.height); c = c.resize((round(c.width * s), round(c.height * s)), Image.LANCZOS)
    im.paste(c, (k * 960 + (PW - c.width) // 2, HEAD + (PH - c.height) // 2)); d.text((k * 960 + 480, HEAD / 2), lab, font=f1, fill=(255, 210, 59), anchor='mm')
  d.line([(960, HEAD), (960, 1080)], fill=(11, 10, 18), width=4); im.save(os.path.join(TMPD, 'c%05d.png' % i))
  if SLOW > 1:
    for r in range(int(SLOW)): shutil.copy(os.path.join(TMPD, 'c%05d.png' % i), os.path.join(TMPD, 'c%05d.png' % (n + i * int(SLOW) + r)))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', FPS, '-i', os.path.join(TMPD, 'c%05d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', OUT], check=True)
shutil.rmtree(TMPD, ignore_errors=True); print('wrote', OUT, 'pictures', n, 'at', FPS, 'a second' + (', then at 1/%d speed' % SLOW if SLOW > 1 else ''))
