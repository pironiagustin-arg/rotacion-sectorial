// Bloque Fundamentals estilo Koyfin dentro de la ficha de empresa: cabecera, crecimiento y valoración,
// precio, múltiplos históricos diarios (Valoración) y estados trimestrales/anuales (Negocio).
// Datos: /api/fundamentals?symbol=X&detail=1 (SEC + Yahoo).
import { state, saveOverride, toast } from "/js/core.js";
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v, d = 1) => (v == null || !isFinite(v) ? '—' : (+v).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d }));
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dLabel = (s) => { const [y, m] = s.split('-'); return `${MES[+m - 1]} ${y.slice(2)}`; };
const dLong = (s) => { const [y, m, d] = s.split('-'); return `${+d} ${MES[+m - 1]} ${y}`; };

const F = {
  x: (v) => nf(v, 1) + 'x',
  x2: (v) => nf(v, 2) + 'x',
  pct: (v) => nf(v, 1) + '%',
  usd: (v) => '$' + nf(v, 2),
  px: (v) => '$' + nf(v, Math.abs(v) >= 10 ? 0 : 2),
  big: (v) => { if (v == null || !isFinite(v)) return '—'; const a = Math.abs(v); return a >= 1e12 ? nf(v / 1e12, 2) + ' T' : a >= 1e9 ? nf(v / 1e9, a >= 1e10 ? 0 : 1) + ' B' : nf(v / 1e6, a >= 1e7 ? 0 : 1) + ' M'; },
  sh: (v) => nf(v / 1e6, Math.abs(v) < 1e9 ? 2 : 0) + ' M',
  ratio: (v) => nf(v, Math.abs(v) < 10 ? 2 : 1) + 'x',
};

const HELP = {
  gy: 'EPS + Dividendo (Peter Lynch): crecimiento anual del BPA + rendimiento por dividendo. Es el retorno anual que da la acción si el múltiplo se mantiene. La línea es el histórico (crecimiento del BPA de los 3 años previos + dividendo de ese momento).',
  fcfy: 'FCF yield = flujo de caja libre de los últimos 12 meses ÷ capitalización. Es la "rentabilidad en caja" que genera la empresa sobre lo que pagás: la inversa del P/FCF.',
  shy: 'Shareholder yield = (dividendos + recompras de acciones − acciones emitidas) de los últimos 12 meses ÷ capitalización. Lo que la empresa le devuelve en efectivo a sus accionistas.',
  roic: 'ROIC = ganancia operativa después de impuestos ÷ capital invertido (patrimonio + deuda − caja). La línea punteada es el costo de capital (WACC aproximado según su beta): si el ROIC está arriba, cada dólar que reinvierte crea valor.',
  price: 'Precio de cierre diario.',
  epsprice: 'Variación % del BPA de los últimos 12 meses y del precio desde el inicio del rango elegido. Si el precio corre más que las ganancias, el PER sube (se encarece); si corre menos, se abarata.',
  dd: 'Drawdown: cuánto está el precio por debajo de su máximo previo.',
  per: 'PER = capitalización / beneficio neto de los últimos 12 meses.',
  peg: 'Curva: PEG histórico = PER ÷ crecimiento anual compuesto real del BPA de los 3 años previos (en %). Arriba: PEG proyectado = PER actual ÷ crecimiento esperado del BPA (consenso de analistas). Debajo de 1 = barata para lo que crece.',
  ps: 'Precio / ventas = capitalización / ingresos de los últimos 12 meses.',
  pfcf: 'Capitalización / flujo de caja libre (operativo − capex) de 12 meses.',
  pocf: 'Capitalización / flujo de caja operativo de 12 meses.',
  pop: 'Capitalización / resultado operativo (EBIT operativo) de 12 meses.',
  evebitda: 'Valor empresa (cap. + deuda − caja) / EBITDA de 12 meses.',
  evebit: 'Valor empresa / EBIT de 12 meses.',
  rev: 'Ingresos del período.', eps: 'Ganancia por acción diluida.', fcf: 'Flujo operativo − inversiones en capital (capex).',
  marg: 'Márgenes sobre ventas: bruto, operativo, neto y de flujo de caja libre.', ni: 'Beneficio neto.', ebitda: 'Resultado antes de intereses, impuestos, depreciaciones y amortizaciones.',
  ocf: 'Caja generada por la operación.', debt: 'Deuda total vs caja + inversiones de corto plazo.', shares: 'Acciones en circulación: si baja, la empresa recompra; si sube, diluye.',
  rent: 'ROE = beneficio 12m / patrimonio · ROA = beneficio 12m / activos · ROIC = EBIT×(1−impuesto) / capital invertido.',
  sbc: 'Pagos a empleados en acciones (costo real que diluye al accionista).', liq: 'Liquidez corriente = activo corriente / pasivo corriente · Deuda / patrimonio.',
};


