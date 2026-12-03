// Carteras modelo por perfil de inversor: el usuario define activos y pesos; se calculan rendimiento, volatilidad,
// beta vs S&P 500, máxima caída, Sharpe, Sortino y correlación con precios ajustados por dividendos (Yahoo, vía /api/overview?view=chart).
// Supuesto: rebalanceo mensual a los pesos objetivo. Se guardan en la cuenta (overrides "__models") o en el navegador.
import { $, esc, state, initSupabase, loadOverrides, saveOverride, loadLocal, saveLocal, toast } from "/js/core.js";
import { enBYMA } from "/js/cedears.js";
import { SOV } from "/lib/bonds.js";
import { donut, bindDonut, SEC_ES } from "/js/donut.js";

const RF = 4.3; // tasa libre de riesgo anual (%) para Sharpe y Sortino
const BENCH = "SPY";
const PROF = { c: "Conservador", m: "Moderado", a: "Agresivo", o: "Otro" };
const COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#a78bfa", "#ef4444", "#14b8a6", "#f472b6", "#eab308", "#38bdf8", "#84cc16", "#fb923c", "#94a3b8"];
// Plantillas armadas solo con lo que se puede comprar desde Argentina (CEDEARs de BYMA, soberanos en dólares y liquidez)
const TEMPLATES = [
  { id: "t1", name: "Conservadora", prof: "c", goal: "Preservar capital con algo de renta", assets: [["LIQUIDEZ", 15], ["GD30", 25], ["SPY", 25], ["VIG", 15], ["GLD", 10], ["XLP", 10]] },
  { id: "t2", name: "Moderada", prof: "m", goal: "Crecer con caídas acotadas", assets: [["SPY", 35], ["QQQ", 10], ["VIG", 10], ["GD30", 10], ["GD35", 15], ["GLD", 10], ["EFA", 5], ["LIQUIDEZ", 5]] },
  { id: "t3", name: "Agresiva", prof: "a", goal: "Máximo crecimiento a largo plazo", assets: [["QQQ", 35], ["SPY", 25], ["SMH", 15], ["IWM", 10], ["EEM", 10], ["LIQUIDEZ", 5]] },
];
// "LIQUIDEZ" (o CASH / EFECTIVO): dólares sin invertir, rinden 0%. Para que rinda la tasa de letras del Tesoro usar BIL.
const CASH = new Set(["LIQUIDEZ", "CASH", "EFECTIVO"]);
const SOVS = new Set(SOV.map(([t]) => t));
const P = { models: [], sel: null, range: loadLocal("mod_range", "3y"), px: new Map() };

// ---------- almacenamiento ----------
function loadModels() {
  const acc = state.ov.get("__models")?.metrics?.list;
  P.models = acc || loadLocal("models_v1", null) || TEMPLATES.map((t) => ({ ...t, assets: t.assets.map((a) => [...a]) }));
  if (!P.sel || !P.models.find((m) => m.id === P.sel)) P.sel = P.models[0]?.id || null;
}
async function persist() {
  saveLocal("models_v1", P.models);
  if (state.user) await saveOverride("__models", { metrics: { list: P.models } });
}

// ---------- precios ----------
async function prices(sym) {
  if (CASH.has(sym)) return prices(BENCH).then((b) => (b ? new Map([...b.keys()].map((d) => [d, 1])) : null));
  if (P.px.has(sym)) return P.px.get(sym);
  const pr = fetch(`/api/overview?view=chart&sym=${encodeURIComponent(sym)}&range=10y&interval=1d`).then((r) => (r.ok ? r.json() : null))
    .then((j) => (j?.pts?.length ? new Map(j.pts.map(([t, c]) => [new Date(t).toISOString().slice(0, 10), c])) : null)).catch(() => null);
  P.px.set(sym, pr); return pr;
}
const RANGES = [["1y", "1 año", 1], ["3y", "3 años", 3], ["5y", "5 años", 5], ["10y", "10 años", 10]];

