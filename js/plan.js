// Planificación a futuro de carteras: supuestos de rendimiento esperado, optimizador por condiciones y proyección Monte Carlo
// con aportes periódicos y una reserva de liquidez que se invierte cuando el mercado cae (gestión de oportunidades).
//
// Rendimiento esperado (hacia adelante, no histórico):
// - Bonos soberanos argentinos: su TIR de hoy (lo que rinden si se cobran todos los pagos).
// - ETFs de bonos: su rendimiento actual.
// - Acciones, ETFs de acciones y commodities: tasa libre de riesgo (bono a 10 años de EE.UU.) + beta × prima de riesgo (CAPM).
// - Liquidez: 0%.
// El riesgo (volatilidad y correlaciones) sale de los últimos 5 años de precios mensuales.

// ---------- series ----------
export function monthly(map) {
  const out = new Map(); if (!map) return out;
  for (const [d, v] of map) if (v > 0) out.set(d.slice(0, 7), v); // queda el último precio de cada mes
  return out;
}
const rets = (m) => { const k = [...m.keys()].sort(), r = new Map(); for (let i = 1; i < k.length; i++) r.set(k[i], m.get(k[i]) / m.get(k[i - 1]) - 1); return r; };

// est: { syms, mu (anual, compuesto), vol, beta, cov (anual) }
export function estimate(syms, series, { rf = 4.3, erp = 4.5, fixed = {} } = {}) {
  const R = syms.map((s) => (series[s] ? rets(monthly(series[s])) : new Map()));
  const all = [...new Set(R.flatMap((r) => [...r.keys()]))].sort().slice(-60);
  const bench = series.__SPY ? rets(monthly(series.__SPY)) : null;
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const cov2 = (a, b) => { const ks = all.filter((k) => a.has(k) && b.has(k)); if (ks.length < 18) return null; const x = ks.map((k) => a.get(k)), y = ks.map((k) => b.get(k)), mx = mean(x), my = mean(y); return (x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / (ks.length - 1)) * 12; };
  const n = syms.length, cov = Array.from({ length: n }, () => Array(n).fill(0)), vol = [], beta = [], mu = [];
  for (let i = 0; i < n; i++) { const v = cov2(R[i], R[i]); cov[i][i] = v ?? 0; vol.push(Math.sqrt(Math.max(0, v ?? 0)) * 100); }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const c = cov2(R[i], R[j]), lim = Math.sqrt(cov[i][i] * cov[j][j]);
    cov[i][j] = cov[j][i] = c == null ? 0 : Math.max(-lim, Math.min(lim, c)) * 0.85; // contracción hacia 0: correlaciones más estables
  }
  const vb = bench ? cov2(bench, bench) : null;
  for (let i = 0; i < n; i++) {
    const s = syms[i], b = bench && vb ? (cov2(R[i], bench) ?? 0) / vb : 1; beta.push(b);
    mu.push(fixed[s] != null ? fixed[s] : rf + Math.max(0, Math.min(2, b)) * erp);
  }
  return { syms, mu, vol, beta, cov };
}
export function portStats(w, est) {
  const n = w.length; let m = 0, v = 0;
  for (let i = 0; i < n; i++) { m += w[i] * est.mu[i]; for (let j = 0; j < n; j++) v += w[i] * w[j] * est.cov[i][j]; }
  const vol = Math.sqrt(Math.max(0, v)) * 100;
  return { mu: m, vol, worst: (Math.exp(Math.log(1 + m / 100) - 1.645 * (vol / 100)) - 1) * 100 }; // año malo: 1 de cada 20
}

