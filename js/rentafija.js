// Renta fija: soberanos en dólares (TIR, duration, paridad, flujo), Lecaps/Boncaps y bonos de EE.UU.
import { SOV, metrics, SUB, SUB_TERMS, metricsT } from "/lib/bonds.js";
import { mountHelp } from "/js/help.js";
import { enBYMA } from "/js/cedears.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const n = (v, d = 2) => (v == null || !isFinite(v) ? "—" : (+v).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pc = (v, d = 1) => (v == null || !isFinite(v) ? "—" : `${n(v, d)}%`);
const dt = (s) => `${s.slice(8)}/${s.slice(5, 7)}/${s.slice(2, 4)}`;
const D = { sel: "GD30", amt: 10000 };
// Solo letras a tasa fija con tasa coherente (descarta datos rotos y bonos con cupón de plazo largo)
const okL = (a) => (a || []).filter((x) => x.temPorcentaje >= 0.8 && x.diasAlVencimiento > 0 && x.diasAlVencimiento <= 800);

// Gráfico de dispersión con etiquetas (curva de rendimientos)
// Recta logarítmica TIR = a + b·ln(duration) (forma típica de una curva de bonos)
function fitLog(pts) {
  const lx = pts.map((p) => Math.log(Math.max(0.05, p.x))), ys = pts.map((p) => p.y), my = ys.reduce((a, b) => a + b, 0) / ys.length, mx = lx.reduce((a, b) => a + b, 0) / lx.length;
  const b = lx.reduce((a, v, i) => a + (v - mx) * (ys[i] - my), 0) / (lx.reduce((a, v) => a + (v - mx) ** 2, 0) || 1); return { a: my - b * mx, b };
}
function scatter(el, pts, { xl, yl, xf = (v) => n(v, 1), yf = (v) => n(v, 1) + "%", fit = true, ref = null, refLabel = "" }) {
  const W = Math.max(320, el.clientWidth), H = 300, L = 44, R = 18, T = 14, B = 34, pw = W - L - R, ph = H - T - B;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); const px = (x1 - x0) * 0.08 || 1, py = (y1 - y0) * 0.15 || 1;
  x0 = Math.max(0, x0 - px); x1 += px; y0 -= py; y1 += py;
  const X = (v) => L + ((v - x0) / (x1 - x0)) * pw, Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * ph;
  let g = "";
  for (let k = 0; k <= 4; k++) { const v = y0 + ((y1 - y0) * k) / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--border)"/><text x="${L - 6}" y="${Y(v) + 3}" text-anchor="end">${yf(v)}</text>`; }
  for (let k = 0; k <= 4; k++) { const v = x0 + ((x1 - x0) * k) / 4; g += `<text x="${X(v)}" y="${H - 16}" text-anchor="middle">${xf(v)}</text>`; }
  g += `<text x="${L + pw / 2}" y="${H - 2}" text-anchor="middle">${xl}</text><text x="12" y="${T + ph / 2}" transform="rotate(-90 12 ${T + ph / 2})" text-anchor="middle">${yl}</text>`;
  // curva ajustada (logarítmica) para ver qué bono queda arriba (barato) o abajo (caro)
  if (ref || (fit && pts.length >= 4)) {
    const { a, b } = ref || fitLog(pts);
    let d = ""; for (let i = 0; i <= 40; i++) { const mn = Math.min(...xs), mxx = Math.max(...xs), xv = Math.max(0.05, mn + ((mxx - mn) * i) / 40); d += `${i ? "L" : "M"}${X(xv).toFixed(1)},${Y(a + b * Math.log(xv)).toFixed(1)}`; }
    g += `<path d="${d}" fill="none" stroke="#475569" stroke-dasharray="4 4"/>`;
    if (refLabel) { const xv = Math.max(...xs); g += `<text x="${X(xv) - 4}" y="${Y(a + b * Math.log(xv)) - 6}" text-anchor="end">${refLabel}</text>`; }
    pts.forEach((p) => (p.res = p.y - (a + b * Math.log(Math.max(0.05, p.x)))));
  }
  const placed = [];
  for (const p of [...pts].sort((a, b) => a.x - b.x)) { const cx = X(p.x), cy = Y(p.y); let dy = p.dy || 4; for (const q of placed) if (Math.abs(q.x - cx) < 46 && Math.abs(q.y - (cy + dy)) < 12) dy = dy > 0 ? -8 : 15; placed.push({ x: cx, y: cy + dy }); p.dy = dy; }
  for (const p of pts) g += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="5" fill="${p.c}" stroke="var(--panel)" stroke-width="1.5"/><text class="lb" x="${X(p.x) + 8}" y="${Y(p.y) + (p.dy || 4)}">${esc(p.l)}</text>`;
  el.innerHTML = `<svg width="${W}" height="${H}">${g}</svg>`;
}

function renderKpis(J, rows) {
  const best = [...rows].sort((a, b) => b.m.tir - a.m.tir)[0], tnx = J.ust.find((u) => u.s === "^TNX")?.y;
  const lec = okL(J.letras).sort((a, b) => b.diasAlVencimiento - a.diasAlVencimiento)[0];
  const k = (l, v, s) => `<div class="kpi"><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
  $("kpis").innerHTML = k("Riesgo país", J.riesgoPais?.valor != null ? n(J.riesgoPais.valor, 0) : "—", J.riesgoPais?.fecha ? "al " + dt(J.riesgoPais.fecha) : "")
    + k("Mejor TIR en dólares", best ? pc(best.m.tir) : "—", best ? `${best.s} · duration ${n(best.m.mdur, 1)}` : "")
    + k("Lecap más larga", lec ? pc(lec.temPorcentaje, 2) + " mensual" : "—", lec ? `${lec.ticker} · TEA ${pc(lec.teaPorcentaje)}` : "")
    + k("Tasa 10 años EE.UU.", tnx != null ? pc(tnx, 2) : "—", "bono del Tesoro");
}