// Serie de la cartera con rebalanceo mensual. Devuelve fechas, valor (base 100) y el del benchmark.
async function simulate(model) {
  const as = model.assets.filter(([s, w]) => s && w > 0);
  const tw = as.reduce((a, [, w]) => a + w, 0); if (!as.length || !tw) return null;
  const series = await Promise.all([...as.map(([s]) => prices(s)), prices(BENCH)]);
  const missing = as.filter((_, i) => !series[i]).map(([s]) => s);
  const ok = as.map((a, i) => [a, series[i]]).filter(([, m]) => m);
  const bench = series.at(-1); if (!ok.length || !bench) return { missing };
  const yrs = RANGES.find((r) => r[0] === P.range)[2], from = new Date(Date.now() - yrs * 365.25 * 864e5).toISOString().slice(0, 10);
  // fechas comunes a todos los activos (la historia arranca cuando existe el más nuevo)
  let dates = [...bench.keys()].filter((d) => d >= from && ok.every(([, m]) => m.has(d)));
  if (dates.length < 30) return { missing, short: true };
  const W = ok.map(([[, w]]) => w / ok.reduce((a, [[, x]]) => a + x, 0));
  let units = W.map((w, i) => w / ok[i][1].get(dates[0])), val = [], b0 = bench.get(dates[0]), bv = [];
  let lastM = dates[0].slice(0, 7);
  for (const d of dates) {
    const v = ok.reduce((a, [, m], i) => a + units[i] * m.get(d), 0);
    if (d.slice(0, 7) !== lastM) { units = W.map((w, i) => (w * v) / ok[i][1].get(d)); lastM = d.slice(0, 7); } // rebalanceo mensual
    val.push(v * 100); bv.push((bench.get(d) / b0) * 100);
  }
  const assetStats = ok.map(([[s, w]], i) => ({ s, w: W[i] * 100, ...stats(dates.map((d) => ok[i][1].get(d)), bv) }));
  return { dates, val, bv, missing, firstDate: dates[0], st: stats(val, bv), bst: stats(bv, bv), assetStats };
}
function stats(v, b) {
  const r = v.slice(1).map((x, i) => x / v[i] - 1), rb = b.slice(1).map((x, i) => x / b[i] - 1), n = r.length;
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const mr = mean(r), mb = mean(rb);
  const vol = Math.sqrt(r.reduce((a, x) => a + (x - mr) ** 2, 0) / (n - 1)) * Math.sqrt(252) * 100;
  const cov = r.reduce((a, x, i) => a + (x - mr) * (rb[i] - mb), 0) / (n - 1), varb = rb.reduce((a, x) => a + (x - mb) ** 2, 0) / (n - 1);
  const sdb = Math.sqrt(varb), sdr = Math.sqrt(r.reduce((a, x) => a + (x - mr) ** 2, 0) / (n - 1));
  const yrs = n / 252, tot = (v.at(-1) / v[0] - 1) * 100, cagr = (Math.pow(v.at(-1) / v[0], 1 / yrs) - 1) * 100;
  let pk = -Infinity, mdd = 0; const dd = v.map((x) => { pk = Math.max(pk, x); const d = (x / pk - 1) * 100; mdd = Math.min(mdd, d); return d; });
  const down = r.filter((x) => x < 0), dsd = Math.sqrt(down.reduce((a, x) => a + x * x, 0) / (n - 1)) * Math.sqrt(252) * 100;
  // peor año calendario
  return { tot, cagr, vol, beta: varb ? cov / varb : null, corr: sdb && sdr ? cov / (sdb * sdr) : null, mdd, dd, sharpe: vol ? (cagr - RF) / vol : null, sortino: dsd ? (cagr - RF) / dsd : null, calmar: mdd ? cagr / Math.abs(mdd) : null };
}

