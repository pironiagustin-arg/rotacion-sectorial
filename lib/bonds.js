// Bonos soberanos argentinos en dólares (canje 2020): condiciones de emisión y cálculo de TIR, duration y paridad.
// Bonares (AL/AE, ley local) y Globales (GD, ley NY) tienen el mismo flujo; pagan 9 de enero y 9 de julio.
// Cupón: tasa anual sobre el valor residual, base 30/360. Precios en dólares MEP por 100 nominales originales.

// [desde (YYYY-MM-DD del cupón que se paga desde esa fecha), tasa anual %]
const STEP = {
  "29": [["2020-07-09", 1]],
  "30": [["2020-07-09", 0.125], ["2021-07-09", 0.5], ["2023-07-09", 0.75], ["2027-07-09", 1.75]],
  "35": [["2020-07-09", 0.125], ["2021-07-09", 1.125], ["2022-07-09", 1.5], ["2023-07-09", 3.625], ["2024-07-09", 4.125], ["2027-07-09", 4.75], ["2028-07-09", 5]],
  "38": [["2020-07-09", 0.125], ["2021-07-09", 2], ["2022-07-09", 3.875], ["2023-07-09", 4.25], ["2024-07-09", 5]],
  "41": [["2020-07-09", 0.125], ["2021-07-09", 2.5], ["2022-07-09", 3.5], ["2029-07-09", 4.875]],
  "46": [["2020-07-09", 0.125], ["2021-07-09", 1.125], ["2022-07-09", 1.5], ["2023-07-09", 3.625], ["2024-07-09", 4.125], ["2027-07-09", 4.375], ["2028-07-09", 5]],
};
// amortizaciones: [primera fecha, cantidad de cuotas semestrales, % por cuota] (+ cuota inicial especial del 2030)
const AMORT = {
  "29": { first: "2025-01-09", n: 10 },
  "30": { first: "2025-01-09", n: 12, pre: [["2024-07-09", 4]] },
  "35": { first: "2031-01-09", n: 10 },
  "38": { first: "2027-07-09", n: 22 },
  "41": { first: "2028-01-09", n: 28 },
  "46": { first: "2025-01-09", n: 44 },
};
export const SOV = [
  ["AL29", "29", "Bonar 2029", "local"], ["GD29", "29", "Global 2029", "NY"],
  ["AL30", "30", "Bonar 2030", "local"], ["GD30", "30", "Global 2030", "NY"],
  ["AL35", "35", "Bonar 2035", "local"], ["GD35", "35", "Global 2035", "NY"],
  ["AE38", "38", "Bonar 2038", "local"], ["GD38", "38", "Global 2038", "NY"],
  ["AL41", "41", "Bonar 2041", "local"], ["GD41", "41", "Global 2041", "NY"],
  ["GD46", "46", "Global 2046", "NY"],
];
const addM = (d, m) => { const x = new Date(d + "T12:00:00Z"); x.setUTCMonth(x.getUTCMonth() + m); return x.toISOString().slice(0, 10); };

// Flujo completo por 100 nominales originales: [{ d, int, amort, resid (antes del pago) }]
export function schedule(k) {
  const A = AMORT[k], am = new Map();
  for (const [d, p] of A.pre || []) am.set(d, p);
  const rest = 100 - (A.pre || []).reduce((a, [, p]) => a + p, 0);
  for (let i = 0; i < A.n; i++) am.set(addM(A.first, 6 * i), rest / A.n);
  const last = addM(A.first, 6 * (A.n - 1));
  const out = []; let resid = 100;
  for (let d = "2021-01-09"; d <= last; d = addM(d, 6)) {
    const prev = addM(d, -6), rate = [...STEP[k]].reverse().find(([f]) => prev >= f)?.[1] ?? STEP[k][0][1];
    const int = (resid * rate) / 100 / 2, a = am.get(d) || 0;
    out.push({ d, int, amort: a, resid, rate });
    resid -= a;
  }
  return out;
}
const days360 = (a, b) => { const [y1, m1, d1] = a.split("-").map(Number), [y2, m2, d2] = b.split("-").map(Number); return (y2 - y1) * 360 + (m2 - m1) * 30 + (Math.min(d2, 30) - Math.min(d1, 30)); };
const yf = (a, b) => (Date.parse(b) - Date.parse(a)) / (365.25 * 864e5);