function renderSov(rows) {
  const pts = rows.map((r) => ({ x: r.m.mdur, y: r.m.tir, l: r.s, c: r.law === "NY" ? "#3b82f6" : "#eab308", dy: r.law === "NY" ? -6 : 13 }));
  scatter($("curveUsd"), pts, { xl: "Duration modificada (años)", yl: "TIR anual" });
  const res = new Map(pts.map((p) => [p.l, p.res]));
  $("sov").className = "";
  $("sov").innerHTML = `<div class="tw"><table class="rt"><thead><tr><th class="l">Bono</th><th>Precio US$</th><th>Var. día</th><th>TIR</th><th title="Positivo = rinde más que la curva (relativamente barato)">vs curva</th><th>Duration</th><th>Paridad</th><th title="Cupón anual ÷ precio">Rend. corriente</th><th>Cupón</th><th>Próximo pago</th><th>Vence</th></tr></thead><tbody>
    ${rows.map((r) => { const rr = res.get(r.s); return `<tr data-b="${r.s}" class="${r.s === D.sel ? "sel" : ""}"><td class="l"><span class="tk">${r.s}</span><span class="law ${r.law}">${r.law === "NY" ? "Ley NY" : "Ley local"}</span></td><td class="bb">${n(r.px.c)}</td><td class="${r.px.chg >= 0 ? "pos" : "neg"}">${r.px.chg >= 0 ? "+" : ""}${n(r.px.chg)}%</td><td class="bb">${pc(r.m.tir, 2)}</td><td class="${rr > 0.25 ? "pos" : rr < -0.25 ? "neg" : "dim"}">${rr == null ? "—" : (rr > 0 ? "+" : "") + n(rr, 2)}</td><td>${n(r.m.mdur, 2)}</td><td>${pc(r.m.parity)}</td><td>${pc(r.m.cy, 2)}</td><td>${pc(r.m.rate, 3)}</td><td>${dt(r.m.next)} · US$ ${n(r.m.nextAmt, 2)}</td><td>${dt(r.m.maturity)}</td></tr>`; }).join("")}</tbody></table></div>
    <div class="note">Precio en dólares MEP por 100 nominales originales (BYMA). Pagan el 9 de enero y el 9 de julio. Tocá un bono para ver su flujo.</div>`;
  $("sov").querySelectorAll("[data-b]").forEach((tr) => (tr.onclick = () => { D.sel = tr.dataset.b; renderSov(rows); renderCalc(D.all); $("calc").scrollIntoView({ behavior: "smooth", block: "nearest" }); }));
}