// ---------- UI ----------
const cur = () => P.models.find((m) => m.id === P.sel);
const pf = (k) => `<span class="pf ${k}">${PROF[k] || "Otro"}</span>`;
const n1 = (v, d = 1) => (v == null || !isFinite(v) ? "—" : v.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pc = (v, d = 1) => (v == null || !isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${n1(v, d)}%`);
function renderList() {
  $("list").innerHTML = P.models.map((m) => { const tw = m.assets.reduce((a, [, w]) => a + (+w || 0), 0) || 1;
    return `<div class="mi ${m.id === P.sel ? "on" : ""}" data-id="${m.id}"><b>${esc(m.name)}${pf(m.prof)}</b><small>${esc(m.goal || "")}</small><div class="bar">${m.assets.map(([s, w], i) => `<i title="${esc(s)} ${w}%" style="width:${((+w || 0) / tw) * 100}%;background:${COLORS[i % COLORS.length]}"></i>`).join("")}</div></div>`; }).join("");
  $("list").querySelectorAll("[data-id]").forEach((x) => (x.onclick = () => { P.sel = x.dataset.id; renderAll(); }));
}
// Dónde se compra cada activo desde Argentina
const badge = (s) => { s = (s || "").toUpperCase(); if (!s) return ""; if (CASH.has(s)) return '<span class="bz c">Liquidez 0%</span>'; if (SOVS.has(s)) return '<span class="bz ok">Bono AR</span>'; return enBYMA(s) ? '<span class="bz ok">CEDEAR</span>' : '<span class="bz no" title="No cotiza en BYMA: hace falta cuenta en EE.UU.">No está en BYMA</span>'; };
function renderEditor() {
  const m = cur(); if (!m) { $("editor").innerHTML = '<div class="na">Creá una cartera.</div>'; return; }
  const tw = m.assets.reduce((a, [, w]) => a + (+w || 0), 0);
  $("editor").innerHTML = `<div class="ed"><label>Nombre<input id="eName" value="${esc(m.name)}"></label><label>Perfil<select id="eProf">${Object.entries(PROF).map(([k, l]) => `<option value="${k}" ${m.prof === k ? "selected" : ""}>${l}</option>`).join("")}</select></label><label>Objetivo<input id="eGoal" value="${esc(m.goal || "")}" placeholder="Ej.: renta + preservar capital"></label></div>
    <table class="as"><thead><tr><th class="l">Activo</th><th>Peso %</th><th></th></tr></thead><tbody>
    ${m.assets.map(([s, w], i) => `<tr><td class="l"><span class="sw" style="background:${COLORS[i % COLORS.length]}"></span><input class="tk" data-i="${i}" data-f="s" value="${esc(s)}" placeholder="Ticker o LIQUIDEZ">${badge(s)}</td><td><input type="number" step="any" min="0" data-i="${i}" data-f="w" value="${w}"></td><td><button class="x" data-del="${i}" title="Quitar">×</button></td></tr>`).join("")}
    </tbody></table>
    <div class="row" style="margin-top:10px;justify-content:space-between"><div class="row"><button class="btn sm" id="addA">+ Activo</button><span class="${Math.abs(tw - 100) < 0.01 ? "pos" : "warn"}" style="font-size:12.5px">Total ${n1(tw, 1)}%${Math.abs(tw - 100) < 0.01 ? "" : " · se normaliza a 100% al calcular"}</span></div>
    <div class="row"><button class="btn sm" id="dupB">Duplicar</button><button class="btn sm" id="delB">Borrar</button><button class="btn sm primary" id="saveB">Guardar y calcular</button></div></div>`;
  const read = () => { m.name = $("eName").value.trim() || "Sin nombre"; m.prof = $("eProf").value; m.goal = $("eGoal").value.trim();
    $("editor").querySelectorAll("[data-f]").forEach((x) => { const i = +x.dataset.i; if (x.dataset.f === "s") m.assets[i][0] = x.value.trim().toUpperCase(); else m.assets[i][1] = parseFloat(x.value) || 0; }); };
  $("addA").onclick = () => { read(); m.assets.push(["", 0]); renderEditor(); };
  $("editor").querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { read(); m.assets.splice(+b.dataset.del, 1); renderEditor(); }));
  $("saveB").onclick = async () => { read(); m.assets = m.assets.filter(([s]) => s); await persist(); toast("Cartera guardada"); renderAll(); };
  $("dupB").onclick = async () => { read(); const c = { ...JSON.parse(JSON.stringify(m)), id: "m" + Date.now(), name: m.name + " (copia)" }; P.models.push(c); P.sel = c.id; await persist(); renderAll(); };
  $("delB").onclick = async () => { if (!confirm(`¿Borrar "${m.name}"?`)) return; P.models = P.models.filter((x) => x.id !== m.id); P.sel = P.models[0]?.id; await persist(); renderAll(); };
}
// Gráfico de líneas con cruz al estilo TradingView: al pasar el mouse marca la fecha abajo, el valor a la derecha
// y muestra en una etiqueta el valor de cada serie ese día.
const LC = [];
function lineChart(dates, sets, { h = 220, fmt = (v) => n1(v, 0), tf = fmt, zero = false } = {}) {
  const W = Math.max(320, $("stats").clientWidth - 34), L = 8, R = 70, T = 8, B = 22, pw = W - L - R, ph = h - T - B;
  const all = sets.flatMap((s) => s.v); let lo = Math.min(...all), hi = Math.max(...all); if (zero) hi = 0; const pad = (hi - lo) * 0.06 || 1; lo -= pad; if (!zero) hi += pad;
  const X = (i) => L + (i / (dates.length - 1)) * pw, Y = (v) => T + (1 - (v - lo) / (hi - lo)) * ph;
  const ticks = [0, 1, 2, 3, 4].map((k) => lo + ((hi - lo) * k) / 4);
  const step = Math.max(1, Math.floor(dates.length / 600));
  let g = ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--border)"/><text x="${W - R + 6}" y="${Y(t) + 3}">${tf(t)}</text>`).join("");
  g += [0, Math.floor(dates.length / 2), dates.length - 1].map((i, j) => `<text x="${X(i)}" y="${h - 6}" text-anchor="${["start", "middle", "end"][j]}">${dates[i].slice(5, 7)}/${dates[i].slice(2, 4)}</text>`).join("");
  for (const s of sets) { let d = ""; for (let i = 0; i < s.v.length; i += step) d += `${d ? "L" : "M"}${X(i).toFixed(1)},${Y(s.v[i]).toFixed(1)}`; d += `L${X(s.v.length - 1).toFixed(1)},${Y(s.v.at(-1)).toFixed(1)}`;
    if (s.fill) g += `<path d="${d}L${X(s.v.length - 1)},${Y(zero ? 0 : lo)}L${X(0)},${Y(zero ? 0 : lo)}Z" fill="${s.c}" opacity=".18"/>`;
    g += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="${s.w || 1.6}" ${s.dash ? 'stroke-dasharray="4 3"' : ""}/>`; }
  // capa de la cruz (oculta hasta que entra el mouse)
  g += `<g class="xh" style="display:none"><line class="xv" y1="${T}" y2="${T + ph}" stroke="#94a3b8" stroke-dasharray="3 3"/><line class="xhl" x1="${L}" x2="${W - R}" stroke="#94a3b8" stroke-dasharray="3 3"/>
    ${sets.map((st, k) => `<circle class="xd${k}" r="4" fill="${st.c}" stroke="var(--panel)" stroke-width="2"/>`).join("")}
    <rect class="xyb" x="${W - R + 2}" width="${R - 4}" height="18" rx="4" fill="#334155"/><text class="xyt" x="${W - R / 2}" text-anchor="middle" style="fill:#fff;font-weight:600"></text>
    <rect class="xxb" y="${h - 19}" width="64" height="18" rx="4" fill="#334155"/><text class="xxt" y="${h - 6}" text-anchor="middle" style="fill:#fff;font-weight:600"></text></g>
    <rect class="xhit" x="${L}" y="${T}" width="${pw}" height="${ph}" fill="transparent"/>`;
  LC.push({ dates, sets, X, Y, L, pw, R, W, h, fmt });
  return `<div class="lc" data-k="${LC.length - 1}" style="position:relative"><svg width="${W}" height="${h}">${g}</svg><div class="xtip"></div></div>`;
}
function bindCharts(root) {
  root.querySelectorAll(".lc").forEach((el) => {
    const C = LC[+el.dataset.k], svg = el.querySelector("svg"), gx = svg.querySelector(".xh"), tip = el.querySelector(".xtip");
    const move = (e) => {
      const r = svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      const i = Math.max(0, Math.min(C.dates.length - 1, Math.round(((mx - C.L) / C.pw) * (C.dates.length - 1)))), x = C.X(i);
      gx.style.display = ""; tip.style.display = "block";
      gx.querySelector(".xv").setAttribute("x1", x); gx.querySelector(".xv").setAttribute("x2", x);
      const v0 = C.sets[0].v[i], yv = Math.max(8, Math.min(C.h - 30, my));
      gx.querySelector(".xhl").setAttribute("y1", yv); gx.querySelector(".xhl").setAttribute("y2", yv);
      // valor del eje Y donde está el mouse (como TradingView)
      const inv = (y) => { const a = C.Y(0), b = C.Y(1); return (y - a) / (b - a); };
      gx.querySelector(".xyb").setAttribute("y", yv - 9); gx.querySelector(".xyt").setAttribute("y", yv + 4); gx.querySelector(".xyt").textContent = C.fmt(inv(yv));
      const d = C.dates[i], xt = Math.max(32, Math.min(C.W - C.R - 32, x));
      gx.querySelector(".xxb").setAttribute("x", xt - 32); gx.querySelector(".xxt").setAttribute("x", xt); gx.querySelector(".xxt").textContent = `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(2, 4)}`;
      C.sets.forEach((st, k) => { const c = gx.querySelector(".xd" + k); c.setAttribute("cx", x); c.setAttribute("cy", C.Y(st.v[i])); });
      tip.innerHTML = C.sets.map((st) => `<div><span style="background:${st.c}"></span>${st.name || ""}<b>${C.fmt(st.v[i])}</b></div>`).join("");
      const tw = tip.offsetWidth; tip.style.left = (x + 14 + tw > C.W - C.R ? x - tw - 14 : x + 14) + "px"; tip.style.top = "6px";
    };
    svg.querySelector(".xhit").addEventListener("mousemove", move);
    svg.querySelector(".xhit").addEventListener("mouseleave", () => { gx.style.display = "none"; tip.style.display = "none"; });
  });
}
async function renderStats() {
  LC.length = 0;
  const m = cur(); if (!m) { $("stats").innerHTML = ""; return; }
  $("stats").innerHTML = `<div class="na">Calculando…</div>`;
  const S = await simulate(m); if (cur() !== m) return;
  const seg = `<div class="seg" id="rng">${RANGES.map(([k, l]) => `<button data-r="${k}" class="${k === P.range ? "on" : ""}">${l}</button>`).join("")}</div>`;
  if (!S || !S.st) { $("stats").innerHTML = `<div class="row" style="justify-content:space-between"><h3>${esc(m.name)}</h3>${seg}</div><div class="warn">${S?.missing?.length ? `No encontré datos para: ${S.missing.join(", ")}. ` : ""}${S?.short ? "No hay suficiente historia común entre los activos en este período." : "Agregá activos con peso."}</div>`; bindRng(); return; }
  const s = S.st, b = S.bst, yrs = RANGES.find((r) => r[0] === P.range)[2], realYrs = (S.dates.length / 252);
  const cmpc = (a, bb, higherBetter = true) => (a == null || bb == null ? "" : (higherBetter ? a >= bb : a <= bb) ? "pos" : "neg");
  const kp = (l, v, sub, cls = "") => `<div><span>${l}</span><b class="${cls}">${v}</b><small>${sub}</small></div>`;
  const beta = s.beta, betaTxt = beta == null ? "" : beta < 0.6 ? "se mueve mucho menos que el mercado" : beta < 0.9 ? "algo más tranquila que el mercado" : beta <= 1.1 ? "se mueve como el mercado" : "amplifica los movimientos del mercado";
  $("stats").innerHTML = `<div class="row" style="justify-content:space-between"><div><h3>${esc(m.name)}${pf(m.prof)}</h3><p class="sub" style="margin:0">Desde ${S.firstDate.split("-").reverse().join("/")}${realYrs < yrs - 0.2 ? ` (${n1(realYrs, 1)} años: algún activo tiene menos historia)` : ""} · rebalanceo mensual · línea punteada = S&amp;P 500</p></div><div class="row">${seg}<button class="btn sm" id="pdfB">⤓ PDF</button></div></div>
    ${S.missing.length ? `<div class="warn" style="margin-top:6px">Sin datos (no se incluyen): ${S.missing.join(", ")}</div>` : ""}
    <div class="kp">
      ${kp("Rendimiento anual", pc(s.cagr), `S&amp;P 500 ${pc(b.cagr)} · total ${pc(s.tot, 0)}`, cmpc(s.cagr, b.cagr))}
      ${kp("Beta", n1(beta, 2), betaTxt)}
      ${kp("Máxima caída", pc(s.mdd), `S&amp;P 500 ${pc(b.mdd)}`, cmpc(s.mdd, b.mdd))}
      ${kp("Volatilidad anual", n1(s.vol, 1) + "%", `S&amp;P 500 ${n1(b.vol, 1)}%`, cmpc(s.vol, b.vol, false))}
      ${kp("Sharpe", n1(s.sharpe, 2), `rinde ${n1(s.sharpe, 2)} por cada unidad de riesgo · S&amp;P ${n1(b.sharpe, 2)}`, cmpc(s.sharpe, b.sharpe))}
      ${kp("Sortino", n1(s.sortino, 2), `como Sharpe pero solo castiga las bajas · S&amp;P ${n1(b.sortino, 2)}`, cmpc(s.sortino, b.sortino))}
      ${kp("Calmar", n1(s.calmar, 2), `rendimiento anual ÷ máxima caída · S&amp;P ${n1(b.calmar, 2)}`, cmpc(s.calmar, b.calmar))}
      ${kp("Correlación con S&amp;P", n1(s.corr, 2), s.corr > 0.9 ? "casi igual al índice: poca diversificación" : s.corr > 0.6 ? "diversifica algo" : "diversifica mucho")}
    </div>
    <div class="pies"><div><div class="sub"><b>Por activo</b></div><div id="pieA"></div></div><div><div class="sub"><b>Por sector</b> <span class="na">(acciones por sector · ETFs, bonos y liquidez por ticker)</span></div><div id="pieS"><div class="na">Calculando…</div></div></div></div>
    <div class="sub" style="margin:4px 0 2px"><b>Valor de US$ 100 invertidos</b></div>
    <div class="ch">${lineChart(S.dates, [{ v: S.val, c: "#3b82f6", w: 2, name: esc(m.name) }, { v: S.bv, c: "#94a3b8", dash: true, name: "S&amp;P 500" }], { fmt: (v) => "US$ " + n1(v, 1), tf: (v) => "$" + n1(v, 0), h: 300 })}</div>
    <div class="sub" style="margin:10px 0 2px"><b>Drawdown</b> (cuánto estuvo debajo de su máximo)</div>
    <div class="ch">${lineChart(S.dates, [{ v: s.dd, c: "#ef4444", fill: true, name: esc(m.name) }, { v: b.dd, c: "#94a3b8", dash: true, w: 1.2, name: "S&amp;P 500" }], { h: 170, zero: true, fmt: (v) => n1(v, 1) + "%" })}</div>
    <div class="sub" style="margin:12px 0 4px"><b>Cada activo</b> en el mismo período</div>
    <table class="cmp"><thead><tr><th class="l">Activo</th><th>Peso</th><th>Rend. anual</th><th>Volatilidad</th><th>Beta</th><th>Máx. caída</th><th>Correlación</th></tr></thead><tbody>
    ${S.assetStats.map((a, i) => `<tr><td class="l"><span class="sw" style="background:${COLORS[m.assets.findIndex(([x]) => x === a.s) % COLORS.length]}"></span>${esc(a.s)}</td><td>${n1(a.w, 0)}%</td><td class="${a.cagr >= 0 ? "pos" : "neg"}">${pc(a.cagr)}</td><td>${n1(a.vol, 1)}%</td><td>${n1(a.beta, 2)}</td><td class="neg">${pc(a.mdd)}</td><td>${n1(a.corr, 2)}</td></tr>`).join("")}</tbody></table>`;
  P.last = { m, S }; $("pdfB").onclick = () => pdf(m, S);
  bindRng(); bindCharts($("stats")); renderPies(m);
}
// ---------- tortas ----------
const SEC_COL = { Tecnología: "#3b82f6", Financiero: "#22c55e", Salud: "#f472b6", "Consumo discrecional": "#f59e0b", "Consumo básico": "#84cc16", Energía: "#ef4444", Industrial: "#94a3b8", Materiales: "#a16207", "Servicios públicos": "#14b8a6", "Bienes raíces": "#c084fc", Comunicaciones: "#38bdf8", "Bonos Argentina": "#fde047", "Bonos": "#4ade80", "Oro y commodities": "#eab308", Liquidez: "#64748b", Cripto: "#fb923c", "Otros": "#475569" };
const info = (s) => { if (!P.info) P.info = new Map(); if (!P.info.has(s)) P.info.set(s, fetch(`/api/overview?view=etf&sym=${encodeURIComponent(s)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return P.info.get(s); };
const secKey = (x) => String(x || "").toLowerCase().replace(/ /g, "_").replace("real_estate", "realestate");
function pieHtml(parts, title) {
  parts = parts.filter((p) => p.v > 0.0005).sort((a, b) => b.v - a.v); const tot = parts.reduce((a, p) => a + p.v, 0) || 1;
  return `<div class="pie">${donut(parts.map((p) => ({ ...p, v: p.v / tot })), 230, { center: [String(parts.length), title] })}<div class="lg">${parts.map((p, i) => `<div data-i="${i}"><span style="background:${p.c}"></span><em>${esc(p.l)}</em><b>${n1((p.v / tot) * 100, 1)}%</b></div>`).join("")}</div></div>`;
}
async function renderPies(m) {
  const as = m.assets.filter(([s, w]) => s && w > 0), tw = as.reduce((a, [, w]) => a + w, 0) || 1;
  P.pieA = as.map(([s, w]) => ({ l: CASH.has(s) ? "Liquidez" : s, v: w / tw, c: COLORS[m.assets.findIndex(([x]) => x === s) % COLORS.length] }));
  $("pieA").innerHTML = pieHtml(as.map(([s, w]) => ({ l: CASH.has(s) ? "Liquidez" : s, v: w / tw, c: COLORS[m.assets.findIndex(([x]) => x === s) % COLORS.length] })), "activos"); bindDonut($("pieA"));
  // Solo las acciones se agrupan por sector; ETFs/índices, bonos y liquidez quedan con su ticker
  const agg = new Map(), add = (k, v, c) => { const o = agg.get(k) || { v: 0, c }; o.v += v; agg.set(k, o); };
  await Promise.all(as.map(async ([s, w]) => {
    const f = w / tw, c = COLORS[m.assets.findIndex(([x]) => x === s) % COLORS.length];
    if (CASH.has(s)) return add("Liquidez", f, c);
    if (SOVS.has(s)) return add(s, f, c);
    const J = await info(s);
    if (J?.type === "EQUITY") { const sec = SEC_ES[secKey(J.sector)] || "Otros"; return add(sec, f, SEC_COL[sec]); }
    add(s, f, c);
  }));
  if (cur() !== m || !$("pieS")) return;
  P.pieS = [...agg].sort((a, b) => b[1].v - a[1].v).map(([l, o], i) => ({ l, v: o.v, c: COLORS[i % COLORS.length] }));
  $("pieS").innerHTML = pieHtml([...agg].sort((a, b) => b[1].v - a[1].v).map(([l, o], i) => ({ l, v: o.v, c: COLORS[i % COLORS.length] })), "grupos"); bindDonut($("pieS")); // colores distintos para cada porción
}
// ---------- PDF de la cartera ----------
function printLine(dates, sets, { w = 700, h = 210, fmt = (v) => n1(v, 0), zero = false } = {}) {
  const L = 6, R = 46, T = 6, B = 16, pw = w - L - R, ph = h - T - B, all = sets.flatMap((s) => s.v);
  let lo = Math.min(...all), hi = zero ? 0 : Math.max(...all); const pad = (hi - lo) * 0.06 || 1; lo -= pad; if (!zero) hi += pad;
  const X = (i) => L + (i / (dates.length - 1)) * pw, Y = (v) => T + (1 - (v - lo) / (hi - lo)) * ph, step = Math.max(1, Math.floor(dates.length / 500));
  let g = [0, 1, 2, 3, 4].map((k) => { const t = lo + ((hi - lo) * k) / 4; return `<line x1="${L}" x2="${w - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="#e5e7eb"/><text x="${w - R + 4}" y="${Y(t) + 3}" font-size="8" fill="#6b7280">${fmt(t)}</text>`; }).join("");
  g += [0, Math.floor(dates.length / 2), dates.length - 1].map((i, j) => `<text x="${X(i)}" y="${h - 3}" font-size="8" fill="#6b7280" text-anchor="${["start", "middle", "end"][j]}">${dates[i].slice(5, 7)}/${dates[i].slice(2, 4)}</text>`).join("");
  for (const st of sets) { let d = ""; for (let i = 0; i < st.v.length; i += step) d += `${d ? "L" : "M"}${X(i).toFixed(1)},${Y(st.v[i]).toFixed(1)}`; d += `L${X(st.v.length - 1).toFixed(1)},${Y(st.v.at(-1)).toFixed(1)}`;
    if (st.fill) g += `<path d="${d}L${X(st.v.length - 1)},${Y(0)}L${X(0)},${Y(0)}Z" fill="${st.c}" opacity=".15"/>`;
    g += `<path d="${d}" fill="none" stroke="${st.c}" stroke-width="${st.w || 1.3}" ${st.dash ? 'stroke-dasharray="4 3"' : ""}/>`; }
  return `<svg width="100%" viewBox="0 0 ${w} ${h}">${g}</svg>`;
}
function pdf(m, S) {
  const s = S.st, b = S.bst, today = new Date().toLocaleDateString("es-AR"), tw = m.assets.reduce((a, [, w]) => a + (+w || 0), 0) || 1;
  const where = (x) => (CASH.has(x) ? "Liquidez (0%)" : SOVS.has(x) ? "Bono soberano AR" : enBYMA(x) ? "CEDEAR en BYMA" : "No cotiza en BYMA");
  const kp = (l, v, sub) => `<div><span>${l}</span><b>${v}</b><span>${sub}</span></div>`;
  const pie = (parts, t) => (parts?.length ? `<div class="pp">${donut(parts.map((p) => ({ ...p, v: p.v })), 150, { center: [String(parts.length), t] })}<div>${parts.map((p) => `<div class="pl"><i style="background:${p.c}"></i>${esc(p.l)} <b>${n1((p.v / parts.reduce((a, x) => a + x.v, 0)) * 100, 1)}%</b></div>`).join("")}</div></div>` : "");
  const st = Object.fromEntries(S.assetStats.map((a) => [a.s, a]));
  const lect = [
    `Rendimiento anual de ${pc(s.cagr)} contra ${pc(b.cagr)} del S&P 500 en el mismo período, ${s.cagr >= b.cagr ? "por encima" : "por debajo"} del índice.`,
    `Máxima caída de ${pc(s.mdd)} (S&P 500: ${pc(b.mdd)}): ${Math.abs(s.mdd) < Math.abs(b.mdd) ? "cae menos que el mercado en las bajas" : "cae igual o más que el mercado en las bajas"}.`,
    `Beta ${n1(s.beta, 2)}: ${s.beta < 0.6 ? "se mueve mucho menos que el mercado" : s.beta < 0.9 ? "algo más tranquila que el mercado" : s.beta <= 1.1 ? "se mueve como el mercado" : "amplifica los movimientos del mercado"}. Correlación ${n1(s.corr, 2)}: ${s.corr > 0.9 ? "poca diversificación respecto del índice" : s.corr > 0.6 ? "diversifica algo" : "diversifica mucho"}.`,
    `Sharpe ${n1(s.sharpe, 2)} (S&P 500: ${n1(b.sharpe, 2)}): ${s.sharpe >= b.sharpe ? "más rendimiento por unidad de riesgo que el índice" : "menos rendimiento por unidad de riesgo que el índice"}.`,
  ];
  $("printRoot").innerHTML = `<div class="rp">
    <h1>Cartera modelo: ${esc(m.name)}</h1>
    <div class="sub">Perfil ${PROF[m.prof] || "—"}${m.goal ? " · " + esc(m.goal) : ""} · ${today} · analizada desde ${S.firstDate.split("-").reverse().join("/")} con rebalanceo mensual</div>
    <h2>Composición</h2>
    <table><thead><tr><th class="l">Activo</th><th>Peso</th><th class="l">Dónde se compra</th><th>Rend. anual</th><th>Volatilidad</th><th>Beta</th><th>Máx. caída</th></tr></thead><tbody>
    ${m.assets.filter(([x, w]) => x && w > 0).map(([x, w]) => { const a = st[x]; return `<tr><td class="l"><b>${CASH.has(x) ? "Liquidez" : esc(x)}</b></td><td>${n1((w / tw) * 100, 1)}%</td><td class="l">${where(x)}</td><td>${a ? pc(a.cagr) : "—"}</td><td>${a ? n1(a.vol, 1) + "%" : "—"}</td><td>${a ? n1(a.beta, 2) : "—"}</td><td>${a ? pc(a.mdd) : "—"}</td></tr>`; }).join("")}</tbody></table>
    <div class="pies2 pb">${pie(P.pieA, "activos")}${pie(P.pieS, "grupos")}</div>
    <h2>Resultados</h2>
    <div class="rk">${kp("Rendimiento anual", pc(s.cagr), "S&P 500 " + pc(b.cagr))}${kp("Rendimiento total", pc(s.tot, 0), "S&P 500 " + pc(b.tot, 0))}${kp("Máxima caída", pc(s.mdd), "S&P 500 " + pc(b.mdd))}${kp("Volatilidad anual", n1(s.vol, 1) + "%", "S&P 500 " + n1(b.vol, 1) + "%")}${kp("Beta", n1(s.beta, 2), "contra el S&P 500")}${kp("Sharpe", n1(s.sharpe, 2), "S&P 500 " + n1(b.sharpe, 2))}${kp("Sortino", n1(s.sortino, 2), "S&P 500 " + n1(b.sortino, 2))}${kp("Correlación", n1(s.corr, 2), "con el S&P 500")}</div>
    <div class="pb"><h2>Valor de US$ 100 invertidos</h2>${printLine(S.dates, [{ v: S.val, c: "#2563eb", w: 1.8 }, { v: S.bv, c: "#9ca3af", dash: true }], { fmt: (v) => "$" + n1(v, 0) })}<div class="l" style="font-size:9px;color:#6b7280">Azul: la cartera · gris punteado: S&P 500</div></div>
    <div class="pb"><h2>Drawdown (caída desde el máximo)</h2>${printLine(S.dates, [{ v: s.dd, c: "#dc2626", fill: true }, { v: b.dd, c: "#9ca3af", dash: true }], { h: 130, zero: true, fmt: (v) => n1(v, 0) + "%" })}</div>
    <h2>Lectura</h2><ul>${lect.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
    <div class="foot">Precios ajustados por dividendos (Yahoo Finance; bonos soberanos: precio MEP de BYMA con cupones reinvertidos). Rendimientos pasados no garantizan los futuros. Material de análisis, no constituye recomendación de inversión.</div></div>`;
  const t = document.title; document.title = `Cartera ${m.name} ${today.replaceAll("/", "-")}`;
  setTimeout(() => { window.print(); document.title = t; }, 80);
}
function bindRng() { $("stats").querySelectorAll("[data-r]").forEach((x) => (x.onclick = () => { P.range = x.dataset.r; saveLocal("mod_range", P.range); renderStats(); renderCmp(); })); }
async function renderCmp() {
  $("cmp").innerHTML = '<div class="na">Calculando…</div>';
  const R = await Promise.all(P.models.map((m) => simulate(m).catch(() => null)));
  const b = R.find((x) => x?.bst)?.bst;
  const row = (name, s, on, extra = "") => `<tr class="${on ? "on" : ""}"><td class="l">${name}${extra}</td><td class="${s.cagr >= 0 ? "pos" : "neg"}">${pc(s.cagr)}</td><td>${n1(s.vol, 1)}%</td><td>${n1(s.beta, 2)}</td><td class="neg">${pc(s.mdd)}</td><td>${n1(s.sharpe, 2)}</td><td>${n1(s.sortino, 2)}</td></tr>`;
  $("cmp").innerHTML = `<table class="cmp"><thead><tr><th class="l">Cartera</th><th>Rend. anual</th><th>Volatilidad</th><th>Beta</th><th>Máx. caída</th><th>Sharpe</th><th>Sortino</th></tr></thead><tbody>
    ${P.models.map((m, i) => (R[i]?.st ? row(esc(m.name), R[i].st, m.id === P.sel, pf(m.prof)) : `<tr><td class="l">${esc(m.name)}${pf(m.prof)}</td><td colspan="6" class="na">sin datos</td></tr>`)).join("")}
    ${b ? row("S&amp;P 500 (SPY)", b, false) : ""}</tbody></table><div class="na" style="font-size:12px;margin-top:6px">Cada cartera se mide desde que existen todos sus activos, así que los períodos pueden diferir un poco. Rendimientos pasados no garantizan los futuros.</div>`;
}
function renderAll() { renderList(); renderEditor(); renderStats(); renderCmp(); }

(async function init() {
  await initSupabase(); await loadOverrides(); loadModels();
  state.onAuth = () => { loadModels(); renderAll(); };
  $("statusTxt").textContent = state.user ? "Se guardan en tu cuenta" : "Se guardan en este navegador · iniciá sesión en el Screener para sincronizar";
  $("dot").className = "dot on";
  $("newBtn").onclick = async () => { const m = { id: "m" + Date.now(), name: "Nueva cartera", prof: "o", goal: "", assets: [["SPY", 60], ["BND", 40]] }; P.models.push(m); P.sel = m.id; await persist(); renderAll(); };
  renderAll();
})();
