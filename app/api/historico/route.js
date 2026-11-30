import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Devolve o histórico gravado pela coleta automática (tabela leituras_ar).
// ?horas=24 -> todas as coletas (a cada 15 min). ?horas=168 -> médias por hora, para o gráfico ficar leve.
export async function GET(req) {
  const sbUrl = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_ANON_KEY;
  if (!sbUrl || !sbKey) return NextResponse.json({ available: false, reason: "Supabase não configurado" });

  // horas: 24, 168 (7 dias) ou 0 (tudo que existe no banco)
  const q = Number(new URL(req.url).searchParams.get("horas"));
  const horas = q === 168 || q === 0 ? q : 24;
  const desde = new Date(horas ? Date.now() - horas * 3600 * 1000 : 0).toISOString();

  // O Supabase entrega no máximo 1000 linhas por consulta, então busca em páginas
  const rows = [];
  try {
    for (let off = 0; off < 8000; off += 1000) {
      const url =
        `${sbUrl}/rest/v1/leituras_ar?select=coletado_em,zonas&coletado_em=gte.${encodeURIComponent(desde)}` +
        `&order=coletado_em.asc&limit=1000&offset=${off}`;
      const r = await fetch(url, { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }, cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const part = await r.json();
      rows.push(...part);
      if (part.length < 1000) break;
    }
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

  return NextResponse.json({ available: true, horas, from: horas ? new Date(desde).getTime() : rows.length ? new Date(rows[0].coletado_em).getTime() : Date.now() - 24 * 3600 * 1000, to: Date.now(), points, stats, coletas: rows.length });
}