// ── Guía al tocar "?": qué es, cuándo es bueno o malo, y qué le está pasando a esta acción ──
const GUIDE = {
  gy: { good: "Más de 12% = atractivo: el crecimiento más el dividendo pagan bien.", bad: "Menos de 8% = poco para el riesgo de una acción (los bonos rinden cerca).", trap: "Sirve para empresas estables (slow growers y stalwarts). En cíclicas o empresas que salen de pérdidas el crecimiento del BPA es engañoso.", dir: 1 },
  fcfy: { good: "Más alto = más barata: más de 5% es atractivo, más de 8% muy barata.", bad: "Menos de 2% o negativo = cara o quema caja.", trap: "Baja cuando la empresa invierte fuerte (capex): mirá si es inversión para crecer.", dir: 1 },
  shy: { good: "Más alto = devuelve mucha caja: más de 4% es generoso.", bad: "Negativo = emite más acciones de las que recompra (diluye).", trap: "Recompras con deuda o a precios muy altos no crean valor.", dir: 1 },
  roic: { good: "ROIC por encima del costo de capital = crea valor al reinvertir. Más de 15% es excelente.", bad: "ROIC por debajo del costo de capital = cada dólar reinvertido destruye valor, aunque crezca.", trap: "No aplica a bancos y aseguradoras.", dir: 1 },
  price: { good: "Sube = el mercado paga más por la empresa.", bad: "Baja sostenida sin que caigan las ganancias = puede abaratarse.", dir: 0 },
  epsprice: { good: "Ganancias subiendo más que el precio = la acción se abarata con fundamentos (potencial atraso).", bad: "Precio subiendo mucho más que las ganancias = la suba es por expectativa; más riesgo si las ganancias no acompañan.", trap: "Con ganancias de pico de ciclo, que el precio quede atrás puede ser el mercado anticipando la caída.", dir: 0 },
  per: { good: "Más bajo = más barata por cada dólar de ganancia.", bad: "Más alto = el mercado ya paga mucho crecimiento futuro.", trap: "Ojo: un PER bajo en una cíclica en el pico (ej. memorias, petroleras) suele ser una trampa: las ganancias están infladas y van a caer.", dir: -1 },
  peg: { good: "Menor a 1 = barata para lo que crece. 1–2 = razonable.", bad: "Mayor a 2 = pagás caro el crecimiento.", trap: "Solo sirve con crecimiento estable; en cíclicas o con un año extraordinario da números engañosos.", dir: -1 },
  ps: { good: "Más bajo = más barata por cada dólar de ventas.", bad: "Más alto = exige márgenes altos o mucho crecimiento.", trap: "Compará solo contra su propia historia o el mismo sector: un software y un supermercado tienen P/V muy distintos.", dir: -1 },
  pfcf: { good: "Más bajo = más caja libre por cada dólar invertido.", bad: "Más alto = poca caja libre para lo que vale.", trap: "Sube si la empresa está invirtiendo fuerte (capex alto): no siempre es malo.", dir: -1 },
  pocf: { good: "Más bajo = más barata contra la caja que genera el negocio.", bad: "Más alto = cara contra su caja operativa.", dir: -1 },
  pop: { good: "Más bajo = más barata contra su ganancia operativa.", bad: "Más alto = cara contra lo que gana el negocio en sí.", dir: -1 },
  evebitda: { good: "Más bajo = más barata incluyendo su deuda.", bad: "Más alto = cara; tiene en cuenta deuda y caja, mejor para comparar empresas apalancadas.", trap: "No aplica a bancos ni aseguradoras.", dir: -1 },
  evebit: { good: "Más bajo = más barata incluyendo deuda y amortizaciones.", bad: "Más alto = cara.", dir: -1 },
  rev: { good: "Sube = el negocio crece.", bad: "Baja = pierde ventas o el ciclo se da vuelta.", dir: 1 },
  eps: { good: "Sube = cada acción gana más.", bad: "Baja = cae la ganancia por acción.", trap: "Si el BPA crece más que el beneficio neto, es porque recompra acciones.", dir: 1 },
  fcf: { good: "Sube = más caja libre para dividendos, recompras o bajar deuda.", bad: "Baja o negativo = gasta más de lo que genera.", trap: "Puede bajar por inversiones fuertes que van a dar fruto después.", dir: 1 },
  marg: { good: "Márgenes que suben = poder de precios o eficiencia.", bad: "Márgenes que caen = más competencia o costos.", dir: 1 },
  ni: { good: "Sube = gana más.", bad: "Baja = gana menos.", dir: 1 },
  ebitda: { good: "Sube = el negocio operativo genera más.", bad: "Baja = se debilita la operación.", dir: 1 },
  ocf: { good: "Sube = entra más caja por la operación.", bad: "Baja = cobra peor o vende menos.", dir: 1 },
  debt: { good: "Más caja que deuda (caja neta) = colchón ante crisis.", bad: "Deuda creciendo más rápido que la caja = más riesgo.", trap: "En bancos y financieras la deuda es parte del negocio (es su fondeo).", dir: 0 },
  shares: { good: "Bajan = recompra acciones: cada acción queda dueña de una parte mayor de la empresa (positivo).", bad: "Suben = emite acciones (dilución): tu parte se achica.", dir: -1 },
  rent: { good: "ROE/ROIC altos y estables = negocio con ventaja competitiva. ROIC > 15% es muy bueno.", bad: "Bajando = rinde menos el capital.", trap: "ROE muy alto con ROIC normal suele ser por deuda o por recompras que achican el patrimonio.", dir: 1 },
  sbc: { good: "Bajo contra ventas (< 5%) = poca dilución.", bad: "Alto (> 10% de ventas) = paga sueldos con acciones y diluye; es un costo real aunque no salga de caja.", dir: -1 },
  liq: { good: "Liquidez corriente > 1,5 = paga cómodo lo de corto plazo. Deuda/patrimonio < 1 = poco apalancada.", bad: "Liquidez < 1 o deuda/patrimonio > 2 = más riesgo financiero.", trap: "En bancos, tarjetas (como AXP) y aseguradoras estos ratios no se leen así: su deuda es su materia prima y no clasifican activos corrientes.", dir: 0 },
};
const isFin = () => /financial/i.test(D?.head?.sector || "");
const pct = (a, b) => (a != null && b != null && b !== 0 ? (a / Math.abs(b) - 1) * 100 : null);
const sgnp = (v, d = 0) => (v == null || !isFinite(v) ? "—" : (v > 0 ? "+" : "") + nf(v, d) + "%");
function firstLast(rows, k) { const v = rows.filter((r) => r[k] != null && isFinite(r[k])); return v.length >= 2 ? [v[0], v.at(-1), v.length] : null; }
function readBiz(k) {
  const rows = (PERIOD === "q" ? D.quarters : D.years).slice(-(PERIOD === "q" ? NQ : NY)), per = PERIOD === "q" ? "trimestres" : "años";
  const g = GUIDE[k], b = BIZ.find((x) => x.id === k), fl = (key) => firstLast(rows, key);
  const out = [];
  if (k === "shares") {
    const f = fl("shares"); if (!f) return "";
    const ch = pct(f[1].shares, f[0].shares);
    out.push(ch < -0.5 ? `Bajó ${nf(-ch, 1)}% en ${f[2]} ${per}: está <b class="pos">recomprando acciones</b>, cada acción queda dueña de más ganancia.` : ch > 0.5 ? `Subió ${nf(ch, 1)}% en ${f[2]} ${per}: <b class="neg">dilución</b>, tu parte de la empresa se achica.` : "Casi sin cambios: no recompra ni diluye de forma relevante.");
    const fe = fl("eps"), fn = fl("ni");
    if (fe && fn && ch < -0.5) out.push(`Por eso el BPA (${sgnp(pct(fe[1].eps, fe[0].eps))}) crece más que el beneficio neto (${sgnp(pct(fn[1].ni, fn[0].ni))}).`);
  } else if (k === "sbc") {
    const l = [...rows].reverse().find((r) => r.sbc != null && r.rev);
    if (!l) return "";
    const sr = (l.sbc / l.rev) * 100, sf = l.fcf > 0 ? (l.sbc / l.fcf) * 100 : null;
    out.push(`En ${l.label} equivale al <b class="${sr > 10 ? "neg" : sr > 5 ? "mid" : "pos"}">${nf(sr, 1)}% de las ventas</b>${sf != null ? ` y al ${nf(sf, 0)}% del flujo de caja libre` : ""}: ${sr > 10 ? "alto, diluye bastante" : sr > 5 ? "moderado" : "bajo, poca dilución"}.`);
    const fs = fl("shares"); if (fs) { const ch = pct(fs[1].shares, fs[0].shares); out.push(ch < 0 ? `Igual las acciones bajaron ${nf(-ch, 1)}%: las recompras compensan esa dilución.` : `Y las acciones subieron ${nf(ch, 1)}%: la dilución no se compensa con recompras.`); }
  } else if (k === "liq") {
    const l = [...rows].reverse().find((r) => r.cur != null || r.de != null); if (!l) return isFin() ? "No se publica para esta empresa: es financiera." : "";
    if (l.cur != null) out.push(`Liquidez corriente <b class="${l.cur >= 1.5 ? "pos" : l.cur >= 1 ? "mid" : "neg"}">${nf(l.cur, 2)}</b>: ${l.cur >= 1.5 ? "paga cómodo sus deudas de corto plazo" : l.cur >= 1 ? "alcanza justo para lo de corto plazo" : "tiene más deudas de corto plazo que activos líquidos"}.`);
    if (l.de != null) out.push(`Deuda/patrimonio <b class="${l.de < 1 ? "pos" : l.de <= 2 ? "mid" : "neg"}">${nf(l.de, 2)}</b>: ${l.de < 0.5 ? "casi sin deuda" : l.de < 1 ? "deuda moderada" : l.de <= 2 ? "apalancada" : "muy apalancada"}.`);
    if (isFin()) out.push("Como es una financiera, tomalo con pinzas: su deuda es su fondeo.");
  } else if (k === "debt") {
    const l = [...rows].reverse().find((r) => r.debt != null || r.cash != null); if (!l) return "";
    const net = (l.cash ?? 0) - (l.debt ?? 0);
    out.push(isFin() ? "Financiera: la deuda es su fondeo, no se lee como riesgo directo." : net >= 0 ? `Tiene <b class="pos">caja neta de ${F.big(net)}</b> (más caja que deuda).` : `Tiene <b class="${-net > (l.cash || 0) ? "neg" : "mid"}">deuda neta de ${F.big(-net)}</b>.`);
    const fd = fl("debt"); if (fd) { const ch = pct(fd[1].debt, fd[0].debt); if (Math.abs(ch) > 15) out.push(`La deuda ${ch > 0 ? "subió" : "bajó"} ${nf(Math.abs(ch), 0)}% en ${fd[2]} ${per}.`); }
  } else if (k === "rent") {
    const l = [...rows].reverse().find((r) => r.roe != null || r.roic != null); if (!l) return "";
    if (l.roic != null) out.push(`ROIC ${nf(l.roic, 1)}%: <b class="${l.roic >= 15 ? "pos" : l.roic >= 8 ? "mid" : "neg"}">${l.roic >= 15 ? "excelente uso del capital" : l.roic >= 8 ? "aceptable" : "rinde poco el capital"}</b>.`);
    if (l.roe != null && l.roic != null && l.roe > l.roic * 1.8) out.push(`El ROE (${nf(l.roe, 0)}%) muy por encima del ROIC indica deuda o recompras que achican el patrimonio.`);
    const f = fl("roe"); if (f) { const d = f[1].roe - f[0].roe; if (Math.abs(d) > 3) out.push(`El ROE ${d > 0 ? "mejoró" : "empeoró"} ${nf(Math.abs(d), 0)} puntos en ${f[2]} ${per}.`); }
  } else if (k === "marg") {
    for (const [key, nm] of [["mGross", "bruto"], ["mOp", "operativo"], ["mFcf", "de FCF"]]) { const f = fl(key); if (f) { const d = f[1][key] - f[0][key]; out.push(`Margen ${nm}: ${nf(f[0][key], 1)}% → ${nf(f[1][key], 1)}% (<span class="${d >= 0 ? "pos" : "neg"}">${d >= 0 ? "+" : ""}${nf(d, 1)} pp</span>).`); } }
  } else {
    const key = b?.series[0].k, f = key && fl(key); if (!f) return "";
    const ch = pct(f[1][key], f[0][key]), good = (ch ?? 0) * (g.dir || 1) >= 0;
    out.push(`En ${f[2]} ${per} pasó de ${b.fmt(f[0][key])} a ${b.fmt(f[1][key])} (<b class="${good ? "pos" : "neg"}">${sgnp(ch)}</b>): ${good ? "positivo" : "negativo"}.`);
    if (k === "eps") { const fn = fl("ni"); if (fn) { const cn = pct(fn[1].ni, fn[0].ni); if (ch - cn > 3) out.push(`Crece más que el beneficio neto (${sgnp(cn)}) gracias a las recompras.`); } }
    if (k === "fcf") { const fo = fl("ocf"); if (fo && ch < 0 && pct(fo[1].ocf, fo[0].ocf) > 0) out.push("El flujo operativo sí creció: la caída viene de más inversión (capex), no de un peor negocio."); }
  }
  return out.join(" ");
}
function readVal(k) {
  const j0 = cutoff(D.prices.d, VRANGE), arr = (k === "price" ? D.prices.c : D.mult[k] || []).slice(j0).filter((x) => x != null && isFinite(x));
  if (arr.length < 5) return "";
  const now = arr.at(-1), avg = arr.reduce((a, b) => a + b, 0) / arr.length, lo = Math.min(...arr), hi = Math.max(...arr);
  if (k === "epsprice") { const e = epsVsPrice(j0); return e.gap == null ? "" : `En ${VRANGE} el BPA ${e.eL >= 0 ? "subió" : "bajó"} ${nf(Math.abs(e.eL), 0)}% y el precio ${e.pL >= 0 ? "subió" : "bajó"} ${nf(Math.abs(e.pL), 0)}%: ${Math.abs(e.gap) < 5 ? "el precio acompaña a las ganancias" : e.gap > 0 ? `<b class="neg">el precio se adelantó ${nf(e.gap, 0)} puntos</b>, por eso el PER subió` : `<b class="pos">el precio quedó ${nf(-e.gap, 0)} puntos atrás de las ganancias</b>, por eso el PER bajó`}.`; }
  if (k === "price") return `En ${VRANGE} ${now >= arr[0] ? "subió" : "bajó"} ${nf(Math.abs(pct(now, arr[0])), 1)}%; está ${nf(Math.abs(pct(now, hi)), 1)}% debajo del máximo del período.`;
  const d = pct(now, avg), pos = hi > lo ? ((now - lo) / (hi - lo)) * 100 : 50, fx = VAL[k][1];
  if (INV.has(k)) {
    const o = [`Hoy ${fx(now)} contra un promedio de ${fx(avg)} en ${VRANGE}: <b class="${d > 5 ? "pos" : d < -5 ? "neg" : "mid"}">${Math.abs(d) < 5 ? "en su promedio" : d > 0 ? "más alto que su promedio (mejor)" : "más bajo que su promedio (peor)"}</b>.`];
    if (k === "roic" && D.head.wacc != null) o.push(now > D.head.wacc ? `Está <b class="pos">${nf(now - D.head.wacc, 1)} puntos sobre su costo de capital</b> (${nf(D.head.wacc, 1)}%): crea valor.` : `Está <b class="neg">debajo de su costo de capital</b> (${nf(D.head.wacc, 1)}%): reinvertir no crea valor.`);
    if (k === "fcfy") o.push(now >= 5 ? "Más de 5%: rendimiento en caja atractivo." : now < 2 ? "Menos de 2%: cara contra la caja que genera." : "Entre 2% y 5%: razonable.");
    if (k === "gy") { const L = lynchNow(); if (L && !L.na) o.push(`Con el crecimiento esperado por analistas: ${nf(L.g, 1)}% + ${nf(L.y, 1)}% de dividendo = <b>${nf(L.tot, 1)}% anual</b>.`); }
    return o.join(" ");
  }
  const out = [`Hoy ${fx(now)} contra un promedio de ${fx(avg)} en ${VRANGE}: <b class="${d < -5 ? "pos" : d > 5 ? "neg" : "mid"}">${Math.abs(d) < 5 ? "en su promedio" : d < 0 ? `${nf(-d, 0)}% más barata que su promedio` : `${nf(d, 0)}% más cara que su promedio`}</b>${pos < 15 ? ", cerca del piso del período" : pos > 85 ? ", cerca del techo del período" : ""}.`];
  if (k === "per" && d < -15) { const q = D.quarters.slice(-5).filter((r) => r.ni != null); if (q.length >= 5 && pct(q.at(-1).ni, q[0].ni) > 40) out.push(`Pero el beneficio creció ${nf(pct(q.at(-1).ni, q[0].ni), 0)}% en un año: parte del abaratamiento viene de ganancias muy altas; confirmá que sean sostenibles.`); }
  if (k === "peg" && D.head.pegFwd != null) out.push(`Con el crecimiento esperado por analistas da ${nf(D.head.pegFwd, 2)}: ${D.head.pegFwd < 1 ? "barata para lo que se espera que crezca" : D.head.pegFwd <= 2 ? "razonable" : "cara para lo que se espera que crezca"}.`);
  return out.join(" ");
}
function openGuide(btn) {
  ROOT.querySelectorAll(".kf-pop").forEach((x) => x.remove());
  const k = btn.dataset.q, g = GUIDE[k] || {}, card = btn.closest(".kf-ch");
  const read = VIEW === "val" ? readVal(k) : readBiz(k);
  const dirTxt = g.dir === 1 ? "Mejor si <b>sube</b>." : g.dir === -1 ? "Mejor si es <b>más bajo</b>." : "Depende del contexto.";
  const pop = document.createElement("div"); pop.className = "kf-pop";
  pop.innerHTML = `<button class="kf-px" aria-label="Cerrar">×</button><div class="kf-pq">Qué es</div><div>${esc(HELP[k] || "")}</div>
    <div class="kf-pq">Cómo leerlo · ${dirTxt}</div><div><span class="pos">▲</span> ${esc(g.good || "")}</div><div><span class="neg">▼</span> ${esc(g.bad || "")}</div>${g.trap ? `<div class="kf-pt">⚠ ${esc(g.trap)}</div>` : ""}
    ${read ? `<div class="kf-pq">Qué pasa en ${esc(D.symbol)}</div><div>${read}</div>` : ""}`;
  card.appendChild(pop);
  pop.querySelector(".kf-px").onclick = (e) => { e.stopPropagation(); pop.remove(); };
}
document.addEventListener("click", (e) => {
  const q = e.target.closest?.(".kf-q");
  if (q && ROOT?.contains(q)) { e.stopPropagation(); const open = q.closest(".kf-ch").querySelector(".kf-pop"); open ? open.remove() : openGuide(q); return; }
  if (!e.target.closest?.(".kf-pop")) ROOT?.querySelectorAll(".kf-pop").forEach((x) => x.remove());
});