function renderSub(sub, sovRows) {
  if (!sub.length) { $("subT").innerHTML = '<div class="dim">Sin precios.</div>'; return; }
  const gd = sovRows.filter((r) => r.law === "NY").map((r) => ({ x: r.m.mdur, y: r.m.tir }));
  const ref = gd.length >= 3 ? fitLog(gd) : null, prima = (r) => (ref ? r.m.tir - (ref.a + ref.b * Math.log(Math.max(0.05, r.m.mdur))) : null);
  scatter($("curveSub"), sub.map((r) => ({ x: r.m.mdur, y: r.m.tir, l: r.s, c: "#a78bfa" })), { xl: "Duration modificada (años)", yl: "TIR anual", ref, refLabel: "Nación ley NY" });
  $("subT").className = "";
  $("subT").innerHTML = `<div class="tw"><table class="rt"><thead><tr><th class="l">Bono</th><th class="l">Provincia</th><th>Precio US$</th><th>Var. día</th><th>TIR</th><th title="TIR del bono menos la de un Global de la Nación con la misma duration">Prima vs Nación</th><th>Duration</th><th>Paridad</th><th>Cupón</th><th>Próximo pago</th><th>Vence</th></tr></thead><tbody>
    ${[...sub].sort((a, b) => b.m.tir - a.m.tir).map((r) => { const p = prima(r); return `<tr data-b="${r.s}" class="${r.s === D.sel ? "sel" : ""}"><td class="l"><span class="tk">${r.s}</span><span class="law ${r.law === "local" ? "local" : "NY"}">${r.law === "local" ? "Ley local" : "Ley " + r.law}</span></td><td class="l">${esc(r.prov)}${r.gar ? ` <span class="dim" title="Garantía especial">· ${esc(r.gar)}</span>` : ""}</td><td class="bb">${n(r.px.c)}${r.px.conv ? '<span class="dim" title="Sin especie en dólares: precio en pesos convertido al MEP">*</span>' : ""}</td><td class="${r.px.chg >= 0 ? "pos" : "neg"}">${r.px.chg >= 0 ? "+" : ""}${n(r.px.chg)}%</td><td class="bb">${pc(r.m.tir, 2)}</td><td class="${p == null ? "dim" : p > 0 ? "pos" : "neg"}">${p == null ? "—" : (p > 0 ? "+" : "") + n(p, 2) + " pp"}</td><td>${n(r.m.mdur, 2)}</td><td>${pc(r.m.parity)}</td><td>${pc(r.m.rate, 2)}</td><td>${dt(r.m.next)} · US$ ${n(r.m.nextAmt, 2)}</td><td>${dt(r.m.maturity)}</td></tr>`; }).join("")}</tbody></table></div>
    <div class="note">Precio en dólares MEP por 100 nominales originales (BYMA). * sin especie en dólares: precio en pesos al MEP implícito. Prima = cuánto más rinde que la Nación al mismo plazo. Tocá un bono para ver su flujo en la calculadora.</div>`;
  $("subT").querySelectorAll("[data-b]").forEach((tr) => (tr.onclick = () => { D.sel = tr.dataset.b; renderSub(sub, sovRows); renderCalc(D.all); $("calcS").scrollIntoView({ behavior: "smooth", block: "nearest" }); }));
}

function renderCalc(rows) {
  const r = rows.find((x) => x.s === D.sel) || rows[0]; if (!r) return;
  const vn = (D.amt / r.px.c) * 100, tot = r.m.flows.reduce((a, f) => a + f.total, 0) * (vn / 100);
  $("calc").innerHTML = `<div class="calc"><label>Bono<select id="cB"><optgroup label="Nación">${rows.filter((x) => !x.prov).map((x) => `<option ${x.s === r.s ? "selected" : ""}>${x.s}</option>`).join("")}</optgroup><optgroup label="Provincias">${rows.filter((x) => x.prov).map((x) => `<option value="${x.s}" ${x.s === r.s ? "selected" : ""}>${x.s} · ${esc(x.prov)}</option>`).join("")}</optgroup></select></label><label>Monto a invertir (US$)<input type="number" id="cA" value="${D.amt}" step="100" min="0"></label></div>
    <div class="sum"><div><span>Nominales que comprás</span><b>${n(vn, 0)}</b></div><div><span>Vas a cobrar en total</span><b class="pos">US$ ${n(tot, 0)}</b></div><div><span>Ganancia si lo tenés hasta el final</span><b class="pos">US$ ${n(tot - D.amt, 0)} (${pc((tot / D.amt - 1) * 100, 0)})</b></div><div><span>TIR</span><b>${pc(r.m.tir, 2)}</b></div></div>
    <div class="tw"><table class="rt"><thead><tr><th class="l">Fecha</th><th>Interés</th><th>Amortización</th><th>Total</th><th>Acumulado</th></tr></thead><tbody>
    ${(() => { let acc = 0; return r.m.flows.map((f) => { const k = vn / 100, t = f.total * k; acc += t; return `<tr><td class="l">${dt(f.d)}</td><td>US$ ${n(f.int * k)}</td><td>US$ ${n(f.amort * k)}</td><td class="bb">US$ ${n(t)}</td><td class="dim">US$ ${n(acc, 0)}</td></tr>`; }).join(""); })()}</tbody></table></div>
    <div class="note">Suponiendo que se paga todo en término. No incluye comisiones ni impuestos.</div>`;
  $("cB").onchange = (e) => { D.sel = e.target.value; draw(); };
  $("cA").onchange = (e) => { D.amt = Math.max(0, +e.target.value || 0); renderCalc(rows); };
}

