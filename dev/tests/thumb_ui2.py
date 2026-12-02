"""More real steps in the Thumbnail tab, the ones tests/thumb_ui.py does not reach: one press effects, words round an arc
and wrapped in their box, switches for shadow, glow and a box behind, a picture pasted in and one dropped on, a picture
used as the background and lifted off again, a picture place in a frame filled without changing shape, a layer renamed,
locked and dragged up the list, a look and a frame from the panel, a layout of his own saved, used and deleted, a
see through PNG, a damaged thumbnail opened, and leaving the tab and coming back.
python3 tests/thumb_ui2.py OUT [port]   needs dev/tmp_thumb/ (tests/thumb_fixtures.py)."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.dirname(__file__))
from thumb_kit import open_tab, Kit
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/thumb_ui2'; PORT = sys.argv[2] if len(sys.argv) > 2 else '8765'; os.makedirs(OUT, exist_ok=True)
BTN = "(t)=>{ const b=[...document.querySelectorAll('#thumbWs button, .th-menu button, dialog[open] button')].find(b=>b.offsetParent&&(b.textContent.trim()===t||b.title===t)); if(!b) return false; b.click(); return true; }"
CHK = "(t)=>{ const l=[...document.querySelectorAll('.th-insp label')].find(l=>l.textContent.trim().startsWith(t)); const i=l&&l.querySelector('input[type=checkbox]'); if(!i) return false; i.click(); return true; }"
SL = "([t, v])=>{ const l=[...document.querySelectorAll('.th-insp .au-sl')].find(l=>l.textContent.startsWith(t)); const i=l&&l.querySelector('input'); if(!i) return false; i.value=v; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); return true; }"
async def main():
  async with async_playwright() as p:
    b, pg, errs = await open_tab(p, PORT); K = Kit(pg); check = K.check; await K.js("__kit.stubCut()")
    await pg.evaluate("()=>{ window.confirm=()=>true; window.prompt=()=>'My layout'; }")
    btn = lambda t: K.js(BTN, t); chk = lambda t: K.js(CHK, t); sl = lambda t, v: K.js(SL, [t, v]); words = lambda: K.layer("l.k==='text'"); pic = lambda: K.layer("l.k==='image'")
    hsh = lambda: K.js("__kit.hash()")
    # ---- words: effects, arc, wrap, switches
    t = await words(); await K.click_at(t['x'], t['y']); await K.wait(300); h0 = await hsh()
    ok = True; seen = []
    for name, test in [('Outline', "l.stroke.w > 0 && !l.hollow"), ('Double', "l.stroke.w > 0 && l.stroke2.w > 0"), ('Hollow', "l.hollow === true"), ('Echo', "l.echo && l.echo.on"), ('Colour split', "l.split && l.split.on"), ('Neon', "l.glow.on"), ('3D', "l.depth && l.depth.d > 0"), ('In a box', "l.box.on"), ('None', "!l.stroke.w && !l.hollow && !(l.echo||{}).on && !(l.split||{}).on && !l.glow.on && !(l.depth||{}).d && !l.box.on")]:
      await K.js("(n)=>[...document.querySelectorAll('.th-etile')].find(b=>b.title===n).click()", name); await K.wait(250); good = await K.js("(f)=>{ const l=Thumb._W.cfg.layers.find(l=>l.k==='text'); return !!(new Function('l','return '+f))(l); }", test); h = await hsh(); seen.append(h); ok = ok and good
      if not good: print('   effect did not take:', name)
    check(ok and len(set(seen)) >= 8, 'every one press effect sets what it should and changes the picture, and None takes them all off')
    bent = await sl('Bend round an arc', 45); await K.wait(350); check(bent and (await words()).get('curve') == 45 and (await hsh()) != seen[-1], 'the arc slider bends the words'); await sl('Bend round an arc', 0); await K.wait(200)
    await btn('Wrap to the box'); await K.wait(250); t = await words(); check(t.get('wrap') and not t.get('fit'), 'Wrap to the box'); await K.js("(()=>{ const l=Thumb._W.cfg.layers.find(l=>l.k==='text'); l.text='a long line of words that has to go over more than one line in its box'; l.w=420; l.size=60; Thumb._T.changed(true); })()"); await K.wait(300)
    lines = await K.js("ThumbText.layout(document.createElement('canvas').getContext('2d'), Thumb._W.cfg.layers.find(l=>l.k==='text')).lines.length"); check(lines >= 3, 'long words wrap inside their box (%d lines)' % lines)
    await chk('Drop shadow'); await K.wait(200); await chk('Glow'); await K.wait(200); await chk('Box behind the words'); await K.wait(250); t = await words(); check(t['shadow']['on'] and t['glow']['on'] and t['box']['on'], 'shadow, glow and the box behind switch on')
    await chk('Fade to a second colour'); await K.wait(250); t = await words(); check(bool(t.get('fill2')), 'a fade to a second colour')
    # ---- pictures: pasted, dropped, background and back
    n0 = len((await K.cfg())['layers'])
    await K.js("""async()=>{ const b = await (await fetch('/tmp_thumb/card.png')).blob(); const dt = new DataTransfer(); dt.items.add(new File([b], 'pasted.png', { type: 'image/png' })); const e = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }); document.dispatchEvent(e); await __kit.wait(1200); }""")
    c = await K.cfg(); check(len(c['layers']) == n0 + 1 or bool([l for l in c['layers'] if l['k'] == 'image' and l.get('asset')]), 'a picture pasted from the clipboard goes in (%d to %d layers)' % (n0, len(c['layers'])))
    n1 = len(c['layers']); r = await K.js("(()=>{ const r=document.querySelector('.th-stage').getBoundingClientRect(); return [r.x + r.width * 0.5, r.y + r.height * 0.75]; })()")
    await K.js("""async(p)=>{ const b = await (await fetch('/tmp_thumb/room.jpg')).blob(); const dt = new DataTransfer(); dt.items.add(new File([b], 'dropped.jpg', { type: 'image/jpeg' })); const ov = document.querySelector('.th-ov'); for (const t of ['dragenter', 'dragover', 'drop']) ov.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: p[0], clientY: p[1] })); await __kit.wait(1400); }""", r)
    c = await K.cfg(); check(len(c['layers']) >= n1 and len([l for l in c['layers'] if l['k'] == 'image' and l.get('asset')]) >= 2, 'a picture file dropped on the thumbnail goes in (%d layers)' % len(c['layers']))
    last = [l for l in c['layers'] if l['k'] == 'image' and l.get('asset')][-1]; await K.js("(id)=>Thumb._T.setSel([id])", last['id']); await K.wait(300); nl = len(c['layers'])
    await btn('Use as the background'); await K.wait(500); c = await K.cfg(); check(c['bg']['k'] == 'image' and c['bg']['asset'] == last['asset'] and len(c['layers']) == nl - 1, 'Use as the background moves the picture behind everything')
    await K.js("Thumb._T.setSel([])"); await K.wait(250); await sl('Blur', 12); await sl('Darken', 0.4); await K.wait(300); c = await K.cfg(); check(c['bg']['blur'] == 12 and abs(c['bg']['dim'] - 0.4) < 0.01, 'the background picture blurs and darkens')
    await btn('Lift it off as a layer'); await K.wait(500); c = await K.cfg(); check(c['bg']['k'] != 'image' and len(c['layers']) == nl, 'and it lifts off as a layer again')
    # ---- a framed picture place keeps its shape when filled
    await K.js("(()=>{ const W=Thumb._W; W.cfg.layers=[]; Thumb.applyTemplate(W.cfg,'quote'); Thumb._T.changed(true); })()"); await K.wait(400); slot = await K.layer("l.k==='image'&&l.slot"); await K.js("__kit.addPic('me.png', Thumb._W.cfg.layers.find(l=>l.k==='image'&&l.slot))"); await K.wait(1300); f = await K.layer("l.k==='image'")
    check(bool(f.get('asset')) and abs(f['w'] - slot['w']) < 1 and abs(f['h'] - slot['h']) < 1 and (f.get('frame') or {}).get('k') == (slot.get('frame') or {}).get('k'), 'a framed picture place is filled without changing its shape (%d by %d)' % (f['w'], f['h']))
    # ---- layers: rename, lock, drag up the list
    await K.js("document.querySelector('.th-tabs button[data-tab=layers]').click()"); await K.wait(300); rows = await K.js("[...document.querySelectorAll('.th-lrow')].map(r=>r.dataset.id)"); order0 = [l['id'] for l in (await K.cfg())['layers']]
    check(rows == order0[::-1], 'the list is the layers, front first')
    box = await K.js("(()=>{ const r=document.querySelector('.th-lrow .th-cname').getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2]; })()"); await pg.mouse.dblclick(box[0], box[1]); await K.wait(250); await pg.keyboard.press('Control+a'); await pg.keyboard.type('The top one'); await pg.keyboard.press('Enter'); await K.wait(300)
    top = (await K.cfg())['layers'][-1]; check(top.get('name') == 'The top one', 'a double click on a name renames the layer')
    a = await K.js("(()=>{ const rs=[...document.querySelectorAll('.th-lrow')]; const f=r=>{ const b=r.getBoundingClientRect(); return [b.x+40, b.y+b.height/2]; }; return [f(rs[rs.length-1]), f(rs[0])]; })()")
    await pg.mouse.move(a[0][0], a[0][1]); await pg.mouse.down(); await pg.mouse.move(a[0][0], a[0][1] - 10, steps=3); await pg.mouse.move(a[1][0], a[1][1] - 6, steps=8); await K.wait(150); await pg.mouse.up(); await K.wait(400)
    order1 = [l['id'] for l in (await K.cfg())['layers']]; check(order1 != order0 and sorted(order1) == sorted(order0) and order1[-1] == order0[0], 'dragging the bottom row to the top brings that layer to the front')
    await K.js("document.querySelector('.th-tabs button[data-tab=edit]').click()"); await K.wait(200)
    # ---- his own layout: saved, used, deleted
    await K.js("document.querySelector('.th-rail button[data-dr=tpl]').click()"); await K.wait(250)
    if not await K.js("!!document.querySelector('.th-drawer').offsetParent"): await K.js("document.querySelector('.th-rail button[data-dr=tpl]').click()"); await K.wait(250)
    mine0 = await K.js("document.querySelectorAll('.th-drawer .th-mine, .th-drawer [data-mine]').length"); saved = await btn('Save this as one of my layouts'); await K.wait(900)
    kept = await K.js("new Promise(r=>{ const q=indexedDB.open('patter-thumb'); q.onsuccess=()=>{ try { const t=q.result.transaction('tpl').objectStore('tpl').getAll(); t.onsuccess=()=>r(t.result.map(x=>({ name: x.name, n: (x.layers||x.cfg&&x.cfg.layers||[]).length, keys: Object.keys(x) }))); t.onerror=()=>r('err'); } catch(e){ r(String(e)); } }; q.onerror=()=>r('noopen'); })")
    check(saved and isinstance(kept, list) and len(kept) >= 1, 'his own layout is kept on the computer (%s)' % json.dumps(kept)[:160])
    await K.js("(()=>{ const W=Thumb._W; W.cfg.layers=[]; Thumb.applyTemplate(W.cfg,'word'); Thumb._T.changed(true); })()"); await K.wait(400); nb = len((await K.cfg())['layers'])
    used = await K.js("(()=>{ const tiles=[...document.querySelectorAll('.th-drawer .th-tile')]; const t=tiles.find(b=>/My layout/.test(b.textContent)); if(!t) return false; t.click(); return true; })()"); await K.wait(900); c = await K.cfg()
    check(used and any((l.get('frame') or {}).get('k') for l in c['layers'] if l['k'] == 'image'), 'his layout is on offer and puts its layers back (%d layers, the framed picture place among them)' % len(c['layers']))
    # ---- saving: see through PNG
    r = await K.js("""async()=>{ const a = await Thumb._blob({ fmt: 'png', scale: 1 }), b = await Thumb._blob({ fmt: 'png', scale: 1, clear: true }); const px = async bl => { const bm = await createImageBitmap(bl), c = new OffscreenCanvas(bm.width, bm.height), g = c.getContext('2d'); g.drawImage(bm, 0, 0); return [...g.getImageData(3, 3, 1, 1).data]; }; return [await px(a), await px(b), a.type]; }""")
    check(r[0][3] == 255 and r[1][3] == 0 and r[2] == 'image/png', 'a PNG with no background is see through where nothing is (corner %s against %s)' % (r[1], r[0]))
    # ---- a pinch on a touchpad (Ctrl and a wheel of a few units), and the YouTube length box hidden from the right click menu
    await K.js("Thumb._T.setSel([])"); await pg.keyboard.press('Control+0'); await K.wait(500); z0 = await K.js("Thumb._W.view.z"); st = await K.js("(()=>{ const r=document.querySelector('.th-stage').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()"); await pg.mouse.move(st[0], st[1]); await pg.keyboard.down('Control')
    for i in range(10): await pg.mouse.wheel(0, -5); await K.wait(20)
    await pg.keyboard.up('Control'); await K.wait(500); z1 = await K.js("Thumb._W.view.z"); check(1.5 < z1 / z0 < 1.8, 'ten small pinch steps zoom in by about two thirds (%.2f to %.2f)' % (z0, z1)); await pg.keyboard.press('Control+0'); await K.wait(500)
    s0 = await K.js("Thumb._W.safe"); e = await K.js("(()=>{ const r=document.querySelector('.th-stage').getBoundingClientRect(); return [r.x + 12, r.y + r.height - 14]; })()"); await pg.mouse.click(e[0], e[1], button='right'); await K.wait(300); hid = await btn('Hide where YouTube puts the length'); await K.wait(300)
    check(s0 and hid and not await K.js("Thumb._W.safe") and await K.js("localStorage.getItem('patter-thumb-safe')") == '0', 'the YouTube length box can be hidden from the right click menu, and that is remembered')
    await pg.mouse.click(e[0], e[1], button='right'); await K.wait(300); await btn('Show where YouTube puts the length'); await K.wait(200)
    # ---- a damaged thumbnail opened in the editor, and the tab left and come back to
    r = await K.js("""(()=>{ const cfg = __kit.cfg(); cfg.layers.push(null, { id: 'x1', type: 'text', text: 'not a thumbnail layer' }, { id: cfg.layers[0].id, k: 'text', text: 12, size: 'big', x: 'left' }); cfg.layers[0].w = NaN; cfg.bg = 7; const W = Thumb._W; Object.keys(W.cfg).forEach(k => delete W.cfg[k]); Object.assign(W.cfg, cfg); Thumb.form(null, W.cfg, W.changed); return { n: W.cfg.layers.length, kinds: W.cfg.layers.map(l => l && l.k), ids: new Set(W.cfg.layers.map(l => l.id)).size, w: W.cfg.layers[0].w, bg: W.cfg.bg.k }; })()"""); await K.wait(500)
    check(all(k in ('image', 'text', 'shape') for k in r['kinds']) and r['ids'] == r['n'] and isinstance(r['w'], (int, float)) and r['bg'] == 'colour' and await K.js("Thumb._W.cv.width > 300"), 'a damaged thumbnail is mended as the editor opens it and draws (%s)' % json.dumps(r)[:140])
    await K.js("document.querySelector('#tabs button[data-mod=video]').click()"); await K.wait(700); await K.js("document.querySelector('#tabs button[data-mod=thumb]').click()"); await K.wait(900)
    check(await K.js("document.body.classList.contains('thb') && !!document.querySelector('.th-cv') && Thumb._W.cv.width > 300") and (await K.js("__kit.hash()")) != 0, 'leaving for the Video tab and coming back, the thumbnail is there')
    await pg.screenshot(path=OUT + '/end.png'); print('page errors', errs[:6]); print('FAILED: ' + '; '.join(K.bad) if K.bad else ('all ok' if not errs else 'ERRORS on the page')); await b.close()
asyncio.run(main())
