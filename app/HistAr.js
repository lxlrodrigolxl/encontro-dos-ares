"use client";
import { useEffect, useState } from "react";
import { classifyAqi, AQI_BANDS } from "../lib/openmeteo";
import LineChart, { Seg, Kpis, ZoneChips, dayTicks, hourTicks, fmtCompleto, fmtDia, DAY } from "./ChartKit";

const BANDS = [
  { lo: 0, hi: 50, color: "#2f8f5b" }, { lo: 50, hi: 100, color: "#e3c21b" },
  { lo: 100, hi: 150, color: "#e8892b" }, { lo: 150, hi: 200, color: "#d0392b" },
  { lo: 200, hi: 300, color: "#7d3a96" }, { lo: 300, hi: 500, color: "#4a1f3d" },
];
const PERIODS = [[24, "24 horas"], [168, "7 dias"], [0, "Tudo"]];
const OFF = 4 * 3600000; // Manaus = UTC-4

// Mapa de quadrados: cada linha é um dia, cada coluna uma hora (últimos 7 dias)
function HeatMap({ pts }) {
  const cells = new Map();
  for (const p of pts) {
    const l = p.t - OFF, d = Math.floor(l / DAY), h = Math.floor((l - d * DAY) / 3600000);
    const k = d * 24 + h;
    cells.set(k, [...(cells.get(k) || []), p.v]);
  }
  const lastDay = Math.floor((Date.now() - OFF) / DAY);
  const days = Array.from({ length: 7 }, (_, i) => lastDay - 6 + i);
  const L = 44, cw = (640 - L) / 24, rh = 26;
  return (
    <>
      <svg viewBox={`0 0 640 ${20 + days.length * rh + 4}`} className="heatsvg" role="img" aria-label="Mapa de qualidade do ar por dia e hora">
        {Array.from({ length: 8 }, (_, i) => i * 3).map((h) => (
          <text key={h} x={L + h * cw + cw / 2} y="11" textAnchor="middle" fontSize="11" fill="#55696d">{h}h</text>
        ))}
        {days.map((d, r) => (
          <g key={d}>
            <text x={L - 8} y={20 + r * rh + 17} textAnchor="end" fontSize="11" fill="#55696d">{fmtDia(d * DAY + OFF)}</text>
            {Array.from({ length: 24 }, (_, h) => {
              const v = cells.get(d * 24 + h);
              const avg = v && Math.round(v.reduce((a, b) => a + b, 0) / v.length);
              return (
                <rect key={h} x={L + h * cw + 1} y={20 + r * rh} width={cw - 2} height={rh - 3} rx="3"
                  fill={avg != null ? classifyAqi(avg).color : "#14272b"} fillOpacity={avg != null ? 1 : 0.06}>
                  <title>{avg != null ? `${fmtDia(d * DAY + OFF)} ${h}h: ${avg} (${classifyAqi(avg).label})` : `${fmtDia(d * DAY + OFF)} ${h}h: sem coleta`}</title>
                </rect>
              );
            })}
          </g>
        ))}
      </svg>
      <div className="heatlg">
        {AQI_BANDS.map((b) => <span key={b.label}><i style={{ background: b.color }} />{b.label}</span>)}
      </div>
    </>
  );
}

// Histórico da qualidade do ar (AQI dos sensores), gravado a cada 15 minutos
export default function HistAr({ zone, zones, onPick }) {
  const [horas, setHoras] = useState(24);
  const [data, setData] = useState(null);
  const [week, setWeek] = useState(null);

  useEffect(() => {
    setData(null);
    fetch(`/api/historico?horas=${horas}`).then((r) => r.json()).then(setData).catch(() => setData({ available: false }));
  }, [horas]);
  useEffect(() => {
    fetch("/api/historico?horas=168").then((r) => r.json()).then(setWeek).catch(() => setWeek(null));
  }, []);

  const head = (
    <>
      <div className="histhead">
        <h2>Histórico AQI</h2>
        <Seg value={horas} options={PERIODS} onChange={setHoras} />
      </div>
      <ZoneChips zones={zones} zone={zone} onPick={onPick} />
    </>
  );
  if (!data) return <>{head}<p className="msg">Carregando histórico…</p></>;
  if (!data.available) return <>{head}<p className="msg">Histórico indisponível no momento.</p></>;

  const pts = data.points.filter((p) => typeof p.z[zone.id] === "number").map((p) => ({ t: p.t, v: p.z[zone.id] }));
  const st = data.stats[zone.id];
  if (!pts.length || !st) {
    return <>{head}<p className="msg">Ainda não há coletas desta zona no período. A coleta automática roda a cada 15 minutos.</p></>;
  }

  const last = pts[pts.length - 1];
  const top = Math.max(...pts.map((p) => p.v), 100);
  const yMax = Math.min(500, Math.ceil(top / 50) * 50);
  const step = yMax > 300 ? 100 : 50;
  const yTicks = Array.from({ length: Math.floor(yMax / step) + 1 }, (_, i) => i * step);
  const xTicks = horas === 24 ? hourTicks(data.from, data.to, 6) : dayTicks(data.from, data.to, 7);
  const weekPts = week && week.available
    ? week.points.filter((p) => typeof p.z[zone.id] === "number").map((p) => ({ t: p.t, v: p.z[zone.id] }))
    : [];

  const kpis = [
    { label: "Agora", value: last.v, sub: classifyAqi(last.v).label, color: classifyAqi(last.v).color },
    { label: "Média", value: st.media, sub: classifyAqi(st.media).label, color: classifyAqi(st.media).color },
    { label: "Pico", value: st.pico, sub: fmtCompleto(st.picoEm), color: classifyAqi(st.pico).color },
    { label: "Menor valor", value: st.min, sub: `${data.coletas} coletas`, color: classifyAqi(st.min).color },
  ];

  return (
    <>
      {head}
      <Kpis items={kpis} />
      <p className="ct">Qualidade do ar ao longo do tempo</p>
      <p className="cs">{horas === 24 ? "Uma coleta a cada 15 minutos" : "Média por hora"} · horário de Manaus · trechos sem linha são períodos sem coleta</p>
      <div className="chartbox">
        <LineChart
          key={`${zone.id}-${horas}`}
          series={[{ name: "AQI", color: "#14272b", pts }]}
          from={data.from}
          to={data.to}
          yMin={0}
          yMax={yMax}
          yTicks={yTicks}
          bands={BANDS}
          xTicks={xTicks}
          gapMs={(horas === 24 ? 2 : 3) * 3600 * 1000}
          describe={(v) => classifyAqi(v)}
          label={`Gráfico do índice de qualidade do ar em ${zone.name}`}
        />
      </div>
      <p className="ct">Qual horário do dia é o mais pesado</p>
      <p className="cs">Cada quadrado é uma hora dos últimos 7 dias. A cor segue a escala do AQI.</p>
      {weekPts.length ? <HeatMap pts={weekPts} /> : <p className="msg">Carregando…</p>}
    </>
  );
}
