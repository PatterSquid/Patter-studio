"""The Thumbnail tab with a real mouse and keyboard, step by step: choosing, moving (with snapping), resizing, turning,
typing on the picture, colouring single words, the bar along the top, adding from every drawer, choosing several (Shift,
a box dragged round them), groups, lining up and spacing, copy, paste, duplicate, Alt and drag, order, lock, nudging,
pictures (a cut out, outline, look, frame, colour, cropping on the picture, fixing by brush), drawing by hand, zoom and
pan, the right click menu, the layers list, layouts and sizes, the YouTube preview, saving, undo and redo, the colour
picker. Checks each thing really happened and nothing throws.
  python3 tests/thumb_ui.py [output folder]      needs dev/tmp_thumb/ (python3 tests/thumb_fixtures.py)"""
import asyncio, sys, os, json
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from thumb_kit import open_tab, Kit
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/thumb_ui'; os.makedirs(OUT, exist_ok=True)
near = lambda a, b, t=1.5: abs(a - b) <= t
async def main():
  async with async_playwright() as p:
    b, pg, errs = await open_tab(p); K = Kit(pg); check = K.check; kb = pg.keyboard
    undo_n = lambda: pg.evaluate("PatterUndo.sizes().back")
    T = await K.layer("l.k==='text'"); I = await K.layer("l.k==='image'")
    # ---- choose and move, with snapping
    await K.click_at(T['x'], T['y']); await K.wait(); check((await K.sel()) == [T['id']], 'a click chooses the words')
    check(await K.js("!document.querySelector('.th-float').hidden && !!document.querySelector('.th-bar .th-fontb')"), 'the floating bar and the words bar show')
    await K.drag((T['x'], T['y']), (642, 357)); t2 = await K.layer("l.k==='text'"); check(near(t2['x'], 640, 0.2) and near(t2['y'], 360, 0.2), 'dragged near the middle, it snaps to the middle (%.1f, %.1f)' % (t2['x'], t2['y']))
    await K.drag((640, 360), (900, 200), mods=['Control']); t3 = await K.layer("l.k==='text'"); check(near(t3['x'], 900, 1) and near(t3['y'], 200, 1), 'with Ctrl held it goes exactly where it is put')
    await K.drag((900, 200), (1100, 330), mods=['Shift']); t4 = await K.layer("l.k==='text'"); check(near(t4['y'], 200, 0.2) and t4['x'] > 1050, 'with Shift held it keeps level')
    await K.wait(500); check(await undo_n() >= 1, 'moves are undo steps'); await K.drag((t4['x'], t4['y']), (T['x'], T['y']), mods=['Control'])
    # ---- resize by a corner and a side, turn
    t = await K.layer("l.k==='text'"); c = (t['x'] + t['w'] / 2, t['y'] + t['h'] / 2); await K.drag(c, (c[0] - 80, c[1] - 80 * t['h'] / t['w'])); u = await K.layer("l.k==='text'")
    check(u['w'] < t['w'] - 40 and u['size'] < t['size'] and near(u['x'] - u['w'] / 2, t['x'] - t['w'] / 2, 2), 'a corner scales the words from the opposite corner (%d to %d wide, size %d to %d)' % (t['w'], u['w'], t['size'], u['size']))
    e = (u['x'] + u['w'] / 2, u['y']); await K.drag(e, (e[0] + 60, e[1]), mods=['Control']); v = await K.layer("l.k==='text'"); check(near(v['w'], u['w'] + 60, 2) and near(v['x'], u['x'] + 30, 2), 'a side handle widens the box')
    r0 = await K.js("(()=>{ const W=Thumb._W, L=W.cfg.layers.find(l=>l.k==='text'); return [L.x, L.y - L.h/2 - 30/W.k]; })()"); await K.drag(r0, (r0[0] + 200, r0[1] + 70)); w = await K.layer("l.k==='text'"); check(abs(w['rot']) > 20, 'the round handle turns it (%s degrees)' % w['rot'])
    await K.js("(()=>{ const L=Thumb._W.cfg.layers.find(l=>l.k==='text'); L.rot=0; Thumb._T.changed(true); })()")
    # ---- typing on the picture
    t = await K.layer("l.k==='text'"); sx, sy = await K.at(t['x'], t['y']); await pg.mouse.dblclick(sx, sy); await K.wait(250); check(await K.js("!!Thumb._W.edit && document.activeElement === Thumb._W.ime"), 'a double click starts typing on the picture')
    await kb.press('Control+a'); await kb.type('HE SAID\nWHAT?!'); await K.wait(150); t = await K.layer("l.k==='text'"); check(t['text'] == 'HE SAID\nWHAT?!', 'typed words replace the old ones')
    await kb.press('Shift+Home'); await K.wait(100); ed = await K.js("[Thumb._W.edit.a, Thumb._W.edit.b]"); check(sorted(ed) == [8, 14], 'Shift+Home picks the last line (%s)' % ed)
    await K.js("document.querySelector('.th-bar .tc-chip').click()"); await K.wait(150); check(await K.js("!!document.querySelector('.tc-pop')"), 'the colour picker opens')
    check(await K.js("document.querySelectorAll('.tc-pop .tc-sw').length > 16"), 'it lists the colours in the thumbnail and the ready ones')
    await K.js("(()=>{ const h=document.querySelector('.tc-hex'); h.value='#ffe14d'; h.dispatchEvent(new Event('input',{bubbles:true})); })()"); await kb.press('Escape'); await K.wait(150)
    t = await K.layer("l.k==='text'"); check(t.get('marks') == [[8, 14, '#ffe14d']] and t['cols'][0] == '#ffffff', 'the picked letters alone take the colour (%s)' % t.get('marks'))
    await K.js("Thumb._T.startEdit(Thumb._W.cfg.layers.find(l=>l.k==='text'), 3)"); await K.wait(100); await kb.type('XY'); await K.wait(120); t = await K.layer("l.k==='text'"); check(t['text'] == 'HE XYSAID\nWHAT?!' and t['marks'] == [[10, 16, '#ffe14d']], 'typing before coloured letters moves the colour with them (%s)' % t['marks'])
    await kb.press('Backspace'); await kb.press('Backspace'); await kb.press('ArrowDown'); await K.wait(80); ed = await K.js("Thumb._W.edit.b"); check(ed >= 8, 'the down arrow goes to the line below (%s)' % ed)
    # a click in the words puts the caret there; a double click picks a word
    cp = await K.js("(()=>{ const W=Thumb._W, L=W.cfg.layers.find(l=>l.k==='text'), c=ThumbText.caret(Thumb._T.meas(), L, 5); return Thumb._toScr(ThumbCore.toPage(L, [(c.x0+c.x1)/2 + 2, (c.y0+c.y1)/2])); })()"); await pg.mouse.click(cp[0], cp[1]); await K.wait(100); ed = await K.js("[Thumb._W.edit.a, Thumb._W.edit.b]"); check(ed[0] == ed[1] and abs(ed[0] - 5) <= 1, 'a click in the words puts the caret there (%s)' % ed)
    await kb.press('Escape'); await K.wait(150); check(not await K.js("!!Thumb._W.edit"), 'Escape stops typing'); n0 = await undo_n(); check(n0 >= 3, 'typing made undo steps')
    # ---- the bar along the top
    s0 = (await K.layer("l.k==='text'"))['size']; await K.js("document.querySelector('.th-step button:last-child').click()"); await K.wait(120); s1 = (await K.layer("l.k==='text'"))['size']; check(s1 > s0, 'the plus makes the letters bigger (%d to %d)' % (s0, s1))
    await K.js("document.querySelector('.th-bar .th-i').click()"); await K.wait(100); check((await K.layer("l.k==='text'"))['italic'] is True, 'the I makes them italic'); await K.js("document.querySelector('.th-bar .th-i').click()")
    await K.js("document.querySelector('.th-bar .th-aa').click()"); await K.wait(100); check((await K.layer("l.k==='text'"))['upper'] is False, 'AA turns capitals off'); await K.js("document.querySelector('.th-bar .th-aa').click()")
    # ---- adding from the drawers
    n = len((await K.cfg())['layers'])
    await K.js("document.querySelector('.th-rail button[data-dr=shape]').click()"); await K.wait(250); await K.js("document.querySelector('.th-sgrid .th-tile').click()"); await K.wait(250)
    await K.js("document.querySelector('.th-rail button[data-dr=emoji]').click()"); await K.wait(200); await K.js("document.querySelector('.th-emo').click()"); await K.wait(250)
    await K.js("document.querySelector('.th-rail button[data-dr=text]').click()"); await K.wait(400); await K.js("document.querySelectorAll('.th-tline')[3].click()"); await K.wait(250)
    c1 = await K.cfg(); check(len(c1['layers']) == n + 3, 'a shape, a sticker and a text look are added (%d layers)' % len(c1['layers']))
    await pg.mouse.click(*(await K.at(640, 700))); await K.wait(100); await K.js("Thumb._W.ov.focus()"); await kb.press('t'); await K.wait(250); check(await K.js("!!Thumb._W.edit"), 'T adds words and starts typing in them'); await kb.type('NEW'); await kb.press('Escape'); await K.wait(150)
    nw = await K.layer("l.text==='NEW'"); check(nw is not None, 'the new words are kept')
    # ---- several at once: Shift, a box dragged round them, a group
    await K.js("(()=>{ const W=Thumb._W, a=W.cfg.layers.filter(l=>l.k!=='image'); a.forEach((l,i)=>{ l.x=720+i*110; l.y=120+i*105; l.rot=0; if(l.k==='shape'){l.w=120;l.h=90;} if(l.k==='text'&&!l.fit){ l.size=40; l.w=150; } if(l.fit){ l.w=200; } }); Thumb._T.setSel([]); Thumb._T.changed(true); })()"); await K.wait(200)
    Lx = [l for l in (await K.cfg())['layers'] if l['k'] != 'image']
    await K.click_at(Lx[0]['x'], Lx[0]['y']); await kb.down('Shift'); await K.click_at(Lx[1]['x'], Lx[1]['y']); await kb.up('Shift'); await K.wait(120); check(len(await K.sel()) == 2, 'Shift and click adds to what is chosen')
    await kb.press('Escape'); a = await K.js("(()=>{ const b=ThumbCore.boxOf(Thumb._W.cfg.layers.filter(l=>l.k!=='image')); return [b.x0-30, b.y0-30, b.x1+30, b.y1+30]; })()")
    await K.js("(()=>{ Thumb._W.cfg.layers.find(l=>l.k==='image').lock = true; })()"); await K.drag((a[0], a[1]), (a[2], a[3])); check(len(await K.sel()) == len(Lx), 'a box dragged round them chooses them all (%d)' % len(await K.sel()))
    await K.js("document.querySelector('.th-bar button[title^=\"Line up their left\"]').click()"); await K.wait(150); xs = [round(v, 1) for v in await K.js("Thumb._W.cfg.layers.filter(l=>l.k!=='image').map(l=>ThumbCore.boxOf(l).x0)")]; check(max(xs) - min(xs) < 0.6, 'lined up by their left edges')
    await K.js("document.querySelector('.th-bar button[title^=\"Space them evenly up\"]').click()"); await K.wait(150); gaps = await K.js("(()=>{ const b=Thumb._W.cfg.layers.filter(l=>l.k!=='image').map(l=>ThumbCore.boxOf(l)).sort((p,q)=>p.cy-q.cy), g=[]; for(let i=1;i<b.length;i++) g.push(b[i].y0-b[i-1].y1); return g; })()"); check(max(gaps) - min(gaps) < 1.5, 'spaced evenly up and down (gaps %s)' % [round(g, 1) for g in gaps])
    await kb.press('Control+g'); await K.wait(150); check(len(set(l.get('group') for l in (await K.cfg())['layers'] if l['k'] != 'image')) == 1, 'Ctrl+G groups them')
    await kb.press('Escape'); Lx = [l for l in (await K.cfg())['layers'] if l['k'] != 'image']; await K.click_at(Lx[0]['x'], Lx[0]['y']); await K.wait(120); check(len(await K.sel()) == len(Lx), 'a click on one of a group chooses the group')
    x0 = Lx[0]['x']; await K.drag((Lx[0]['x'], Lx[0]['y']), (Lx[0]['x'] + 60, Lx[0]['y'] + 10), mods=['Control']); L2 = [l for l in (await K.cfg())['layers'] if l['k'] != 'image']; check(all(near(q['x'], o['x'] + 60, 1.5) for q, o in zip(L2, Lx)), 'the group moves as one')
    await K.click_at(L2[1]['x'], L2[1]['y']); await K.wait(120); check((await K.sel()) == [L2[1]['id']], 'a second click picks one of the group alone')
    await K.js("Thumb._T.setSel(Thumb._W.cfg.layers.filter(l=>l.group).map(l=>l.id))"); await kb.press('Control+Shift+g'); await K.wait(150); check(not any(l.get('group') for l in (await K.cfg())['layers']), 'Ctrl+Shift+G ungroups')
    # scaling several together
    bx = await K.js("(()=>{ const b=ThumbCore.boxOf(Thumb._T.selLs()); return [b.x0,b.y0,b.x1,b.y1]; })()"); before = [l for l in (await K.cfg())['layers'] if l['k'] != 'image']; await K.drag((bx[2], bx[3]), (bx[2] - (bx[2] - bx[0]) * 0.25, bx[3] - (bx[3] - bx[1]) * 0.25)); after = [l for l in (await K.cfg())['layers'] if l['k'] != 'image']
    check(all(near(q['w'] / o['w'], 0.75, 0.05) for q, o in zip(after, before)), 'a corner of the box round several scales them all (to %.2f)' % (after[0]['w'] / before[0]['w']))
    # ---- copy, paste, duplicate, Alt and drag, order, lock, nudge, delete
    await kb.press('Escape'); sh = await K.layer("l.k==='shape'"); await K.click_at(sh['x'], sh['y']); n = len((await K.cfg())['layers'])
    await kb.press('Control+d'); await K.wait(150); check(len((await K.cfg())['layers']) == n + 1, 'Ctrl+D duplicates')
    await kb.press('Control+c'); await K.js("document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: new DataTransfer() }))"); await K.wait(150); check(len((await K.cfg())['layers']) == n + 2, 'Ctrl+C then paste puts a copy in')
    cur = await K.js("Thumb._T.one()"); await K.drag((cur['x'], cur['y']), (cur['x'] - 200, cur['y'] + 150), mods=['Alt']); check(len((await K.cfg())['layers']) == n + 3, 'Alt and drag leaves the original and moves a copy')
    cur = await K.js("JSON.parse(JSON.stringify(Thumb._T.one()))"); ids = lambda c: [l['id'] for l in c['layers']]; await kb.press('Control+['); await K.wait(100); i1 = ids(await K.cfg()).index(cur['id']); await K.js("Thumb._T.order('back')"); await K.wait(100); i2 = ids(await K.cfg()).index(cur['id']); await K.js("Thumb._T.order('front')"); await K.wait(100); i3 = ids(await K.cfg()).index(cur['id'])
    check(i1 == n + 1 and i2 == 0 and i3 == n + 2, 'send back, to the back, to the front (%d, %d, %d)' % (i1, i2, i3))
    await kb.press('ArrowRight'); await kb.press('Shift+ArrowDown'); await K.wait(500); c2 = await K.js("JSON.parse(JSON.stringify(Thumb._T.one()))"); check(near(c2['x'], cur['x'] + 1, 0.2) and near(c2['y'], cur['y'] + 10, 0.2), 'arrow keys nudge by 1 and, with Shift, by 10')
    await K.js("Thumb._T.toggleLock()"); await K.wait(100); await K.drag((c2['x'], c2['y']), (c2['x'] + 90, c2['y'])); c3 = await K.js("JSON.parse(JSON.stringify(Thumb._T.one()))"); check(c3['lock'] and near(c3['x'], c2['x'], 0.2), 'a locked layer does not move'); await K.js("Thumb._T.toggleLock()")
    await kb.press('Delete'); await K.wait(150); check(len((await K.cfg())['layers']) == n + 2, 'Delete removes it')
    # ---- the right click menu
    sh = await K.layer("l.k==='shape'"); sx, sy = await K.at(sh['x'], sh['y']); await pg.mouse.click(sx, sy, button='right'); await K.wait(150); check(await K.js("!!document.querySelector('.th-menu')"), 'a right click opens the menu')
    await K.js("[...document.querySelectorAll('.th-menu button')].find(b=>b.textContent.startsWith('Duplicate')).click()"); await K.wait(150); check(len((await K.cfg())['layers']) == n + 3 and not await K.js("!!document.querySelector('.th-menu')"), 'Duplicate from the menu works and the menu closes')
    # the look of one thing on to another
    await K.js("(()=>{ const a=Thumb._W.cfg.layers.filter(l=>l.k==='shape'); a[0].fill='#123456'; a[0].sw=9; Thumb._T.setSel([a[0].id]); Thumb._T.copyStyle(); Thumb._T.setSel([a[1].id]); Thumb._T.pasteStyle(); })()"); await K.wait(100); shp = [l for l in (await K.cfg())['layers'] if l['k'] == 'shape']; check(shp[1]['fill'] == '#123456' and shp[1]['sw'] == 9, 'copy the look, paste the look')
    # ---- a picture: into its place, cut out, settings
    await K.js("(async()=>{ const W=Thumb._W; W.cfg.layers = W.cfg.layers.filter(l=>l.k==='image' || l.fit); W.cfg.layers.find(l=>l.k==='image').lock=false; Thumb._T.setSel([]); Thumb._T.changed(true); await __kit.stubCut(); await __kit.addPic('me.png', W.cfg.layers.find(l=>l.k==='image')); })()"); await K.wait(1500)
    I = await K.layer("l.k==='image'"); check(bool(I['asset']) and bool(I.get('cut')) and sum(I['crop'].values()) > 0.01, 'a picture dropped in its place is cut out and cropped to the person (%s)' % json.dumps({k: I.get(k) for k in ('asset', 'cut', 'crop')}))
    await K.click_at(I['x'], I['y'] + 30); await K.wait(250); heads = await K.js("[...document.querySelectorAll('.th-insp h3')].map(h=>h.textContent).join('|')"); check(heads.startswith('Picture|Cut out edge|Outline|Frame|Look|Colour'), 'the picture has its settings on the right (%s)' % heads)
    h0 = await K.js("__kit.hash()"); await K.js("[...document.querySelectorAll('.th-insp .th-chk input')].find(i=>i.parentNode.textContent.includes('Sticker edge')).click()"); await K.wait(400); h1 = await K.js("__kit.hash()"); check(h0 != h1 and (await K.layer("l.k==='image'"))['outline']['on'], 'the sticker edge goes on and shows')
    await K.js("document.querySelectorAll('.th-ltile')[3].click()"); await K.wait(400); h2 = await K.js("__kit.hash()"); check(h2 != h1 and (await K.layer("l.k==='image'"))['look'] == 'drama', 'a ready made look is put on')
    await K.js("(()=>{ const s=[...document.querySelectorAll('.th-insp .au-sl')].find(l=>l.textContent.startsWith('Brightness')).querySelector('input'); s.value=0.3; s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new Event('change',{bubbles:true})); })()"); await K.wait(400); check((await K.layer("l.k==='image'"))['adj']['br'] == 0.3 and await K.js("__kit.hash()") != h2, 'the brightness slider changes the picture')
    await K.js("document.querySelectorAll('.th-ftile')[2].click()"); await K.wait(400); J = await K.layer("l.k==='image'"); check(J['frame']['k'] == 'circle' and near(J['w'], J['h'], 0.5), 'a circle frame makes it round (%d by %d)' % (J['w'], J['h']))
    await K.js("document.querySelectorAll('.th-ftile')[0].click()"); await K.wait(300)
    # ---- cropping on the picture
    I = await K.layer("l.k==='image'"); sx, sy = await K.at(I['x'], I['y']); await pg.mouse.dblclick(sx, sy); await K.wait(300); check(await K.js("!!Thumb._W.crop"), 'a double click on a picture starts cropping')
    await K.drag((I['x'] - I['w'] / 2, I['y']), (I['x'] - I['w'] / 2 + 60, I['y'])); J = await K.layer("l.k==='image'"); check(J['crop']['l'] > I['crop']['l'] + 0.01 and near(J['w'], I['w'] - 60, 2) and near(J['x'] + J['w'] / 2, I['x'] + I['w'] / 2, 1.5), 'dragging the left handle crops the left, the rest stays put')
    await K.drag((J['x'], J['y']), (J['x'] + 40, J['y'])); J2 = await K.layer("l.k==='image'"); check(J2['crop']['l'] < J['crop']['l'] - 0.005 and near(J2['w'], J['w'], 0.5) and near(J2['x'], J['x'], 0.5), 'dragging inside slides the picture under its window')
    await kb.press('Enter'); await K.wait(200); check(not await K.js("!!Thumb._W.crop") and (await K.layer("l.k==='image'"))['crop']['l'] == J2['crop']['l'], 'Enter keeps the crop')
    await K.js("Thumb._T.startCrop(Thumb._T.one())"); await K.wait(150); J3 = await K.layer("l.k==='image'"); await K.drag((J3['x'] + J3['w'] / 2, J3['y']), (J3['x'] + J3['w'] / 2 - 80, J3['y'])); await kb.press('Escape'); await K.wait(200); check((await K.layer("l.k==='image'"))['crop'] == J3['crop'], 'Escape puts the crop back')
    # ---- fixing the cut out by brush
    await K.js("Thumb._T.startBrush(Thumb._T.one())"); await K.wait(400); check(await K.js("!!Thumb._W.brush"), 'Fix by hand opens the brush'); m0 = (await K.layer("l.k==='image'"))['cut']['mask']; J = await K.layer("l.k==='image'")
    await K.drag((J['x'] - 40, J['y'] - 60), (J['x'] + 60, J['y'] - 40)); await K.js("Thumb._T.endBrush(true)"); await K.wait(900); check((await K.layer("l.k==='image'"))['cut']['mask'] != m0 and not await K.js("!!Thumb._W.brush"), 'a brushed stroke is kept as a new cut out')
    # ---- drawing by hand
    n = len((await K.cfg())['layers']); await K.js("document.querySelector('.th-rail button[data-dr=draw]').click()"); await K.wait(150); await K.js("[...document.querySelectorAll('.th-drawer button')].find(b=>b.textContent==='Start drawing').click()"); await K.wait(150)
    sx, sy = await K.at(800, 500); await pg.mouse.move(sx, sy); await pg.mouse.down()
    for i in range(1, 15): await pg.mouse.move(sx + i * 14, sy + (i % 5) * 9)
    await pg.mouse.up(); await K.wait(200); pen = await K.layer("l.shape==='pen'"); check(pen is not None and len(pen['pts']) > 8 and len((await K.cfg())['layers']) == n + 1, 'a line drawn by hand becomes a shape'); await kb.press('Escape'); await K.wait(100); check(not await K.js("!!Thumb._W.pen"), 'Escape stops drawing')
    # ---- zoom and pan
    k0 = await K.js("Thumb._W.k"); sx, sy = await K.at(900, 300); await pg.mouse.move(sx, sy); await kb.down('Control'); await pg.mouse.wheel(0, -400); await kb.up('Control'); await K.wait(350); k1 = await K.js("Thumb._W.k"); s2 = await K.at(900, 300)
    check(k1 > k0 * 1.5 and near(s2[0], sx, 3) and near(s2[1], sy, 3), 'Ctrl and scroll zooms about the pointer (%.2f to %.2f)' % (k0, k1))
    t = await K.layer("l.k==='text'"); vis = await K.js("(()=>{ const W=Thumb._W, r=W.stage.getBoundingClientRect(), p=Thumb._toScr([%f,%f]); return p[0]>r.left+10&&p[0]<r.right-10&&p[1]>r.top+10&&p[1]<r.bottom-10; })()" % (t['x'], t['y']))
    if vis: await K.click_at(t['x'], t['y']); await K.wait(120); check((await K.sel()) == [t['id']], 'things are still chosen where they are when zoomed in')
    v0 = await K.js("[Thumb._W.view.cx, Thumb._W.view.cy]"); await K.js("Thumb._W.ov.focus()"); await kb.down('Space'); a = await K.at(700, 300); await pg.mouse.move(*a); await pg.mouse.down(); await pg.mouse.move(a[0] - 120, a[1] - 40, steps=4); await pg.mouse.up(); await kb.up('Space'); await K.wait(200); v1 = await K.js("[Thumb._W.view.cx, Thumb._W.view.cy]"); check(v1[0] > v0[0] + 20, 'Space and drag moves the view')
    await kb.press('Control+0'); await K.wait(300); check(near(await K.js("Thumb._W.view.z"), 1, 0.01) and await K.js("document.querySelector('.th-zl').textContent") != '100%', 'Ctrl+0 fits it again')
    # ---- the layers list
    await K.js("document.querySelector('.th-tabs button[data-tab=layers]').click()"); await K.wait(200); rows = await K.js("document.querySelectorAll('.th-lrow').length"); check(rows == len((await K.cfg())['layers']), 'the layers list shows every layer (%d)' % rows)
    await K.js("document.querySelector('.th-lrow .th-eye').click()"); await K.wait(150); top = (await K.cfg())['layers'][-1]; check(top['hide'] is True, 'the eye hides a layer'); await K.js("document.querySelector('.th-lrow .th-eye').click()"); await K.wait(100)
    await K.js("document.querySelectorAll('.th-lrow')[1].click()"); await K.wait(100); check(len(await K.sel()) == 1, 'a click on a row chooses the layer'); await K.js("document.querySelector('.th-tabs button[data-tab=edit]').click()")
    # ---- layouts, sizes, the YouTube preview
    asset = (await K.layer("l.k==='image'"))['asset']; await K.js("document.querySelector('.th-rail button[data-dr=tpl]').click()"); await K.wait(300); await K.js("document.querySelectorAll('.th-tgrid .th-tile')[1].click()"); await K.wait(500); c3 = await K.cfg(); check(c3['bg']['k'] == 'radial' and any(l['k'] == 'image' and l['asset'] == asset for l in c3['layers']), 'another layout keeps the picture')
    check(await K.js("document.querySelectorAll('.th-tgrid .th-tile').length") >= 10, 'ten layouts are on offer')
    await kb.press('Escape'); c0 = await K.cfg(); await K.js("[...document.querySelectorAll('.th-insp .st-seg button')].find(b=>b.textContent.includes('Tall')).click()"); await K.wait(400); c1 = await K.cfg(); check(c1['fmt'] == '9:16', 'the tall size')
    inside = all(l['x'] - l['w'] / 2 > -60 and l['x'] + l['w'] / 2 < 1140 for l in c1['layers'] if l['k'] != 'image' or l.get('asset')); check(inside and all(abs(n['w'] - o['w'] * 1080 / 1280) < 0.2 for o, n in zip(c0['layers'], c1['layers'])), 'going tall, everything is sized by the new width and stays on the thumbnail')
    await K.js("[...document.querySelectorAll('.th-insp .st-seg button')].find(b=>b.textContent.includes('16:9')).click()"); await K.wait(300); c2 = await K.cfg(); check(all(abs(n['w'] - o['w']) < 0.3 and abs(n['x'] - o['x']) < 0.3 and abs(n['y'] - o['y']) < 0.3 for o, n in zip(c0['layers'], c2['layers'])), 'and back again puts everything where and as big as it was')
    await K.js("[...document.querySelectorAll('.th-insp .st-seg button')].find(b=>b.textContent==='Gradient').click()"); await K.wait(200); check((await K.cfg())['bg']['k'] == 'grad', 'a gradient background')
    await K.js("document.querySelector('.th-yt').click()"); await K.wait(500); check(await K.js("!document.querySelector('.th-feed').hidden && document.querySelectorAll('.th-feed canvas').length >= 5"), 'the YouTube preview shows it at five sizes'); await pg.screenshot(path=OUT + '/feed.png'); await kb.press('Escape'); await K.wait(150); check(await K.js("document.querySelector('.th-feed').hidden"), 'Escape closes it')
    # ---- saving
    sz = await K.js("(async()=>{ const a=await Thumb._blob({fmt:'jpg',scale:1}), b=await Thumb._blob({fmt:'png',scale:2}); const im=await createImageBitmap(b); return [a.size, a.type, im.width, im.height]; })()"); check(sz[0] < 2e6 and sz[1] == 'image/jpeg' and sz[2] == 2560 and sz[3] == 1440, 'saves a JPG under 2 MB and a PNG at twice the size (%s)' % sz)
    await K.js("document.getElementById('hdrExport').click()"); await K.wait(300); check(await K.js("!!document.querySelector('#thExport[open]')"), 'Export opens the save window'); await K.js("document.querySelector('#thExport').close()")
    # ---- undo and redo
    t = await K.layer("l.k==='text'"); await K.click_at(t['x'], t['y']); await K.drag((t['x'], t['y']), (t['x'], t['y'] + 120), mods=['Control']); await K.wait(500); moved = await K.layer("l.k==='text'")
    await K.js("document.getElementById('hdrUndo').click()"); await K.wait(400); back = await K.layer("l.k==='text'"); await K.js("document.getElementById('hdrRedo').click()"); await K.wait(400); again = await K.layer("l.k==='text'")
    check(near(back['y'], t['y'], 0.2) and near(again['y'], moved['y'], 0.2) and near(moved['y'], t['y'] + 120, 1.5), 'undo and redo take the move back and put it again')
    check(await K.js("!!document.querySelector('.th-cv') && Thumb._W.cv.width > 300"), 'the stage is still there after undo')
    zl = await K.js("document.querySelector('.th-zl').textContent"); kk = await K.js("Math.round(Thumb._W.k * 100)"); check(zl == '%d%%' % kk, 'the zoom figure is right after undo rebuilt the editor (%s)' % zl)
    # Shift held: the little bar by what is chosen steps aside so what is under it can be clicked, and comes back
    t = await K.layer("l.k==='text'"); await K.click_at(t['x'], t['y']); await K.wait(250); shown = await K.js("!document.querySelector('.th-float').hidden"); await pg.keyboard.down('Shift'); await K.wait(150); away = await K.js("document.querySelector('.th-float').hidden"); await pg.keyboard.up('Shift'); await K.wait(150)
    check(shown and away and await K.js("!document.querySelector('.th-float').hidden"), 'the floating bar steps aside while Shift is held')
    # the open drawer tucks away when its button is pressed again, and comes back
    w0 = await K.js("document.querySelector('.th-stage').getBoundingClientRect().width"); cur = await K.js("Thumb._W.drawer"); await K.js("(d)=>document.querySelector('.th-rail button[data-dr=' + d + ']').click()", cur); await K.wait(300)
    w1 = await K.js("document.querySelector('.th-stage').getBoundingClientRect().width"); shut = await K.js("document.querySelector('.th-body').classList.contains('nod') && !document.querySelector('.th-drawer').offsetParent")
    await K.js("(d)=>document.querySelector('.th-rail button[data-dr=' + d + ']').click()", cur); await K.wait(300); w2 = await K.js("document.querySelector('.th-stage').getBoundingClientRect().width")
    check(shut and w1 > w0 + 200 and abs(w2 - w0) < 2 and await K.js("!!document.querySelector('.th-drawer').offsetParent"), 'pressing the open drawer\'s button tucks it away (the stage grows %d to %d) and again brings it back' % (w0, w1))
    await pg.screenshot(path=OUT + '/end.png')
    print('page errors', errs[:6]); print('FAILED: ' + '; '.join(K.bad) if K.bad else ('all ok' if not errs else 'ERRORS on the page')); await b.close()
asyncio.run(main())
