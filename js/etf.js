// Ficha de ETF: qué tiene adentro (top 10 posiciones, sectores, bonos), cuánto cuesta y cuánto rindió.
// Datos de Yahoo vía /api/overview?view=etf. Marca si cotiza como CEDEAR en BYMA y con qué ratio.
import { CEDEARS, ETF_AR } from "/js/cedears.js";
import { UNIVERSE } from "/lib/universe.js";
import { mountHelp } from "/js/help.js";
import { donut, SEC_ES } from "/js/donut.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const n = (v, d = 1) => (v == null || !isFinite(v) ? "—" : (+v).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pc = (v, d = 1, sign = true) => (v == null || !isFinite(v) ? "—" : `${sign && v > 0 ? "+" : ""}${n(v * 100, d)}%`);
const big = (v) => (v == null ? "—" : v >= 1e12 ? `US$ ${n(v / 1e12, 1)} billones` : v >= 1e9 ? `US$ ${n(v / 1e9, 1)} mil M` : `US$ ${n(v / 1e6, 0)} M`);
const cls = (v) => (v == null ? "" : v >= 0 ? "pos" : "neg");
const RAT = { us_government: "Gobierno EE.UU.", aaa: "AAA", aa: "AA", a: "A", bbb: "BBB", bb: "BB", b: "B", below_b: "Debajo de B", other: "Otros / sin calificar" };
const MIX = [["stock", "Acciones", "#3b82f6"], ["bond", "Bonos", "#22c55e"], ["cash", "Efectivo", "#94a3b8"], ["other", "Otros (oro, futuros…)", "#eab308"], ["pref", "Preferidas", "#a78bfa"], ["conv", "Convertibles", "#f472b6"]];
const US_EXTRA = ["VOO", "VTI", "SCHD", "BND", "AGG", "SHY", "IEF", "TLT", "TIP", "LQD", "HYG", "EMB", "BIL", "SGOV", "VNQ", "ARGT", "SOXX", "XBI", "KWEB", "VXUS", "VWO", "IAU"];

const bars = (rows, color = "#3b82f6") => { const mx = Math.max(...rows.map((r) => r[1]), 0.0001); return `<div class="hlw">` + rows.map(([l, w, href]) => `<div class="hl"><div class="n">${href ? `<a href="${href}" target="_top">${l}</a>` : l}</div><div><i style="width:${(w / mx) * 100}%;background:${color}"></i></div><div class="w">${n(w * 100, 1)}%</div></div>`).join("") + "</div>"; };

