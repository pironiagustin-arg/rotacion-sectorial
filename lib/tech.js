// Score técnico (0-100, estilo Minervini) a partir de cierres diarios (≥ 260) y del S&P 500 en las mismas fechas.
// Lo usan la ficha (/api/fundamentals?detail=1) y el ranking diario (scripts/breadth.mjs).
const rd = (x, d = 1) => (x == null || !isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function rsi(c, k = 14) {
  if (c.length <= k + 1) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= k; i++) { const d = c[i] - c[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= k; l /= k;
  for (let i = k + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (k - 1) + Math.max(d, 0)) / k; l = (l * (k - 1) + Math.max(-d, 0)) / k; }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
export function ema(c, k) { const a = 2 / (k + 1); let e = c.slice(0, k).reduce((x, y) => x + y, 0) / k; for (let i = k; i < c.length; i++) e = c[i] * a + e * (1 - a); return e; }
// Línea de fuerza relativa (precio / S&P 500): nivel vs su media de 50 ruedas y pendiente de 1 y 3 meses.
// Cuadrante estilo RRG: líder (fuerte y mejorando), mejorando (todavía débil pero dando vuelta), debilitándose, rezagada.
export function rsLine(c, spy) {
  if (!spy?.length || spy.length !== c.length || c.length < 70) return null;
  const r = c.map((v, i) => v / spy[i]), n = r.length, last = r[n - 1];
  const avg = (k, end = n) => r.slice(end - k, end).reduce((a, b) => a + b, 0) / k;
  const lvl = (last / avg(126) - 1) * 100;                   // >0: RS sobre su media de 6 meses (fuerte)
  const rs1m = (last / r[n - 22] - 1) * 100, rs3m = (last / r[n - 64] - 1) * 100;
  const mom = (last / r[n - 16] - 1) * 100; // cambio de la línea RS en 3 semanas (lo que se muestra y define el giro)
  const y = r.slice(-252), rsHi = last >= Math.max(...y) * 0.98;   // línea RS en zona de máximos de 1 año
  const quad = lvl >= 0 ? (mom >= 0 ? "lead" : "weak") : mom >= 0 ? "impr" : "lag";
  return { lvl, mom, rs3w: mom, rs1m, rs3m, rsHi, quad };
}
export function techScore(c, spy) {
  const n = c.length, last = c[n - 1];
  if (n < 260) return null;
  const sma = (k, end = n) => c.slice(end - k, end).reduce((a, b) => a + b, 0) / k;
  const m50 = sma(50), m150 = sma(150), m200 = sma(200), m200p = sma(200, n - 21);
  const checks = [[last > m50, "Precio sobre la media de 50"], [last > m150, "Precio sobre la media de 150"], [last > m200, "Precio sobre la media de 200"], [m50 > m150 && m150 > m200, "Medias ordenadas 50 > 150 > 200"], [m200 > m200p, "Media de 200 subiendo (1 mes)"]];
  const trend = checks.filter(([v]) => v).length * 4;
  // Fuerza (20): rendimiento ponderado 3-12 meses contra el S&P 500 (nivel)
  const ret = (a, k) => (a.length > k && a[a.length - 1 - k] ? a[a.length - 1] / a[a.length - 1 - k] - 1 : 0);
  const wr = (a) => 0.4 * ret(a, 63) + 0.2 * ret(a, 126) + 0.2 * ret(a, 189) + 0.2 * ret(a, 252);
  const rsDiff = (wr(c) - (spy?.length ? wr(spy) : 0)) * 100;
  const rs = clamp(((rsDiff + 10) / 50) * 20, 0, 20);
  // Mejora (25): la línea de fuerza relativa sube en 1 y 3 meses y está en máximos
  const L = rsLine(c, spy);
  // "Fuerte" exige las dos cosas: línea RS sobre su media de 6 meses y ganarle al S&P en 3-12 meses (si no, un rebote corto parece líder)
  if (L) { const strong = L.lvl >= 0 && rsDiff >= 0; L.quad = strong ? (L.mom >= 0 ? "lead" : "weak") : L.mom >= 0 ? "impr" : "lag"; }
  const impr = L ? clamp(((L.rs1m + 2) / 17) * 12, 0, 12) + clamp(((L.rs3m + 4) / 34) * 8, 0, 8) + (L.rsHi ? 5 : 0) : 0;
  // Contracción (15): volatilidad y rango achicándose, solo vale con tendencia (una acción muerta también se comprime)
  const lr = c.slice(-61).map((v, i, a) => (i ? Math.log(v / a[i - 1]) : null)).slice(1);
  const sd = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  const volR = sd(lr.slice(-10)) / (sd(lr) || 1);
  const rng = (k) => { const a = c.slice(-k); return (Math.max(...a) / Math.min(...a) - 1) * 100; };
  const rngR = rng(15) / (rng(60) || 1);
  const contr = (clamp(((1.2 - volR) / 0.7) * 8, 0, 8) + clamp(((0.8 - rngR) / 0.6) * 7, 0, 7)) * (trend >= 12 ? 1 : trend / 20);
  // Setup (20): cerca del máximo de 52 semanas, lejos del mínimo y SIN estar estirada sobre la media de 50
  const y = c.slice(-252), hi = Math.max(...y), lo = Math.min(...y), fromHi = (last / hi - 1) * 100, fromLo = (last / lo - 1) * 100;
  const s50 = (last / m50 - 1) * 100;
  const ext = s50 > 30 ? 0 : s50 > 12 ? ((30 - s50) / 18) * 7 : s50 >= -3 ? 7 : clamp(((s50 + 12) / 9) * 7, 0, 7);
  const setup = clamp(((20 + fromHi) / 20) * 8, 0, 8) + clamp((fromLo / 30) * 5, 0, 5) + ext;
  return {
    score: Math.round(trend + rs + impr + contr + setup), trend, rs: rd(rs), impr: rd(impr), contr: rd(contr), setup: rd(setup),
    checks: checks.map(([v, l]) => [!!v, l]), rsDiff: rd(rsDiff), volR: rd(volR, 2), rngR: rd(rngR, 2),
    rs3w: rd(L?.rs3w), rs1m: rd(L?.rs1m), rs3m: rd(L?.rs3m), rsHi: !!L?.rsHi, quad: L?.quad || null, lvl: rd(L?.lvl), mom: rd(L?.mom, 2), ext: s50 > 25,
    hi: rd(hi, 2), lo: rd(lo, 2), pos: rd(((last - lo) / (hi - lo || 1)) * 100, 0), fromHi: rd(fromHi), fromLo: rd(fromLo),
    m50: rd(m50, 2), m150: rd(m150, 2), m200: rd(m200, 2), rsi: rd(rsi(c.slice(-120))), e200: rd((last / ema(c, 200) - 1) * 100), s50: rd(s50),
  };
}

// ---------- Setup "compresión entre techo bajista y AVWAP, ruptura con volumen" ----------
// Lateralización después de una suba: máximos cada vez más bajos (techo bajista) y piso en el VWAP anclado
// al mínimo de los últimos 6 meses. El rango se achica y el volumen se seca; la señal es romper el techo
// con volumen y con el precio sobre las EMA 20, 50 y 200.
export function coilSetup({ h, l, c, v }) {
  const n = c.length; if (n < 210 || !v?.length) return null;
  const last = c[n - 1], tp = c.map((x, i) => (h[i] + l[i] + x) / 3);
  const e = (k) => ema(c, k), e20 = e(20), e50 = e(50), e200 = e(200);
  const e200p = ema(c.slice(0, n - 20), 200);
  // AVWAP anclado al mínimo de los últimos 126 días
  let a = n - 126; for (let i = n - 126; i < n; i++) if (l[i] < l[a]) a = i;
  let pv = 0, vv = 0; for (let i = a; i < n; i++) { pv += tp[i] * (v[i] || 0); vv += v[i] || 0; }
  const avwap = vv ? pv / vv : null; if (!avwap) return null;
  // Techo bajista: máximos pivote (±3 ruedas) de las últimas 60 ruedas, ajuste lineal
  const W = 60, piv = [];
  for (let i = n - W; i < n - 3; i++) { let ok = true; for (let j = i - 3; j <= i + 3; j++) if (j !== i && h[j] > h[i]) { ok = false; break; } if (ok) piv.push([i, h[i]]); }
  if (piv.length < 2) return null;
  const mx = piv.reduce((s, p) => s + p[0], 0) / piv.length, my = piv.reduce((s, p) => s + p[1], 0) / piv.length;
  const sl = piv.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / (piv.reduce((s, p) => s + (p[0] - mx) ** 2, 0) || 1);
  const ceilAt = (i) => my + sl * (i - mx);
  const ceil = ceilAt(n - 1), ceilP = ceilAt(n - 21);
  const slopePct = (sl / my) * 100 * 20;                  // % que baja el techo cada 20 ruedas
  // Previa: suba antes de la lateralización (precio 60 ruedas atrás vs 120 ruedas atrás)
  const priorUp = (c[n - W] / c[n - W - 60] - 1) * 100;
  const width = ((ceil - avwap) / last) * 100, widthP = ((ceilP - avwap) / c[n - 21]) * 100;
  const avg = (arr, k, end = n) => arr.slice(end - k, end).reduce((s, x) => s + (x || 0), 0) / k;
  const vol50 = avg(v, 50, n - 1), volR = v[n - 1] / (vol50 || 1), dry = avg(v, 10, n - 1) / (vol50 || 1);
  const overEmas = last > e20 && last > e50 && last > e200, e200up = e200 > e200p;
  const base = slopePct <= 0.5 && last >= avwap * 0.98 && width > 0 && e200up && last > e200 && priorUp > 10;
  if (!base) return null;
  let state; const vMax3 = Math.max(v[n - 1], v[n - 2], v[n - 3]) / (vol50 || 1);
  if (last > ceil) {
    // Ruptura reciente (en las últimas 3 ruedas cruzó el techo) y todavía cerca: si no, ya pasó
    const fresh = [2, 3, 4].some((k) => c[n - k] <= ceilAt(n - k) * 1.005) && last <= ceil * 1.06;
    if (!fresh) return null;
    state = vMax3 >= 1.4 && overEmas ? "breakout" : "weak";
  } else state = width <= 12 && width < widthP ? "coil" : "base";
  return { state, ceil: rd(ceil, 2), avwap: rd(avwap, 2), width: rd(width), widthP: rd(widthP), toCeil: rd((ceil / last - 1) * 100), volR: rd(volR, 2), vol3: rd(vMax3, 2), dry: rd(dry, 2), overEmas, slope: rd(slopePct), e20: rd(e20, 2), e50: rd(e50, 2), e200: rd(e200, 2), priorUp: rd(priorUp) };
}

// =====================================================================================================
// ESTRATEGIA ÚNICA: "Tendencia + fuerza relativa + volumen, comprando en el gatillo"
// 5 condiciones por acción (la 6ª, sector fuerte, se evalúa con los datos de sectores):
//  1. Tendencia diaria: EMA20 > EMA50 > EMA200, precio sobre la EMA50 y EMA200 subiendo.
//  2. Tendencia semanal: cierre semanal sobre EMA20s, EMA20s > EMA50s y sobre EMA200s.
//  3. Fuerza relativa: la línea precio ÷ S&P 500 está sobre su promedio de 6 meses y subió en 3 semanas.
//  4. Momentum: MACD diario sobre su señal y RSI entre 45 y 70 (alcista, sin sobrecompra).
//  5. Volumen: en 50 ruedas, más volumen en días de suba que de baja (acumulación).
// Gatillo: ruptura del máximo de 20 ruedas con volumen ≥1,4x, o rebote en la EMA20/50 que supera el máximo previo.
// =====================================================================================================
export function emaArr(c, k) { const a = 2 / (k + 1), o = new Array(c.length).fill(null); if (c.length < k) return o; let e = c.slice(0, k).reduce((x, y) => x + y, 0) / k; o[k - 1] = e; for (let i = k; i < c.length; i++) { e = c[i] * a + e * (1 - a); o[i] = e; } return o; }
export function macd(c) { const a = emaArr(c, 12), b = emaArr(c, 26), line = c.map((_, i) => (a[i] != null && b[i] != null ? a[i] - b[i] : null)); const st = line.findIndex((x) => x != null); const sg = emaArr(line.slice(st), 9); return { line, sig: [...new Array(st).fill(null), ...sg] }; }
export function weekly({ d, c }) {
  const out = []; let key = null;
  d.forEach((ds, i) => { const t = new Date(ds + "T12:00:00Z"), mon = new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); if (mon !== key) { out.push(c[i]); key = mon; } else out[out.length - 1] = c[i]; });
  return out;
}
export function strategy({ d, h, l, c, v }, spy) {
  const n = c.length; if (n < 260 || !spy || spy.length !== n) return null;
  const last = c[n - 1];
  const E20 = emaArr(c, 20), E50 = emaArr(c, 50), E200 = emaArr(c, 200);
  const e20 = E20[n - 1], e50 = E50[n - 1], e200 = E200[n - 1];
  // 1. Tendencia diaria
  const trendD = e20 > e50 && e50 > e200 && last > e50 && e200 > E200[n - 21];
  // 2. Tendencia semanal
  const w = weekly({ d, c }), W20 = ema(w, 20), W50 = ema(w, 50), W200 = w.length >= 200 ? ema(w, 200) : null, cw = w.at(-1);
  const trendW = cw > W20 && W20 > W50 && (W200 == null || cw > W200);
  // 3. Fuerza relativa
  const L = rsLine(c, spy);
  const rs = !!L && L.lvl >= 0 && L.mom >= 0;
  // 4. Momentum
  const M = macd(c), mL = M.line[n - 1], mS = M.sig[n - 1], R = rsi(c.slice(-120));
  const mom = mL > mS && R >= 45 && R <= 70;
  // 5. Volumen: acumulación (volumen de días de suba / días de baja, 50 ruedas)
  let up = 0, dn = 0; for (let i = n - 50; i < n; i++) { if (c[i] > c[i - 1]) up += v[i] || 0; else if (c[i] < c[i - 1]) dn += v[i] || 0; }
  const ud = dn ? up / dn : 2, vol = ud >= 1;
  const avg50 = v.slice(n - 51, n - 1).reduce((a, b) => a + (b || 0), 0) / 50, volR = (v[n - 1] || 0) / (avg50 || 1);
  // Gatillo
  const hi20 = Math.max(...h.slice(n - 21, n - 1)), lo5 = Math.min(...l.slice(n - 5));
  const breakout = last > hi20 && volR >= 1.4;
  const touched = Math.min(l[n - 1], l[n - 2], l[n - 3]);
  const bounce = (touched <= e20 * 1.01 || touched <= e50 * 1.01) && last > e20 && last > h[n - 2] && last > c[n - 2];
  const ext = (last / e20 - 1) * 100 > 8 || R > 70;
  const pivot = Math.max(...h.slice(n - 10));                         // gatillo pendiente: cerrar arriba del máximo de 10 ruedas
  const stop = Math.min(lo5, e20) * 0.99, risk = (1 - stop / last) * 100; // debajo del mínimo de 5 ruedas o de la EMA20 (el más bajo)
  const pillars = { trendD, trendW, rs, mom, vol }, nOk = Object.values(pillars).filter(Boolean).length;
  const trig = breakout ? "breakout" : bounce ? "bounce" : null;
  // Con las 5 condiciones: si está estirada o el stop queda a más de 8%, se espera un retroceso
  const why = nOk < 5 ? null : ext ? "estirada" : risk > 8 ? "stop lejos" : null;
  const sig = nOk === 5 ? (why ? "wait" : trig ? "buy" : "ready") : nOk === 4 ? "near" : "no";
  return {
    sig, nOk, pillars, trig, ext, why,
    px: rd(last, 2), e20: rd(e20, 2), e50: rd(e50, 2), e200: rd(e200, 2), w20: rd(W20, 2), w50: rd(W50, 2), w200: rd(W200, 2), cw: rd(cw, 2),
    rsi: rd(R), macd: rd(mL, 3), macdSig: rd(mS, 3), ud: rd(ud, 2), volR: rd(volR, 2),
    rsLvl: rd(L?.lvl), rs3w: rd(L?.rs3w), quad: L?.quad || null,
    pivot: rd(pivot, 2), toPivot: rd((pivot / last - 1) * 100), stop: rd(stop, 2), risk: rd(risk), d20: rd((last / e20 - 1) * 100),
  };
}

// =====================================================================================================
// ALERTAS TÉCNICAS (diario y semanal): EMA200 rebote/cruce, cruces de MACD, RSI semanal vs su SMA14
// =====================================================================================================
export function rsiArr(c, k = 14) {
  const o = new Array(c.length).fill(null); if (c.length <= k + 1) return o;
  let g = 0, l = 0; for (let i = 1; i <= k; i++) { const d = c[i] - c[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= k; l /= k; o[k] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = k + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (k - 1) + Math.max(d, 0)) / k; l = (l * (k - 1) + Math.max(-d, 0)) / k; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
  return o;
}
export function weeklyBars({ d, h, l, c, v }) {
  const W = { d: [], h: [], l: [], c: [], v: [] }; let key = null;
  d.forEach((ds, i) => { const t = new Date(ds + "T12:00:00Z"), mon = new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
    if (mon !== key) { W.d.push(mon); W.h.push(h[i]); W.l.push(l[i]); W.c.push(c[i]); W.v.push(v[i] || 0); key = mon; }
    else { const k = W.c.length - 1; W.h[k] = Math.max(W.h[k], h[i]); W.l[k] = Math.min(W.l[k], l[i]); W.c[k] = c[i]; W.v[k] += v[i] || 0; } });
  return W;
}
// EMA200: "cruce" = cerró arriba después de estar debajo; "rebote" = venía arriba, tocó la EMA200 (±1%) y siguió arriba.
// win = barras hacia atrás donde se busca el evento. Devuelve barras desde el contacto, clímax de volumen y cuándo fue la vez anterior.
function ema200Event({ h, l, c, v }, win) {
  const n = c.length, E = emaArr(c, 200); if (n < 230 || E[n - 1] == null || c[n - 1] <= E[n - 1]) return null;
  const avgV = (i) => { const a = v.slice(Math.max(0, i - 50), i); return a.reduce((x, y) => x + (y || 0), 0) / (a.length || 1); };
  let ev = null;
  for (let i = n - 1; i >= n - win && !ev; i--) {
    if (E[i - 1] == null) break;
    if (c[i - 1] < E[i - 1] && c[i] > E[i]) ev = { type: "cross", i };
    else if (l[i] <= E[i] * 1.01 && c[i] >= E[i] * 0.995) { let above = true; for (let j = i - 10; j < i; j++) if (c[j] < E[j]) { above = false; break; } if (above) ev = { type: "bounce", i }; }
  }
  if (!ev) return null;
  // la vez anterior que pasó lo mismo (más de 10 barras antes)
  let prev = null;
  for (let j = ev.i - 10; j > 200 && prev == null; j--) {
    if (ev.type === "cross" ? c[j - 1] < E[j - 1] && c[j] > E[j] : l[j] <= E[j] * 1.01 && c[j] >= E[j] * 0.995) prev = j;
  }
  return { type: ev.type, ago: n - 1 - ev.i, climax: rd(v[ev.i] / (avgV(ev.i) || 1), 1), prevAgo: prev == null ? null : n - 1 - prev, dist: rd((c[n - 1] / E[n - 1] - 1) * 100) };
}
// MACD: "up" = cruza al alza su señal estando bajo cero; "down" = cruza a la baja estando sobre cero
function macdEvent(c, win) {
  const M = macd(c), n = c.length;
  for (let i = n - 1; i >= n - win; i--) {
    const a0 = M.line[i - 1], s0 = M.sig[i - 1], a1 = M.line[i], s1 = M.sig[i]; if (a0 == null || s0 == null) return null;
    if (a0 < s0 && a1 >= s1 && a1 < 0) return { type: "up", ago: n - 1 - i, macd: rd(M.line[n - 1], 2), sig: rd(M.sig[n - 1], 2) };
    if (a0 > s0 && a1 <= s1 && a1 > 0) return { type: "down", ago: n - 1 - i, macd: rd(M.line[n - 1], 2), sig: rd(M.sig[n - 1], 2) };
  }
  return null;
}
// RSI semanal cruzando su media de 14 semanas
function rsiEvent(c, win) {
  const R = rsiArr(c), n = c.length, S = R.map((_, i) => (i >= 27 && R[i - 13] != null ? R.slice(i - 13, i + 1).reduce((a, b) => a + b, 0) / 14 : null));
  for (let i = n - 1; i >= n - win; i--) {
    if (S[i - 1] == null) return null;
    if (R[i - 1] < S[i - 1] && R[i] >= S[i]) return { type: "up", ago: n - 1 - i, rsi: rd(R[n - 1]), sma: rd(S[n - 1]) };
    if (R[i - 1] > S[i - 1] && R[i] <= S[i]) return { type: "down", ago: n - 1 - i, rsi: rd(R[n - 1]), sma: rd(S[n - 1]) };
  }
  return null;
}
export function alerts(bars) {
  const W = weeklyBars(bars);
  const o = { d: { ema: ema200Event(bars, 5), macd: macdEvent(bars.c, 3) }, w: { ema: ema200Event(W, 2), macd: macdEvent(W.c, 3), rsi: rsiEvent(W.c, 2) } };
  // 52 semanas
  const n = bars.c.length, hi = Math.max(...bars.h.slice(-252));
  o.fromHi = rd((bars.c[n - 1] / hi - 1) * 100);
  const clean = (x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v));
  o.d = clean(o.d); o.w = clean(o.w);
  return o;
}