function renderArs(J) {
  const L = okL(J.letras).sort((a, b) => a.diasAlVencimiento - b.diasAlVencimiento);
  if (L.length) scatter($("curveArs"), L.map((x) => ({ x: x.diasAlVencimiento, y: x.temPorcentaje, l: x.ticker, c: /^T/.test(x.ticker) ? "#a78bfa" : "#22c55e" })), { xl: "Días al vencimiento", yl: "Tasa efectiva mensual", xf: (v) => n(v, 0), yf: (v) => n(v, 2) + "%" });
  $("lecaps").className = "";
  $("lecaps").innerHTML = L.length ? `<div class="tw"><table class="rt"><thead><tr><th class="l">Letra</th><th>Vence</th><th>Días</th><th>Precio $</th><th>Var. día</th><th title="Tasa efectiva mensual">TEM</th><th title="Tasa nominal anual">TNA</th><th title="Tasa efectiva anual">TEA</th></tr></thead><tbody>
    ${L.map((x) => `<tr><td class="l"><span class="tk">${esc(x.ticker)}</span><span class="law ${/^T/.test(x.ticker) ? "NY" : "local"}">${/^T/.test(x.ticker) ? "Boncap" : "Lecap"}</span></td><td>${dt(x.fechaVencimiento)}</td><td>${x.diasAlVencimiento}</td><td class="bb">${n(x.precioArs)}</td><td class="${x.variacionPorcentaje >= 0 ? "pos" : "neg"}">${x.variacionPorcentaje >= 0 ? "+" : ""}${n(x.variacionPorcentaje)}%</td><td class="bb">${pc(x.temPorcentaje, 2)}</td><td>${pc(x.tnaPorcentaje)}</td><td>${pc(x.teaPorcentaje)}</td></tr>`).join("")}</tbody></table></div>
    <div class="note">Tasa fija en pesos, pagan todo al vencimiento. Fuente: ArgentinaDatos${J.letrasAt ? ", actualizado " + new Date(J.letrasAt).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""}</div>` : '<div class="dim">Sin datos.</div>';
}

function renderUs(J) {
  $("ust").innerHTML = `<div class="ust">${J.ust.map((u) => `<div><span>${u.l}</span><b>${pc(u.y, 2)}</b></div>`).join("")}</div>`;
  $("etf").innerHTML = `<div class="tw"><table class="rt"><thead><tr><th class="l">ETF</th><th class="l">Qué tiene</th><th class="l">En Argentina</th><th title="Duration aproximada: cuánto cae (%) si las tasas suben 1 punto">Duration aprox.</th><th>Precio</th><th>1 mes</th><th>1 año</th></tr></thead><tbody>
    ${J.etf.map((e) => `<tr><td class="l"><a class="tk" href="/etf.html?s=${e.s}" style="color:inherit">${e.s}</a></td><td class="l">${esc(e.l)}</td><td class="l">${enBYMA(e.s) ? '<span class="law NY">CEDEAR</span>' : '<span class="law local">No cotiza en BYMA</span>'}</td><td>${n(e.dur, 1)}</td><td class="bb">$${n(e.px)}</td><td class="${e.m1 >= 0 ? "pos" : "neg"}">${e.m1 == null ? "—" : (e.m1 >= 0 ? "+" : "") + n(e.m1, 1) + "%"}</td><td class="${e.y1 >= 0 ? "pos" : "neg"}">${e.y1 == null ? "—" : (e.y1 >= 0 ? "+" : "") + n(e.y1, 1) + "%"}</td></tr>`).join("")}</tbody></table></div>
    <div class="note">Rendimiento con dividendos incluidos. Ninguno de estos ETFs de bonos cotiza como CEDEAR: se compran con cuenta en EE.UU. Desde Argentina, la renta fija en dólares son los soberanos (pestaña 1), que también se pueden sumar a las carteras modelo.</div>`;
}

