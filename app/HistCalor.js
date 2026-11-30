"use client";
import { useEffect, useState } from "react";
import LineChart, { Seg, Kpis, ZoneChips, hourTicks, fmtDia, fmtCompleto, DAY } from "./ChartKit";

const PERIODS = [[1, "24 horas"], [7, "7 dias"], [30, "30 dias"]];
const BANDS = [
  { lo: -50, hi: 24, color: "#3a7ca5" }, { lo: 24, hi: 28, color: "#2f8f5b" },
  { lo: 28, hi: 32, color: "#e3c21b" }, { lo: 32, hi: 36, color: "#e8892b" },
  { lo: 36, hi: 40, color: "#d0392b" }, { lo: 40, hi: 80, color: "#7d3a96" },
];
const heat = (t) => (BANDS.find((b) => t < b.hi) || BANDS[5]).color;
const manaus = (s) => Date.parse(`${s}-04:00`); // "2026-11-30T13:00" no horário de Manaus

async function load(zone, dias) {
  const base = `https://api.open-meteo.com/v1/forecast?latitude=${zone.lat}&longitude=${zone.lon}&timezone=America%2FManaus&past_days=${dias}&forecast_days=1`;
  const url = dias === 1
    ? `${base}&hourly=temperature_2m,apparent_temperature`
    : `${base}&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Não foi possível carregar o histórico do clima.");
  return res.json();
}

// Histórico do calor: temperatura e sensação térmica (Open-Meteo, dados de modelo meteorológico)
export default function HistCalor({ zone, zones, onPick }) {
  const [dias, setDias] = useState(1);
  const [raw, setRaw] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    setRaw(null);
    setError(null);
    load(zone, dias).then((d) => setRaw({ dias, zoneId: zone.id, d })).catch((e) => setError(e.message));
  }, [dias, zone.id]);

  const head = (
    <div className="histhead">
      <h2>Histórico do calor</h2>
      <Seg value={dias} options={PERIODS} onChange={setDias} />
    </div>
  );
  const chips = <ZoneChips zones={zones} zone={zone} onPick={onPick} />;
  if (error) return <>{head}{chips}<p className="msg">{error}</p></>;
  if (!raw || raw.dias !== dias || raw.zoneId !== zone.id) return <>{head}{chips}<p className="msg">Carregando histórico…</p></>;

  const data = raw.d;
  let series, kpis, from, to, xTicks, yMin, yMax, gapMs, note;

  if (dias === 1) {
    const now = Date.now();
    const rows = data.hourly.time
      .map((s, i) => ({ t: manaus(s), temp: data.hourly.temperature_2m[i], feel: data.hourly.apparent_temperature[i] }))
      .filter((r) => r.t <= now && r.t > now - DAY && r.temp != null);
    if (!rows.length) return <>{head}{chips}<p className="msg">Sem dados para o período.</p></>;
    const temps = rows.map((r) => r.temp), feels = rows.map((r) => r.feel);
    const cur = rows[rows.length - 1];
    series = [
      { name: "Temperatura", color: "#14272b", pts: rows.map((r) => ({ t: r.t, v: r.temp })) },
      { name: "Sensação", color: "#c98a3d", dash: "5 4", pts: rows.map((r) => ({ t: r.t, v: r.feel })) },
    ];
    kpis = [
      { label: "Agora", value: `${Math.round(cur.temp)}°C`, sub: `sensação ${Math.round(cur.feel)}°C`, color: heat(cur.temp) },
      { label: "Máxima", value: `${Math.round(Math.max(...temps))}°C`, sub: "nas últimas 24 h", color: heat(Math.max(...temps)) },
      { label: "Mínima", value: `${Math.round(Math.min(...temps))}°C`, sub: "nas últimas 24 h", color: heat(Math.min(...temps)) },
      { label: "Sensação máxima", value: `${Math.round(Math.max(...feels))}°C`, sub: "nas últimas 24 h", color: heat(Math.max(...feels)) },
    ];
    from = rows[0].t; to = rows[rows.length - 1].t;
    xTicks = hourTicks(from, to, 6);
    yMin = Math.floor(Math.min(...temps, ...feels) - 1); yMax = Math.ceil(Math.max(...temps, ...feels) + 1);
    gapMs = 3 * 3600 * 1000;
    note = "Uma medida por hora.";
  } else {
    // dias completos: sem o último item (hoje), que ainda é previsão
    const n = data.daily.time.length - 1;
    const days = data.daily.time.slice(0, n).map((s, i) => ({
      t: Date.parse(`${s}T12:00:00-04:00`), max: data.daily.temperature_2m_max[i],
      min: data.daily.temperature_2m_min[i], feel: data.daily.apparent_temperature_max[i],
    })).filter((d) => d.max != null);
    if (!days.length) return <>{head}{chips}<p className="msg">Sem dados para o período.</p></>;
    const maxes = days.map((d) => d.max), mins = days.map((d) => d.min), feels = days.map((d) => d.feel);
    const hot = days.filter((d) => d.max >= 35).length;
    const iMax = maxes.indexOf(Math.max(...maxes)), iMin = mins.indexOf(Math.min(...mins));
    series = [
      { name: "Máxima", color: "#d0392b", pts: days.map((d) => ({ t: d.t, v: d.max })) },
      { name: "Mínima", color: "#3a7ca5", pts: days.map((d) => ({ t: d.t, v: d.min })) },
      { name: "Sensação máx.", color: "#c98a3d", dash: "5 4", pts: days.map((d) => ({ t: d.t, v: d.feel })) },
    ];
    kpis = [
      { label: "Dia mais quente", value: `${Math.round(maxes[iMax])}°C`, sub: fmtDia(days[iMax].t), color: heat(maxes[iMax]) },
      { label: "Noite mais fresca", value: `${Math.round(mins[iMin])}°C`, sub: fmtDia(days[iMin].t), color: heat(mins[iMin]) },
      { label: "Média das máximas", value: `${(maxes.reduce((a, b) => a + b, 0) / maxes.length).toFixed(1)}°C`, sub: `${days.length} dias` },
      { label: "Dias com 35°C ou mais", value: `${hot} de ${days.length}`, sub: "pela temperatura máxima", color: hot ? "#d0392b" : "#2f8f5b" },
    ];
    from = days[0].t - DAY / 2; to = days[days.length - 1].t + DAY / 2;
    const stepT = Math.max(1, Math.ceil(days.length / 7));
    xTicks = days.filter((_, i) => i % stepT === 0).map((d) => ({ t: d.t, label: fmtDia(d.t) }));
    yMin = Math.floor(Math.min(...mins) - 1); yMax = Math.ceil(Math.max(...maxes, ...feels) + 1);
    gapMs = 2 * DAY;
    note = "Dias completos, sem o dia de hoje.";
  }

  const range = yMax - yMin;
  const step = range > 16 ? 4 : 2;
  const y0 = Math.floor(yMin / step) * step;
  const y1 = Math.ceil(yMax / step) * step;
  const yTicks = Array.from({ length: Math.round((y1 - y0) / step) + 1 }, (_, i) => y0 + i * step);

  return (
    <>
      {head}
      {chips}
      <Kpis items={kpis} />
      <p className="ct">Temperatura ao longo do tempo</p>
      <p className="cs">{dias === 1 ? "Hora a hora, nas últimas 24 horas" : `Máxima e mínima de cada dia, nos últimos ${dias} dias`}</p>
      <div className="chartbox">
        <LineChart
          key={`${zone.id}-${dias}`}
          series={series}
          from={from}
          to={to}
          yMin={y0}
          yMax={y1}
          yTicks={yTicks}
          bands={BANDS}
          xTicks={xTicks}
          gapMs={gapMs}
          unit="°C"
          label={`Gráfico de temperatura em ${zone.name}`}
        />
        <p className="src">
          {note} Dados da Open-Meteo, que vêm de modelo meteorológico e não de um termômetro na zona, por isso as zonas
          quase não diferem. Horário de Manaus. Atualizado em {fmtCompleto(Date.now())}.
        </p>
      </div>
    </>
  );
}
