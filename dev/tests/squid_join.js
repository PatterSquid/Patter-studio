/* Where the squid's arms join his body, followed 240 times a second through the whole intro (runjs: tests/runjs.py
   tests/squid_join.js). The outline of each arm with its joining curves (Squid._back) is compared with the one a
   moment before, near the shoulder only and only where it shows (outside his body): a step far bigger than the steps
   either side of it is a join that pops.
   Says the biggest step and lists any pops. */
async (arg) => { await Intro.ready(); await Squid.ready(); const B = IntroScenes.B, HZ = 240, N = Math.ceil(B.end * HZ), NEAR = (arg && arg.near) || 60, out = { pops: [], worst: {} };
  const dseg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0; return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
  const dist = (A, Bp, r) => { let m = 0; for (const p of A) { if (Math.hypot(p[0] - r[0], p[1] - r[1]) > NEAR) continue; let d = 1e9; for (let i = 0; i < Bp.length; i++) d = Math.min(d, dseg(p, Bp[i], Bp[(i + 1) % Bp.length])); m = Math.max(m, d); } return m; };
  for (const side of [-1, 1]) { const d = new Float64Array(N); let prev = null;
    for (let i = 0; i < N; i++) { const P = IntroScenes._pose(i / HZ), all = Squid._back(P, side), r = Squid._root(P, side), inn = Squid._in(P, side, all), poly = all.filter((p, k) => !inn[k]); if (prev && poly.length && prev.out.length) d[i] = Math.max(dist(poly, prev.all, r), dist(prev.out, all, r)); prev = { all, out: poly }; }
    let w = 0, wi = 0; for (let i = 3; i < N - 3; i++) { if (d[i] > w) { w = d[i]; wi = i; } const nb = Math.max(d[i - 2], d[i - 1], d[i + 1], d[i + 2]); if (d[i] > 1.2 && d[i] > 3 * nb + 0.6) out.pops.push({ side: side < 0 ? 'left' : 'right', t: +(i / HZ).toFixed(3), step: +d[i].toFixed(2), beside: +nb.toFixed(2) }); }
    out.worst[side < 0 ? 'left' : 'right'] = { step: +w.toFixed(2), t: +(wi / HZ).toFixed(3) }; }
  return out; }
