"""Pictures for the Thumbnail tab's tests, made here (gitignored: dev/tmp_thumb/): a "photograph" of his character in his
room (me.png) with the cut out a background remover would give for it (me_mask.png, me_fg.png: the tests put these in
place of the real remover, which needs a graphics card), the room alone (room.jpg) and a plain test card (card.png).
Needs dev/tmp_puppet.puppet (his puppet; never committed).   python3 tests/thumb_fixtures.py [port=8765]"""
import asyncio, base64, os, shutil, sys
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); DEV = os.path.dirname(HERE); OUT = os.path.join(DEV, 'tmp_thumb'); os.makedirs(OUT, exist_ok=True)
PORT = sys.argv[1] if len(sys.argv) > 1 else '8765'
JS = """async () => {
  const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet')); const ch = Object.assign(Character.defaults(), { puppet: rig.id }); await Character.prepare(ch);
  const b = rig.bounds || [0, 0, rig.W, rig.H], W = 1000, H = Math.round(W * (b[3] - b[1]) / (b[2] - b[0])), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const drawHim = () => { g.save(); g.scale(W / (b[2] - b[0]), H / (b[3] - b[1])); g.translate(-b[0], -b[1]); Character.drawRig(g, ch, 1.2); g.restore(); };
  for (let i = 0; i < 4; i++) { g.clearRect(0, 0, W, H); drawHim(); await new Promise(r => setTimeout(r, 200)); } g.clearRect(0, 0, W, H); drawHim();
  const fg = c.toDataURL('image/png');
  // the mask: white where he is
  const m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d'); mg.drawImage(c, 0, 0); mg.globalCompositeOperation = 'source-in'; mg.fillStyle = '#fff'; mg.fillRect(0, 0, W, H); const mask = m.toDataURL('image/png');
  // him in front of his room, as a photograph would be
  const room = await createImageBitmap(await (await fetch('/assets/studio-room.jpg')).blob()), p = document.createElement('canvas'); p.width = W; p.height = H; const pg = p.getContext('2d'), s = Math.max(W / room.width, H / room.height); pg.drawImage(room, (W - room.width * s) / 2, (H - room.height * s) / 2, room.width * s, room.height * s); pg.drawImage(c, 0, 0);
  const card = document.createElement('canvas'); card.width = 1600; card.height = 900; const cg = card.getContext('2d'), gr = cg.createLinearGradient(0, 0, 1600, 900); gr.addColorStop(0, '#0b5fd6'); gr.addColorStop(1, '#e8322c'); cg.fillStyle = gr; cg.fillRect(0, 0, 1600, 900); cg.fillStyle = '#ffd21f'; cg.beginPath(); cg.arc(1150, 380, 240, 0, 7); cg.fill(); cg.fillStyle = '#fff'; cg.font = '900 200px Arial'; cg.fillText('TEST', 120, 520);
  return { fg, mask, me: p.toDataURL('image/png'), card: card.toDataURL('image/png'), size: [W, H] }; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-proxy-server']); pg = await b.new_page(viewport={'width': 1200, 'height': 800})
        await pg.route('**/raw.githubusercontent.com/**', lambda r: r.abort()); await pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await pg.goto('http://127.0.0.1:' + PORT + '/dist/test.html'); await pg.wait_for_timeout(1500); r = await pg.evaluate(JS)
        for k, n in (('fg', 'me_fg.png'), ('mask', 'me_mask.png'), ('me', 'me.png'), ('card', 'card.png')): open(os.path.join(OUT, n), 'wb').write(base64.b64decode(r[k].split(',')[1]))
        shutil.copy(os.path.join(DEV, 'assets', 'studio-room.jpg'), os.path.join(OUT, 'room.jpg')); print('made', sorted(os.listdir(OUT)), r['size']); await b.close()
asyncio.run(main())