// Métricas a una fecha de liquidación con precio limpio... (BYMA cotiza precio sucio por 100 VN originales)
export function metrics(k, price, settle = new Date().toISOString().slice(0, 10)) {
  const S = schedule(k), fut = S.filter((c) => c.d > settle); if (!fut.length || !(price > 0)) return null;
  const prev = S.filter((c) => c.d <= settle).at(-1), nx = fut[0];
  const resid = nx.resid, accr = (resid * nx.rate) / 100 * (days360(prev?.d || addM(nx.d, -6), settle) / 360);
  const flows = fut.map((c) => [yf(settle, c.d), c.int + c.amort]);
  // TIR efectiva anual por bisección
  const pv = (y) => flows.reduce((a, [t, f]) => a + f / Math.pow(1 + y, t), 0);
  let lo = -0.5, hi = 2; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (pv(m) > price) lo = m; else hi = m; }
  const y = (lo + hi) / 2, mac = flows.reduce((a, [t, f]) => a + (t * f) / Math.pow(1 + y, t), 0) / price;
  return {
    tir: y * 100, dur: mac, mdur: mac / (1 + y), resid, accr, tech: resid + accr, parity: (price / (resid + accr)) * 100,
    cy: ((resid * nx.rate) / 100 / price) * 100, next: nx.d, nextAmt: nx.int + nx.amort, rate: nx.rate,
    flows: fut.map((c) => ({ d: c.d, int: c.int, amort: c.amort, total: c.int + c.amort })), maturity: fut.at(-1).d,
  };
}

