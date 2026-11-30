"use client";
import { useId, useRef, useState } from "react";

export const TZ = "America/Manaus";
export const DAY = 86400000;
const MANAUS = 4 * 3600000; // Manaus é UTC-4, sem horário de verão

const f = (ms, o) => new Date(ms).toLocaleString("pt-BR", { timeZone: TZ, ...o });
export const fmtHora = (ms) => f(ms, { hour: "2-digit", minute: "2-digit" });
export const fmtDia = (ms) => f(ms, { day: "2-digit", month: "2-digit" });
export const fmtCompleto = (ms) => `${fmtDia(ms)} ${fmtHora(ms)}`;

// Marcas do eixo X nas meia-noites de Manaus
export function dayTicks(from, to, max = 7) {
  const k0 = Math.ceil((from - MANAUS) / DAY), k1 = Math.floor((to - MANAUS) / DAY);
  const all = [];
  for (let k = k0; k <= k1; k++) { const t = k * DAY + MANAUS; all.push({ t, label: fmtDia(t) }); }
  const step = Math.max(1, Math.ceil(all.length / max));
  return all.filter((_, i) => i % step === 0);
}

// Marcas nas horas cheias de Manaus (de 6 em 6 horas, por padrão)
export function hourTicks(from, to, stepH = 6) {
  const step = stepH * 3600000;
  const out = [];
  for (let t = Math.ceil((from - MANAUS) / step) * step + MANAUS; t <= to; t += step) {
    out.push({ t, label: `${String(new Date(t - MANAUS).getUTCHours()).padStart(2, "0")}h` });
  }
  return out;
}

export function ZoneChips({ zones, zone, onPick }) {
  return (
    <div className="zones" role="group" aria-label="Zona de Manaus">
      {zones.map((z) => (
        <button key={z.id} aria-pressed={z.id === zone.id} onClick={() => onPick(z)}>{z.name}</button>
      ))}
    </div>
  );
}

