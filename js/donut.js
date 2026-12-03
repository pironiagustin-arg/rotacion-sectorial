// Torta (dona) en SVG y nombres de sectores de Yahoo en castellano. Lo usan la ficha de ETF y las carteras modelo.
export const SEC_ES = { technology: "Tecnología", financial_services: "Financiero", healthcare: "Salud", consumer_cyclical: "Consumo discrecional", consumer_defensive: "Consumo básico", energy: "Energía", industrials: "Industrial", basic_materials: "Materiales", utilities: "Servicios públicos", realestate: "Bienes raíces", communication_services: "Comunicaciones" };
// Dona en SVG. Cada porción lleva data-i para resaltarla al pasar el mouse (ver bindDonut). Con label, muestra el total en el centro.
export function donut(parts, size = 150, { center = null } = {}) {
  const tot = parts.reduce((a, p) => a + p.v, 0) || 1, pad = 8, R = size / 2 - pad, r = R * 0.64, C = size / 2; let a0 = -Math.PI / 2, g = "";
  parts.forEach((p, i) => {
    const a1 = a0 + (p.v / tot) * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0, P = (a, rr) => `${(C + rr * Math.cos(a)).toFixed(2)},${(C + rr * Math.sin(a)).toFixed(2)}`, mid = (a0 + a1) / 2;
    const attr = `class="sl" data-i="${i}" data-dx="${(Math.cos(mid) * 6).toFixed(2)}" data-dy="${(Math.sin(mid) * 6).toFixed(2)}" data-l="${String(p.l ?? "").replace(/"/g, "&quot;")}" data-p="${((p.v / tot) * 100).toFixed(1)}"`;
    g += p.v / tot > 0.9999 ? `<circle ${attr} cx="${C}" cy="${C}" r="${(R + r) / 2}" fill="none" stroke="${p.c}" stroke-width="${R - r}"/>` : `<path ${attr} d="M${P(a0, R)}A${R},${R} 0 ${big} 1 ${P(a1, R)}L${P(a1, r)}A${r},${r} 0 ${big} 0 ${P(a0, r)}Z" fill="${p.c}" stroke="var(--panel)" stroke-width="1.5"/>`;
    a0 = a1;
  });
  if (center) g += `<text class="dc1" x="${C}" y="${C - 2}" text-anchor="middle">${center[0]}</text><text class="dc2" x="${C}" y="${C + 16}" text-anchor="middle">${center[1]}</text>`;
  return `<svg class="donut-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" data-c1="${center ? center[0] : ""}" data-c2="${center ? center[1] : ""}">${g}</svg>`;
}
// Resalta la porción (y su fila de la leyenda, con data-i) al pasar el mouse por cualquiera de las dos
export function bindDonut(root) {
  const svg = root.querySelector(".donut-svg"); if (!svg) return;
  const c1 = svg.querySelector(".dc1"), c2 = svg.querySelector(".dc2");
  const set = (i) => {
    svg.querySelectorAll(".sl").forEach((s) => { const on = s.dataset.i === i; s.style.opacity = i == null || on ? 1 : 0.28; s.style.transform = on ? `translate(${s.dataset.dx}px,${s.dataset.dy}px)` : ""; });
    root.querySelectorAll(".lg [data-i]").forEach((r) => r.classList.toggle("on", r.dataset.i === i));
    const s = i == null ? null : svg.querySelector(`.sl[data-i="${i}"]`);
    if (c1) { c1.textContent = s ? s.dataset.p.replace(".", ",") + "%" : svg.dataset.c1; c2.textContent = s ? s.dataset.l : svg.dataset.c2; }
  };
  root.querySelectorAll(".sl, .lg [data-i]").forEach((el) => { el.addEventListener("mouseenter", () => set(el.dataset.i)); el.addEventListener("mouseleave", () => set(null)); });
}