// ---------- Subsoberanos (provincias y CABA) ----------
// Condiciones de emisión de la ficha técnica de BYMA (prospecto/suplemento ante la CNV), tomadas de "Voluntad de pagAR".
// b: { issue, first?, mat, freq (meses), cpn: número o [[desde, tasa%]], am: [[fecha, % del VN original]] (vacío = bullet) }
const ev = (from, n, stepM) => Array.from({ length: n }, (_, i) => [addM(from, stepM * i), 100 / n]);
const pairs = (arr) => arr.flatMap(([yr, p]) => [[`${yr}-03-01`, p], [`${yr}-09-01`, p]]);
export const SUB_TERMS = {
  CO32: { issue: "2025-07-02", mat: "2032-07-02", freq: 6, cpn: 9.75, am: [["2030-07-02", 33], ["2031-07-02", 33], ["2032-07-02", 34]] },
  CO35: { issue: "2026-02-03", first: "2026-08-03", mat: "2035-02-03", freq: 6, cpn: 8.6, am: [["2033-02-03", 33], ["2034-02-03", 33], ["2035-02-03", 34]] },
  SFD34: { issue: "2025-12-11", mat: "2034-12-11", freq: 6, cpn: 8.1, am: [["2031-12-11", 25], ["2032-12-11", 25], ["2033-12-11", 25], ["2034-12-11", 25]] },
  NDG34: { issue: "2026-07-30", first: "2027-02-25", mat: "2034-08-25", freq: 6, cpn: 7.35, am: [["2032-08-25", 33], ["2033-08-25", 33], ["2034-08-25", 34]] },
  NDT25: { issue: "2020-10-27", mat: "2030-04-27", freq: 6, cpn: [["2020-10-27", 2.5], ["2021-10-27", 4.625], ["2022-10-27", 6.625], ["2023-10-27", 6.75], ["2024-10-27", 6.875]], am: ev("2024-04-27", 13, 6) },
  PUA36: { issue: "2026-04-29", first: "2026-07-29", mat: "2036-04-29", freq: 3, cpn: 9.45, am: ev("2029-07-29", 28, 3) },
  SJO35: { issue: "2026-10-01", mat: "2035-10-01", freq: 6, cpn: 9.55, am: [["2033-10-01", 33], ["2034-10-01", 33], ["2035-10-01", 34]] },
  PMM29: { issue: "2021-03-19", mat: "2029-03-19", freq: 6, cpn: [["2021-03-19", 4.25], ["2023-03-19", 5.75]], am: ev("2023-03-19", 13, 6) },
  BA37D: { issue: "2021-09-01", mat: "2037-09-01", freq: 6, cpn: [["2021-09-01", 3.9], ["2022-09-01", 5.25], ["2023-09-01", 6.375], ["2024-09-01", 6.625]], am: pairs([[2024, 1.83], [2025, 2.25], [2026, 2.9], [2027, 3.28], [2028, 3.47], [2029, 3.79], [2030, 3.08], [2031, 3.59], [2032, 3.77], [2033, 3.94], [2034, 4.2], [2035, 4.4], [2036, 4.67], [2037, 4.83]]) },
  BB37D: { issue: "2021-09-01", mat: "2037-09-01", freq: 6, cpn: [["2021-09-01", 3.5], ["2022-09-01", 4.5], ["2023-09-01", 5.5], ["2024-09-01", 5.875]], am: [["2028-09-01", 0.75], ["2029-03-01", 0.75], ["2029-09-01", 0.75], ["2030-03-01", 6.15], ["2030-09-01", 6.15], ...pairs([[2031, 6.35], [2032, 6.35], [2033, 6.35], [2034, 5.9], [2035, 5.9], [2036, 5.9]]), ["2037-03-01", 5.98], ["2037-09-01", 5.97]] },
  BDC33: { issue: "2025-11-26", first: "2026-05-26", mat: "2033-11-26", freq: 6, cpn: 7.8, am: [["2031-11-26", 33.33], ["2032-11-26", 33.33], ["2033-11-26", 33.34]] },
  BDC36: { issue: "2026-05-13", first: "2026-11-13", mat: "2036-05-13", freq: 6, cpn: 7.05, am: [["2034-05-13", 33.33], ["2035-05-13", 33.33], ["2036-05-13", 33.34]] },
  ERM33: { issue: "2026-03-04", first: "2026-09-04", mat: "2033-03-04", freq: 6, cpn: 9.55, am: [["2031-03-04", 33.33], ["2032-03-04", 33.33], ["2033-03-04", 33.34]] },
};
// [ticker, provincia, símbolo MEP en BYMA (null = se convierte el precio en pesos), símbolo en pesos, ley, garantía]
export const SUB = [
  ["BDC33", "CABA", null, "BDC33", "NY"], ["BDC36", "CABA", null, "BDC36", "Inglesa"],
  ["NDT25", "Neuquén", "NDT5D", "NDT25", "NY"], ["NDG34", "Neuquén", "NDG4D", "NDG34", "NY"],
  ["PMM29", "Mendoza", "PM29D", "PMM29", "NY"], ["PUA36", "Chubut", "PUA6D", "PUA36", "NY", "regalías"],
  ["SFD34", "Santa Fe", "SFD4D", "SFD34", "NY"], ["CO32", "Córdoba", "CO32D", "CO32", "NY"], ["CO35", "Córdoba", "CO35D", "CO35", "NY"],
  ["SJO35", "San Juan", "SJO5D", "SJO35", "NY"], ["ERM33", "Entre Ríos", "EM33D", "ERM33", "local"],
  ["BA37D", "Buenos Aires", "BA7DD", "BA37D", "NY"], ["BB37D", "Buenos Aires", "BB7DD", "BB37D", "NY"],
];
// Flujo genérico (30/360) por 100 VN originales
export function scheduleT(b) {
  const am = new Map(); for (const [d, p] of b.am?.length ? b.am : [[b.mat, 100]]) am.set(d, (am.get(d) || 0) + p);
  const rateAt = (d) => (typeof b.cpn === "number" ? b.cpn : [...b.cpn].reverse().find(([f]) => d >= f)?.[1] ?? b.cpn[0][1]);
  const out = []; let prev = b.issue, res = 100, k = b.first ? 0 : 1, anc = b.first || b.issue;
  for (let guard = 0; guard < 400 && res > 1e-9; guard++) {
    let d = addM(anc, b.freq * k++); if (d > b.mat) d = b.mat;
    const r = rateAt(prev), int = (res * r) / 100 * (days360(prev, d) / 360);
    let a = 0; for (const [f, p] of am) if (f > prev && f <= d) a += p; a = Math.min(a, res);
    out.push({ d, start: prev, int, amort: a, resid: res, rate: r }); res -= a; prev = d; if (d >= b.mat) break;
  }
  return out;
}
export function metricsT(b, price, settle = new Date().toISOString().slice(0, 10)) {
  const S = scheduleT(b), fut = S.filter((c) => c.d > settle); if (!fut.length || !(price > 0)) return null;
  const nx = fut[0], resid = nx.resid, accr = (resid * nx.rate) / 100 * (days360(nx.start, settle) / 360);
  const flows = fut.map((c) => [yf(settle, c.d), c.int + c.amort]);
  const pv = (y) => flows.reduce((a, [t, f]) => a + f / Math.pow(1 + y, t), 0);
  let lo = -0.5, hi = 3; for (let i = 0; i < 120; i++) { const m = (lo + hi) / 2; if (pv(m) > price) lo = m; else hi = m; }
  const y = (lo + hi) / 2, mac = flows.reduce((a, [t, f]) => a + (t * f) / Math.pow(1 + y, t), 0) / price;
  return {
    tir: y * 100, dur: mac, mdur: mac / (1 + y), resid, accr, tech: resid + accr, parity: (price / (resid + accr)) * 100,
    cy: ((resid * nx.rate) / 100 / price) * 100, next: nx.d, nextAmt: nx.int + nx.amort, rate: nx.rate,
    flows: fut.map((c) => ({ d: c.d, int: c.int, amort: c.amort, total: c.int + c.amort })), maturity: fut.at(-1).d,
  };
}