const CACHE = new Map();
let D = null, SYM = null, ROOT = null, VIEW = "val", PRANGE = "2A", VRANGE = "2A", SHOW_AVG = true, PERIOD = "q", NQ = 8, NY = 10;
const CH = [];

const cutoff = (dates, r) => {
  if (r === "5A") return 0;
  const last = new Date(dates.at(-1));
  const from = r === "YTD" ? new Date(Date.UTC(last.getUTCFullYear(), 0, 1)) : new Date(+last - { "1S": 7, "1M": 30, "6M": 182, "1A": 365, "2A": 730, "3A": 1095 }[r] * 864e5);
  const iso = from.toISOString().slice(0, 10);
  const i = dates.findIndex((d) => d >= iso); return i < 0 ? 0 : i;
};

// Monta (o vuelve a montar tras un re-render de la ficha) el bloque en `el`
export async function mountFundView(el, sym) {
  if (!el) return;
  ROOT = el; SYM = sym;
  if (CACHE.has(sym)) { D = CACHE.get(sym); return render(); }
  el.innerHTML = `<div class="kf-card kf-load">Cargando fundamentals de ${esc(sym)}…</div>`;
  try {
    const r = await fetch("/api/fundamentals?detail=1&symbol=" + encodeURIComponent(sym));
    const j = await r.json(); if (!r.ok || !j.mult) throw new Error(j.error || "HTTP " + r.status);
    CACHE.set(sym, j);
    if (SYM !== sym || !ROOT.isConnected) return;
    D = j; render();
  } catch (e) { if (SYM === sym && ROOT.isConnected) ROOT.innerHTML = `<div class="kf-card kf-load">No se pudieron traer los fundamentals: ${esc(e.message)}</div>`; }
}
let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => D && ROOT?.isConnected && drawAll(), 150); });

function seg(opts, cur, attr) { return `<div class="kf-seg">${opts.map(([k, l]) => `<button data-${attr}="${k}" class="${String(k) === String(cur) ? "on" : ""}">${l}</button>`).join("")}</div>`; }