function annualChart(an) {
  const el = $("annCh"); if (!el || !an.length) return;
  const W = Math.max(300, el.clientWidth), H = 190, L = 34, B = 20, T = 10, pw = W - L - 6, ph = H - T - B, mx = Math.max(...an.map((x) => Math.abs(x[1])), 0.05);
  const Y = (v) => T + ph / 2 - (v / mx) * (ph / 2), bw = pw / an.length;
  let g = `<line x1="${L}" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--border2)"/>`;
  for (const t of [-mx, -mx / 2, mx / 2, mx]) g += `<text x="${L - 4}" y="${Y(t) + 3}" text-anchor="end">${n(t * 100, 0)}%</text>`;
  an.forEach(([y, v], i) => { const x = L + i * bw + bw * 0.15, w = bw * 0.7; g += `<rect x="${x}" y="${Math.min(Y(v), Y(0))}" width="${w}" height="${Math.abs(Y(v) - Y(0))}" rx="2" fill="${v >= 0 ? "#22c55e" : "#ef4444"}"><title>${y}: ${pc(v)}</title></rect><text x="${x + w / 2}" y="${H - 5}" text-anchor="middle">${String(y).slice(2)}</text>`; });
  const avg = an.reduce((a, x) => a + x[1], 0) / an.length;
  g += `<line x1="${L}" x2="${W}" y1="${Y(avg)}" y2="${Y(avg)}" stroke="#93c5fd" stroke-dasharray="4 3"/><text x="${W - 4}" y="${Y(avg) - 4}" text-anchor="end" fill="#93c5fd">promedio ${pc(avg)}</text>`;
  el.innerHTML = `<svg width="${W}" height="${H}">${g}</svg>`;
}
async function priceChart(sym) {
  const el = $("pxCh"); if (!el) return;
  const get = (s) => fetch(`/api/overview?view=chart&sym=${s}&range=5y&interval=1wk`).then((r) => r.json()).then((j) => new Map((j.pts || []).map(([t, c]) => [new Date(t).toISOString().slice(0, 10), c]))).catch(() => new Map());
  const [a, b] = await Promise.all([get(sym), sym === "SPY" ? Promise.resolve(null) : get("SPY")]);
  const ds = [...a.keys()].filter((d) => !b || b.has(d)); if (ds.length < 10) { el.innerHTML = '<div class="note">Sin historia de precios.</div>'; return; }
  const va = ds.map((d) => (a.get(d) / a.get(ds[0])) * 100), vb = b ? ds.map((d) => (b.get(d) / b.get(ds[0])) * 100) : null;
  const W = Math.max(300, el.clientWidth), H = 200, L = 6, R = 44, T = 8, Bm = 18, pw = W - L - R, ph = H - T - Bm, all = [...va, ...(vb || [])], lo = Math.min(...all) * 0.97, hi = Math.max(...all) * 1.03;
  const X = (i) => L + (i / (ds.length - 1)) * pw, Y = (v) => T + (1 - (v - lo) / (hi - lo)) * ph, path = (v) => v.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`).join("");
  let g = ""; for (let k = 0; k <= 3; k++) { const v = lo + ((hi - lo) * k) / 3; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--border)"/><text x="${W - R + 5}" y="${Y(v) + 3}">${n(v, 0)}</text>`; }
  g += [0, ds.length - 1].map((i, j) => `<text x="${X(i)}" y="${H - 4}" text-anchor="${j ? "end" : "start"}">${ds[i].slice(5, 7)}/${ds[i].slice(2, 4)}</text>`).join("");
  if (vb) g += `<path d="${path(vb)}" fill="none" stroke="#94a3b8" stroke-dasharray="4 3"/>`;
  g += `<path d="${path(va)}" fill="none" stroke="#3b82f6" stroke-width="2"/>`;
  el.innerHTML = `<svg width="${W}" height="${H}">${g}</svg><div class="note">US$ 100 invertidos hace 5 años (con dividendos)${vb ? ": " + sym + " " + n(va.at(-1), 0) + " · S&amp;P 500 (punteado) " + n(vb.at(-1), 0) : ""}</div>`;
}

