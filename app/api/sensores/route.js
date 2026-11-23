import { NextResponse } from "next/server";
import { ZONES } from "../../../lib/zones";

// Caixa que cobre Manaus. A chave fica só no servidor (variável de ambiente).
const BOX = { nwlat: -2.9, nwlng: -60.15, selat: -3.2, selng: -59.85 };

// Sensores a mais que isso (km) do ponto de referência de qualquer zona são ignorados
const MAX_KM = 8;

// PM2,5 (µg/m³) para AQI, faixas EPA tradicionais
const PM_BREAKS = [
  [0, 12, 0, 50], [12.1, 35.4, 51, 100], [35.5, 55.4, 101, 150],
  [55.5, 150.4, 151, 200], [150.5, 250.4, 201, 300], [250.5, 350.4, 301, 400], [350.5, 500.4, 401, 500],
];
function pm25ToAqi(pm) {
  const c = Math.round(pm * 10) / 10;
  const b = PM_BREAKS.find(([lo, hi]) => c >= lo && c <= hi) || PM_BREAKS[PM_BREAKS.length - 1];
  const [lo, hi, aLo, aHi] = b;
  return Math.round(((aHi - aLo) / (hi - lo)) * (c - lo) + aLo);
}

export async function GET() {
  // Com Supabase configurado, a coleta (de 15 em 15 min) e o histórico ficam lá
  const sbUrl = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_ANON_KEY;
  if (sbUrl && sbKey) {
    try {
      const r = await fetch(`${sbUrl}/functions/v1/sensores`, { headers: { Authorization: `Bearer ${sbKey}` }, cache: "no-store" });
      if (r.ok) return NextResponse.json(await r.json());
    } catch {}
    return NextResponse.json({ available: false, reason: "Supabase indisponível" });
  }

  // Sem Supabase (modo local): consulta a PurpleAir direto
  const key = process.env.PURPLEAIR_API_KEY;
  if (!key) return NextResponse.json({ available: false, reason: "PURPLEAIR_API_KEY não configurada" });

  const url =
    "https://api.purpleair.com/v1/sensors?fields=latitude,longitude,pm2.5_cf_1,humidity" +
    `&location_type=0&max_age=3600&nwlat=${BOX.nwlat}&nwlng=${BOX.nwlng}&selat=${BOX.selat}&selng=${BOX.selng}`;
  const res = await fetch(url, { headers: { "X-API-Key": key }, next: { revalidate: 1800 } });
  if (!res.ok) return NextResponse.json({ available: false, reason: `PurpleAir respondeu ${res.status}` });

  const json = await res.json();
  const ix = Object.fromEntries(json.fields.map((f, i) => [f, i]));
  const groups = {};
  let ignored = 0;
  for (const row of json.data) {
    const lat = row[ix.latitude], lon = row[ix.longitude];
    const cf1 = row[ix["pm2.5_cf_1"]], rh = row[ix.humidity];
    if (cf1 == null || lat == null || lon == null) continue;
    // Correção da EPA para sensores PurpleAir (abaixo de 343 µg/m³)
    let pm = cf1 < 343 && rh != null ? 0.524 * cf1 - 0.0862 * rh + 5.75 : cf1;
    pm = Math.max(pm, 0);
    // Associa o sensor à zona de referência mais próxima
    const zone = ZONES.reduce((best, z) =>
      (z.lat - lat) ** 2 + (z.lon - lon) ** 2 < (best.lat - lat) ** 2 + (best.lon - lon) ** 2 ? z : best);
    if (Math.hypot(zone.lat - lat, zone.lon - lon) * 111 > MAX_KM) { ignored++; continue; }
    (groups[zone.id] ||= []).push(pm);
  }
  const zones = {};
  for (const [id, arr] of Object.entries(groups)) {
    const pm25 = arr.reduce((a, b) => a + b, 0) / arr.length;
    zones[id] = { count: arr.length, pm25: Math.round(pm25 * 10) / 10, aqi: pm25ToAqi(pm25) };
  }
  const total = Object.values(zones).reduce((a, z) => a + z.count, 0);
  return NextResponse.json({ available: true, total, ignored, zones });
}