function render() {
  const h = D.head, el = ROOT;
  const dom = (() => { try { return new URL(h.website).hostname.replace(/^www\./, ""); } catch { return null; } })();
  const asOf = new Date(D.asOf); const asTxt = `Datos al ${asOf.getDate()} ${MES[asOf.getMonth()]}`;
  const t = D.table, iCur = t.cols.indexOf("Últ. 12M"), nEst = t.cols.length - iCur - 1;
  const cell = (row, v, i) => {
    if (v == null) return `<td class="kf-n na ${i === iCur + 1 ? "sep" : ""}">—</td>`;
    const txt = row.pct ? (v > 0 ? "+" : "") + nf(v, 0) + "%" : nf(v, 1);
    return `<td class="kf-n ${row.pct ? (v >= 0 ? "pos" : "neg") : ""} ${i === iCur && !row.pct ? "b" : ""} ${i === iCur + 1 ? "sep" : ""}">${txt}</td>`;
  };
  const ini = esc(D.symbol.slice(0, 2));
  el.innerHTML = `
    <div class="kf-top">
      <div class="kf-left">
        <div class="kf-card kf-head">
          <div class="kf-id">
            <div class="kf-logo">${dom ? `<img src="https://www.google.com/s2/favicons?domain=${esc(dom)}&sz=128" alt="" onerror="this.outerHTML='<span>${ini}</span>'">` : `<span>${ini}</span>`}</div>
            <div><div class="kf-name">${esc(h.name)}</div><div class="kf-mut">${esc(D.symbol)} · ${esc(h.sector || "")}</div></div>
          </div>
          <div class="kf-stats">
            <div><b>${F.big(h.mcap)} $</b><span>Capitalización</span></div>
            <div><b>${h.fpe != null ? nf(h.fpe, 1) + "x" : "—"}</b><span title="${h.fpeSrc === "ntm" ? "Precio ÷ BPA estimado de los próximos 12 meses (mezcla del año fiscal en curso y el siguiente, consenso Yahoo)" : "Forward P/E de Yahoo (año fiscal siguiente)"}">Fwd P/E (NTM)</span></div>
            <div><b>${nf(h.price, 2)} US$</b><span>Precio ${h.chg != null ? `<i class="${h.chg >= 0 ? "up" : "dn"}">${h.chg >= 0 ? "▲ +" : "▼ "}${nf(h.chg, 2)}%</i>` : ""}</span></div>
            <small>${h.divY > 0 ? `Dividendo ${nf(h.divY, 2)}%${h.payout != null ? ` · payout ${nf(h.payout, 0)}%` : ""} · ` : h.divY === 0 || h.divY == null ? "Sin dividendo · " : ""}${asTxt}</small>
          </div>
        </div>
        <div class="kf-card">
          <h4 class="kf-h">Crecimiento y valoración</h4>
          <div class="kf-tw"><table class="kf-tbl"><thead><tr><th class="l"></th>${t.cols.map((c, i) => `<th class="${i === iCur + 1 ? "sep" : ""}">${esc(c)}</th>`).join("")}</tr></thead>
          <tbody>${t.rows.map((r) => `<tr><td class="l">${esc(r.k)}</td>${r.v.map((v, i) => cell(r, v, i)).join("")}</tr>`).join("")}</tbody></table></div>
          <div class="kf-note">10A/5A/3A: crecimiento anual compuesto · PER y P/V: mediana del período${nEst ? " · e = estimación de analistas (AF = año fiscal)" : ""} · ${esc(D.source)}</div>
        </div>
      ${techCard()}
      </div>
      <div class="kf-right">
        <div class="kf-card kf-price">
          <div class="kf-row" id="kfPR"></div>
          <div class="fc" data-c="top"></div>
          <div class="kf-ddl" id="kfDDl"></div>
          <div class="fc" data-c="dd"></div>
        </div>
        <div class="kf-card" id="kfIns"><h4 class="kf-h">Compras de directivos</h4><div class="kf-mut">Cargando…</div></div>
      </div>
    </div>
    <div class="kf-switch">${seg([["neg", "Negocio"], ["val", "Valoración"]], VIEW, "view")}</div>
    <div class="kf-card kf-ctrl" id="kfCtrl"></div>
    <div class="kf-grid" id="kfGrid"></div>
    <div id="kfDiff"></div>
    <div class="kf-card kf-my" id="kfMy"></div>`;
  el.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { VIEW = b.dataset.view; render(); }));
  renderBody(); renderIns(); renderMy();
}

// Score técnico (0-100): tendencia 20 + fuerza relativa vs S&P 25 + contracción de volatilidad 35 + setup 20
// ---------- Retorno estilo Lynch: crecimiento del BPA + dividendo (clave para slow growers y stalwarts) ----------
function lynchNow() {
  const h = D.head, epsRow = D.table.rows.find((r) => r.k === "BPA");
  const g = h.gProj != null && h.gProj > -50 ? h.gProj : epsRow?.v?.[1] ?? null; if (g == null) return null;
  const y = h.divY || 0, per = h.perNow ?? h.fpe;
  return { g, y, tot: g + y, pegy: per > 0 && g + y > 0 ? per / (g + y) : null, src: h.gProj != null ? "esperado 2 años" : "histórico 5 años", na: g > 35 || g < -5 };
}
function lynchBox() {
  const L = lynchNow(); if (!L) return "";
  if (L.na) return `<div class="kf-mut" style="font-size:12px;margin:2px 0 6px">Hoy no aplica: el crecimiento esperado del BPA (${nf(L.g, 0)}%) es extremo o viene de pérdidas. Sirve para empresas estables.</div>`;
  const col = L.tot >= 12 ? "pos" : L.tot >= 8 ? "mid" : "neg";
  return `<div class="kf-ly"><div><span>Crec. BPA</span><b>${nf(L.g, 1)}%</b><small>${L.src}</small></div><i>+</i><div><span>Dividendo</span><b>${nf(L.y, 1)}%</b></div><i>=</i><div><span>Retorno anual</span><b class="${col}">${nf(L.tot, 1)}%</b></div>${L.pegy != null ? `<div title="PER ÷ (crecimiento + dividendo). Menos de 1 = barata; más de 2 = cara"><span>PEGY</span><b class="${L.pegy < 1 ? "pos" : L.pegy <= 2 ? "mid" : "neg"}">${nf(L.pegy, 2)}</b></div>` : ""}</div>`;
}

