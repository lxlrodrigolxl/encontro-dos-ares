// Condição do tempo a partir do código WMO da Open-Meteo (weather_code) e do is_day.
// Os ícones são SVG simples, desenhados aqui mesmo, na paleta do site.

const CLOUD_PATH = "M26 72 H70 A14 14 0 0 0 72 44 A22 22 0 0 0 30 42 A15 15 0 0 0 26 72 Z";

const sun = (cx, cy, r, rays) => {
  const a = Array.from({ length: 8 }, (_, i) => {
    const t = (i * Math.PI) / 4, c = Math.cos(t), s = Math.sin(t);
    return `<line x1="${(cx + c * (r + 6)).toFixed(1)}" y1="${(cy + s * (r + 6)).toFixed(1)}" x2="${(cx + c * (r + 6 + rays)).toFixed(1)}" y2="${(cy + s * (r + 6 + rays)).toFixed(1)}" />`;
  }).join("");
  return `<g stroke="#f2a93b" stroke-width="4" stroke-linecap="round">${a}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="#f7c948" stroke="#f2a93b" stroke-width="2.5" />`;
};

const moon = (cx, cy) =>
  `<path d="M${cx + 8} ${cy - 26} A26 26 0 1 0 ${cx + 24} ${cy + 12} A21 21 0 0 1 ${cx + 8} ${cy - 26} Z" fill="#f4dc8c" stroke="#d9b94f" stroke-width="2.5" stroke-linejoin="round" />`;

const cloud = (fill = "#ffffff", dx = 0, dy = 0, scale = 1) =>
  `<g transform="translate(${dx} ${dy}) scale(${scale})"><path d="${CLOUD_PATH}" fill="${fill}" stroke="#8fa8ad" stroke-width="2.5" stroke-linejoin="round" /></g>`;

const drops = (n, color = "#3a7ca5") =>
  Array.from({ length: n }, (_, i) => {
    const x = 34 + i * (n === 3 ? 14 : 10);
    return `<line x1="${x}" y1="78" x2="${x - 4}" y2="88" stroke="${color}" stroke-width="4" stroke-linecap="round" />`;
  }).join("");

const ICONS = {
  clear: (day) => (day ? sun(48, 48, 14, 8) : moon(46, 48)),
  partly: (day) => (day ? sun(36, 36, 11, 6) : moon(34, 36)) + cloud("#ffffff", 4, 2, 0.95),
  cloud: () => cloud("#dbe6e7", 2, -2, 1),
  fog: () => cloud("#dbe6e7", 0, -8, 1) +
    `<g stroke="#8fa8ad" stroke-width="4" stroke-linecap="round"><line x1="24" y1="78" x2="72" y2="78" /><line x1="32" y1="87" x2="64" y2="87" /></g>`,
  drizzle: () => cloud("#dbe6e7", 0, -10, 1) + drops(3),
  rain: () => cloud("#c7d6d8", 0, -10, 1) + drops(4),
  storm: () => cloud("#aebfc2", 0, -10, 1) +
    `<polygon points="52,66 40,82 49,82 44,94 60,76 51,76 56,66" fill="#f7c948" stroke="#d9a21f" stroke-width="1.5" stroke-linejoin="round" />`,
};

// Retorna { label, kind } para mostrar na tela
export function describeWeather(code, isDay) {
  const day = isDay !== 0;
  if (code === 0) return { label: day ? "Ensolarado" : "Céu limpo", kind: "clear" };
  if (code === 1) return { label: day ? "Predomínio de sol" : "Céu quase limpo", kind: "clear" };
  if (code === 2) return { label: "Parcialmente nublado", kind: "partly" };
  if (code === 3) return { label: "Nublado", kind: "cloud" };
  if (code === 45 || code === 48) return { label: "Neblina", kind: "fog" };
  if (code >= 51 && code <= 57) return { label: "Garoa", kind: "drizzle" };
  if (code === 61 || code === 80) return { label: "Chuva fraca", kind: "rain" };
  if (code === 63 || code === 81) return { label: "Chuva", kind: "rain" };
  if (code === 65 || code === 82 || code === 66 || code === 67) return { label: "Chuva forte", kind: "rain" };
  if (code >= 95) return { label: "Tempestade", kind: "storm" };
  return { label: "Tempo instável", kind: "cloud" };
}

// Marcação interna do SVG (viewBox 0 0 96 96); conteúdo fixo, gerado aqui
export function iconMarkup(kind, isDay) {
  return (ICONS[kind] || ICONS.cloud)(isDay !== 0);
}

// Condição a partir de uma observação METAR de aeroporto: wx = fenômenos (ex.: "-TSRA", "RA", "BR"),
// cover = maior cobertura de nuvens (FEW, SCT, BKN, OVC, CAVOK...)
export function describeMetar(wx, cover, isDay) {
  const day = isDay !== 0;
  const w = String(wx || "");
  const perto = /(^|\s)VC/.test(w);
  const forte = /(^|\s)\+/.test(w), fraca = /(^|\s)-/.test(w);
  if (/TS/.test(w)) return { label: perto ? "Trovoada nas proximidades" : /RA/.test(w) ? "Chuva com trovoada" : "Trovoada", kind: "storm" };
  if (/(RA|SH)/.test(w)) {
    if (perto) return { label: "Chuva nas proximidades", kind: "rain" };
    return { label: forte ? "Chuva forte" : fraca ? "Chuva fraca" : "Chuva", kind: "rain" };
  }
  if (/DZ/.test(w)) return { label: "Garoa", kind: "drizzle" };
  if (/FU/.test(w)) return { label: "Fumaça", kind: "fog" };
  if (/(FG|BR)/.test(w)) return { label: "Neblina", kind: "fog" };
  if (/HZ/.test(w)) return { label: "Névoa seca", kind: "fog" };
  if (cover === "SCT") return { label: "Parcialmente nublado", kind: "partly" };
  if (cover === "BKN" || cover === "OVC" || cover === "VV") return { label: "Nublado", kind: "cloud" };
  if (cover === "FEW") return { label: day ? "Predomínio de sol" : "Céu quase limpo", kind: "clear" };
  return { label: day ? "Ensolarado" : "Céu limpo", kind: "clear" };
}
