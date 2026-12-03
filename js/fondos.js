import { UNIVERSE } from "/lib/universe.js";
import { nf, ok, derive, scoreAll } from "/js/score.js";
import { $, esc, state, initSupabase, loadSnapshots, loadOverrides, loadFund, userMult, userProfW } from "/js/core.js";
import { EARN_CSS, logo } from "/js/earnings.js";
{ const st = document.createElement("style"); st.textContent = EARN_CSS; document.head.appendChild(st); }

const BY_SYM = new Map(UNIVERSE.map((u) => [u[0], u]));
const F = { d: null, only: true };
const big = (v) => (!ok(v) ? "—" : v >= 1e9 ? "US$ " + nf(1).format(v / 1e9) + " MM" : "US$ " + nf(0).format(v / 1e6) + " M");
const fp = (s) => new Date(s + "T12:00:00").toLocaleDateString("es-AR", { month: "short", year: "numeric" });
const hasCed = (x) => x.s && BY_SYM.get(x.s)?.[5];
const label = (x) => (x.s ? BY_SYM.get(x.s)?.[5] || x.s : x.t || x.name?.slice(0, 14));
const chip = (x, extra = "") => {
  const ced = hasCed(x), l = esc(label(x));
  return ced ? `<a class="tk ced" href="/empresa.html?s=${encodeURIComponent(x.s)}" title="${esc(x.name)}">${l}${extra}</a>` : `<span class="tk off" title="${esc(x.name)}">${l}${extra}</span>`;
};
const keep = (x) => !F.only || hasCed(x);

