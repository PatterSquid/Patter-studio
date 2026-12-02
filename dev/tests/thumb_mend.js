/* Mending leaves good thumbnails alone (runjs): the example, every layout in every shape, every ready made look for
   words, every one press effect, every shape, and three thumbnails made by random clicking in the editor as it was
   published in November 2026 (tests/fixtures/thumb_old_*.json) must come through ThumbCore.mend and Repair.clip without
   one value changed, draw, and open in the editor. tests/runjs.py tests/thumb_mend.js */
async () => { const C = ThumbCore, P = ThumbPanels, out = { checked: 0, changed: [], errors: [] }, mods = { thumb: Thumb }, c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
  const test = (name, cfg) => { out.checked++; const a = JSON.stringify(cfg);
    try { const b = JSON.parse(a), n = C.mend(b); if (n || JSON.stringify(b) !== a) { const d = []; (b.layers || []).forEach((L, i) => { const o = (cfg.layers || [])[i] || {}; for (const k of new Set([...Object.keys(L), ...Object.keys(o)])) if (JSON.stringify(L[k]) !== JSON.stringify(o[k])) d.push(L.k + '.' + k + ': ' + JSON.stringify(o[k]) + ' -> ' + JSON.stringify(L[k])); }); out.changed.push(name + ': mend changed ' + n + ' ' + d.slice(0, 5).join('; ')); }
      const r = JSON.parse(a), n2 = Repair.clip('thumb', r, mods); if (n2 || JSON.stringify(r) !== a) { const d = Object.keys(r).filter(k => JSON.stringify(r[k]) !== JSON.stringify(cfg[k])); out.changed.push(name + ': Repair changed ' + n2 + ' in ' + d.join(',')); }
      const dr = JSON.parse(a); Thumb.render(g, dr, 640, 360, { clean: true }); g.getImageData(0, 0, 1, 1);
      const ed = JSON.parse(a), was = JSON.stringify(ed); Thumb.form(null, ed, () => { }); (ed.layers || []).forEach(L => Thumb._T.setSel([L.id])); Thumb._T.setSel([]);
      const now = JSON.parse(JSON.stringify(ed)), w0 = JSON.parse(was); (now.layers || []).forEach(L => { if (L.k === 'text') delete L.h; }); (w0.layers || []).forEach(L => { if (L.k === 'text') delete L.h; });   // the height of words follows the font as it arrives
      if (JSON.stringify(now) !== JSON.stringify(w0)) out.changed.push(name + ': opening it in the editor changed it');
    } catch (e) { out.errors.push(name + ': ' + (e.message || e) + ' @' + ((e.stack || '').split('\n')[1] || '').trim().slice(0, 90)); } };
  test('the example', Thumb.defaults());
  for (const k of Object.keys(Thumb.TEMPLATES)) for (const fmt of ['16:9', '9:16', '1:1']) { const cfg = { v: 1, fmt, bg: C.BG0(), layers: [] }; Thumb.applyTemplate(cfg, k); test('layout ' + k + ' ' + fmt, cfg); }
  { const layers = Object.keys(P.TEXTS).map(k => C.newText(JSON.parse(JSON.stringify(P.TEXTS[k].o)))); test('every look for words', { v: 1, fmt: '16:9', bg: C.BG0(), layers }); }
  { const layers = P.EFFECTS.map(([k, n, fn]) => { const L = C.newText({ text: 'PATTER', size: 96 }); Object.assign(L, JSON.parse(JSON.stringify(fn(L)))); return L; }); test('every effect', { v: 1, fmt: '16:9', bg: C.BG0(), layers }); }
  { const layers = []; ThumbShapes.PRESETS.forEach(grp => grp[1].forEach(it => layers.push(C.newShape(JSON.parse(JSON.stringify(it[1])))))); test('every shape', { v: 1, fmt: '1:1', bg: C.BG0(), layers }); }
  for (const i of [1, 2, 3]) { try { const cfg = await (await fetch('/tests/fixtures/thumb_old_' + i + '.json')).json(); test('made in the published editor ' + i + ' (' + cfg.layers.length + ' layers)', cfg); } catch (e) { out.errors.push('fixture ' + i + ': ' + e); } }
  try { Thumb.form(null, Thumb.defaults(), () => { }); } catch (e) { }
  out.verdict = !out.changed.length && !out.errors.length ? 'ALL OK' : 'PROBLEMS'; return out; }
