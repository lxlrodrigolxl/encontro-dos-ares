"use client";
import { useEffect, useRef, useState } from "react";
import { classifyAqi } from "../lib/openmeteo";

const W = 640, H = 270;
const PAD = { l: 42, r: 12, t: 14, b: 30 };
const LIMITS = [0, 50, 100, 150, 200, 300, 500];
const BAND_COLORS = ["#2f8f5b", "#e3c21b", "#e8892b", "#d0392b", "#7d3a96", "#4a1f3d"];
const GAP_MS = 2 * 3600 * 1000; // buraco maior que isso interrompe a linha

const fmt = (ms, opts) => new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Manaus", ...opts });
const fmtHora = (ms) => fmt(ms, { hour: "2-digit", minute: "2-digit" });
const fmtDia = (ms) => fmt(ms, { day: "2-digit", month: "2-digit" });
const fmtCompleto = (ms) => `${fmtDia(ms)} ${fmtHora(ms)}`;

// Divide a série em trechos contínuos
function segments(pts) {
  const out = [];
  let cur = [];
  for (const p of pts) {
    if (cur.length && p.t - cur[cur.length - 1].t > GAP_MS) { out.push(cur); cur = []; }
    cur.push(p);
  }
  if (cur.length) out.push(cur);
  return out;
}

