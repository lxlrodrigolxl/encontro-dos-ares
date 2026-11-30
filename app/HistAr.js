"use client";
import { useEffect, useState } from "react";
import { classifyAqi } from "../lib/openmeteo";
import LineChart, { Seg, Kpis, dayTicks, hourTicks, fmtCompleto } from "./ChartKit";

const BANDS = [
  { lo: 0, hi: 50, color: "#2f8f5b" }, { lo: 50, hi: 100, color: "#e3c21b" },
  { lo: 100, hi: 150, color: "#e8892b" }, { lo: 150, hi: 200, color: "#d0392b" },
  { lo: 200, hi: 300, color: "#7d3a96" }, { lo: 300, hi: 500, color: "#4a1f3d" },
];
const PERIODS = [[24, "24 horas"], [168, "7 dias"], [0, "Tudo"]];

// Histórico da qualidade do ar (AQI dos sensores), gravado a cada 15 minutos
export default function HistAr({ zone }) {
  const [horas, setHoras] = useState(24);
  const [data, setData] = useState(null);

  useEffect(() => {
    setData(null);
    fetch(`/api/historico?horas=${horas}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ available: false }));
  }, [horas]);

  const head = (
    <div className="histhead">
      <h2>Histórico do ar · {zone.name}</h2>
      <Seg value={horas} options={PERIODS} onChange={setHoras} />
    </div>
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
  const xTicks = horas === 24 ? hourTicks(data.from, data.to, 4) : dayTicks(data.from, data.to, 7);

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
      <section className="panel hist">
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
        <p className="src">
          {horas === 24 ? "Uma coleta a cada 15 minutos." : "Média por hora das coletas."} Dados dos sensores PurpleAir da zona,
          no horário de Manaus. Trechos sem linha são períodos sem coleta.
        </p>
      </section>
    </>
  );
}