// ---------- optimizador: máximo rendimiento esperado con la caída tolerada ----------
function project(v, lo, hi) { // proyecta sobre {sum = 1, lo <= w <= hi}
  let a = -10, b = 10; const f = (t) => v.reduce((s, x, i) => s + Math.min(hi[i], Math.max(lo[i], x - t)), 0);
  for (let k = 0; k < 80; k++) { const t = (a + b) / 2; if (f(t) > 1) a = t; else b = t; }
  const t = (a + b) / 2; return v.map((x, i) => Math.min(hi[i], Math.max(lo[i], x - t)));
}
// groups: [{ idx, cap }] = tope para la suma de un grupo; mins: [{ idx, min }] = piso (ej. núcleo de índices amplios).
// Gradiente proyectado acelerado (FISTA) sobre U = w·mu − λ/2 w'Σw − penalidades de grupo.
function solve(est, lam, lo, hi, groups = [], mins = []) {
  const n = est.mu.length, mu = est.mu.map((x) => x / 100), C = est.cov, PEN = 60;
  const L = lam * Math.max(...C.map((r) => r.reduce((a, x) => a + Math.abs(x), 0))) + (groups.length || mins.length ? PEN * 2 : 0) + 1e-6, step = 1 / L;
  let w = project(Array(n).fill(1 / n), lo, hi), y = w.slice(), tk = 1;
  for (let it = 0; it < 1500; it++) {
    const g = mu.map((m, i) => m - lam * C[i].reduce((a, c, j) => a + c * y[j], 0));
    for (const gr of groups) { const sb = gr.idx.reduce((a, i) => a + y[i], 0); if (sb > gr.cap) for (const i of gr.idx) g[i] -= PEN * (sb - gr.cap); }
    for (const gr of mins) { const sb = gr.idx.reduce((a, i) => a + y[i], 0); if (sb < gr.min) for (const i of gr.idx) g[i] += PEN * (gr.min - sb); }
    const wn = project(y.map((x, i) => x + step * g[i]), lo, hi), tn = (1 + Math.sqrt(1 + 4 * tk * tk)) / 2;
    y = wn.map((x, i) => x + ((tk - 1) / tn) * (x - w[i])); y = project(y, lo, hi); w = wn; tk = tn;
  }
  return w;
}
// Ajuste final duro de los topes de grupo: lo que sobra pasa al activo del núcleo con más rendimiento esperado que tenga lugar
function enforce(w, est, hi, groups, core) {
  w = w.slice();
  for (const gr of groups) {
    const sb = gr.idx.reduce((a, i) => a + w[i], 0); if (sb <= gr.cap + 1e-6) continue;
    const k = gr.cap / sb; let extra = 0; for (const i of gr.idx) { extra += w[i] * (1 - k); w[i] *= k; }
    const dest = [...core].filter((i) => !gr.idx.includes(i)).sort((a, b) => est.mu[b] - est.mu[a]);
    for (const i of dest) { const room = hi[i] - w[i]; const add = Math.min(room, extra); w[i] += add; extra -= add; if (extra <= 1e-9) break; }
  }
  return w;
}
// opts: { maxLoss, minW, maxN, hi[] (tope por activo), cash: { idx, w }, groups, mins, core[] }
// La liquidez queda fija en la reserva pedida; solo sube si con el resto no se puede respetar la caída máxima.
export function optimize(est, opts) {
  const n = est.mu.length;
  const run = (active, relax = false) => {
    const lo = Array(n).fill(0), hi = opts.hi.map((x, i) => (active[i] ? x : 0));
    if (opts.cash) { lo[opts.cash.idx] = opts.cash.w; hi[opts.cash.idx] = relax ? 1 : opts.cash.w; }
    let best = null;
    for (const lam of [60, 40, 28, 20, 14, 10, 7, 5, 3.5, 2.5, 1.6, 1, 0.5]) {
      const w = enforce(solve(est, lam, lo, hi, opts.groups, opts.mins), est, hi, opts.groups || [], opts.core || []), st = portStats(w, est);
      if (st.worst >= -opts.maxLoss && (!best || st.mu > best.st.mu)) best = { w, st, lam };
    }
    if (!best && !relax && opts.cash) return run(active, true);
    return best || { w: solve(est, 150, lo, hi, opts.groups, opts.mins), lam: 150 };
  };
  let active = Array(n).fill(true), r = run(active);
  // pocas posiciones y ninguna muy chica: se queda con las más pesadas y vuelve a optimizar
  for (let pass = 0; pass < 2; pass++) {
    const order = r.w.map((x, i) => [x, i]).filter(([x, i]) => x >= opts.minW || (opts.cash && i === opts.cash.idx)).sort((a, b) => b[0] - a[0]);
    const keep = new Set(order.slice(0, opts.maxN).map(([, i]) => i)); if (opts.cash) keep.add(opts.cash.idx);
    active = active.map((_, i) => keep.has(i)); r = run(active);
  }
  // redondeo a % enteros que sumen 100
  const raw = r.w.map((x) => x * 100), fl = raw.map(Math.floor); let rest = 100 - fl.reduce((a, b) => a + b, 0);
  raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0 && raw[i] > 0.5) { fl[i]++; rest--; } });
  const w = fl.map((x) => x / 100);
  return { w, st: portStats(w, est) };
}

// ---------- Monte Carlo ----------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
// p: { mu, vol (de la parte invertida, % anual), cashW (0-1), initial, contrib, every (meses, 0 = sin aportes), years, trigger (% de caída), goal }
export function monteCarlo(p, { paths = 2000, seed = 7, useReserve = true } = {}) {
  const T = Math.round(p.years * 12), m = Math.log(1 + p.mu / 100) / 12, s = p.vol / 100 / Math.sqrt(12);
  const cw = useReserve ? p.cashW : 0, tot = Array.from({ length: T + 1 }, () => new Float64Array(paths));
  const R = rng(seed); let deploys = 0, reach = 0; const contributed = [];
  for (let k = 0; k < paths; k++) {
    let inv = p.initial * (1 - cw), res = p.initial * cw, idx = 1, peak = 1, armed = true; tot[0][k] = p.initial;
    for (let t = 1; t <= T; t++) {
      // retorno mensual con colas más gruesas que la normal (t de Student, 5 grados de libertad, misma volatilidad)
      const z = gauss(R), chi = [0, 0, 0, 0, 0].reduce((a) => a + gauss(R) ** 2, 0), tz = z / Math.sqrt(chi / 5) * Math.sqrt(3 / 5);
      const g = Math.exp(m + s * tz); inv *= g; idx *= g; // la mediana crece al rendimiento esperado
      if (idx >= peak) { peak = idx; armed = true; }
      if (p.every && t % p.every === 0) { res += p.contrib * cw; inv += p.contrib * (1 - cw); }
      if (useReserve && armed && res > 0 && idx / peak - 1 <= -p.trigger / 100) { inv += res; res = 0; armed = false; deploys++; }
      tot[t][k] = inv + res;
    }
    if (p.goal && tot[T][k] >= p.goal) reach++;
  }
  for (let t = 0; t <= T; t++) contributed.push(p.initial + (p.every ? Math.floor(t / p.every) * p.contrib : 0));
  const q = (arr, x) => { const a = Float64Array.from(arr).sort(); return a[Math.min(a.length - 1, Math.floor(x * (a.length - 1)))]; };
  const pct = tot.map((a) => ({ p10: q(a, 0.1), p25: q(a, 0.25), p50: q(a, 0.5), p75: q(a, 0.75), p90: q(a, 0.9) }));
  return { pct, contributed, deploysPerPath: deploys / paths, pGoal: p.goal ? reach / paths : null, T };
}
