/* The playing preview is still a pure function of time: a frame reached by playing up to it and the same frame drawn
   straight away are the same picture to the pixel, and a moment one loop later is the same picture again but for a handful
   of pixels (so the kept still part, the
   kept wet glass and the lights kept as pictures hold nothing over from what was drawn before). For the default room,
   a storm, snow with decorations, and the plane burning.
   runjs: tests/runjs.py tests/studio_play_pure.js */
async (o) => {
  await Studio.ready(); const W = 1920, H = 1080, w = 960, h = 540, k = w / W, out = [];
  const mkc = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); }, A = mkc(), B = mkc();
  const look = { format: '16:9', scheme: 'saltire', preview: true, paused: false };
  const draw = (g, cfg, t) => { g.setTransform(k, 0, 0, k, 0, 0); Studio.draw(g, t, cfg, look, W, H); return g.getImageData(0, 0, w, h).data; };
  const diff = (a, b) => { let mx = 0, n = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > mx) mx = d; if (d > 1) n++; } return [mx, n]; };
  const cases = [['rain', {}, 3.31], ['storm', { weather: 'storm', lightning: 3 }, 5.07], ['snow, Christmas', { weather: 'snow', decor: 'christmas' }, 2.52], ['the plane burning', { events: [{ id: 'e', k: 'plane', start: 0.5, dur: 16 }] }, 6.4], ['the flats down', { tower: 'rubble', weather: 'downpour' }, 1.13]];
  for (const [name, c0, t] of cases) { const cfg = Object.assign(Studio.defaults(), c0), L = cfg.loop; await Studio.prepare(cfg);
    for (let i = 60; i > 0; i--) draw(A, cfg, t - i / 60); const played = new Uint8ClampedArray(draw(A, cfg, t));
    draw(B, cfg, t + 11.7); draw(B, cfg, 0.4); const jumped = new Uint8ClampedArray(draw(B, cfg, t));     // from somewhere else altogether
    const again = new Uint8ClampedArray(draw(A, cfg, t)), loop = cfg.events && cfg.events.length ? null : new Uint8ClampedArray(draw(B, cfg, t + L));
    out.push({ name, t, playedAgainstJumped: diff(played, jumped), drawnTwice: diff(played, again), aLoopLater: loop ? diff(played, loop) : 'events do not loop' }); }
  return { cases: out, ok: out.every(x => x.playedAgainstJumped[0] <= 1 && x.drawnTwice[0] === 0 && (typeof x.aLoopLater === 'string' || x.aLoopLater[1] < 50)) };   // (a loop later the arithmetic lands a hair differently on a handful of pixels, as it does in exports: tests/studio_loop.py)
}