document.querySelectorAll("#tabs [data-t]").forEach((b) => (b.onclick = () => {
  document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x === b));
  document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("on", p.dataset.p === b.dataset.t));
  if (b.dataset.t === "prov") $("calcS").append($("calcTile")); else if (b.dataset.t === "usd") $("calcU").append($("calcTile"));
  if (D.J) draw();
}));
function draw() {
  const J = D.J, rows = SOV.map(([s, k, name, law]) => { const px = J.sov[s]; const m = px?.c ? metrics(k, px.c) : null; return m ? { s, k, name, law, px, m } : null; }).filter(Boolean).sort((a, b) => a.m.mdur - b.m.mdur);
  const sub = SUB.map(([s, prov, , , law, gar]) => { const px = J.sub?.[s]; const m = px?.c ? metricsT(SUB_TERMS[s], px.c) : null; return m && m.tir > -5 && m.tir < 60 ? { s, prov, law, gar, px, m } : null; }).filter(Boolean);
  D.all = [...rows, ...sub];
  renderKpis(J, rows); renderSov(rows); renderSub(sub, rows); renderCalc(D.all); renderArs(J); renderUs(J);
}
mountHelp({
  curve: "Cada punto es un bono: a la derecha, más largo (más duration); arriba, más rinde. La línea punteada es la curva promedio. <b>Arriba de la línea = barato</b> contra sus pares; abajo = caro. Azul = ley Nueva York, amarillo = ley local (suele rendir más por el mayor riesgo legal).",
  sov: "<b>TIR</b>: rendimiento anual si lo tenés hasta el vencimiento y cobrás todo. <b>Duration</b>: cuánto cae el precio (%) si la TIR sube 1 punto; más larga = más riesgo y más ganancia si bajan las tasas. <b>Paridad</b>: precio ÷ valor técnico; debajo de 100 = cotiza con descuento. <b>Rend. corriente</b>: cupón anual ÷ precio. <b>vs curva</b>: cuánto rinde de más (+) o de menos (−) contra la curva promedio.",
  calc: "Cargá cuánto querés invertir y te muestra cuántos nominales comprás y cuánto cobrás en cada fecha (interés + amortización), en dólares.",
  sub: "Bonos en dólares de provincias y de la Ciudad. Rinden más que la Nación porque suman el riesgo de la provincia. La línea punteada es la curva de los Globales (ley NY): la distancia vertical es la <b>prima</b> que paga cada provincia.",
  lecap: "Cada punto es una letra a tasa fija en pesos. Si la curva sube con el plazo, el mercado espera tasas más altas; si baja, espera que bajen. Compará la TEM con la inflación mensual esperada: si la supera, ganás en términos reales.",
  lecapT: "<b>Lecap</b> (S…) y <b>Boncap</b> (T…): pagan un monto fijo en pesos al vencimiento. <b>TEM</b>: tasa efectiva mensual. <b>TEA</b>: tasa efectiva anual (con capitalización). <b>TNA</b>: tasa nominal anual.",
  ust: "Rendimiento de los bonos del Tesoro de EE.UU. Es la tasa libre de riesgo en dólares: todo lo demás (soberanos argentinos, corporativos) debería rendir más.",
  etf: "ETFs para tener bonos de EE.UU. sin comprar cada bono. <b>Duration</b> alta (TLT) = gana mucho si bajan las tasas y pierde mucho si suben. Corta (SHY) = casi sin riesgo de tasa.",
});
(async function init() {
  try {
    D.J = await fetch("/api/overview?view=rf").then((r) => r.json());
    $("asof").textContent = "Precios con demora · " + new Date(D.J.at).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
    draw();
    let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(draw, 200); });
  } catch (e) { $("sov").innerHTML = `<div class="neg">No se pudieron traer los datos: ${esc(e.message)}</div>`; }
})();
