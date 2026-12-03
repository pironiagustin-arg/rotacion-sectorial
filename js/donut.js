// Torta (dona) en SVG y nombres de sectores de Yahoo en castellano. Lo usan la ficha de ETF y las carteras modelo.
export const SEC_ES = { technology: "Tecnología", financial_services: "Financiero", healthcare: "Salud", consumer_cyclical: "Consumo discrecional", consumer_defensive: "Consumo básico", energy: "Energía", industrials: "Industrial", basic_materials: "Materiales", utilities: "Servicios públicos", realestate: "Bienes raíces", communication_services: "Comunicaciones" };
export function donut(parts, size = 150) {
  const tot = parts.reduce((a, p) => a + p.v, 0) || 1, R = size / 2, r = R * 0.62; let a0 = -Math.PI / 2, g = "";
  for (const p of parts) {
    const a1 = a0 + (p.v / tot) * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0, P = (a, rr) => `${R + rr * Math.cos(a)},${R + rr * Math.sin(a)}`;
    g += p.v / tot > 0.9999 ? `<circle cx="${R}" cy="${R}" r="${(R + r) / 2}" fill="none" stroke="${p.c}" stroke-width="${R - r}"/>` : `<path d="M${P(a0, R)}A${R},${R} 0 ${big} 1 ${P(a1, R)}L${P(a1, r)}A${r},${r} 0 ${big} 0 ${P(a0, r)}Z" fill="${p.c}"/>`;
    a0 = a1;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${g}</svg>`;
}
