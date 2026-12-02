"""Random clicking, typing, dragging, zooming and keys in the Thumbnail tab, with a photograph in it: every button, box and
slider, the picture itself (clicks, double clicks, drags, right clicks and their menu, the wheel), and the keyboard. Checks
as it goes that nothing throws, the settings stay sane (every layer whole, ids its own, numbers that are numbers, what is
chosen still exists) and at the end that the thumbnail still draws and exports.
python3 tests/thumb_monkey.py [actions=300] [seed=1] [port=8765] [screen scale=1]"""
import asyncio, sys, random, json
from playwright.async_api import async_playwright
sys.path.insert(0, __import__('os').path.dirname(__file__))
from thumb_kit import open_tab
EACH = bool(__import__('os').environ.get('EACH'))   # EACH=1: check the settings after every action (slower), to find the one that did it
N = int(sys.argv[1]) if len(sys.argv) > 1 else 300; SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 1; PORT = sys.argv[3] if len(sys.argv) > 3 else '8765'; DSF = float(sys.argv[4]) if len(sys.argv) > 4 else 1
PICK = r"""(seed)=>{ const els=[...document.querySelectorAll('#thumbWs button, #thumbWs select, #thumbWs input, #thumbWs textarea, .th-menu button, .tc-pop button, .tc-pop input, .th-dlg button, .th-dlg input, .th-dlg select')].filter(e=>{ const r=e.getBoundingClientRect(); return r.width>0&&r.height>0&&!e.disabled&&e.type!=='file'&&!e.classList.contains('th-ime')&&!/Choose pictures|Replace the picture|Add a font file|Fill it|Pick a picture|Save the|Copy to the clipboard|Pick a colour from the screen/.test((e.textContent||'')+(e.title||'')); });
 if(!els.length) return null; const e=els[Math.floor(seed*els.length)]; e.scrollIntoView({block:'center'});
 const tag=e.tagName.toLowerCase(), ty=(e.type||'').toLowerCase(); let what=tag+':'+ty+':'+(e.textContent||e.getAttribute('aria-label')||e.title||e.name||'').trim().slice(0,30);
 const R=Math.random;
 if(tag==='select'){ const o=e.options; if(o.length){ e.selectedIndex=Math.floor(R()*o.length); e.dispatchEvent(new Event('change',{bubbles:true})); e.dispatchEvent(new Event('input',{bubbles:true})); what+='='+e.value; } }
 else if(tag==='input'&&(ty==='range')){ const mn=+e.min||0,mx=+e.max||100; e.value=mn+R()*(mx-mn); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); what+='='+e.value; }
 else if(tag==='input'&&ty==='checkbox'){ e.click(); }
 else if(tag==='input'&&ty==='color'){ e.value='#'+Math.floor(R()*0xffffff).toString(16).padStart(6,'0'); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); }
 else if(tag==='input'||tag==='textarea'){ const vals=['Glasgow','','   ','12','Ach 💥 émoji "quote" <b>x</b>','A very long bit of text that goes on and on and on to see if anything overflows or breaks the layout badly','-3','1e9','99999','0','#ff00aa','#zz','TWO\nLINES','a\n\n\nb','2.5']; e.value=vals[Math.floor(R()*vals.length)]; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); e.dispatchEvent(new Event('blur')); what+='='+JSON.stringify(e.value).slice(0,20); }
 else e.click();
 return what; }"""
