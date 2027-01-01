/* CutExport: renders the editor's timeline to an MP4 with sound (H.264 and AAC where the computer can, otherwise the next
   best), or to a PNG sequence, and optionally a WAV of the mix. Every footage frame is decoded exactly; the sound is mixed
   in blocks alongside the pictures; everything streams to the file as it goes, so long videos never fill the memory. */
const CutExport = (() => {
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Wait until the encoder takes a frame off its queue (its own signal: Windows timers fire late, which starved the encoder)
  const qWait = enc => new Promise(r => { let done = false; const f = () => { if (done) return; done = true; try { enc.removeEventListener('dequeue', f); } catch (e) { } r(); }; try { enc.addEventListener('dequeue', f); } catch (e) { } setTimeout(f, 50); });
  const RES = { '720': 720, '1080': 1080, '1440': 1440, '2160': 2160 };
  const QUAL = { low: 0.07, normal: 0.12, high: 0.2, master: 0.32 };
  /* The encoder: the best codec this computer has, then (once per computer, size and codec) a second or two trying it with the
     graphics chip and on the processor, in best quality and fast modes, keeping the quickest (best quality unless it is much
     slower). On his Intel laptop the encoder, not the drawing, was what an export waited for. */
  let lastBench = null;
  async function benchOne(c, W, H, fps) {
    const N = 40; let out = 0, err = null; const enc = new VideoEncoder({ output: () => { out++; }, error: e => { err = e; } });
    try { enc.configure(c); } catch (e) { return 0; }
    const cv = new OffscreenCanvas(W, H), g = cv.getContext('2d', { willReadFrequently: false }), t0 = performance.now();
    for (let i = 0; i < N && !err; i++) { g.fillStyle = `hsl(${i * 9},60%,40%)`; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; for (let k = 0; k < 40; k++) g.fillRect((i * 37 + k * 97) % W, (k * 53 + i * 11) % H, 120, 60);
      const bmp = await createImageBitmap(cv), vf = new VideoFrame(bmp, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); bmp.close(); enc.encode(vf, { keyFrame: i === 0 }); vf.close();
      while (enc.encodeQueueSize > 16) await qWait(enc); if (performance.now() - t0 > 6000) break; }
    try { await enc.flush(); } catch (e) { err = e; } const ms = performance.now() - t0; try { enc.close(); } catch (e) { }
    return err || !out ? 0 : out / (ms / 1000); }
  async function pickVideo(W, H, fps, quality) {
    const br = Math.round(cl(W * H * fps * (QUAL[quality] || QUAL.high), 2e6, 120e6));
    const list = [['avc1.640034', 'avc'], ['avc1.640033', 'avc'], ['avc1.64002A', 'avc'], ['avc1.640028', 'avc'], ['avc1.4D402A', 'avc'], ['hvc1.1.6.L153.B0', 'hevc'], ['vp09.00.41.08', 'vp9'], ['av01.0.08M.08', 'av1']];
    const make = (codec, fam, hw, lat) => { const c = { codec, width: W, height: H, framerate: fps, bitrate: br, bitrateMode: 'variable', latencyMode: lat, hardwareAcceleration: hw }; if (fam === 'avc') c.avc = { format: 'avc' }; if (fam === 'hevc') c.hevc = { format: 'hevc' }; return c; };
    for (const [codec, fam] of list) {
      const ok = [];
      for (const hw of ['prefer-hardware', 'prefer-software', 'no-preference']) for (const lat of ['quality', 'realtime']) { try { const s = await VideoEncoder.isConfigSupported(make(codec, fam, hw, lat)); if (s.supported) ok.push(Object.assign(s.config, { fam })); } catch (e) { } }
      if (!ok.length) continue;
      const key = 'patter-enc:' + codec + ':' + W + 'x' + H + ':' + fps + ':' + (navigator.userAgent.match(/Edg\/\d+|Chrome\/\d+/) || [''])[0]; let best = null;
      try { best = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { }
      if (best) { const m = ok.find(c => c.hardwareAcceleration === best.hw && c.latencyMode === best.lat); if (m) { lastBench = best.results || null; return m; } }
      if (ok.length === 1 || typeof OffscreenCanvas === 'undefined') return ok[0];
      const results = []; const seen = new Set();
      for (const c of ok) { const k = c.hardwareAcceleration + '/' + c.latencyMode; if (seen.has(k)) continue; seen.add(k); results.push([c, await benchOne(c, W, H, fps)]); }
      results.sort((a, b) => b[1] - a[1]); const top = results[0][1]; let pick = results[0][0];
      const q = results.find(r => r[0].latencyMode === 'quality' && r[1] >= top * 0.85); if (q) pick = q[0];   // best quality mode when it is nearly as quick
      if (top <= 0) pick = ok[0];
      lastBench = results.map(([c, f]) => c.hardwareAcceleration + ' ' + c.latencyMode + ': ' + f.toFixed(0) + ' fps');
      try { localStorage.setItem(key, JSON.stringify({ hw: pick.hardwareAcceleration, lat: pick.latencyMode, results: lastBench })); } catch (e) { }
      return pick;
    }
    return null;
  }
  // Which tab clips move fast enough to need motion blur, using the clip's own hint (no measuring)
  const blurN = (fps, W, H) => (Mo, cfg, L, tt) => { try { const h = Mo.blurHint ? Mo.blurHint(cfg, L, tt, fps, W, H) : null; return h ? h : 1; } catch (e) { return 1; } };

  /* run(cfg, look, opts): opts { fps, res, quality, range, audio (true/false), wav (true/false), png (true/false), sink, wavSink, dir, onProgress(p, info), signal, blur } */
  /* A report of where an export's time went, for him to paste to Claude (the export window's "Copy the report") */
  let lastReport = null;
  const label = (cfg, look, t) => { try { const P = Video.allPlaced(cfg, look).filter(p => t >= p.t0 - 1e-9 && t < p.t0 + p.d && p.it && p.it.kind !== 'audio' && p.it.kind !== 'adjust');
      const nm = it => it.kind === 'clip' ? (it.mod === 'intro' ? 'intro' : it.mod === 'studio' ? 'studio' : it.mod) : it.kind === 'avatar' ? 'you in the studio' : it.kind === 'media' ? ((CutMedia.info(it.asset) || {}).kind === 'image' ? 'picture' : 'footage') : it.kind; return [...new Set(P.map(p => nm(p.it)))].join(' + ') || 'blank'; } catch (e) { return '?'; } };
  async function run(cfg, look, o = {}) {
    const R = { t: performance.now(), steps: [], parts: new Map(), helperWait: 0, pageDraw: 0, footage: 0, encodeWait: 0, frameMake: 0, audioMs: 0, finish: 0 }; lastReport = null;
    const step = (k) => { const now = performance.now(); R.steps.push([k, now - (R.last || R.t)]); R.last = now; };
    if (document.fonts) await document.fonts.ready;
    if (typeof PatterIntro !== 'undefined' && (cfg.items || []).some(it => it && it.kind === 'intro')) { await PatterIntro.ready(); await PatterIntro.ensureSound().catch(() => null); }
    if (typeof Sfx !== 'undefined') await Sfx.ensureAll(cfg).catch(() => null);
    if (typeof Intro !== 'undefined') { const tabIntros = [...(cfg.items || []), ...(cfg.tracks || []).flatMap(T => (T && T.items) || [])].filter(it => it && it.kind === 'clip' && it.mod === 'intro' && it.cfg); if (tabIntros.length) { await Intro.ready(); for (const it of tabIntros) await Intro.ensureSound(it.cfg).catch(() => null); } }
    if (typeof Character !== 'undefined') for (const it of [...(cfg.items || []), ...(cfg.tracks || []).flatMap(T => (T && T.items) || [])]) if (it && it.kind === 'clip' && it.mod === 'char' && it.cfg) await Character.prepare(it.cfg).catch(() => null);
    if (typeof Studio !== 'undefined' && Studio.prepare) await Studio.prepare(cfg.studio || (Studio.hooks.cfg && Studio.hooks.cfg())).catch(() => null);
    step('getting the intro sound, your character and the studio ready');
    const Vw = Layers.wrap(Video), base = E.dims(look.format), fps = o.fps || 30, scale = (RES[o.res] || base.H) / (look.format === '9:16' ? base.W : base.H);
    const W = Math.round(base.W * scale / 2) * 2, H = Math.round(base.H * scale / 2) * 2, dur = Vw.duration(cfg, look);
    const t0 = o.range ? cl(o.range[0], 0, dur) : 0, t1 = o.range ? cl(o.range[1], t0 + 1 / fps, dur) : dur, n = Math.max(1, Math.round((t1 - t0) * fps));
    const lookX = Object.assign({}, look, { preview: false, transparent: !!o.png && !!look.transparent, paused: true });
    const say = (p, msg) => o.onProgress && o.onProgress(p, msg);
    // Our own stop signal: follows the caller's, and also fires when anything fails, so the sound mixing stops with it
    const stopper = new AbortController(), signal = stopper.signal; if (o.signal) { if (o.signal.aborted) stopper.abort(); else o.signal.addEventListener('abort', () => stopper.abort(), { once: true }); }
    let venc = null, aenc = null, sink = null, wavSink = null, ok = false;
    // Everything the video uses, loaded first
    say(0, 'Getting your footage ready…');
    const ids = Video.assetsUsed(cfg); for (const id of ids) { if (!(await CutMedia.blobOf(id))) throw new Error('A file used in the video is missing from this computer: ' + ((CutMedia.info(id) || {}).name || id) + '. Import it again or remove it.'); }
    const images = new Map(); for (const id of Video.imagesUsed(cfg)) images.set(id, await CutMedia.bitmap(id));
    if (typeof Media !== 'undefined' && Video.mediaFor) await Media.ensure(Video.mediaFor(cfg));
    if (Video.needsMap(cfg) && typeof GeoData !== 'undefined') { GeoData.load(); if (GeoData.full) { say(0, 'Loading the full detail map…'); try { await GeoData.full; } catch (e) { } } }
    step('loading your files and pictures');
    const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = canvas.getContext('2d', { alpha: !!lookX.transparent, willReadFrequently: false });   /* on the graphics card: it goes straight to the encoder */
    const readers = new Map(), lastUse = new Map();
    const getFrame = async f => { let R = readers.get(f.id); if (!R) { R = await CutMedia.videoReader(f.asset); readers.set(f.id, R); } lastUse.set(f.id, performance.now()); return { img: await R.frame(f.src), rot: R.rot || 0 }; };
    const closeIdle = live => { readers.forEach((R, id) => { if (!live.has(id)) { try { R.close(); } catch (e) { } readers.delete(id); } }); };
    const drawFrame = async (i) => {
      const t = t0 + i / fps, fr = new Map(), live = new Set();
      const fa = performance.now(); for (const f of Video.framesAt(cfg, lookX, t)) { live.add(f.id); fr.set(f.id, await getFrame(f)); } R.footage += performance.now() - fa;
      if (i % 30 === 0) closeIdle(live);
      if (typeof Media !== 'undefined' && Video.mediaAt) await Media.prepare(Video.mediaAt(cfg, t, lookX));
      const paintIt = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); if (lookX.transparent) ctx.clearRect(0, 0, W, H); else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        Vw.draw(ctx, t, cfg, Object.assign({}, lookX, { cutEnv: { frames: fr, images, k: scale, fps, blur: o.blur !== 'off', blurN: o.blur !== 'off' ? blurN(fps, base.W, base.H) : null } }), base.W, base.H); };
      paintIt(); { const w = typeof Puppet !== 'undefined' && Puppet.steady ? Puppet.steady() : null; if (w) { await w; paintIt(); } }   // his character drawn from its sized copies in every frame (see Puppet.steady)
    };
    /* Helpers on the other cores draw every moment without his own footage or the intro (charts, maps, the studio, his
       character...) ahead of time; the page draws the footage moments itself and puts everything together in order. */
    let pool = null; const pending = new Map(); let ahead = 0, scan = 0, poolMs = 0;
    if (o.workers !== false && typeof Render !== 'undefined' && Render.cutPool && n >= 12) {
      say(0, 'Starting the helpers…');
      const want = o.workers > 0 ? o.workers : Render.cores();
      try { pool = await Render.cutPool(cfg, { look: lookX, W, H, bW: base.W, bH: base.H, scale, fps, blur: o.blur !== 'off', images }, want); } catch (e) { pool = null; }
      if (pool) ahead = Math.max(2, Math.min(pool.size * 3, Math.floor(240e6 / (W * H * 4))));
      step('starting ' + (pool ? pool.size : 0) + ' helpers');
    }
    const topUp = i => { if (!pool) return; if (scan < i) scan = i;
      while (scan < n && pending.size < ahead && scan - i < fps * 20) { const k = scan++; if (!Video.pageOnlyAt(cfg, lookX, t0 + k / fps)) pending.set(k, pool.frame(t0 + k / fps).catch(() => null)); } };
    // Frame i as something to encode: a helper's ImageBitmap, or the page's own canvas
    const part = (i, k, ms) => { const nm = label(cfg, lookX, t0 + i / fps); let e = R.parts.get(nm); if (!e) R.parts.set(nm, e = { n: 0, helper: 0, page: 0, ms: 0 }); e.n++; e[k]++; e.ms += ms; };
    const frameAt = async i => { topUp(i); const p = pending.get(i);
      if (p) { pending.delete(i); const a = performance.now(), bmp = await p, w = performance.now() - a; poolMs += w; R.helperWait += w; topUp(i + 1); if (bmp) { part(i, 'helper', w); return bmp; } }
      const a = performance.now(); await drawFrame(i); const d = performance.now() - a; R.pageDraw += d; part(i, 'page', d); return canvas; };
    const release = src => { if (src !== canvas && src && src.close) src.close(); };
    R.loopStart = performance.now(); const tStart = R.t, prog = (i, extra) => { const p = i / n, el = (performance.now() - tStart) / 1000, left = p > 0.02 ? el / p - el : 0; say(p, `Rendering ${Math.round(p * 100)}%` + (left ? `, about ${left > 90 ? Math.ceil(left / 60) + ' min' : Math.ceil(left) + ' s'} left` : '') + (extra || '')); };
    if (typeof Puppet !== 'undefined' && Puppet.exporting) Puppet.exporting(true);
    try {
      /* PNG sequence (see through), for After Effects */
      if (o.png) {
        const toPng = c => c.convertToBlob ? c.convertToBlob({ type: 'image/png' }) : new Promise(r => c.toBlob(r, 'image/png')); const zip = o.dir ? null : E.Zip();
        /* PNG packing is slow, so it runs alongside the drawing: each finished frame is copied off (fast, on the graphics chip)
           and packed and saved in the background, up to a few at once, while the next frame is drawn. Saved in frame order. */
        const store = async (i, b) => { const name = 'frame_' + String(i).padStart(5, '0') + '.png'; if (o.dir) { const fh = await o.dir.getFileHandle(name, { create: true }), w = await fh.createWritable(); await w.write(b); await w.close(); } else zip.add(name, new Uint8Array(await b.arrayBuffer())); };
        const canPipe = typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function'; let chain = Promise.resolve(), pend = [];
        for (let i = 0; i < n; i++) { if (signal.aborted) throw new Error('Export cancelled.'); const src = await frameAt(i);
          if (!canPipe) { if (src !== canvas) { canvas.getContext('2d').setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.drawImage(src, 0, 0); release(src); } await store(i, await toPng(canvas)); if (i % 3 === 0) prog(i); continue; }
          const bmp = src === canvas ? await createImageBitmap(canvas) : src, job = (async () => { const oc = new OffscreenCanvas(bmp.width, bmp.height); oc.getContext('bitmaprenderer').transferFromImageBitmap(bmp); return oc.convertToBlob({ type: 'image/png' }); })();
          chain = chain.then(async () => store(i, await job)); pend.push(chain); if (pend.length > 3) await pend.shift();
          if (i % 3 === 0) prog(i); }
        await chain;
        let wav = null; if (o.wav && CutAudio.hasSound(cfg, lookX)) wav = await wavOnly(cfg, lookX, t0, t1, Object.assign({}, o, { signal })); ok = true;
        R.loopEnd = R.loopEnd || performance.now(); lastReport = report(R, { kind: 'PNG sequence', W, H, fps, n, dur: t1 - t0, codec: 'png', audio: wav ? 'WAV' : 'none', helpers: pool ? pool.size : 0, cores: typeof Render !== 'undefined' && Render.cores ? Render.cores() : '?', bytes: 0, quality: '', toDisk: !!o.dir });
        return { zip: zip ? zip.blob() : null, wav, frames: n, W, H, helpers: pool ? pool.size : 0, secs: (performance.now() - tStart) / 1000 };
      }
      /* MP4 */
      if (typeof VideoEncoder === 'undefined') throw new Error('This browser cannot encode video. Use Microsoft Edge or Google Chrome.');
      say(0, 'Choosing the quickest encoder…'); const vcfg = await pickVideo(W, H, fps, o.quality || 'high'); step('choosing the encoder'); R.loopStart = performance.now(); if (!vcfg) throw new Error('No video encoder is available at ' + W + ' x ' + H + '. Try a lower resolution.');
      const withAudio = o.audio !== false && CutAudio.hasSound(cfg, lookX), acfg = withAudio ? await CutAudio.pickEncoder() : null;
      sink = o.sink || MP4Out.blobSink();
      let vdesc = null, err = null; const vq = [];
      // Video packets wait until the encoder has said how it is set up (the first packet carries that)
      let mux = null, aq = [], adesc = null;
      const ensureMux = () => { if (mux) return mux; const vtrack = { codec: vcfg.codec, width: W, height: H, timescale: fps * 1000, description: vdesc, shift: reorder || 0 }; if (acfg && acfg.codec === 'opus' && adesc && adesc.length >= 12) acfg.preskip = adesc[10] | (adesc[11] << 8); mux = MP4Out.create({ video: vtrack, audio: acfg ? { codec: acfg.codec, sampleRate: CutAudio.SR, channels: 2, description: adesc, bitrate: acfg.bitrate, preskip: acfg.preskip } : null, sink }); return mux; };
      let muxChain = Promise.resolve(); const muxAdd = (...a) => { muxChain = muxChain.then(() => ensureMux().add(...a)).catch(e => { err = e; }); return muxChain; };
      let vReady = false, aReady = !acfg;
      const flushQueues = () => { if (!vReady || !aReady) return; vq.splice(0).forEach(p => muxAdd('video', ...p)); aq.splice(0).forEach(p => muxAdd('audio', ...p)); };
      // Encoders that reorder frames (B frames): the first packets show how far, so every frame's display offset stays positive
      let vIdx = 0, reorder = null; const early = [];
      const vOut = (d, ts, key) => { const pts = Math.round(ts * fps * 1000 / 1e6), dts = vIdx++ * 1000; early.push([d, pts, dts, key]);
        if (reorder === null && early.length < 16) return; if (reorder === null) reorder = Math.max(0, ...early.map(e => e[2] - e[1]));
        early.splice(0).forEach(([dd, p2, d2, k2]) => vq.push([dd, 1000, p2 - d2 + reorder, k2])); vReady = true; flushQueues(); };
      venc = new VideoEncoder({ output: (chunk, meta) => { if (!vdesc && meta && meta.decoderConfig && meta.decoderConfig.description) vdesc = new Uint8Array(meta.decoderConfig.description); const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); vOut(d, chunk.timestamp, chunk.type === 'key'); }, error: e => { err = e; } });
      const vconf = Object.assign({}, vcfg); delete vconf.fam; venc.configure(vconf);
      // B-frames would need composition offsets; encoders here give frames in order, so the offset is the timestamp minus the decode position
      // Sound runs alongside, a little ahead of the pictures
      let videoT = 0, audioErr = null, audioDone = !acfg; wavSink = o.wav && o.wavSink ? o.wavSink : null; let wavFrames = 0;
      if (wavSink) await wavSink.write(CutAudio.wavHeader(0));
      aenc = acfg ? CutAudio.encoder(acfg, (d, dur, desc) => { if (desc && !adesc) adesc = desc; aReady = true; aq.push([d, dur, 0, true]); flushQueues(); }) : null;
      const audioTask = (acfg || wavSink) && CutAudio.hasSound(cfg, lookX) ? CutAudio.mix(cfg, lookX, t0, t1, { signal, onBlock: async (pl, start) => { if (aenc) await aenc.add(pl); if (wavSink) { await wavSink.write(CutAudio.wavBlock(pl)); wavFrames += pl[0].length; } while ((start / CutAudio.SR) > videoT + 12 && !err && !signal.aborted) await sleep(15); } })
        .then(() => { audioDone = true; }).catch(e => { audioErr = e; audioDone = true; }) : (audioDone = true, null);
      for (let i = 0; i < n; i++) {
        if (signal.aborted) throw new Error('Export cancelled.'); if (err) throw err; if (audioErr) throw audioErr;
        const src = await frameAt(i); videoT = i / fps;
        const fm = performance.now(), vf = new VideoFrame(src, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); release(src); venc.encode(vf, { keyFrame: i % (fps * 2) === 0 }); vf.close(); R.frameMake += performance.now() - fm;
        const ew = performance.now(); while (venc.encodeQueueSize > 16) await qWait(venc); R.encodeWait += performance.now() - ew;
        if (i % 3 === 0) prog(i);
      }
      R.loopEnd = performance.now(); videoT = 1e9; await venc.flush(); try { venc.close(); } catch (e) { }
      if (reorder === null) { reorder = Math.max(0, ...early.map(e => e[2] - e[1]), 0); early.splice(0).forEach(([dd, p2, d2, k2]) => vq.push([dd, 1000, p2 - d2 + reorder, k2])); vReady = true; }
      say(0.99, 'Finishing the sound…');
      if (audioTask) await audioTask; if (audioErr) throw audioErr; if (aenc) { await aenc.finish(); }
      aReady = true; vReady = true; flushQueues(); await muxChain; if (err) throw err;
      if (!mux) ensureMux();
      await mux.finish(); await sink.close();
      if (wavSink) { if (wavSink.patch) await wavSink.patch(0, CutAudio.wavHeader(wavFrames)); await wavSink.close(); }
      ok = true; const blob = sink.blob ? await sink.blob('video/mp4') : null;
      lastReport = report(R, { kind: 'MP4', W, H, fps, n, dur: t1 - t0, codec: vcfg.codec + (vcfg.hardwareAcceleration ? ' (' + vcfg.hardwareAcceleration + ')' : ''), lat: vcfg.latencyMode, bench: lastBench, audio: acfg ? acfg.codec : 'none', helpers: pool ? pool.size : 0, cores: typeof Render !== 'undefined' && Render.cores ? Render.cores() : '?', bytes: mux.bytes, quality: o.quality || 'high', toDisk: !sink.blob });
      return { blob, codec: vcfg.codec, fam: vcfg.fam, audio: acfg ? acfg.codec : null, frames: n, W, H, secs: (performance.now() - tStart) / 1000, bytes: mux.bytes, helpers: pool ? pool.size : 0, wavBlob: wavSink && wavSink.blob ? await wavSink.blob('audio/wav') : null };
    } finally {
      if (typeof Puppet !== 'undefined' && Puppet.exporting) Puppet.exporting(false);
      if (pool) { pool.close(); pending.forEach(p => p.then(b => b && b.close && b.close())); pending.clear(); }
      readers.forEach(R => { try { R.close(); } catch (e) { } }); readers.clear();
      // A failed or cancelled export lets go of the encoders (his PC has only a few hardware ones), stops the mixing and
      // throws away the half written file rather than leaving it open
      if (!ok) { stopper.abort(); try { if (venc && venc.state !== 'closed') venc.close(); } catch (e) { } if (aenc) aenc.close(); for (const s2 of [sink, wavSink]) if (s2 && s2.abort) await s2.abort(); }
    }
  }
  // The mix on its own, as a WAV
  async function wavOnly(cfg, look, t0, t1, o = {}) {
    const sink = o.wavSink || blobWav(); let frames = 0; await sink.write(CutAudio.wavHeader(0));
    await CutAudio.mix(cfg, look, t0, t1, { signal: o.signal, onBlock: async pl => { await sink.write(CutAudio.wavBlock(pl)); frames += pl[0].length; o.onProgress && o.onProgress(frames / CutAudio.SR / Math.max(0.01, t1 - t0), 'Mixing the sound…'); } });
    if (sink.patch) await sink.patch(0, CutAudio.wavHeader(frames)); await sink.close(); return sink.blob ? await sink.blob('audio/wav') : null;
  }
  function blobWav() { const s = MP4Out.blobSink(); return s; }
  // One frame at full quality as a PNG (for thumbnails), with every footage frame exact
  async function still(cfg, look, t, res) {
    if (typeof PatterIntro !== 'undefined') await PatterIntro.ready();
    if (document.fonts) await document.fonts.ready;
    const Vw = Layers.wrap(Video), base = E.dims(look.format), scale = (RES[res] || base.H) / (look.format === '9:16' ? base.W : base.H), W = Math.round(base.W * scale), H = Math.round(base.H * scale);
    const lookX = Object.assign({}, look, { preview: false, paused: true }), images = new Map(); for (const id of Video.imagesUsed(cfg)) images.set(id, await CutMedia.bitmap(id));
    if (typeof Media !== 'undefined' && Video.mediaFor) { await Media.ensure(Video.mediaFor(cfg)); await Media.prepare(Video.mediaAt(cfg, t, lookX)); }
    const fr = new Map(), readers = []; try { for (const f of Video.framesAt(cfg, lookX, t)) { const R = await CutMedia.videoReader(f.asset); readers.push(R); fr.set(f.id, { img: await R.frame(f.src), rot: R.rot || 0 }); }
      const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.setTransform(scale, 0, 0, scale, 0, 0);
      Vw.draw(g, t, cfg, Object.assign({}, lookX, { cutEnv: { frames: fr, images, k: scale, fps: 30 } }), base.W, base.H);
      return c.convertToBlob ? await c.convertToBlob({ type: 'image/png' }) : await new Promise(r => c.toBlob(r, 'image/png')); }
    finally { readers.forEach(R => { try { R.close(); } catch (e) { } }); }
  }
  function report(R, x) {
    const end = performance.now(), tot = (end - R.t) / 1000, loop = ((R.loopEnd || end) - (R.loopStart || R.t)) / 1000, s1 = v => (v / 1000).toFixed(1) + ' s', pc = v => Math.round(v / 1000 / Math.max(0.01, loop) * 100) + '%';
    const L = ['Patter Studio export report', 'App ' + (window.PATTER_APP_VERSION || '?') + ', ' + new Date().toLocaleString('en-GB'),
      x.kind + ' ' + x.W + ' x ' + x.H + ' at ' + x.fps + ' fps, ' + x.dur.toFixed(1) + ' s of video, ' + x.n + ' frames' + (x.quality ? ', quality ' + x.quality : '') + (x.toDisk ? ', straight to disk' : ''),
      'Video ' + x.codec + (x.lat ? ' ' + x.lat : '') + ', sound ' + x.audio + (x.bytes ? ', ' + (x.bytes / 1e6).toFixed(1) + ' MB' : ''), 'Helpers ' + x.helpers + ' of ' + x.cores + ' cores', ...(x.bench ? ['Encoder test: ' + x.bench.join(', ')] : []),
      'Total ' + tot.toFixed(1) + ' s (' + (x.dur / tot).toFixed(2) + 'x real time, ' + (x.n / Math.max(0.01, loop)).toFixed(1) + ' frames a second while rendering)', '', 'Before rendering:'];
    R.steps.forEach(([k, ms]) => L.push('  ' + k + ': ' + s1(ms)));
    L.push('', 'Rendering ' + loop.toFixed(1) + ' s:', '  waiting for helpers: ' + s1(R.helperWait) + ' (' + pc(R.helperWait) + ')', '  drawn on the page (footage, intro): ' + s1(R.pageDraw) + ' (' + pc(R.pageDraw) + '), of which reading footage ' + s1(R.footage),
      '  handing frames to the encoder: ' + s1(R.frameMake) + ', waiting for the encoder: ' + s1(R.encodeWait) + ' (' + pc(R.encodeWait) + ')', '  finishing (sound, writing the file): ' + s1(end - (R.loopEnd || end)), '', 'By part of the video (frames, where drawn, time each: drawing for page frames, waiting for helper frames):');
    [...R.parts.entries()].sort((a, b) => b[1].ms - a[1].ms).forEach(([k, e]) => L.push('  ' + k + ': ' + e.n + ' frames (' + (e.helper ? e.helper + ' helpers' : '') + (e.helper && e.page ? ', ' : '') + (e.page ? e.page + ' page' : '') + '), ' + (e.ms / e.n).toFixed(0) + ' ms each, ' + s1(e.ms) + ' in all'));
    return L.join('\n'); }
  return { report: () => lastReport, run, wavOnly, still, pickVideo, blurN, RES, QUAL };
})();