// Composición completa del fondo (como la de TradingView): peso, acciones, valor de mercado y variaciones de 1 mes
const CT = { sort: "w", dir: -1, all: false };
const COLS = [["w", "Peso", (v) => n(v, 2) + "%"], ["sh", "Acciones", (v) => (v == null ? "—" : v >= 1e6 ? n(v / 1e6, 2) + " M" : v >= 1e3 ? n(v / 1e3, 1) + " mil" : n(v, 0))], ["shChg", "Acciones var. 1M", null], ["mv", "Valor de mercado", (v) => (v == null ? "—" : v >= 1e9 ? "US$ " + n(v / 1e9, 2) + " B" : "US$ " + n(v / 1e6, 1) + " M")], ["mvChg", "Valor var. 1M", null]];
// Composición desde TradingView (posiciones principales del último reporte del fondo)
const fromTV = (tv) => (tv?.top?.some((h) => h.s) ? { asOf: tv.date ? new Date(tv.date * 1000).toISOString().slice(0, 10) : null, n: tv.count || tv.top.length, h: tv.top.map((h) => ({ s: h.s, n: h.n, w: h.w, sh: h.sh, shChg: h.shc, mv: h.mv, mvChg: h.mvc })) } : null);
function compTable(C, J) {
  const el = $("compT"); if (!el) return;
  const rows = [...C.h].map((r) => ({ ...r, mv: r.mv ?? (J.aum && r.w ? (J.aum * r.w) / 100 : null) }));
  rows.sort((a, b) => ((a[CT.sort] ?? -Infinity) - (b[CT.sort] ?? -Infinity)) * CT.dir);
  const show = CT.all ? rows : rows.slice(0, 25), inU = (s) => s && UNIVERSE.find((u) => u[0] === s);
  const chg = (v) => (v == null ? '<span class="dim">—</span>' : `<span class="${v >= 0 ? "pos" : "neg"}">${v > 0 ? "+" : ""}${n(v, 2)}%</span>`);
  const sum10 = rows.slice().sort((a, b) => b.w - a.w).slice(0, 10).reduce((a, r) => a + r.w, 0);
  el.innerHTML = `<div class="lbl"><span>Composición del fondo</span><span class="dim2">${C.asOf ? "al " + C.asOf.split("-").reverse().join("/") + " · " : ""}${C.n} posiciones en total · estas ${rows.length} = ${n(sum10, 1)}% del fondo</span></div>
    <div style="overflow-x:auto"><table class="rt ct"><thead><tr><th class="l">Símbolo</th>${COLS.map(([k, l]) => `<th data-k="${k}" style="cursor:pointer">${CT.sort === k ? (CT.dir < 0 ? "↓ " : "↑ ") : ""}${l}</th>`).join("")}</tr></thead><tbody>
    ${show.map((r) => `<tr><td class="l"><span class="tkb">${esc(r.s || "—")}</span>${inU(r.s) ? `<a href="/#empresa?s=${encodeURIComponent(r.s)}" target="_top">${esc(r.n)}</a>` : esc(r.n)}</td>${COLS.map(([k, , f]) => `<td>${f ? f(r[k]) : chg(r[k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    ${rows.length > 25 ? `<button class="btn sm" id="ctMore" style="margin-top:10px">${CT.all ? "Ver menos" : `Ver las ${rows.length}`}</button>` : ""}
    <div class="note">Las ${rows.length} posiciones más grandes de ${C.n}. "Var. 1M" = cambio en el último mes: en acciones muestra si el fondo compró o vendió; en valor, cuánto cambió la posición (precio + compras/ventas). Fuente: TradingView.</div>`;
  el.querySelectorAll("th[data-k]").forEach((th) => (th.onclick = () => { CT.dir = CT.sort === th.dataset.k ? -CT.dir : -1; CT.sort = th.dataset.k; compTable(C, J); }));
  const mb = $("ctMore"); if (mb) mb.onclick = () => { CT.all = !CT.all; compTable(C, J); };
}

async function load(sym) {
  sym = String(sym || "").trim().toUpperCase().replace(/\s+·.*/, ""); if (!sym) return;
  history.replaceState({}, "", "?s=" + encodeURIComponent(sym));
  $("root").innerHTML = '<div class="empty">Cargando…</div>';
  const J = await fetch(`/api/overview?view=etf&sym=${encodeURIComponent(sym)}`).then((r) => r.json()).catch(() => null);
  if (!J || J.error) { $("root").innerHTML = `<div class="empty">No encontré <b>${esc(sym)}</b>.</div>`; return; }
  if (J.type !== "ETF" && J.type !== "MUTUALFUND") { $("root").innerHTML = `<div class="empty"><b>${esc(J.name || sym)}</b> no es un ETF. <a href="/empresa.html?s=${encodeURIComponent(sym)}" style="color:#93c5fd">Abrir su ficha de empresa →</a></div>`; return; }
  document.title = `${sym} · ETF`;
  const ar = ETF_AR[sym], ced = CEDEARS[sym], an = [...J.annual].sort((a, b) => a[0] - b[0]).slice(-15);
  const mix = MIX.map(([k, l, c]) => ({ l, c, v: J.mix?.[k] || 0 })).filter((x) => x.v > 0.0005);
  const top = J.holdings.reduce((a, h) => a + (h.w || 0), 0);
  const inU = (s) => UNIVERSE.find((u) => u[0] === s);
  const avg = an.length ? an.reduce((a, x) => a + x[1], 0) / an.length : null, pos = an.filter((x) => x[1] > 0).length;
  const best = an.length ? an.reduce((a, x) => (x[1] > a[1] ? x : a)) : null, worst = an.length ? an.reduce((a, x) => (x[1] < a[1] ? x : a)) : null;
  const er = J.er, erTxt = er == null ? "" : J.erCat ? (er <= J.erCat ? "más barato que su categoría" : "más caro que su categoría") : "";
  const isBond = (J.mix?.bond || 0) > 0.5, comp = fromTV(J.tv);
  if ((J.mix?.stock || 0) < 0.3) J.sectors = []; // en ETFs de bonos Yahoo informa sectores sin sentido
  if (isBond) J.holdings = [];
  $("root").innerHTML = `
    <div class="eh"><div><h1>${esc(sym)}</h1><div class="nm">${esc(J.name)}</div>
      <div class="tags">${ced ? `<span class="tag ok">CEDEAR en BYMA · ratio ${ced}</span>` : `<span class="tag no">No cotiza en BYMA · hace falta cuenta en EE.UU.</span>`}${ar ? `<span class="tag">${esc(ar[1])} · ${esc(ar[2])}</span>` : ""}${J.category ? `<span class="tag">${esc(J.category)}</span>` : ""}${J.family ? `<span class="tag">${esc(J.family)}</span>` : ""}</div></div>
      <div class="px">US$ ${n(J.px, 2)}<small class="${cls(J.chg)}">${J.chg == null ? "" : (J.chg > 0 ? "+" : "") + n(J.chg, 2) + "%"}</small></div></div>
    ${comp ? `<section class="tile" data-help="comp" id="compT" style="margin-bottom:12px"></section>` : ""}
    <div class="kpis">
      <div class="kpi"><span>Costo anual</span><b>${er == null ? "—" : n(er * 100, 2) + "%"}</b><small>${erTxt}</small></div>
      <div class="kpi"><span>Rendimiento por dividendos</span><b>${J.yld == null ? "—" : n(J.yld * 100, 2) + "%"}</b><small>últimos 12 meses</small></div>
      <div class="kpi"><span>Patrimonio</span><b>${big(J.aum)}</b><small>${J.since ? "desde " + new Date(J.since * 1000).getUTCFullYear() : ""}</small></div>
      <div class="kpi"><span>Beta 3 años</span><b>${n(J.beta3, 2)}</b><small>${J.beta3 == null ? "" : J.beta3 < 0.7 ? "más tranquilo que el S&amp;P" : J.beta3 <= 1.15 ? "se mueve como el S&amp;P" : "más volátil que el S&amp;P"}</small></div>
      <div class="kpi"><span>Promedio anual</span><b class="${cls(avg)}">${pc(avg)}</b><small>${an.length ? `últimos ${an.length} años` : ""}</small></div>
    </div>
    <div class="bento">
      <section class="tile s4" data-help="mix"><div class="lbl"><span>Qué tiene</span></div><div class="donut">${mix.length ? donut(mix.map((m) => ({ v: m.v, c: m.c }))) : ""}<div class="lg">${mix.map((m) => `<div><span style="background:${m.c}"></span>${m.l}<b>${n(m.v * 100, 1)}%</b></div>`).join("") || '<div class="note">Sin datos de composición.</div>'}</div></div></section>
      ${comp ? "" : `<section class="tile s8" data-help="hold"><div class="lbl"><span>Principales posiciones</span>${top ? `<span class="dim2">las 10 primeras = ${n(top * 100, 1)}% del ETF</span>` : ""}</div>
        ${J.holdings.length ? bars(J.holdings.map((h) => [`<b>${esc(h.s || "")}</b>${esc(h.n || "")}`, h.w || 0, inU(h.s) ? `/#empresa?s=${encodeURIComponent(h.s)}` : null])) : `<div class="note">${isBond ? "Es un ETF de bonos: tiene cientos o miles de bonos chicos, abajo está el resumen por calidad crediticia." : (J.mix?.other || 0) > 0.5 ? "No tiene acciones: invierte en el activo físico o en contratos de futuros." : "Yahoo no informa sus posiciones."}</div>`}</section>`}
      ${J.sectors.length ? `<section class="tile ${comp ? (J.ratings.length ? "s4" : "s8") : J.ratings.length ? "s6" : "s12 two"}" data-help="sec"><div class="lbl"><span>Sectores</span></div>${bars([...J.sectors].sort((a, b) => b[1] - a[1]).map(([k, w]) => [SEC_ES[k] || k, w]), "#a78bfa")}</section>` : ""}
      ${J.ratings.length ? `<section class="tile ${comp ? (J.sectors.length ? "s4" : "s8") : J.sectors.length ? "s6" : "s12 two"}" data-help="bond"><div class="lbl"><span>Calidad de los bonos</span></div>${bars(J.ratings.filter(([k]) => k !== "us_government").sort((a, b) => b[1] - a[1]).map(([k, w]) => [RAT[k] || k.toUpperCase(), w]), "#22c55e")}${(() => { const g = J.ratings.find(([k]) => k === "us_government"); return g ? `<div class="note">Bonos del gobierno de EE.UU.: ${n(g[1] * 100, 1)}% de la cartera.</div>` : ""; })()}</section>` : ""}
      <section class="tile s12" data-help="ret"><div class="lbl"><span>Rendimientos</span>${J.ret.asOf ? `<span class="dim2">al ${J.ret.asOf.split("-").reverse().join("/")} · con dividendos</span>` : ""}</div>
        <div class="tw" style="overflow-x:auto"><table class="rt"><thead><tr><th>1 mes</th><th>3 meses</th><th>En el año</th><th>1 año</th><th>3 años (anual)</th><th>5 años (anual)</th><th>10 años (anual)</th></tr></thead><tbody><tr>${["m1", "m3", "ytd", "y1", "y3", "y5", "y10"].map((k) => `<td class="${cls(J.ret[k])}">${pc(J.ret[k])}</td>`).join("")}</tr></tbody></table></div>
        ${an.length ? `<div class="stt"><div><span>Promedio anual</span><b class="${cls(avg)}">${pc(avg)}</b></div><div><span>Mejor año</span><b class="pos">${best[0]} · ${pc(best[1])}</b></div><div><span>Peor año</span><b class="neg">${worst[0]} · ${pc(worst[1])}</b></div><div><span>Años positivos</span><b>${pos} de ${an.length}</b></div></div><div class="chs" id="annCh"></div>` : ""}
      </section>
      <section class="tile s12"><div class="lbl"><span>Precio vs S&amp;P 500 · 5 años</span></div><div class="chs" id="pxCh"></div></section>
    </div>`;
  if (comp) compTable(comp, J);
  annualChart(an); priceChart(sym);
}

mountHelp({
  mix: "En qué invierte el ETF: acciones, bonos, efectivo u otros activos (oro, futuros de commodities).",
  comp: "Las posiciones más grandes del ETF según su último reporte. <b>Peso</b>: qué parte del fondo es cada una. <b>Acciones var. 1M</b>: si el fondo compró o vendió (suele ser igual para todas: entran o salen inversores). <b>Valor var. 1M</b>: cuánto cambió el valor de esa posición. Tocá un título para ordenar.",
  hold: "Las 10 empresas con más peso. Si las 10 primeras suman mucho (más de 50%), el ETF está concentrado: depende mucho de pocas empresas.",
  sec: "Cuánto pesa cada sector. Te sirve para no repetir exposición: si ya tenés mucha tecnología, un ETF con 30% tech te concentra más.",
  bond: "<b>Calidad crediticia</b>: AAA/AA/Gobierno = muy seguro; BB o menos = alto rendimiento (más riesgo).",
  ret: "Rendimientos con dividendos reinvertidos. Los de 3, 5 y 10 años son <b>anuales</b> (promedio compuesto por año). El gráfico muestra cada año calendario y la línea punteada su promedio.",
});
(function init() {
  const list = [...Object.entries(ETF_AR).map(([s, [, , d]]) => [s, d]), ...US_EXTRA.filter((s) => !ETF_AR[s]).map((s) => [s, "EE.UU. (no cotiza en BYMA)"])];
  $("etfs").innerHTML = list.map(([s, d]) => `<option value="${s} · ${esc(d)}">`).join("");
  const go = () => { const v = $("q").value; if (v.trim()) { load(v); $("q").value = ""; } };
  $("q").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  $("q").addEventListener("change", () => { if ($("q").value.includes("·")) go(); });
  load(new URLSearchParams(location.search).get("s") || "SPY");
})();
