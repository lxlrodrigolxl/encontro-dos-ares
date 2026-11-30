"use client";
import { useEffect, useState } from "react";
import { getWeather, getAirQualityAll, classifyAqi, classifyUv, AQI_BANDS, aqiPosition } from "../lib/openmeteo";
import { ZONES } from "../lib/zones";
import Drawer from "./Drawer";

// Busca os dados de novo sempre que a zona muda
function useData(loader, zone) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    setData(null);
    setError(null);
    loader(zone.lat, zone.lon).then(setData).catch((e) => setError(e.message));
  }, [zone.id]);
  return { data, error };
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 48 48" role="img" aria-label="Logo Encontro dos Ares">
      <defs><clipPath id="lc"><circle cx="24" cy="24" r="22" /></clipPath></defs>
      <g clipPath="url(#lc)">
        <rect width="48" height="48" fill="#1f6f78" />
        <path d="M0 30 C10 22 14 38 24 28 S40 20 48 26 V48 H0 Z" fill="#c98a3d" />
      </g>
      <circle cx="24" cy="24" r="22" fill="none" stroke="#fff" strokeWidth="2" />
      <path d="M7 26 H18 L22 15 L27 35 L31 26 H41" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function tempColor(t) {
  if (t < 24) return "#3a7ca5";
  if (t < 28) return "#2f8f5b";
  if (t < 32) return "#e3c21b";
  if (t < 36) return "#e8892b";
  if (t < 40) return "#d0392b";
  return "#7d3a96";
}

// Termômetro: o nível sobe de 20°C (embaixo) até 42°C (em cima)
function TempGauge({ temp }) {
  const MIN = 20, MAX = 42, TOP = 12, BOT = 150;
  const y = (t) => BOT - ((Math.min(Math.max(t, MIN), MAX) - MIN) / (MAX - MIN)) * (BOT - TOP);
  const color = tempColor(temp);
  return (
    <svg className="tgauge" viewBox="0 0 110 200" role="img" aria-label={`Termômetro: ${Math.round(temp)} graus`}>
      <defs>
        <linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7d3a96" />
          <stop offset="0.25" stopColor="#d0392b" />
          <stop offset="0.5" stopColor="#e8892b" />
          <stop offset="0.7" stopColor="#e3c21b" />
          <stop offset="0.85" stopColor="#2f8f5b" />
          <stop offset="1" stopColor="#3a7ca5" />
        </linearGradient>
      </defs>
      <rect x="31" y="12" width="18" height="150" rx="9" fill="url(#tg)" fillOpacity="0.25" stroke="#12353a" strokeOpacity="0.35" strokeWidth="2" />
      <circle cx="40" cy="170" r="22" fill="#fff" stroke="#12353a" strokeOpacity="0.35" strokeWidth="2" />
      <rect x="33" y="148" width="14" height="16" fill="#fff" />
      <rect x="35" y={y(temp)} width="10" height={170 - y(temp)} rx="5" fill={color} />
      <circle cx="40" cy="170" r="16" fill={color} />
      {[20, 25, 30, 35, 40].map((t) => (
        <g key={t}>
          <line x1="53" x2="59" y1={y(t)} y2={y(t)} stroke="#55696d" strokeWidth="1.5" />
          <text x="63" y={y(t) + 4} fontSize="12" fill="#55696d">{t}°</text>
        </g>
      ))}
    </svg>
  );
}

function Weather({ zone }) {
  const { data, error } = useData(getWeather, zone);
  if (error) return <p className="msg">{error} Tente atualizar a página.</p>;
  if (!data) return <p className="msg">Carregando clima…</p>;
  const c = data.current;
  const hours = data.hourly.time.map((t, i) => ({ t: t.slice(11, 16), v: data.hourly.temperature_2m[i] }));
  return (
    <section className="panel">
      <div className="wtop">
        <div>
          <p className="big">{Math.round(c.temperature_2m)}°C</p>
          <p className="sub">Sensação térmica de {Math.round(c.apparent_temperature)}°C</p>
        </div>
        <TempGauge temp={c.temperature_2m} />
      </div>
      <p className="tip">
        Hoje: máxima de {Math.round(data.daily.temperature_2m_max[0])}°C e mínima de {Math.round(data.daily.temperature_2m_min[0])}°C.
      </p>
      <dl className="grid">
        <div><dt>Umidade</dt><dd>{c.relative_humidity_2m}%</dd></div>
        <div><dt>Vento</dt><dd>{c.wind_speed_10m} km/h (rajadas de {c.wind_gusts_10m})</dd></div>
        <div><dt>Índice UV</dt><dd>{c.uv_index} ({classifyUv(c.uv_index)})</dd></div>
        <div><dt>Chuva agora</dt><dd>{c.precipitation} mm</dd></div>
        <div><dt>Nuvens</dt><dd>{c.cloud_cover}%</dd></div>
      </dl>
      <h2>Próximas 12 horas</h2>
      <div className="hours">
        {hours.map((h) => (
          <div key={h.t}><span>{h.t}</span><strong>{Math.round(h.v)}°</strong></div>
        ))}
      </div>
    </section>
  );
}

function Thermometer({ aqi }) {
  return (
    <div className="thermo" aria-hidden="true">
      <div className="tube">
        <div className="bands">
          {AQI_BANDS.map((b) => <i key={b.label} style={{ background: b.color }} />)}
        </div>
        <b className="pin" style={{ top: aqiPosition(aqi) + "%" }} />
      </div>
      <ul className="scale">
        {AQI_BANDS.map((b) => (
          <li key={b.label}><span>{b.label}</span><small>{b.range}</small></li>
        ))}
      </ul>
    </div>
  );
}

