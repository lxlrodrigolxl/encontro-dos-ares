import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Observação real dos aeroportos de Manaus (METAR, do serviço gratuito aviationweather.gov).
// SBEG = Eduardo Gomes, SBMN = Ponta Pelada. Devolve só os campos que o site usa.
const NOMES = { SBEG: "aeroporto Eduardo Gomes", SBMN: "aeroporto Ponta Pelada" };
const ORDEM = { cover: ["SKC", "CLR", "NSC", "CAVOK", "FEW", "SCT", "BKN", "OVC", "VV"] };

export async function GET() {
  try {
    const r = await fetch("https://aviationweather.gov/api/data/metar?ids=SBEG,SBMN&format=json&hours=3", {
      headers: { Accept: "application/json", "User-Agent": "encontro-dos-ares" },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw new Error(String(r.status));
    const list = await r.json();
    if (!Array.isArray(list)) throw new Error("formato");

    const obs = list
      .map((m) => {
        const t = typeof m.obsTime === "number" ? m.obsTime * 1000 : Date.parse(`${String(m.reportTime).replace(" ", "T")}Z`);
        let cover = typeof m.cover === "string" ? m.cover : "";
        if (Array.isArray(m.clouds) && m.clouds.length) {
          cover = m.clouds.map((c) => c.cover).sort((a, b) => ORDEM.cover.indexOf(b) - ORDEM.cover.indexOf(a))[0] || cover;
        }
        return { station: m.icaoId, nome: NOMES[m.icaoId] || m.icaoId, t, wx: m.wxString || "", cover, raw: m.rawOb || "" };
      })
      .filter((m) => NOMES[m.station] && Number.isFinite(m.t) && Date.now() - m.t < 90 * 60000);
    if (!obs.length) return NextResponse.json({ available: false });

    // chuva é local: se algum aeroporto registrou precipitação, usa esse; senão o mais recente
    const chove = (m) => /(TS|RA|DZ|SH)/.test(m.wx);
    const pool = obs.some(chove) ? obs.filter(chove) : obs;
    pool.sort((a, b) => b.t - a.t);
    const m = pool[0];
    return NextResponse.json({ available: true, station: m.station, nome: m.nome, t: m.t, wx: m.wx, cover: m.cover });
  } catch (e) {
    return NextResponse.json({ available: false });
  }
}