export default function Historico({ zone }) {
  const [horas, setHoras] = useState(24);
  const [data, setData] = useState(null);
  const [hover, setHover] = useState(null);
  const svgRef = useRef(null);

  useEffect(() => {
    setData(null);
    setHover(null);
    fetch(`/api/historico?horas=${horas}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ available: false }));
  }, [horas]);
  useEffect(() => { setHover(null); }, [zone.id]);

  const header = (
    <div className="histhead">
      <h2>Histórico de {zone.name}</h2>
      <div className="seg" role="group" aria-label="Período">
        <button aria-pressed={horas === 24} onClick={() => setHoras(24)}>24 horas</button>
        <button aria-pressed={horas === 168} onClick={() => setHoras(168)}>7 dias</button>
      </div>
    </div>
  );

  if (!data) return <>{header}<p className="msg">Carregando histórico…</p></>;
  if (!data.available) return <>{header}<p className="msg">Histórico indisponível no momento.</p></>;

  const mine = data.points.filter((p) => typeof p.z[zone.id] === "number").map((p) => ({ t: p.t, v: p.z[zone.id] }));
  const st = data.stats[zone.id];
  if (!mine.length || !st) {
    return <>{header}<p className="msg">Ainda não há coletas desta zona no período. A coleta automática roda a cada 15 minutos.</p></>;
  }

  // Escalas
  const allMax = Math.max(...data.points.flatMap((p) => Object.values(p.z).filter((v) => typeof v === "number")), 100);
  const yMax = Math.min(500, Math.ceil(allMax / 50) * 50);
  const x = (t) => PAD.l + ((t - data.from) / (data.to - data.from)) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - v / yMax) * (H - PAD.t - PAD.b);
  const path = (seg) => seg.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");

  // Eixo X
  const nTicks = horas === 24 ? 4 : 7;
  const ticks = Array.from({ length: nTicks + 1 }, (_, i) => data.from + ((data.to - data.from) * i) / nTicks);

  // Outras zonas, bem discretas, para comparar
  const others = Object.keys(data.stats).filter((id) => id !== zone.id).map((id) =>
    segments(data.points.filter((p) => typeof p.z[id] === "number").map((p) => ({ t: p.t, v: p.z[id] }))));

  const last = mine[mine.length - 1];
  const shown = hover != null ? mine[hover] : last;
  const shownLevel = classifyAqi(shown.v);
  const mediaLevel = classifyAqi(st.media);
  const picoLevel = classifyAqi(st.pico);

  function onMove(e) {
    const box = svgRef.current.getBoundingClientRect();
    const t = data.from + (((e.clientX - box.left) / box.width) * W - PAD.l) / (W - PAD.l - PAD.r) * (data.to - data.from);
    let best = 0;
    mine.forEach((p, i) => { if (Math.abs(p.t - t) < Math.abs(mine[best].t - t)) best = i; });
    setHover(best);
  }

  return (
    <>
      {header}
      <section className="panel hist">
        <p className="readout">
          <i className="dot" style={{ background: shownLevel.color }} />
          <strong>{shown.v}</strong> · {shownLevel.label}
          <small>{hover != null ? fmtCompleto(shown.t) : `última coleta, ${fmtCompleto(shown.t)}`}</small>
        </p>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="histsvg"
          role="img"
          aria-label={`Gráfico do índice de qualidade do ar em ${zone.name}`}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {/* faixas de qualidade ao fundo */}
          {BAND_COLORS.map((c, i) => {
            const lo = LIMITS[i], hi = Math.min(LIMITS[i + 1], yMax);
            if (lo >= yMax) return null;
            return <rect key={c} x={PAD.l} y={y(hi)} width={W - PAD.l - PAD.r} height={y(lo) - y(hi)} fill={c} opacity="0.13" />;
          })}
          {/* linhas de grade e eixo Y */}
          {LIMITS.filter((l) => l <= yMax).map((l) => (
            <g key={l}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(l)} y2={y(l)} stroke="#14272b" strokeOpacity="0.12" />
              <text x={PAD.l - 6} y={y(l) + 4} textAnchor="end" fontSize="11" fill="#55696d">{l}</text>
            </g>
          ))}
          {/* eixo X */}
          {ticks.map((t, i) => (
            <text key={i} x={x(t)} y={H - 8} fontSize="11" fill="#55696d"
              textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}>
              {horas === 24 ? fmtHora(t) : fmtDia(t)}
            </text>
          ))}
          {/* outras zonas */}
          {others.flat().map((seg, i) => seg.length > 1 && (
            <path key={i} d={path(seg)} fill="none" stroke="#55696d" strokeOpacity="0.35" strokeWidth="1.2" />
          ))}
          {/* zona selecionada */}
          {segments(mine).map((seg, i) => (
            seg.length > 1
              ? <path key={i} d={path(seg)} fill="none" stroke="#5b2a6e" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
              : <circle key={i} cx={x(seg[0].t)} cy={y(seg[0].v)} r="3" fill="#5b2a6e" />
          ))}
          {mine.length <= 60 && mine.map((p) => (
            <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r="2.4" fill="#fff" stroke="#5b2a6e" strokeWidth="1.5" />
          ))}
          {/* marcador do ponto escolhido */}
          <line x1={x(shown.t)} x2={x(shown.t)} y1={PAD.t} y2={H - PAD.b} stroke="#14272b" strokeOpacity="0.35" strokeDasharray="3 3" />
          <circle cx={x(shown.t)} cy={y(shown.v)} r="5.5" fill={shownLevel.color} stroke="#14272b" strokeWidth="2" />
        </svg>
        <p className="legend"><i className="lg main" /> {zone.name} <i className="lg other" /> outras zonas</p>

        <dl className="grid hstats">
          <div><dt>Média</dt><dd>{st.media}<small>{mediaLevel.label}</small></dd></div>
          <div><dt>Pico</dt><dd>{st.pico}<small>{picoLevel.label} · {fmtCompleto(st.picoEm)}</small></dd></div>
          <div><dt>Menor valor</dt><dd>{st.min}<small>{data.coletas} coletas no período</small></dd></div>
        </dl>
        <p className="src">
          {horas === 24
            ? "Uma coleta a cada 15 minutos, dos sensores PurpleAir da zona."
            : "Média por hora das coletas dos sensores PurpleAir da zona. O pico usa as coletas originais."}
          {" "}Horário de Manaus. Trechos sem linha são períodos sem coleta.
        </p>
      </section>
    </>
  );
}
