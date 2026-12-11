const TZ = "America%2FManaus";

export async function getWeather(LAT, LON) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,uv_index,precipitation,cloud_cover,wind_gusts_10m,weather_code,is_day` +
    `&hourly=temperature_2m&forecast_hours=12` +
    `&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=${TZ}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Não foi possível carregar o clima.");
  return res.json();
}

export async function getAirQuality(LAT, LON) {
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}` +
    `&current=us_aqi,pm2_5,pm10,ozone&timezone=${TZ}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Não foi possível carregar a qualidade do ar.");
  return res.json();
}

// Faixas do índice AQI (padrão EUA)
export function classifyAqi(aqi) {
  if (aqi <= 50) return { label: "Boa", color: "#2f8f5b", tip: "Ar limpo. Atividades ao ar livre liberadas." };
  if (aqi <= 100) return { label: "Moderada", color: "#e3c21b", tip: "Pessoas muito sensíveis devem reduzir esforço prolongado ao ar livre." };
  if (aqi <= 150) return { label: "Insalubre para grupos sensíveis", color: "#e8892b", tip: "Crianças, idosos e quem tem problemas respiratórios devem evitar esforço ao ar livre." };
  if (aqi <= 200) return { label: "Insalubre", color: "#d0392b", tip: "Evite atividades físicas ao ar livre e mantenha as janelas fechadas." };
  if (aqi <= 300) return { label: "Muito insalubre", color: "#7d3a96", tip: "Fique em ambientes fechados. Use máscara PFF2 se precisar sair." };
  return { label: "Perigosa", color: "#4a1f3d", tip: "Evite sair de casa e procure orientação de saúde se sentir sintomas." };
}

export function classifyUv(uv) {
  if (uv < 3) return "Baixo";
  if (uv < 6) return "Moderado";
  if (uv < 8) return "Alto";
  if (uv < 11) return "Muito alto";
  return "Extremo";
}

// Busca as 6 zonas de uma vez (a API aceita várias coordenadas separadas por vírgula)
export async function getAirQualityAll(zones) {
  const lat = zones.map((z) => z.lat).join(",");
  const lon = zones.map((z) => z.lon).join(",");
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,carbon_monoxide,sulphur_dioxide,dust,aerosol_optical_depth` +
    `&hourly=us_aqi&forecast_hours=12&timezone=${TZ}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Não foi possível carregar a qualidade do ar.");
  const json = await res.json();
  return Array.isArray(json) ? json : [json];
}

// Faixas do termômetro: de cima (boa) para baixo (perigosa), todas com a mesma altura
export const AQI_BANDS = [
  { label: "Boa", range: "0–50", color: "#2f8f5b" },
  { label: "Moderada", range: "51–100", color: "#e3c21b" },
  { label: "Insalubre para grupos sensíveis", range: "101–150", color: "#e8892b" },
  { label: "Insalubre", range: "151–200", color: "#d0392b" },
  { label: "Muito insalubre", range: "201–300", color: "#7d3a96" },
  { label: "Perigosa", range: "301–500+", color: "#4a1f3d" },
];
const LIMITS = [0, 50, 100, 150, 200, 300, 500];

// Posição do marcador no termômetro, de 0% (topo) a 100% (fundo)
export function aqiPosition(aqi) {
  const v = Math.min(Math.max(aqi, 0), 500);
  const i = LIMITS.findIndex((m, k) => v <= LIMITS[k + 1]);
  return ((i + (v - LIMITS[i]) / (LIMITS[i + 1] - LIMITS[i])) / 6) * 100;
}