export function Seg({ value, options, onChange }) {
  return (
    <div className="seg" role="group" aria-label="Período">
      {options.map(([v, label]) => (
        <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  );
}

export function Kpis({ items }) {
  return (
    <dl className="kpis">
      {items.map((k) => (
        <div key={k.label}>
          <dt>{k.label}</dt>
          <dd>{k.value}</dd>
          <small>{k.color && <i className="dot" style={{ background: k.color }} />}{k.sub}</small>
        </div>
      ))}
    </dl>
  );
}

const W = 640, H = 250;
const PAD = { l: 42, r: 14, t: 12, b: 28 };

// Gráfico de linhas. A primeira série é a principal (guia o cursor e o painel de valores).
export default function LineChart({ series, from, to, yMin, yMax, yTicks, bands = [], xTicks, gapMs, unit = "", describe, label, colorful = false }) {
  const ref = useRef(null);
  const gid = useId().replace(/:/g, "");
  const [ht, setHt] = useState(null);
  const main = series[0].pts;

  const x = (t) => PAD.l + ((t - from) / (to - from)) * (W - PAD.l - PAD.r);
  const y = (v) => PAD.t + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD.t - PAD.b);
  const nearest = (pts, t) => {
    let b = null;
    for (const p of pts) if (!b || Math.abs(p.t - t) < Math.abs(b.t - t)) b = p;
    return b;
  };
  const segs = (pts) => {
    const out = [];
    let cur = [];
    for (const p of pts) {
      if (cur.length && p.t - cur[cur.length - 1].t > gapMs) { out.push(cur); cur = []; }
      cur.push(p);
    }
    if (cur.length) out.push(cur);
    return out;
  };
  const path = (seg) => seg.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");

  const shownT = ht ?? main[main.length - 1].t;
  function onMove(e) {
    const r = ref.current.getBoundingClientRect();
    const t = from + ((((e.clientX - r.left) / r.width) * W - PAD.l) / (W - PAD.l - PAD.r)) * (to - from);
    setHt(nearest(main, t).t);
  }

  const values = series.map((s) => {
    const p = nearest(s.pts, shownT);
    return p && Math.abs(p.t - shownT) <= gapMs ? { s, p } : null;
  });

  return (
    <>
      <div className="readout">
        <span className="rtime">{ht == null ? "Mais recente: " : ""}{fmtCompleto(shownT)}</span>
        {values.map((v) => v && (
          <span className="rv" key={v.s.name}>
            <i className="dot" style={{ background: v.s.color }} />
            {series.length > 1 && `${v.s.name} `}
            <strong>{v.p.v}{unit}</strong>
            {describe && v.s === series[0] && <small> · {describe(v.p.v).label}</small>}
          </span>
        ))}
      </div>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="histsvg"
        role="img"
        aria-label={label}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHt(null)}
      >
        {colorful && (
          <defs>
            <linearGradient id={`${gid}s`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(yMax)} y2={y(yMin)}>
              {bands.filter((b) => Math.min(b.hi, yMax) > Math.max(b.lo, yMin)).map((b, i) => {
                const mid = (Math.min(b.hi, yMax) + Math.max(b.lo, yMin)) / 2;
                return <stop key={i} offset={(yMax - mid) / (yMax - yMin)} stopColor={b.color} />;
              })}
            </linearGradient>
            <linearGradient id={`${gid}a`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(yMax)} y2={y(yMin)}>
              {bands.filter((b) => Math.min(b.hi, yMax) > Math.max(b.lo, yMin)).map((b, i) => {
                const mid = (Math.min(b.hi, yMax) + Math.max(b.lo, yMin)) / 2;
                return <stop key={i} offset={(yMax - mid) / (yMax - yMin)} stopColor={b.color} stopOpacity="0.55" />;
              })}
            </linearGradient>
          </defs>
        )}
        {bands.map((b, i) => {
          const lo = Math.max(b.lo, yMin), hi = Math.min(b.hi, yMax);
          if (hi <= lo) return null;
          return <rect key={i} x={PAD.l} y={y(hi)} width={W - PAD.l - PAD.r} height={y(lo) - y(hi)} fill={b.color} opacity={colorful ? 0.2 : 0.14} />;
        })}
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#14272b" strokeOpacity="0.12" />
            <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#55696d">{v}</text>
          </g>
        ))}
        {xTicks.map((k, i) => (
          <text key={i} x={x(k.t)} y={H - 8} fontSize="11" fill="#55696d"
            textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}>{k.label}</text>
        ))}
        {series.slice().reverse().map((s) => (
          <g key={s.name}>
            {colorful && s === series[0] && segs(s.pts).map((seg, i) => seg.length > 1 && (
              <path key={`a${i}`} d={`${path(seg)} L${x(seg[seg.length - 1].t).toFixed(1)},${y(yMin).toFixed(1)} L${x(seg[0].t).toFixed(1)},${y(yMin).toFixed(1)} Z`}
                fill={`url(#${gid}a)`} stroke="none" />
            ))}
            {segs(s.pts).map((seg, i) => seg.length > 1
              ? <path key={i} d={path(seg)} fill="none" stroke={colorful && s === series[0] ? `url(#${gid}s)` : s.color} strokeWidth={s === series[0] ? (colorful ? 3 : 2.6) : 2}
                  strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" />
              : <circle key={i} cx={x(seg[0].t)} cy={y(seg[0].v)} r="3" fill={s.color} />)}
            {s.pts.length <= 40 && s.pts.map((p) => (
              <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r="2.4" fill="#fff" stroke={s.color} strokeWidth="1.5" />
            ))}
          </g>
        ))}
        <line x1={x(shownT)} x2={x(shownT)} y1={PAD.t} y2={H - PAD.b} stroke="#14272b" strokeOpacity="0.35" strokeDasharray="3 3" />
        {values.map((v) => v && (
          <circle key={v.s.name} cx={x(v.p.t)} cy={y(v.p.v)} r="5.5"
            fill={describe && v.s === series[0] ? describe(v.p.v).color : v.s.color} stroke="#14272b" strokeWidth="2" />
        ))}
      </svg>
    </>
  );
}
