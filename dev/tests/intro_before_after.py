"""A before and after of the intro, with its sound: the published build's intro, then this build's.
usage: intro_before_after.py OUT.mp4 [old port] [new port]     (the old build served on 8766, this one on 8765)
EP sets the episode title, W the width (1280). Frames go in OUT.mp4.frames/ and are removed at the end."""
import os, sys, subprocess, shutil
from PIL import Image, ImageDraw, ImageFont
OUT = sys.argv[1]; OLDP = sys.argv[2] if len(sys.argv) > 2 else '8766'; NEWP = sys.argv[3] if len(sys.argv) > 3 else '8765'
HERE = os.path.dirname(os.path.abspath(__file__)); W = int(os.environ.get('W', '1280')); H = W * 9 // 16; EP = os.environ.get('EP', 'The Great Buckfast Shortage'); TMPD = OUT + '.frames'
FONT = os.path.join(HERE, '..', 'assets', 'fonts', 'BricolageGrotesque-Bold.ttf')
def card(path, big, small):
  im = Image.new('RGB', (W, H), (11, 10, 18)); d = ImageDraw.Draw(im); f1 = ImageFont.truetype(FONT, W // 16); f2 = ImageFont.truetype(FONT, W // 42)
  d.text((W / 2, H * 0.44), big, font=f1, fill=(247, 241, 227), anchor='mm'); d.text((W / 2, H * 0.58), small, font=f2, fill=(255, 210, 59), anchor='mm'); im.save(path)
def label(path, text):
  f = ImageFont.truetype(FONT, W // 40); im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); w = d.textlength(text, font=f); d.rounded_rectangle([W * 0.02, H * 0.035, W * 0.02 + w + W * 0.03, H * 0.035 + W // 40 * 1.9], W // 120, fill=(11, 10, 18, 215)); d.text((W * 0.035, H * 0.035 + W // 40 * 0.4), text, font=f, fill=(255, 210, 59, 255)); im.save(path)
os.makedirs(TMPD, exist_ok=True)
for side, port in (('old', OLDP), ('new', NEWP)):
  subprocess.run([sys.executable, os.path.join(HERE, 'intro_render.py'), f'{TMPD}/{side}', port], env=dict(os.environ, W=str(W), FPS='30', EP=EP, WAV='1', Q='0.92'), check=True)
card(f'{TMPD}/c1.png', 'Before', 'the intro as it is published now'); card(f'{TMPD}/c2.png', 'After', 'real recordings, and the animation smoothed'); label(f'{TMPD}/l1.png', 'Before'); label(f'{TMPD}/l2.png', 'After')
cmd = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y']
for c, side, l in (('c1', 'old', 'l1'), ('c2', 'new', 'l2')):
  cmd += ['-loop', '1', '-framerate', '30', '-t', '1.3', '-i', f'{TMPD}/{c}.png', '-f', 'lavfi', '-t', '1.3', '-i', 'anullsrc=r=48000:cl=stereo', '-framerate', '30', '-i', f'{TMPD}/{side}/f%05d.jpg', '-i', f'{TMPD}/{side}/sound.wav', '-i', f'{TMPD}/{l}.png']
fc = ''.join(f'[{b + 2}:v][{b + 4}:v]overlay=0:0,format=yuv420p,setsar=1[v{i}];[{b}:v]format=yuv420p,setsar=1[k{i}];[{b + 3}:a]aresample=48000,apad=pad_dur=0.4[a{i}];' for i, b in enumerate((0, 5)))
fc += '[k0][1:a][v0][a0][k1][6:a][v1][a1]concat=n=4:v=1:a=1[v][a]'
subprocess.run(cmd + ['-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '224k', '-movflags', '+faststart', OUT], check=True)
shutil.rmtree(TMPD); print('made', OUT, os.path.getsize(OUT) // 1024, 'KB')