function pick(sensors, zoneId, m) {
  const s = sensors && sensors.available && sensors.zones[zoneId];
  if (s) return { aqi: s.aqi, pm25: s.pm25, source: `${s.count} sensor${s.count > 1 ? "es" : ""} PurpleAir` };
  return { aqi: m.us_aqi, pm25: m.pm2_5, source: "modelo regional" };
}

function AirQuality({ zone, zones, sensors, setZone }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    getAirQualityAll(ZONES).then(setList).catch((e) => setError(e.message));
  }, []);
  if (error) return <p className="msg">{error} Tente atualizar a página.</p>;
  if (!list || !sensors) return <p className="msg">Carregando qualidade do ar…</p>;
  const hasSensors = zones.length > 0;
  const sel = list[ZONES.findIndex((z) => z.id === zone.id)];
  const c = sel.current;
  const main = pick(sensors, zone.id, c);
  const level = classifyAqi(main.aqi);
  const readings = [
    ["PM2,5", main.pm25, "µg/m³"], ["PM10", c.pm10, "µg/m³"], ["Ozônio", c.ozone, "µg/m³"],
    ["Dióxido de nitrogênio", c.nitrogen_dioxide, "µg/m³"], ["Monóxido de carbono", c.carbon_monoxide, "µg/m³"],
    ["Dióxido de enxofre", c.sulphur_dioxide, "µg/m³"], ["Poeira", c.dust, "µg/m³"], ["Aerossóis (AOD)", c.aerosol_optical_depth, ""],
  ];
  return (
    <>
      <section className="panel air">
        <Thermometer aqi={main.aqi} />
        <div className="info">
          <p className="big">{main.aqi}</p>
          <p className="sub"><i className="dot" style={{ background: level.color }} /><strong>{level.label}</strong></p>
          <p className="src">Fonte: {main.source}</p>
          <p className="tip">{level.tip}</p>
          <dl className="grid two">
            {readings.map(([name, v, u]) => (
              <div key={name}><dt>{name}</dt><dd>{v} {u}</dd></div>
            ))}
          </dl>
          {hasSensors && (
            <p className="src">O índice e o PM2,5 vêm dos sensores da zona. As demais medições vêm do modelo regional e valem para a cidade toda.</p>
          )}
        </div>
      </section>
      <h2>Próximas 12 horas (modelo regional)</h2>
      <div className="hours">
        {sel.hourly.time.map((t, i) => {
          const v = sel.hourly.us_aqi[i];
          return (
            <div key={t} style={{ borderBottom: `4px solid ${classifyAqi(v).color}` }}>
              <span>{t.slice(11, 16)}</span><strong>{v}</strong>
            </div>
          );
        })}
      </div>
      {hasSensors && (
        <>
          <h2>Zonas com sensores ({sensors.total} sensores no total)</h2>
          <ul className="zonelist">
            {zones.map((z) => {
              const p = pick(sensors, z.id, list[ZONES.findIndex((x) => x.id === z.id)].current);
              return (
                <li key={z.id}>
                  <button aria-pressed={z.id === zone.id} onClick={() => setZone(z)}>
                    <i className="dot" style={{ background: classifyAqi(p.aqi).color }} />
                    <span className="zn">{z.name}<small>{p.source}</small></span>
                    <span className="zv">{p.aqi}<small>PM2,5 {p.pm25}</small></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}

export default function Home() {
  const [tab, setTab] = useState("ar");
  const [zone, setZone] = useState(ZONES[0]);
  const [sensors, setSensors] = useState(null);
  useEffect(() => {
    fetch("/api/sensores").then((r) => r.json()).then(setSensors).catch(() => setSensors({ available: false }));
  }, []);
  // Na aba de qualidade do ar, só aparecem as zonas que têm sensores
  const airZones = sensors && sensors.available ? ZONES.filter((z) => sensors.zones[z.id]) : [];
  const chips = tab === "ar" ? airZones : ZONES;
  const current = chips.find((z) => z.id === zone.id) || chips[0] || zone;
  return (
    <>
      <header>
        <div className="wrap">
          <Logo />
          <div>
            <h1>Encontro dos Ares</h1>
            <p>Clima e qualidade do ar em Manaus</p>
          </div>
        </div>
      </header>
      <main className="wrap">
        <nav className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "ar"} onClick={() => setTab("ar")}>Qualidade do ar</button>
          <button role="tab" aria-selected={tab === "clima"} onClick={() => setTab("clima")}>Clima</button>
        </nav>
        {chips.length > 0 && (
          <div className="zones" role="group" aria-label="Zona de Manaus">
            {chips.map((z) => (
              <button key={z.id} aria-pressed={z.id === current.id} onClick={() => setZone(z)}>
                {z.name}
              </button>
            ))}
          </div>
        )}
        {tab === "clima" ? <Weather zone={current} /> : <AirQuality zone={current} zones={airZones} sensors={sensors} setZone={setZone} />}
        <footer>
          Clima: Open-Meteo. Qualidade do ar: sensores PurpleAir nas zonas que têm sensores; demais medições e previsão:
          Copernicus CAMS via Open-Meteo, modelo regional de cerca de 40 km.
        </footer>
      </main>
      <Drawer tab={tab} zone={current} zones={chips} onPick={setZone} />
    </>
  );
}