// Resumen entre los 10 fondos: compras y ventas en consenso, más repetidas y posiciones nuevas
const SHORT = { "Berkshire Hathaway": "Buffett", "Pershing Square": "Ackman", "Duquesne Family Office": "Druckenmiller", "Appaloosa": "Tepper", "Altimeter Capital": "Gerstner", "Baillie Gifford": "Baillie Gifford", "Citadel Advisors": "Griffin", "ARK Invest": "ARK", "Baupost": "Klarman", "Coatue": "Coatue" };
const sh = (f) => SHORT[f] || f;
const pill = (cls, txt, title = "") => `<span class="fp ${cls}" title="${esc(title)}">${esc(txt)}</span>`;
// ---------- Mayores compras y ventas del trimestre (neto entre los fondos) ----------
const rsCol = (v) => (v >= 70 ? "#60a5fa" : v >= 40 ? "#f59e0b" : "#ef4444");
const scCol = (v) => (v >= 70 ? "#60a5fa" : v >= 45 ? "#f59e0b" : "#ef4444");
const tkCell = (s) => `<span class="tkc">${logo(s, BY_SYM.get(s)?.[5] || s, 22)}<span class="tkb">${esc(BY_SYM.get(s)?.[5] || s)}</span></span>`;
const moreBtn = (id, n) => (n > 0 ? `<button class="more" data-more="${id}">+${n} más ↓</button>` : "");
F.mv = "b"; F.ins = "b"; F.open = {};
function moves() {
  const RS = new Map((F.tech?.rows || []).map((r) => [r.s, r]));
  const L = Object.entries(F.d.bySymbol || {}).filter(([s]) => !F.only || BY_SYM.get(s)?.[5]).map(([s, arr]) => {
    const g = { s, n: [], a: [], r: [], v: [] };
    for (const x of arr) { const f = sh2(x.fund); if (x.status === "new") g.n.push(f); else if (x.status === "add" && x.chg > 10) g.a.push(f); else if (x.status === "trim" && x.chg < -10) g.r.push(f); else if (x.status === "sold") g.v.push(f); }
    g.net = g.n.length + g.a.length - g.r.length - g.v.length; return g;
  }).filter((g) => (F.mv === "b" ? g.net > 0 : g.net < 0)).sort((a, b) => (F.mv === "b" ? b.net - a.net || b.n.length - a.n.length : a.net - b.net || b.v.length - a.v.length));
  $("mvT").innerHTML = `<button class="${F.mv === "b" ? "on b" : ""}" data-mv="b">● Compras</button><button class="${F.mv === "s" ? "on s" : ""}" data-mv="s">● Ventas</button>`;
  $("mvT").querySelectorAll("[data-mv]").forEach((b) => (b.onclick = () => { F.mv = b.dataset.mv; moves(); }));
  const show = F.open.mv ? L : L.slice(0, 6);
  const det = (g) => [[g.n, "n", "Nueva"], [g.a, "a", "Aumentaron"], [g.r, "r", "Redujeron"], [g.v, "v", "Vendieron"]].filter(([x]) => x.length).map(([x, c, l]) => `<div><i class="${c}">${l}:</i> ${x.map((f) => `<b>${esc(f)}</b>`).join(", ")}</div>`).join("");
  $("moves").innerHTML = L.length ? `<table class="bt"><thead><tr><th>Ticker</th><th>Neto</th><th>Detalle</th><th title="Fuerza relativa 1-99 contra el resto del universo (99 = la más fuerte)">RS</th></tr></thead><tbody>
    ${show.map((g) => { const t = RS.get(g.s); return `<tr data-s="${esc(g.s)}"><td>${tkCell(g.s)}</td><td class="net ${g.net > 0 ? "pos" : "neg"}">${g.net > 0 ? "+" : ""}${g.net}</td><td class="det">${det(g)}</td><td class="rs" style="color:${t ? rsCol(t.rsr) : "var(--dim)"}">${t ? t.rsr : "—"}</td></tr>`; }).join("")}</tbody></table>${F.open.mv ? "" : moreBtn("mv", L.length - show.length)}`
    : '<div class="na">Sin movimientos.</div>';
  bind($("moves"));
}
// ---------- Compras (y ventas) de insiders: Form 4 de la SEC, últimos 30 días ----------
function insiders() {
  const I = F.insd;
  $("insT").innerHTML = `<button class="${F.ins === "b" ? "on b" : ""}" data-in="b">Compras</button><button class="${F.ins === "s" ? "on s" : ""}" data-in="s">Ventas propias</button>`;
  $("insT").querySelectorAll("[data-in]").forEach((b) => (b.onclick = () => { F.ins = b.dataset.in; insiders(); }));
  if (!I?.tx) { $("ins").innerHTML = '<div class="na">Se genera en la próxima actualización diaria.</div>'; return; }
  const d30 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const L = I.tx.filter((t) => t.filed >= d30 && t.type === (F.ins === "b" ? "buy" : "sell") && (!F.only || BY_SYM.get(t.s)?.[5]));
  const show = F.open.ins ? L : L.slice(0, 7);
  const amt = (v) => (v >= 1e9 ? `US$${nf(1).format(v / 1e9)} MM` : v >= 1e6 ? `US$${nf(1).format(v / 1e6)} M` : `US$${nf(0).format(v / 1e3)} K`);
  const dd = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
  $("ins").innerHTML = L.length ? `<table class="bt"><thead><tr><th>Ticker</th><th>Quién</th><th>Monto ▼</th><th>Fecha</th><th title="Precio promedio de la operación y variación hasta hoy">${F.ins === "b" ? "Compró" : "Vendió"} a → hoy</th><th title="Score fundamental del screener (0-100) contra sus pares">Score</th></tr></thead><tbody>
    ${show.map((t) => { const now = I.px?.[t.s], ch = now ? (now / t.px - 1) * 100 : null, sc = F.score?.get(t.s);
      return `<tr data-s="${esc(t.s)}"><td>${tkCell(t.s)}</td><td class="who2"><b>${esc(t.who)}</b><small>${esc(t.role)}</small></td><td class="amt">${amt(t.value)}${t.plan ? '<span class="plan" title="Venta programada con anticipación (plan 10b5-1): no es una decisión del momento">plan 10b5-1</span>' : ""}</td><td>${dd(t.date)}</td><td class="pxs">${nf(2).format(t.px)}<br>${ch != null ? `<span class="${ch >= 0 ? "pos" : "neg"}">${ch >= 0 ? "+" : ""}${nf(1).format(ch)}%</span>` : ""}</td><td class="rs" style="color:${ok(sc) ? scCol(sc) : "var(--dim)"}">${ok(sc) ? sc : "—"}</td></tr>`; }).join("")}</tbody></table>${F.open.ins ? "" : moreBtn("ins", L.length - show.length)}`
    : `<div class="na">Sin ${F.ins === "b" ? "compras" : "ventas"} de insiders en los últimos 30 días${F.only ? " en acciones con CEDEAR" : ""}.</div>`;
  bind($("ins"));
}
function bind(el) {
  el.querySelectorAll("[data-s]").forEach((x) => (x.onclick = () => (location.href = "/empresa.html?s=" + encodeURIComponent(x.dataset.s))));
  el.querySelectorAll("[data-more]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); F.open[b.dataset.more] = true; b.dataset.more === "mv" ? moves() : insiders(); }));
}
const SHORT2 = { "Berkshire Hathaway": "Berkshire", "Duquesne Family Office": "Duquesne", "Altimeter Capital": "Altimeter", "Citadel Advisors": "Citadel", "ARK Invest": "ARK" };
const sh2 = (f) => SHORT2[f] || f;
function consensus() {
  const S = F.d.summary, N = F.d.managers.length;
  if (!S) { $("common").innerHTML = '<div class="na">Se genera en la próxima actualización.</div>'; return; }
  const row = (g, who, right) => `<tr><td class="l">${chip(g)}</td><td class="l na" style="font-size:12px">${esc((BY_SYM.get(g.s)?.[1] || g.name || "").slice(0, 26))}</td><td class="l">${who}</td><td class="num">${right}</td></tr>`;
  const tbl = (list, f) => { const l = list.filter(keep).slice(0, 12); return l.length ? `<table class="cons"><tbody>${l.map(f).join("")}</tbody></table>` : '<div class="na">Sin coincidencias.</div>'; };
  if ($("buys")) $("buys").innerHTML = tbl(S.buys, (g) => row(g, [...g.news.map((x) => pill("new", sh(x.f), `Nueva: ${nf(1).format(x.pct || 0)}% de la cartera`)), ...g.adds.map((x) => pill("add", `${sh(x.f)} +${nf(0).format(x.chg || 0)}%`, `Aumentó ${nf(0).format(x.chg || 0)}% · ${nf(1).format(x.pct || 0)}% de la cartera`))].join(""), `<b class="pos">${g.news.length + g.adds.length}</b>`));
  if ($("sells")) $("sells").innerHTML = tbl(S.sells, (g) => row(g, [...g.sold.map((x) => pill("sold", sh(x.f), "Vendió todo")), ...g.trims.map((x) => pill("trim", `${sh(x.f)} ${nf(0).format(x.chg || 0)}%`, `Redujo · queda ${nf(1).format(x.pct || 0)}% de la cartera`))].join(""), `<b class="neg">${g.sold.length + g.trims.length}</b>`));
  $("common").innerHTML = tbl(S.common, (g) => row(g, g.hold.sort((a, b) => (b.pct || 0) - (a.pct || 0)).map((x) => pill(x.st === "new" || x.st === "add" ? "add" : x.st === "trim" ? "trim" : "hold", `${sh(x.f)} ${nf(1).format(x.pct || 0)}%`, x.st === "new" ? "Posición nueva" : x.st === "add" ? `Aumentó ${nf(0).format(x.chg || 0)}%` : x.st === "trim" ? `Redujo ${nf(0).format(x.chg || 0)}%` : "Mantuvo")).join(""), `<b>${g.hold.length}</b><span class="na">/${N}</span>`));
  $("news").innerHTML = tbl(S.news, (g) => row(g, g.news.map((x) => pill("new", `${sh(x.f)} ${nf(1).format(x.pct || 0)}%`, "Peso en su cartera")).join(""), `<b class="pos">${g.news.length}</b>`));
}
function funds() {
  $("funds").innerHTML = F.d.managers.map((m) => {
    const top = m.top.filter(keep).slice(0, 10), mx = Math.max(...top.map((x) => x.pct || 0), 1);
    const mv = (arr, f) => arr.filter(keep).slice(0, 8).map((x) => chip(x, f(x))).join("") || '<span class="na" style="font-size:12px">—</span>';
    return `<div class="card"><h3>${esc(m.name)} <span class="na" style="font-weight:400;font-size:12px">${fp(m.period)} · ${big(m.total)}</span></h3><div class="who">${esc(m.who)} · ${m.n} posiciones</div>
      ${top.map((x) => `<div class="hold"><span>${chip(x)}</span><div class="b"><i style="width:${((x.pct || 0) / mx) * 100}%"></i></div><span class="num">${nf(1).format(x.pct || 0)}%</span><span class="num ${x.status === "new" ? "pos" : ok(x.chg) ? (x.chg > 5 ? "pos" : x.chg < -5 ? "neg" : "na") : "na"}">${x.status === "new" ? "nueva" : ok(x.chg) ? (x.chg >= 0 ? "+" : "") + nf(0).format(x.chg) + "%" : ""}</span></div>`).join("") || '<div class="na">Sin posiciones con CEDEAR.</div>'}
      <div class="moves"><div><h4>Nuevas</h4>${mv(m.news, () => "")}</div><div><h4>Aumentó</h4>${mv(m.adds, (x) => ` +${nf(0).format(x.chg)}%`)}</div><div><h4>Redujo</h4>${mv(m.trims, (x) => ` ${nf(0).format(x.chg)}%`)}</div><div><h4>Vendió todo</h4>${mv(m.sold, () => "")}</div></div></div>`;
  }).join("");
}
function render() { moves(); insiders(); consensus(); funds(); }
$("onlyCed").onchange = (e) => { F.only = e.target.checked; render(); };
(async () => {
  $("dot").className = "dot load";
  F.d = await fetch("/data/funds.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!F.d?.managers?.length) { $("statusTxt").textContent = "Los datos de 13F todavía no se generaron (se actualizan los domingos)."; return; }
  [F.tech, F.insd] = await Promise.all(["/data/tech.json", "/data/insiders.json"].map((u) => fetch(u, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
  render();
  $("dot").className = "dot on";
  // score fundamental del screener para la tabla de insiders
  try { await initSupabase(); const [, snap] = await Promise.all([loadOverrides(), loadSnapshots(), loadFund()]);
    const rows = [...snap.rows.values()].map((r) => derive(r, state.ov.get(r.s), state.fund.get(r.s))); scoreAll(rows, { userMult: userMult(), profW: userProfW() });
    F.score = new Map(rows.filter((r) => ok(r.score)).map((r) => [r.s, r.score])); insiders(); } catch (e) { console.warn(e); }
  $("statusTxt").textContent = `${F.d.managers.length} fondos · actualizado el ${new Date(F.d.generated).toLocaleDateString("es-AR")} desde la SEC`;
})();
