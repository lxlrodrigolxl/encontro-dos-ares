import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Devolve o histórico gravado pela coleta automática (tabela leituras_ar).
// ?horas=24 -> todas as coletas (a cada 15 min). ?horas=168 -> médias por hora, para o gráfico ficar leve.
export async function GET(req) {
  const sbUrl = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_ANON_KEY;
  if (!sbUrl || !sbKey) return NextResponse.json({ available: false, reason: "Supabase não configurado" });

  const horas = Number(new URL(req.url).searchParams.get("horas")) === 168 ? 168 : 24;
  const desde = new Date(Date.now() - horas * 3600 * 1000).toISOString();
  const url =
    `${sbUrl}/rest/v1/leituras_ar?select=coletado_em,zonas&coletado_em=gte.${encodeURIComponent(desde)}` +
    `&order=coletado_em.asc&limit=1000`;

  let rows;
  try {
    const r = await fetch(url, { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }, cache: "no-store" });
    if (!r.ok) throw new Error(String(r.status));
    rows = await r.json();
  } catch {
    return NextResponse.json({ available: false, reason: "Histórico indisponível" });
  }

  // Estatísticas por zona, calculadas com as coletas originais (o pico não some na média por hora)
  const stats = {};
  for (const row of rows) {
    const t = new Date(row.coletado_em).getTime();
    for (const [id, z] of Object.entries(row.zonas || {})) {
      if (typeof z.aqi !== "number") continue;
      const s = (stats[id] ||= { soma: 0, n: 0, pico: -1, picoEm: 0, min: Infinity });
      s.soma += z.aqi;
      s.n += 1;
      s.min = Math.min(s.min, z.aqi);
      if (z.aqi > s.pico) { s.pico = z.aqi; s.picoEm = t; }
    }
  }
  for (const s of Object.values(stats)) { s.media = Math.round(s.soma / s.n); delete s.soma; }

  // Pontos do gráfico
  let points;
  if (horas === 24) {
    points = rows.map((row) => ({
      t: new Date(row.coletado_em).getTime(),
      z: Object.fromEntries(Object.entries(row.zonas || {}).map(([id, z]) => [id, z.aqi])),
    }));
  } else {
    const HORA = 3600 * 1000;
    const buckets = new Map();
    for (const row of rows) {
      const b = Math.floor(new Date(row.coletado_em).getTime() / HORA) * HORA;
      const acc = buckets.get(b) || {};
      for (const [id, z] of Object.entries(row.zonas || {})) {
        if (typeof z.aqi !== "number") continue;
        (acc[id] ||= []).push(z.aqi);
      }
      buckets.set(b, acc);
    }
    points = [...buckets.entries()].map(([t, acc]) => ({
      t: t + HORA / 2,
      z: Object.fromEntries(Object.entries(acc).map(([id, v]) => [id, Math.round(v.reduce((a, b) => a + b, 0) / v.length)])),
    }));
  }

  return NextResponse.json({ available: true, horas, from: new Date(desde).getTime(), to: Date.now(), points, stats, coletas: rows.length });
}
