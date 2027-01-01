/* The editor's sound effects: real recordings (dev/sfx, all CC0), built into the app as SFX_LIB. A clip that uses one carries
   its id (builtin-sfx-key), so a project opens with its effects on any computer: ensure() puts the sound into CutMedia. */
const Sfx = (() => {
  const LIB = typeof SFX_LIB !== 'undefined' ? SFX_LIB : {}, idOf = k => 'builtin-sfx-' + k, keyOf = id => { const m = /^builtin-sfx-(.+)$/.exec(String(id || '')); return m && LIB[m[1]] ? m[1] : null; }, busy = new Map();
  function file(k) { const f = LIB[k], b = atob(f.data), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new File([u], f.label + '.ogg', { type: 'audio/ogg' }); }
  function ensure(k) { const id = idOf(k); if (!LIB[k]) return Promise.resolve(null); if (CutMedia.info(id)) return Promise.resolve(id); if (!busy.has(id)) busy.set(id, CutMedia.importFile(file(k), null, { id, builtin: true }).then(m => m.id).finally(() => busy.delete(id))); return busy.get(id); }
  // every effect a video uses that this computer has not got yet
  function ensureAll(cfg) { const need = new Set(); ((cfg && cfg.tracks) || []).forEach(T => (T.items || []).forEach(it => { const k = keyOf(it.asset); if (k && !CutMedia.info(it.asset)) need.add(k); })); return Promise.all([...need].map(ensure)); }
  return { LIB, idOf, keyOf, ensure, ensureAll };
})();
