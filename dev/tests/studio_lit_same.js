/* His lighting in the preview (one pass over his pixels, litPass in studio.js) against the same lights made with the
   canvas's own tools (what exports use). The same frame is drawn both ways at the same size, paused, with the camera
   still (so his picture is the same size in both), and his lit picture is taken from each (Studio._dbg.grab) and
   compared colour by colour as the canvas holds them (multiplied by their see-through, so a barely there pixel counts
   for what it shows). A calm room, a lightning flash, the plane burning, a blackout, the lamps flickering, no grade,
   mirrored. The two must agree to within the rounding of a few levels (the canvas rounds after each of its passes).
   The last column and row are left out: when his picture's size is not a whole number of pixels the canvas's tools
   only part grade that last sliver.
   runjs: tests/runjs.py tests/studio_lit_same.js '{"w":1100}'  (needs dev/tmp_puppet.puppet) */
async (o) => {
  o = o || {}; const w = o.w || 1100, h = Math.round(w * 9 / 16), W = 1920, H = 1080;
  const { rig } = await Puppet.importFile(new File([await (await fetch('/tmp_puppet.puppet')).blob()], 'M.puppet'));
  const ch = Object.assign(Character.defaults(), { puppet: rig.id }); await Character.prepare(ch); Studio.hooks.char = () => ch; await Studio.ready();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }), k = w / W, D = Studio._dbg;
  const av = { kind: 'char', x: 0.5, y: 0.5, h: 1, inPt: 0, grade: 0.6, warm: 0.5, cool: 0.45, shadow: 0.5 };
  const base = Object.assign(Studio.defaults(), { drift: 'off', avatar: av }), storm = Object.assign({}, base, { weather: 'storm', lightning: 3 }), fl = Studio.flashTimes(storm)[0], plane = Object.assign({}, base, { events: [{ id: 'e', k: 'plane', start: 0.5, dur: 16 }] });
  const cases = [['calm', base, 2.0], ['lightning', storm, fl ? fl.t + 0.02 : 1], ['lightning tail', storm, fl ? fl.t + 0.2 : 1.2], ['plane burning', plane, 4.2], ['plane just hit', plane, 3.75],
    ['blackout', Object.assign({}, base, { stings: [{ id: 's', k: 'blackout', start: 1, dur: 2 }] }), 2.0], ['flicker', Object.assign({}, base, { stings: [{ id: 's', k: 'flicker', start: 1, dur: 2 }], flicker: 1 }), 1.63],
    ['no grade', Object.assign({}, base, { avatar: Object.assign({}, av, { grade: 0 }) }), 2.4], ['mirrored, strong rims', Object.assign({}, base, { avatar: Object.assign({}, av, { mirror: true, warm: 1, cool: 1 }) }), 2.4],
    ['storm and the plane', Object.assign({}, storm, { events: plane.events }), fl ? fl.t + 0.05 : 4]];
  D.grab = true; const out = [], shot = (cfg, t, preview) => { g.setTransform(k, 0, 0, k, 0, 0); D.shot = null; Studio.draw(g, t, cfg, { format: '16:9', scheme: 'saltire', preview, paused: true }, W, H); return D.shot; };
  for (const [name, cfg, t] of cases) { await Studio.prepare(cfg); for (let i = 0; i < 4; i++) { shot(cfg, t, true); shot(cfg, t, false); await new Promise(r => setTimeout(r, 120)); }   // his sized pictures arrive
    const A = shot(cfg, t, true), B = shot(cfg, t, false); if (!A || !B || A.width !== B.width || A.height !== B.height) { out.push({ name, failed: 'no picture, or not the same size' }); continue; }
    const a = A.data, b = B.data, bw = A.width, bh = A.height; let mx = 0, n3 = 0, cov = 0;
    for (let y = 0; y < bh - 1; y++) for (let x = 0; x < bw - 1; x++) { const i = (y * bw + x) * 4, pa = a[i + 3] / 255, pb = b[i + 3] / 255; if (!a[i + 3] && !b[i + 3]) continue; cov++;
      const d = Math.max(Math.abs(a[i] * pa - b[i] * pb), Math.abs(a[i + 1] * pa - b[i + 1] * pb), Math.abs(a[i + 2] * pa - b[i + 2] * pb), Math.abs(a[i + 3] - b[i + 3])); if (d > mx) mx = d; if (d > 3) n3++; }
    out.push({ name, t: +t.toFixed(2), size: bw + 'x' + bh, worst: +mx.toFixed(1), over3: +(100 * n3 / Math.max(1, cov)).toFixed(3) }); }
  D.grab = false; D.shot = null;
  return { cases: out, ok: out.every(x => !x.failed && x.worst <= 8 && x.over3 < 1.5) };
}
