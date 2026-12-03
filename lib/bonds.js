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