SANE = r"""()=>{ const W=Thumb._W, cfg=W.cfg, bad=[]; let s; try { s=JSON.stringify(cfg); } catch(e){ return ['cannot be written out: '+e]; }
 if(!Array.isArray(cfg.layers)) return ['layers is not a list']; const ids=new Set();
 cfg.layers.forEach((L,i)=>{ if(!L||typeof L!=='object'){ bad.push('layer '+i+' is not a thing'); return; } if(!L.id||ids.has(L.id)) bad.push('layer '+i+' id '+L.id); ids.add(L.id); if(!/^(image|text|shape)$/.test(L.k)) bad.push('layer '+i+' kind '+L.k+' '+JSON.stringify(L).slice(0,300));
   for(const k of ['x','y','w','rot','op']) if(L[k]!=null&&!(typeof L[k]==='number'&&isFinite(L[k]))) bad.push('layer '+i+' '+k+'='+L[k]); if(L.k!=='text'&&!(typeof L.h==='number'&&isFinite(L.h))) bad.push('layer '+i+' h='+L.h); if(L.k==='text'&&typeof L.text!=='string') bad.push('layer '+i+' text '+typeof L.text);
   if(L.k==='text'&&L.marks!=null&&!Array.isArray(L.marks)) bad.push('layer '+i+' marks'); });
 if(!Array.isArray(W.sel)) bad.push('sel is not a list'); else W.sel.forEach(id=>{ if(!ids.has(id)) bad.push('chosen '+id+' is gone'); });
 if(W.edit&&!ids.has(W.edit.id)) bad.push('typing in a layer that is gone'); if(W.crop&&!ids.has(W.crop.id)) bad.push('cropping a layer that is gone');
 // nothing the editor makes should need mending: what loading would change is something the editor let through
 { const copy=JSON.parse(s), n=ThumbCore.mend(copy); if(n){ const d=[]; if(JSON.stringify(copy.bg)!==JSON.stringify(cfg.bg)) d.push('bg '+JSON.stringify(cfg.bg)); copy.layers.forEach((L,i)=>{ const o=cfg.layers.find(q=>q&&q.id===L.id)||{}; for(const k of new Set([...Object.keys(L),...Object.keys(o)])) if(JSON.stringify(L[k])!==JSON.stringify(o[k])) d.push(L.k+'.'+k+': '+JSON.stringify(o[k])+' -> '+JSON.stringify(L[k])); }); bad.push('loading would mend '+n+': '+d.slice(0,4).join('; ')); } }
 if(!/^(16:9|9:16|1:1)$/.test(cfg.fmt)) bad.push('fmt '+cfg.fmt); if(!(W.k>0&&isFinite(W.k))) bad.push('zoom '+W.k); return bad; }"""
