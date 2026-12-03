// Compras y ventas de insiders (Form 4 de la SEC) de las acciones del universo, últimos 90 días.
// Incremental: guarda los formularios ya leídos para que la corrida diaria solo baje los nuevos.
// Solo transacciones en el mercado: código P (compra) y S (venta). Las adjudicaciones, ejercicios de opciones
// y retenciones por impuestos (A, M, F, G...) no son decisiones de comprar o vender y se ignoran.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { UNIVERSE } = await import(pathToFileURL(path.join(ROOT, "lib/universe.js")).href);
const OUT = path.join(ROOT, "data", "insiders.json");
const SEC_UA = "agustin-finance-app contacto@example.com";
const DAYS = 90; // Fondos muestra 30 días; la ficha de cada empresa, 90
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (u, json = true) => {
  for (let a = 0; a < 3; a++) {
    try { await sleep(120); const r = await fetch(u, { headers: { "User-Agent": SEC_UA, Accept: json ? "application/json" : "*/*" } }); if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); return json ? r.json() : r.text(); }
    catch { await sleep(1500 * (a + 1)); }
  }
  return null;
};
const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10);
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { seen: {}, tx: [] };
const seen = prev.seen || {};

const syms = [...new Set(UNIVERSE.filter((r) => r[3] !== "AR" && !/\./.test(r[0]) && !/^\^/.test(r[0])).map((r) => r[0]))];
const tick = await get("https://www.sec.gov/files/company_tickers.json");
const cikOf = new Map(Object.values(tick || {}).map((x) => [x.ticker.replace("-", "."), x.cik_str]));
const val = (blk, tag) => { const m = blk.match(new RegExp(`<${tag}>\\s*(?:<value>)?\\s*([^<]*?)\\s*(?:</value>)?\\s*</${tag}>`)); return m ? m[1].trim() : null; };

const newTx = [];
let nForms = 0;
for (const s of syms) {
  const cik = cikOf.get(s); if (!cik) continue;
  const sub = await get(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, "0")}.json`); if (!sub) continue;
  const R = sub.filings?.recent; if (!R) continue;
  for (let i = 0; i < R.form.length; i++) {
    if (R.filingDate[i] < since) break;
    if (R.form[i] !== "4" || seen[R.accessionNumber[i]]) continue;
    const acc = R.accessionNumber[i], doc = R.primaryDocument[i].replace(/^xslF345X\d+\//, "");
    const xml = await get(`https://www.sec.gov/Archives/edgar/data/${cik}/${acc.replace(/-/g, "")}/${doc}`, false);
    seen[acc] = R.filingDate[i]; nForms++;
    if (!xml) continue;
    // las empresas también aparecen como "reporting owner" de otras (ej. Blackstone comprando una participada): solo vale si es emisora
    const issuerCik = +(xml.match(/<issuerCik>\s*0*(\d+)\s*<\/issuerCik>/)?.[1] || 0); if (issuerCik && issuerCik !== +cik) continue;
    const own = xml.match(/<reportingOwner>[\s\S]*?<\/reportingOwner>/)?.[0] || "";
    const name = val(own, "rptOwnerName") || "—";
    const title = val(own, "officerTitle") || (/<isDirector>\s*(1|true)/.test(own) ? "Director" : /<isTenPercentOwner>\s*(1|true)/.test(own) ? "Accionista 10%" : "Insider");
    const plan = /<aff10b5One>\s*(1|true)/i.test(xml);
    const agg = {};
    for (const t of xml.match(/<nonDerivativeTransaction>[\s\S]*?<\/nonDerivativeTransaction>/g) || []) {
      const code = val(t, "transactionCode"); if (code !== "P" && code !== "S") continue;
      const sh = +val(t, "transactionShares") || 0, px = +val(t, "transactionPricePerShare") || 0, d = val(t, "transactionDate") || R.filingDate[i];
      if (!sh || !px) continue;
      const g = (agg[code] ||= { sh: 0, v: 0, d });
      g.sh += sh; g.v += sh * px; if (d > g.d) g.d = d;
    }
    for (const [code, g] of Object.entries(agg)) newTx.push({ s, who: name.replace(/\s+/g, " "), role: title, type: code === "P" ? "buy" : "sell", shares: Math.round(g.sh), value: Math.round(g.v), px: +(g.v / g.sh).toFixed(2), date: g.d.slice(0, 10), filed: R.filingDate[i], plan, acc });
  }
}
// precio actual (para "compró a → hoy")
const tx = [...(prev.tx || []), ...newTx].filter((t) => t.filed >= since);
const pxNow = {};
for (const s of [...new Set(tx.map((t) => t.s))]) {
  try { const j = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=5d&interval=1d`, { headers: { "User-Agent": "Mozilla/5.0" } }).then((r) => r.json()); pxNow[s] = j.chart.result[0].meta.regularMarketPrice; } catch {}
}
for (const k of Object.keys(seen)) if (seen[k] < since) delete seen[k];
fs.writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString(), since, px: pxNow, tx: tx.sort((a, b) => b.value - a.value), seen }));
console.log(`Insiders: ${nForms} formularios nuevos · ${newTx.length} operaciones nuevas · ${tx.filter((t) => t.type === "buy").length} compras y ${tx.filter((t) => t.type === "sell").length} ventas en ${DAYS} días`);
