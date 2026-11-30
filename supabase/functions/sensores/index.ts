// Edge Function "sensores" (já publicada no Supabase do projeto encontro-dos-ares).
// Só consulta a PurpleAir se a última coleta tiver mais de 29 minutos; senão devolve a gravada no banco.
// A coleta automática roda de 30 em 30 minutos pelo pg_cron (veja supabase/migrations/002_coleta_agendada.sql).
import { createClient } from "npm:@supabase/supabase-js@2";

const ZONAS = [
  { id: "centro-sul", lat: -3.105, lon: -60.012 },
  { id: "sul", lat: -3.1317, lon: -60.0233 },
  { id: "oeste", lat: -3.063, lon: -60.098 },
  { id: "centro-oeste", lat: -3.078, lon: -60.056 },
  { id: "norte", lat: -3.022, lon: -59.99 },
  { id: "leste", lat: -3.08, lon: -59.97 },
];
const BOX = { nwlat: -2.9, nwlng: -60.15, selat: -3.2, selng: -59.85 };
const MAX_KM = 8; // sensores mais longe que isso de qualquer zona são ignorados
// 14 (e não 15) para o agendamento de 30 em 30 minutos nunca cair dentro da janela do cache
const INTERVALO_MIN = 29;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { ...cors, "Content-Type": "application/json" } });

// PM2,5 (µg/m³) para AQI, faixas EPA tradicionais
const FAIXAS = [
  [0, 12, 0, 50], [12.1, 35.4, 51, 100], [35.5, 55.4, 101, 150],
  [55.5, 150.4, 151, 200], [150.5, 250.4, 201, 300], [250.5, 350.4, 301, 400], [350.5, 500.4, 401, 500],
];
function pm25ParaAqi(pm: number) {
  const c = Math.round(pm * 10) / 10;
  const [lo, hi, aLo, aHi] = FAIXAS.find(([l, h]) => c >= l && c <= h) ?? FAIXAS[FAIXAS.length - 1];
  return Math.round(((aHi - aLo) / (hi - lo)) * (c - lo) + aLo);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: ultima } = await db
    .from("leituras_ar").select("coletado_em,total,zonas")
    .order("coletado_em", { ascending: false }).limit(1).maybeSingle();
  const idadeMin = ultima ? (Date.now() - new Date(ultima.coletado_em).getTime()) / 60000 : Infinity;
  const daUltima = (extra = {}) => json({ available: true, total: ultima!.total, zones: ultima!.zonas, coletado_em: ultima!.coletado_em, ...extra });

  if (ultima && idadeMin < INTERVALO_MIN) return daUltima({ cache: true });

  const { data: cfg } = await db.from("configuracao").select("valor").eq("chave", "purpleair_api_key").maybeSingle();
  if (!cfg) return ultima ? daUltima({ antigo: true }) : json({ available: false, reason: "chave da PurpleAir não configurada" });

  const url = "https://api.purpleair.com/v1/sensors?fields=latitude,longitude,pm2.5_cf_1,humidity" +
    `&location_type=0&max_age=3600&nwlat=${BOX.nwlat}&nwlng=${BOX.nwlng}&selat=${BOX.selat}&selng=${BOX.selng}`;
  const res = await fetch(url, { headers: { "X-API-Key": cfg.valor } });
  if (!res.ok) return ultima ? daUltima({ antigo: true }) : json({ available: false, reason: `PurpleAir respondeu ${res.status}` });

  const dados = await res.json();
  const ix: Record<string, number> = Object.fromEntries(dados.fields.map((f: string, i: number) => [f, i]));
  const grupos: Record<string, number[]> = {};
  let ignorados = 0;
  for (const row of dados.data) {
    const lat = row[ix.latitude], lon = row[ix.longitude];
    const cf1 = row[ix["pm2.5_cf_1"]], rh = row[ix.humidity];
    if (cf1 == null || lat == null || lon == null) continue;
    // Correção da EPA para sensores PurpleAir (abaixo de 343 µg/m³)
    const pm = Math.max(cf1 < 343 && rh != null ? 0.524 * cf1 - 0.0862 * rh + 5.75 : cf1, 0);
    const zona = ZONAS.reduce((a, z) => ((z.lat - lat) ** 2 + (z.lon - lon) ** 2 < (a.lat - lat) ** 2 + (a.lon - lon) ** 2 ? z : a));
    if (Math.hypot(zona.lat - lat, zona.lon - lon) * 111 > MAX_KM) { ignorados++; continue; }
    (grupos[zona.id] ||= []).push(pm);
  }
  const zones: Record<string, { count: number; pm25: number; aqi: number }> = {};
  for (const [id, arr] of Object.entries(grupos)) {
    const pm = arr.reduce((a, b) => a + b, 0) / arr.length;
    zones[id] = { count: arr.length, pm25: Math.round(pm * 10) / 10, aqi: pm25ParaAqi(pm) };
  }
  const total = Object.values(zones).reduce((a, z) => a + z.count, 0);
  await db.from("leituras_ar").insert({ total, ignorados, zonas: zones });
  return json({ available: true, total, zones, coletado_em: new Date().toISOString(), cache: false });
});