async def main():
    random.seed(SEED)
    async with async_playwright() as p:
        b, pg, errs = await open_tab(p, PORT, DSF)
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept())); pg.on('filechooser', lambda f: None)
        await pg.evaluate("()=>{window.confirm=()=>true; window.alert=()=>{}; window.prompt=()=>'x'; window.showSaveFilePicker=undefined; window.EyeDropper=undefined;}")
        # the page's own dice are loaded too, so a seed gives the same run again (as far as timing allows)
        await pg.evaluate("(seed)=>{ let s = (seed * 2654435761 >>> 0) || 7; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }", SEED)
        await pg.evaluate("async()=>{ await __kit.stubCut(); await __kit.addPic('me.png', Thumb._W.cfg.layers.find(l=>l.k==='image')); await __kit.wait(900); }")
        trace = []; e0 = 0; nbad = 0
        for i in range(N):
            r = random.random(); w = ''
            try:
                if r < 0.45: w = await pg.evaluate(PICK, random.random())
                else:
                    R = await pg.evaluate("(()=>{const r=document.querySelector('.th-stage').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]})()")
                    x, y = R[0] + 4 + random.random() * (R[2] - 8), R[1] + 4 + random.random() * (R[3] - 8)
                    if r < 0.58:
                        mods = random.choice([[], [], [], ['Shift'], ['Control']])
                        for m in mods: await pg.keyboard.down(m)
                        await pg.mouse.click(x, y)
                        for m in mods: await pg.keyboard.up(m)
                        w = 'click ' + '+'.join(mods)
                    elif r < 0.63: await pg.mouse.dblclick(x, y); w = 'double click'
                    elif r < 0.68: await pg.mouse.click(x, y, button='right'); w = 'right click'
                    elif r < 0.82:
                        mods = random.choice([[], [], [], ['Shift'], ['Alt'], ['Control']])
                        for m in mods: await pg.keyboard.down(m)
                        await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x + random.uniform(-260, 260), y + random.uniform(-180, 180), steps=random.choice([2, 5, 9])); await pg.mouse.up()
                        for m in mods: await pg.keyboard.up(m)
                        w = 'drag ' + '+'.join(mods)
                    elif r < 0.86:
                        if random.random() < 0.5: await pg.keyboard.down('Control')
                        await pg.mouse.move(x, y); await pg.mouse.wheel(random.uniform(-200, 200), random.uniform(-400, 400)); await pg.keyboard.up('Control'); w = 'wheel'
                    elif r < 0.93:
                        k = random.choice(['Delete', 'Backspace', 'Control+d', 'ArrowLeft', 'Shift+ArrowUp', 'Escape', 'Escape', 'Control+z', 'Control+z', 'Control+y', 'Control+c', 'Control+x', 'Control+v', 'Control+]', 'Control+[', 'Control+a', 'Control+g', 'Control+Shift+g', 'Tab', 'Enter', 't', 'r', 'o', 'l', 'Control+0', 'Control+1', 'Control+=', 'Control+-', 'Alt+Shift+l', 'Control+b', 'Control+i', 'Control+Alt+c', 'Control+Alt+v', 'Home', 'End', 'Shift+Home', 'ArrowUp', 'ArrowDown'])
                        await pg.keyboard.press(k); w = 'key ' + k
                    else: t = random.choice(['HELLO', 'x', 'two words', '💥', '123']); await pg.keyboard.type(t); w = 'type ' + t
            except Exception as e: w = 'FAILED ' + str(e)[:120]
            trace.append(str(w)); await pg.wait_for_timeout(35)
            if len(errs) > e0: print('ERROR after', repr(w), errs[e0:][:3]); print('   recent:', trace[-8:]); e0 = len(errs)
            if i % 10 == 9 or EACH:
                bad = await pg.evaluate(SANE)
                if bad: nbad += 1; print('NOT SANE after', repr(w), bad[:4]); print('   recent:', trace[-10:])
                # a window left open by a click (fonts, the save window) is shut so the rest still reaches the editor
                await pg.evaluate("()=>{ const d=document.querySelector('.fp-dlg'); if(d){ const x=d.querySelector('.fp-x, button[aria-label=Close]'); if(x) x.click(); else d.remove(); } }")
        for k in ['Escape', 'Escape']: await pg.keyboard.press(k)
        for _ in range(25): await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(15)
        for _ in range(25): await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(15)
        await pg.wait_for_timeout(900); bad = await pg.evaluate(SANE)
        st = await pg.evaluate("""(async()=>{ const W=Thumb._W, c=W.cv; const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=0;i<d.length;i+=400) if(d[i+3]) n++; const cfg=W.cfg, [PW,PH]=Thumb.dims(cfg), x=document.createElement('canvas'); x.width=PW; x.height=PH; let ok=true, why='';
          try { Thumb.render(x.getContext('2d'), JSON.parse(JSON.stringify(cfg)), PW, PH, { clean: true }); x.getContext('2d').getImageData(0,0,1,1); } catch(e){ ok=false; why=String(e); }
          return { drawn:n, layers:(cfg.layers||[]).length, fmt:cfg.fmt, size: JSON.stringify(cfg).length, exports: ok, why, held: Thumb._held ? Thumb._held() : null }; })()""")
        print('state', st); print('not sane', nbad, bad[:4]); print('errors', len(errs), errs[:5]); big = (st.get('held') or {}).get('megabytes', 0) > 700; print('ALL OK' if not errs and not nbad and not bad and st['exports'] and st['drawn'] and not big else 'PROBLEMS' + (' (holding too much)' if big else '')); await b.close()
asyncio.run(main())