// ---------- Compras de directivos (Form 4, solo compras en el mercado; las ventas no se muestran) ----------
let INS_DATA = null;
const TOP_ROLE = /chief executive|\bceo\b|chief financial|\bcfo\b|(^|[,;&]\s*)president\b|chair|chief operating|\bcoo\b/i; // "EVP and Group President" no cuenta como alta dirección
function renderIns() {
  const el = ROOT.querySelector("#kfIns"); if (!el) return;
  const go = (j) => {
    const L = (j?.tx || []).filter((t) => t.s === D.symbol && t.type === "buy").sort((a, b) => b.date.localeCompare(a.date));
    const px = D.head.price ?? j?.px?.[D.symbol], tot = L.reduce((a, t) => a + t.value, 0), top = L.filter((t) => TOP_ROLE.test(t.role)), who = new Set(L.map((t) => t.who)).size;
    const amt = (v) => (v >= 1e6 ? `US$ ${nf(v / 1e6, 1)} M` : `US$ ${nf(v / 1e3, 0)} K`);
    const read = !L.length ? "Ningún directivo compró acciones en el mercado en los últimos 90 días. No es negativo: la mayoría nunca compra." : top.length ? `<b class="pos">Señal fuerte:</b> compró la alta dirección (${top.map((t) => esc(t.role)).filter((v, i, a) => a.indexOf(v) === i).join(", ")}). Los que más saben del negocio pusieron su plata.` : who >= 3 ? `<b class="pos">Señal fuerte:</b> ${who} directivos distintos compraron (compras en grupo).` : `<b>Señal moderada:</b> compraron directores o gerentes; pesa más si compra el CEO o el CFO.`;
    el.innerHTML = `<h4 class="kf-h">Compras de directivos <span class="kf-mut" style="text-transform:none;letter-spacing:0;font-weight:400">· últimos 90 días · las ventas no se muestran</span></h4>
      <div class="kf-ins-r">${read}</div>
      ${L.length ? `<div class="kf-ins-s"><div><span>Total comprado</span><b>${amt(tot)}</b></div><div><span>Directivos</span><b>${who}</b></div><div><span>Alta dirección</span><b class="${top.length ? "pos" : ""}">${top.length ? "Sí" : "No"}</b></div></div>
      <table class="kf-tbl kf-ins"><thead><tr><th class="l">Quién</th><th>Fecha</th><th>Monto</th><th>Compró a → hoy</th></tr></thead><tbody>${L.slice(0, 6).map((t) => { const ch = px ? (px / t.px - 1) * 100 : null; return `<tr><td class="l"><b>${esc(t.who)}</b>${TOP_ROLE.test(t.role) ? ' <span class="kf-top-r">alta dirección</span>' : ""}<br><span class="kf-mut">${esc(t.role)}</span></td><td class="kf-n">${t.date.slice(8)}/${t.date.slice(5, 7)}</td><td class="kf-n b">${amt(t.value)}</td><td class="kf-n">${nf(t.px, 2)}<br><span class="${ch >= 0 ? "pos" : "neg"}">${ch != null ? (ch >= 0 ? "+" : "") + nf(ch, 1) + "%" : ""}</span></td></tr>`; }).join("")}</tbody></table>` : ""}`;
  };
  if (INS_DATA) return go(INS_DATA);
  fetch("/data/insiders.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((j) => { INS_DATA = j; go(j); }).catch(() => go(null));
}

// ---------- Mi análisis: tesis, precio de entrada, venta y stop (se guarda en la cuenta o en el navegador) ----------
function myThesis() { const o = state.ov?.get(D.symbol); return { notes: o?.notes || "", ...(o?.metrics?.thesis || {}) }; }
function renderMy() {
  const el = ROOT.querySelector("#kfMy"); if (!el) return;
  const t = myThesis(), px = D.head.price;
  const dist = (v) => (v > 0 && px ? `<small class="${v >= px ? "pos" : "neg"}">${v >= px ? "+" : ""}${nf((v / px - 1) * 100, 1)}% del precio</small>` : "<small>&nbsp;</small>");
  const rr = t.entry > 0 && t.target > 0 && t.stop > 0 && t.entry > t.stop ? (t.target - t.entry) / (t.entry - t.stop) : null;
  el.innerHTML = `<h4 class="kf-h">Mi análisis <span class="kf-mut" style="text-transform:none;letter-spacing:0;font-weight:400">· ${state.user ? "se guarda en tu cuenta" : "se guarda en este navegador (iniciá sesión en el Screener para sincronizar)"} · los precios se marcan en el gráfico</span></h4>
    <div class="kf-my-g">
      <label>Precio de entrada<input type="number" step="any" id="myEntry" value="${t.entry ?? ""}" placeholder="${nf(px, 2)}">${dist(t.entry)}</label>
      <label>Precio de venta (objetivo)<input type="number" step="any" id="myTarget" value="${t.target ?? ""}">${dist(t.target)}</label>
      <label>Stop<input type="number" step="any" id="myStop" value="${t.stop ?? ""}">${dist(t.stop)}</label>
      <div class="kf-my-rr"><span>Ganancia / riesgo</span><b class="${rr == null ? "" : rr >= 2 ? "pos" : rr >= 1 ? "mid" : "neg"}">${rr == null ? "—" : nf(rr, 1) + " a 1"}</b><small>${rr == null ? "completá los 3 precios" : rr >= 2 ? "buena: ganás el doble de lo que arriesgás" : "baja: buscá 2 a 1 o más"}</small></div>
    </div>
    <textarea id="myNotes" placeholder="Tu análisis: por qué la comprarías, qué tiene que pasar, cuándo vender…">${esc(t.notes)}</textarea>
    <div style="display:flex;gap:10px;align-items:center;margin-top:8px"><button class="kf-save" id="mySave">Guardar</button><span class="kf-mut" id="myMsg">${t.updated ? "Última edición " + esc(t.updated) : ""}</span></div>`;
  el.querySelector("#mySave").onclick = async () => {
    const num = (id) => { const v = parseFloat(el.querySelector(id).value); return isFinite(v) && v > 0 ? v : null; };
    const cur = state.ov?.get(D.symbol)?.metrics?.thesis || {};
    const d = new Date(), upd = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
    const ok2 = await saveOverride(D.symbol, { notes: el.querySelector("#myNotes").value || null, metrics: { thesis: { ...cur, entry: num("#myEntry"), target: num("#myTarget"), stop: num("#myStop"), updated: upd } } });
    if (ok2) { toast("Análisis guardado"); renderMy(); drawAll(); }
  };
}

// Misma estrategia que la página Técnico: 5 condiciones + sector (de data/tech.json) + gatillo
let TECH_DATA = null;
const SECQ_TXT = { lead: ["Líder", "#22c55e"], impr: ["Mejorando", "#3b82f6"], weak: ["Debilitándose", "#f59e0b"], lag: ["Rezagado", "#ef4444"] };
function fillSector() {
  const el = document.getElementById("ktSec"); if (!el) return;
  const go = (j) => { const r = j?.rows?.find((x) => x.s === D.symbol); const sx = r && j.sectors.find((x) => x.sec === r.sec); if (!sx) { el.innerHTML = '<span class="dim">Sector: sin datos</span>'; return; }
    const ok2 = (sx.quad === "lead" || sx.quad === "impr") && sx.trendW, t = (sx.quad === "lead" || sx.quad === "impr") && !sx.trendW ? ["Vigilar (sin tendencia semanal)", "#94a3b8"] : SECQ_TXT[sx.quad];
    el.innerHTML = `<span class="ck ${ok2 ? "y" : "n"}">${ok2 ? "✓" : "✗"}</span> Sector (${sx.etf}): <b style="color:${t[1]}">${t[0]}</b>${ok2 ? "" : " · no se compra en sectores débiles"}`; };
  if (TECH_DATA) return go(TECH_DATA);
  fetch("/data/tech.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((j) => { TECH_DATA = j; go(j); }).catch(() => {});
}
function techCard() {
  const T = D.tech; if (!T || !T.pillars) return "";
  setTimeout(fillSector, 0);
  const m2 = (v) => "$" + nf(v, 2);
  const P = [
    ["trendD", "Tendencia diaria", `Precio ${m2(T.px)} · EMA20 ${m2(T.e20)} · EMA50 ${m2(T.e50)} · EMA200 ${m2(T.e200)}`],
    ["trendW", "Tendencia semanal", `Precio ${m2(T.cw)} · EMA20s ${m2(T.w20)} · EMA50s ${m2(T.w50)}${T.w200 != null ? ` · EMA200s ${m2(T.w200)}` : ""}`],
    ["rs", "Fuerza relativa", `${T.rsLvl >= 0 ? "+" : ""}${nf(T.rsLvl, 1)}% vs su promedio de 6 meses · ${T.rs3w >= 0 ? "+" : ""}${nf(T.rs3w, 1)}% contra el S&P en 3 semanas`],
    ["mom", "MACD + RSI", `MACD ${nf(T.macd, 2)} vs señal ${nf(T.macdSig, 2)} · RSI ${nf(T.rsi, 0)}`],
    ["vol", "Volumen", `Volumen en subas ÷ bajas (50 ruedas): ${nf(T.ud, 2)}x`],
  ];
  const S = { buy: ["COMPRAR", "#22c55e", "Cumple todo y hoy se activó el gatillo"], ready: ["Preparada", "#3b82f6", `Comprar si cierra arriba de ${m2(T.pivot)} con volumen`], wait: ["Esperar", "#f59e0b", T.why === "estirada" ? "Estirada: esperar retroceso a la EMA20" : "Stop lejos: esperar retroceso a la EMA20"], near: ["Le falta 1", "#94a3b8", "Cumple 4 de 5 condiciones"], no: ["No", "#64748b", `Cumple ${T.nOk} de 5`] }[T.sig];
  return `<div class="kf-card kt"><h4 class="kf-h">Análisis técnico <button class="kf-q2" title="La misma estrategia de la página Técnico. 5 condiciones: tendencia diaria (EMA20 > EMA50 > EMA200, precio sobre la EMA50), tendencia semanal, fuerza relativa contra el S&P 500 (sobre su promedio de 6 meses y subiendo en 3 semanas), MACD sobre su señal con RSI 45-70, y volumen de acumulación. Además, el sector tiene que estar Líder o Mejorando. COMPRAR = todo ✓ y se activó el gatillo (ruptura con volumen o rebote en EMA20/50). Preparada = falta el gatillo. Esperar = estirada o stop lejos.">?</button></h4>
    <div class="kt-sig" style="border-color:${S[1]};background:${S[1]}14"><b style="color:${S[1]}">${S[0]}</b><span>${S[2]}</span></div>
    <div class="kt-pl">${P.map(([k, l, tip]) => `<div title="${esc(tip)}"><span class="ck ${T.pillars[k] ? "y" : "n"}">${T.pillars[k] ? "✓" : "✗"}</span>${l}<small>${esc(tip)}</small></div>`).join("")}<div id="ktSec" class="dim">Sector…</div></div>
    <div class="kt-lv"><div><span>Gatillo</span><b>${m2(T.pivot)}</b><small>${T.toPivot >= 0 ? "+" : ""}${nf(T.toPivot, 1)}%</small></div><div><span>Stop</span><b>${m2(T.stop)}</b><small class="${T.risk <= 8 ? "pos" : "neg"}">−${nf(T.risk, 1)}%</small></div><div><span>vs EMA20</span><b>${T.d20 >= 0 ? "+" : ""}${nf(T.d20, 1)}%</b><small>${T.d20 > 8 ? "estirada" : "ok"}</small></div></div></div>`;
}

function renderBody() {
  const ctrl = $("#kfCtrl", ROOT), grid = $("#kfGrid", ROOT);
  const avgTog = `<label class="kf-tog"><input type="checkbox" id="kfAvg" ${SHOW_AVG ? "checked" : ""}><i></i>Promedio del período</label>`;
  if (VIEW === "val") {
    ctrl.innerHTML = seg(["YTD", "1M", "6M", "1A", "2A", "3A", "5A"].map((k) => [k, k]), VRANGE, "vr") + avgTog;
    const cards = [["price", "Precio de la acción"], ["epsprice", "BPA vs precio"], ["per", "PER"], ["peg", "PEG"], ["ps", "Precio / ventas"], ["pfcf", "Precio / flujo de caja libre"], ["pocf", "Precio / flujo de caja operativo"], ["pop", "Precio / resultado operativo"], ["evebitda", "VE / EBITDA"], ["evebit", "VE / EBIT"], ["fcfy", "FCF yield"], ["shy", "Shareholder yield"], ["roic", "ROIC vs costo de capital"], ["gy", "EPS + Dividendo"]];
    const has = cards.filter(([k]) => k === "price" || (k === "epsprice" ? D.mult.per.some((v) => v != null) : k === "gy" ? lynchNow() || (D.mult.gy || []).some((v) => v != null) : (D.mult[k] || []).some((v) => v != null)));
    const miss = cards.length - has.length;
    grid.innerHTML = has.map(([k, l]) => card(k, l)).join("") + (miss ? `<div class="kf-card kf-miss">Sin datos para ${miss} indicador(es): no aplican a este tipo de empresa (ej. bancos) o no hay estados contables.</div>` : "");
    ctrl.querySelectorAll("[data-vr]").forEach((b) => (b.onclick = () => { VRANGE = b.dataset.vr; renderBody(); }));
  } else {
    const all = PERIOD === "q" ? D.quarters : D.years, n = PERIOD === "q" ? NQ : NY;
    const opts = PERIOD === "q" ? [[8, "8T"], [12, "12T"], [20, "5 años"], [40, "10 años"]] : [[5, "5 años"], [10, "10 años"], [99, "Todo"]];
    ctrl.innerHTML = seg([["q", "Trimestral"], ["y", "Anual"]], PERIOD, "per") + seg(opts.filter(([k]) => k <= Math.max(all.length, opts[0][0])), n, "n") + avgTog
      + `<span class="kf-mut">${Math.min(n, all.length)} de ${all.length} ${PERIOD === "q" ? "trimestres" : "ejercicios"} disponibles</span>`;
    const rows = all.slice(-n);
    grid.innerHTML = BIZ.filter((b) => b.series.some((s) => rows.some((r) => r[s.k] != null))).map((b) => card(b.id, b.title, b.series.length > 1 ? b.series : b.id === "rev" ? [{ c: "#3b82f6", n: "Ingresos" }, { c: "#fbbf24", n: PERIOD === "q" ? "Crec. vs mismo trim. año anterior" : "Crec. anual" }] : null)).join("");
    ctrl.querySelectorAll("[data-per]").forEach((b) => (b.onclick = () => { PERIOD = b.dataset.per; renderBody(); }));
    ctrl.querySelectorAll("[data-n]").forEach((b) => (b.onclick = () => { if (PERIOD === "q") NQ = +b.dataset.n; else NY = +b.dataset.n; renderBody(); }));
  }
  $("#kfAvg", ROOT).onchange = (e) => { SHOW_AVG = e.target.checked; drawAll(); };
  drawAll();
}

const pegNote = () => { const h = D.head; return h.pegFwd != null ? `<div class="kf-peg">Proyectado hoy: <b>${nf(h.pegFwd, 2)}</b> <span>= PER ${nf(h.perNow, 1)} ÷ crec. esperado ${nf(h.gProj, 1)}%</span></div>` : ""; };
const card = (k, title, legend) => `<div class="kf-card kf-ch"><button class="kf-q" data-q="${k}" aria-label="Cómo leer ${esc(title)}">?</button><h5>${esc(title)}${k === "peg" ? ' <span class="kf-mut">(histórico, crec. real 3 años)</span>' : ""}</h5>${k === "peg" ? pegNote() : ""}${k === "gy" ? lynchBox() : ""}${k === "roic" && D.head.wacc != null ? `<div class="kf-leg"><span><i style="background:#60a5fa"></i>ROIC</span><span><i style="background:#f59e0b"></i>Costo de capital ${nf(D.head.wacc, 1)}%${D.head.beta != null ? ` (beta ${nf(D.head.beta, 2)})` : ""}</span></div>` : ""}${k === "epsprice" ? '<div class="kf-leg"><span><i style="background:#22c55e"></i>BPA 12 meses</span><span><i style="background:#3b82f6"></i>Precio</span></div><div class="kf-peg" id="kfEPl"></div>' : ""}
  ${legend ? `<div class="kf-leg">${legend.map((s) => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join("")}</div>` : ""}<div class="fc" data-c="${k}"></div></div>`;

const BIZ = [
  { id: 'rev', title: 'Ingresos', kind: 'bar', fmt: F.big, series: [{ k: 'rev', n: 'Ingresos', c: '#3b82f6' }] },
  { id: 'eps', title: 'BPA (ganancia por acción)', kind: 'bar', fmt: F.usd, series: [{ k: 'eps', n: 'BPA', c: '#22c55e' }] },
  { id: 'fcf', title: 'Flujo de caja libre', kind: 'bar', fmt: F.big, series: [{ k: 'fcf', n: 'FCF', c: '#14b8a6' }] },
  { id: 'marg', title: 'Márgenes', kind: 'lines', fmt: F.pct, series: [{ k: 'mGross', n: 'Bruto', c: '#3b82f6' }, { k: 'mOp', n: 'Operativo', c: '#f59e0b' }, { k: 'mNet', n: 'Neto', c: '#22c55e' }, { k: 'mFcf', n: 'FCF', c: '#a78bfa' }] },
  { id: 'ni', title: 'Beneficio neto', kind: 'bar', fmt: F.big, series: [{ k: 'ni', n: 'Beneficio neto', c: '#a78bfa' }] },
  { id: 'ebitda', title: 'EBITDA', kind: 'bar', fmt: F.big, series: [{ k: 'ebitda', n: 'EBITDA', c: '#d97706' }] },
  { id: 'ocf', title: 'Flujo de caja operativo', kind: 'bar', fmt: F.big, series: [{ k: 'ocf', n: 'Flujo operativo', c: '#38bdf8' }] },
  { id: 'debt', title: 'Deuda y efectivo', kind: 'bar', fmt: F.big, series: [{ k: 'debt', n: 'Deuda', c: '#ef4444' }, { k: 'cash', n: 'Efectivo', c: '#22c55e' }] },
  { id: 'shares', title: 'Acciones en circulación', kind: 'lines', area: true, fmt: F.sh, series: [{ k: 'shares', n: 'Acciones', c: '#94a3b8' }] },
  { id: 'rent', title: 'Rentabilidad (ROE · ROA · ROIC)', kind: 'lines', fmt: F.pct, series: [{ k: 'roe', n: 'ROE', c: '#22c55e' }, { k: 'roa', n: 'ROA', c: '#3b82f6' }, { k: 'roic', n: 'ROIC', c: '#f59e0b' }] },
  { id: 'sbc', title: 'Remuneración en acciones', kind: 'bar', fmt: F.big, series: [{ k: 'sbc', n: 'Remuneración en acciones', c: '#ec4899' }] },
  { id: 'liq', title: 'Liquidez corriente y deuda / patrimonio', kind: 'lines', fmt: F.ratio, series: [{ k: 'cur', n: 'Liquidez corriente', c: '#eab308' }, { k: 'de', n: 'Deuda / patrimonio', c: '#ef4444' }] },
];
// Fila "hoy vs promedio": cuánto se aleja cada múltiplo de su promedio en la temporalidad elegida
const INV = new Set(["fcfy", "shy", "roic", "gy"]); // más alto = mejor/más barata
const DIFF = [["fcfy", "FCF yield"], ["shy", "Shareholder yield"], ["per", "PER"], ["peg", "PEG"], ["ps", "P / ventas"], ["pfcf", "P / FCF"], ["pocf", "P / flujo operativo"], ["pop", "P / resultado op."], ["evebitda", "VE / EBITDA"], ["evebit", "VE / EBIT"]];
function diffRow(j0) {
  const tiles = DIFF.map(([k, l]) => {
    const fx = VAL[k]?.[1] || F.x;
    const v = (D.mult[k] || []).slice(j0).filter((x) => x != null && isFinite(x));
    if (v.length < 5) return "";
    const now = v.at(-1), avg = v.reduce((a, b) => a + b, 0) / v.length, lo = Math.min(...v), hi = Math.max(...v);
    const d = (now / avg - 1) * 100, pos = (x) => (hi > lo ? ((x - lo) / (hi - lo)) * 100 : 50);
    const dd2 = INV.has(k) ? -d : d, cls = Math.abs(d) < 5 ? "eq" : dd2 < 0 ? "cheap" : "exp";
    return `<div class="kf-dt ${cls}">
      <div class="kf-dl">${esc(l)}</div>
      <div class="kf-dd">${d > 0 ? "+" : ""}${nf(d, 1)}%</div>
      <div class="kf-ds">${cls === "eq" ? "En su promedio" : d < 0 ? "Debajo del promedio" : "Encima del promedio"}${INV.has(k) && cls !== "eq" ? (cls === "cheap" ? " · más barata" : " · más cara") : ""}</div>
      <div class="kf-dv"><span>Hoy <b>${fx(now)}</b></span><span>Prom. <b>${fx(avg)}</b></span></div>
      ${k === "peg" && D.head.pegFwd != null ? `<div class="kf-dv"><span>Proyectado <b>${nf(D.head.pegFwd, 2)}</b></span><span>crec. esp. <b>${nf(D.head.gProj, 0)}%</b></span></div>` : ""}
      <div class="kf-rg" title="Rango del período: ${fx(lo)} a ${fx(hi)}"><i class="a" style="left:${pos(avg)}%"></i><i class="n" style="left:${pos(now)}%"></i></div>
      <div class="kf-rl"><span>${fx(lo)}</span><span>${fx(hi)}</span></div>
    </div>`;
  }).join("");
  return tiles ? `<div class="kf-card kf-diff"><h5>Hoy vs promedio del período <span class="kf-mut">(${VRANGE} · verde = más barata que su promedio, rojo = más cara)</span></h5><div class="kf-drow">${tiles}</div></div>` : "";
}

const VAL = { gy: ['#22c55e', F.pct], fcfy: ['#14b8a6', F.pct], shy: ['#a3e635', F.pct], roic: ['#60a5fa', F.pct], price: ['#3b82f6', F.px], per: ['#f59e0b', F.x], peg: ['#facc15', F.x2], ps: ['#a78bfa', F.x], pfcf: ['#14b8a6', F.x], pocf: ['#38bdf8', F.x], pop: ['#f59e0b', F.x], evebitda: ['#f472b6', F.x], evebit: ['#f87171', F.x] };


function drawAll() {
  CH.length = 0;
  const q = (s) => ROOT.querySelector(s);
  const P = D.prices, i0 = cutoff(P.d, PRANGE), c = P.c.slice(i0), ret = c.length > 1 ? (c.at(-1) / c[0] - 1) * 100 : null;
  q("#kfPR").innerHTML = `<span class="kf-ret ${ret >= 0 ? "up" : "dn"}">${PRANGE} ${ret == null ? "" : (ret >= 0 ? "+" : "") + nf(ret, 1) + "%"}</span>` + seg(["1S", "1M", "6M", "YTD", "1A", "2A", "5A"].map((k) => [k, k]), PRANGE, "pr");
  q("#kfPR").querySelectorAll("[data-pr]").forEach((b) => (b.onclick = () => { PRANGE = b.dataset.pr; drawAll(); }));
  const th = myThesis(), hl = [[th.entry, "#60a5fa", "Entrada"], [th.target, "#22c55e", "Venta"], [th.stop, "#ef4444", "Stop"]].filter(([v]) => v > 0).map(([v, c, t]) => ({ v, c, t }));
  draw(q('.fc[data-c="top"]'), { kind: "line", x: P.d.slice(i0), y: c, color: ret >= 0 ? "#22c55e" : "#ef4444", fmt: F.px, h: 250, avg: false, hl });
  // drawdown: distancia al máximo previo (calculado con toda la historia cargada)
  let mx = -Infinity; const ddAll = P.c.map((v) => { if (v == null) return null; mx = Math.max(mx, v); return (v / mx - 1) * 100; });
  const dd = ddAll.slice(i0), ddMin = Math.min(...dd.filter((v) => v != null));
  q("#kfDDl").innerHTML = `Drawdown <span class="kf-mut" style="font-weight:400">(cuánto está debajo de su máximo anterior)</span><br><span class="kf-mut">hoy <b class="${dd.at(-1) < -10 ? "neg" : dd.at(-1) < -3 ? "mid" : "pos"}">${nf(dd.at(-1), 1)}%</b> · peor del período <b class="neg">${nf(ddMin, 1)}%</b></span>`;
  draw(q('.fc[data-c="dd"]'), { kind: "line", x: P.d.slice(i0), y: dd, color: "#ef4444", fmt: (v) => nf(v, 0) + "%", h: 130, avg: false, maxY: 0 });
  if (VIEW === "val") {
    const j0 = cutoff(P.d, VRANGE), x = P.d.slice(j0);
    for (const k of Object.keys(VAL)) {
      const box = q(`.fc[data-c="${k}"]`); if (!box) continue;
      const ys = (k === "price" ? P.c : D.mult[k] || []).slice(j0);
      if (k === "gy" && !ys.some((v) => v != null)) { box.innerHTML = '<div class="kf-mut kf-nod">Sin historia con crecimiento estable</div>'; continue; }
      draw(box, { kind: "line", x, y: ys, color: VAL[k][0], fmt: VAL[k][1], avg: SHOW_AVG && k !== "roic", avgFmt: VAL[k][1], h: k === "gy" ? 120 : undefined, hl: k === "roic" && D.head.wacc != null ? [{ v: D.head.wacc, c: "#f59e0b", t: "Costo de capital", force: true }] : undefined });
    }
    const eb = q('.fc[data-c="epsprice"]');
    if (eb) { const ep = epsVsPrice(j0); draw(eb, { kind: "line", x, series: [{ v: ep.eps, c: "#22c55e", n: "BPA 12m" }, { v: ep.px, c: "#3b82f6", n: "Precio" }], fmt: (v) => (v > 0 ? "+" : "") + nf(v, 0) + "%", avg: false });
      q("#kfEPl").innerHTML = ep.txt; }
    q("#kfDiff").innerHTML = diffRow(j0);
  } else {
    if (q("#kfDiff")) q("#kfDiff").innerHTML = "";
    const rows = (PERIOD === "q" ? D.quarters : D.years).slice(-(PERIOD === "q" ? NQ : NY));
    for (const b of BIZ) {
      const box = q(`.fc[data-c="${b.id}"]`); if (!box) continue;
      draw(box, { kind: b.kind, area: b.area, x: rows.map((r) => r.label), series: b.series.map((s) => ({ ...s, v: rows.map((r) => r[s.k]) })), fmt: b.fmt, avg: SHOW_AVG, growth: b.id === "rev" ? revGrowth(rows) : null });
    }
  }
}

// Crecimiento de ingresos: trimestral contra el mismo trimestre del año anterior; anual contra el año previo
function revGrowth(rows) {
  const all = PERIOD === "q" ? D.quarters : D.years;
  return rows.map((r) => {
    const prev = PERIOD === "q" ? all.find((x) => Math.abs(x.t - (r.t - 365 * 864e5)) < 25 * 864e5) : all[all.indexOf(r) - 1];
    return prev?.rev > 0 && r.rev != null ? (r.rev / prev.rev - 1) * 100 : null;
  });
}
// BPA de 12 meses (precio ÷ PER) contra precio, ambos como % de cambio desde el inicio del rango
function epsVsPrice(j0) {
  const c = D.prices.c.slice(j0), per = D.mult.per.slice(j0);
  const eps = c.map((v, i) => (v != null && per[i] > 0 ? v / per[i] : null));
  const e0 = eps.find((v) => v != null), p0 = c.find((v) => v != null);
  const E = eps.map((v) => (v != null && e0 ? (v / e0 - 1) * 100 : null)), Px = c.map((v) => (v != null && p0 ? (v / p0 - 1) * 100 : null));
  const eL = [...E].reverse().find((v) => v != null), pL = Px.at(-1), gap = pL != null && eL != null ? pL - eL : null;
  const txt = gap == null ? "" : `<span class="kf-mut">BPA <b class="${eL >= 0 ? "pos" : "neg"}">${sgnp(eL)}</b> · precio <b class="${pL >= 0 ? "pos" : "neg"}">${sgnp(pL)}</b> · ${Math.abs(gap) < 5 ? "van parejos" : gap > 0 ? `el precio corre <b class="neg">${nf(gap, 0)} pts</b> adelante` : `el precio quedó <b class="pos">${nf(-gap, 0)} pts</b> atrás`}</span>`;
  return { eps: E, px: Px, eL, pL, gap, txt };
}

// ───────────────────────── Motor de gráficos SVG ─────────────────────────
function niceTicks(lo, hi, n = 6) {
  if (lo === hi) { lo -= Math.abs(lo) * 0.1 || 1; hi += Math.abs(hi) * 0.1 || 1; }
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, out = [];
  for (let v = a; v <= b + step / 2; v += step) out.push(+v.toFixed(10));
  return out;
}
const smooth = (pts) => pts.map((p, i) => {
  if (!i) return `M${p[0]},${p[1]}`;
  const p0 = pts[i - 2] || pts[i - 1], p1 = pts[i - 1], p3 = pts[i + 1] || p;
  const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6], c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6];
  return `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p[0].toFixed(1)},${p[1].toFixed(1)}`;
}).join('');

function draw(box, sp) {
  const id = CH.length;
  const W = Math.max(240, box.clientWidth), H = sp.h || 150, L = 8, R = 50, T = 10, B = 22;
  const series = sp.kind === 'line' && !sp.series ? [{ v: sp.y, c: sp.color, n: '' }] : sp.series.filter((s) => s.v.some((v) => v != null));
  const all = series.flatMap((s) => s.v).filter((v) => v != null && isFinite(v));
  if (sp.hl && all.length) { const a0 = Math.min(...all), a1 = Math.max(...all), sp2 = a1 - a0; sp.hl = sp.hl.filter((h) => h.force || (h.v > a0 - sp2 * 0.6 && h.v < a1 + sp2 * 0.6)); all.push(...sp.hl.map((h) => h.v)); }
  if (!all.length) { box.innerHTML = '<div class="kf-mut kf-nod">Sin datos en este rango</div>'; return; }
  let lo = Math.min(...all), hi = Math.max(...all);
  if (sp.kind === 'bar') { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  else { const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1; lo -= pad; hi += pad; if (sp.kind === 'lines' && !sp.area && lo < 0 && Math.min(...all) >= 0) lo = 0; }
  if (sp.maxY != null) hi = Math.min(hi, sp.maxY);
  const ticks = niceTicks(lo, hi, H > 200 ? 8 : H < 110 ? 4 : 7).filter((t) => sp.maxY == null || t <= sp.maxY + 1e-9); lo = ticks[0]; hi = Math.max(ticks.at(-1), sp.maxY ?? -Infinity);
  const n = sp.x.length, pw = W - L - R, ph = H - T - B;
  const cat = sp.kind !== 'line';
  const X = (i) => L + (cat ? ((i + 0.5) / n) * pw : (n > 1 ? (i / (n - 1)) * pw : pw / 2));
  const Y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * ph;
  let g = '';
  g += ticks.map((v) => `<line x1="${L}" x2="${W - R + 4}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="gl"/><text x="${W - R + 8}" y="${(Y(v) + 3.5).toFixed(1)}" class="ax">${v === 0 ? '0' : sp.fmt(v)}</text>`).join('');
  // eje x
  if (cat) { const every = Math.max(1, Math.ceil(n / Math.max(1, pw / 48))); g += sp.x.map((l, i) => ((n - 1 - i) % every ? '' : `<text x="${X(i).toFixed(1)}" y="${H - 6}" class="ax" text-anchor="middle">${esc(l)}</text>`)).join(''); }
  else { const idx = n > 2 ? [0, Math.round((n - 1) / 2), n - 1] : [0, n - 1]; g += idx.map((i, j) => `<text x="${X(i).toFixed(1)}" y="${H - 6}" class="ax" text-anchor="${j === 0 ? 'start' : j === idx.length - 1 ? 'end' : 'middle'}">${dLabel(sp.x[i])}</text>`).join(''); }

  if (sp.kind === 'bar') {
    const bw = Math.min(46, (pw / n) * 0.62), sw = bw / series.length;
    series.forEach((s, k) => s.v.forEach((v, i) => {
      if (v == null) return; const x = X(i) - bw / 2 + k * sw, y0 = Y(0), y1 = Y(v);
      g += `<rect x="${(x + 1).toFixed(1)}" y="${Math.min(y0, y1).toFixed(1)}" width="${(sw - 2).toFixed(1)}" height="${Math.max(1, Math.abs(y1 - y0)).toFixed(1)}" rx="3" fill="${s.c}" opacity=".9"/>`;
    }));
  } else {
    series.forEach((s, k) => {
      const segs = []; let cur = [];
      s.v.forEach((v, i) => { if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([+X(i).toFixed(1), +Y(v).toFixed(1)]); });
      if (cur.length) segs.push(cur);
      const gid = `g${id}_${k}`;
      const fill = (sp.kind === 'line' && series.length === 1) || sp.area;
      if (fill) g += `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.c}" stop-opacity=".38"/><stop offset="1" stop-color="${s.c}" stop-opacity="0"/></linearGradient></defs>`;
      for (const pts of segs) {
        const d = sp.kind === 'line' ? pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join('') : smooth(pts);
        if (fill) g += `<path d="${d}L${pts.at(-1)[0]},${T + ph}L${pts[0][0]},${T + ph}Z" fill="url(#${gid})"/>`;
        g += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="${sp.kind === 'line' ? 1.5 : 2}" stroke-linejoin="round"/>`;
        if (sp.kind === 'lines') g += pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${s.c}" stroke="var(--panel)" stroke-width="1.5"/>`).join('');
      }
    });
  }
  // línea de crecimiento sobre las barras (escala propia, sin eje)
  if (sp.growth && sp.growth.some((v) => v != null)) {
    const gv = sp.growth.filter((v) => v != null), glo = Math.min(0, ...gv), ghi = Math.max(0, ...gv), gr = ghi - glo || 1;
    const GY = (v) => T + 14 + (1 - (v - glo) / gr) * (ph * 0.42);
    const pts = sp.growth.map((v, i) => (v == null ? null : [X(i), GY(v), v])).filter(Boolean);
    if (pts.length > 1) g += `<path d="${smooth(pts.map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]))}" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="1 0"/>`;
    g += pts.map(([x, y, v]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${v >= 0 ? '#fbbf24' : '#f87171'}" stroke="var(--panel)" stroke-width="1.5"/>`).join('');
  }
  // promedio del período (de la primera serie)
  if (sp.avg) {
    const v0 = series[0].v.filter((v) => v != null && isFinite(v));
    if (v0.length) {
      const m = v0.reduce((a, b) => a + b, 0) / v0.length, y = Y(m).toFixed(1), ly = +y < T + 18 ? +y + 17 : +y, txt = 'Prom. ' + (sp.avgFmt || sp.fmt)(m);
      g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="avg"/><rect x="${L + 4}" y="${(ly - 17).toFixed(1)}" width="${txt.length * 6 + 10}" height="14" rx="3" class="avgbg"/><text x="${L + 9}" y="${(ly - 6.5).toFixed(1)}" class="avgt">${esc(txt)}</text>`;
    }
  }
  for (const hh of sp.hl || []) { const y = Y(hh.v).toFixed(1), txt = `${hh.t} ${sp.fmt(hh.v)}`; g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="${hh.c}" stroke-width="1.2" stroke-dasharray="5 4"/><rect x="${L + 4}" y="${(+y - 15).toFixed(1)}" width="${txt.length * 6 + 10}" height="14" rx="3" fill="${hh.c}" opacity=".9"/><text x="${L + 9}" y="${(+y - 4.5).toFixed(1)}" font-size="10.5" font-weight="600" fill="#0b1220">${esc(txt)}</text>`; }
  box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}<line class="hx" x1="0" x2="0" y1="${T}" y2="${T + ph}" style="display:none"/></svg><div class="kf-tip"></div>`;
  CH.push({ sp, series, X, n, L, pw, cat });
  const svg = box.querySelector('svg'), hx = svg.querySelector('.hx'), tip = box.querySelector('.kf-tip');
  svg.onmousemove = (e) => {
    const r = svg.getBoundingClientRect(), mx = e.clientX - r.left;
    const i = Math.max(0, Math.min(n - 1, Math.round(cat ? ((mx - L) / pw) * n - 0.5 : ((mx - L) / pw) * (n - 1))));
    hx.setAttribute('x1', X(i)); hx.setAttribute('x2', X(i)); hx.style.display = '';
    const lab = cat ? sp.x[i] : dLong(sp.x[i]);
    tip.innerHTML = `<b>${esc(lab)}</b>` + series.map((s) => `<div>${s.n ? `<i style="background:${s.c}"></i>${esc(s.n)}: ` : ''}<span>${s.v[i] == null ? '—' : sp.fmt(s.v[i])}</span></div>`).join('') + (sp.growth?.[i] != null ? `<div><i style="background:#fbbf24"></i>Crec. ${PERIOD === 'q' ? 'a/a' : 'anual'}: <span>${sgnp(sp.growth[i], 1)}</span></div>` : '');
    tip.style.display = 'block';
    const tw = tip.offsetWidth; tip.style.left = Math.min(W - tw - 4, Math.max(4, X(i) + 10 + tw > W - R ? X(i) - tw - 10 : X(i) + 10)) + 'px';
  };
  svg.onmouseleave = () => { hx.style.display = 'none'; tip.style.display = 'none'; };
}
