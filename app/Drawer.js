"use client";
import { useEffect, useState } from "react";

// Gaveta lateral: a aba "Gráficos" fica na borda direita, no meio da janela,
// e o painel desliza da direita para a esquerda por cima do site.
export default function Drawer() {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    if (!open || info) return;
    fetch("/api/historico?horas=168")
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => setInfo({ available: false }));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className={`drawer-scrim${open ? " open" : ""}`} onClick={() => setOpen(false)} />
      <aside className={`drawer${open ? " open" : ""}`} aria-label="Estatísticas">
        <button className="drawer-handle" onClick={() => setOpen(!open)} aria-expanded={open}>
          Estatísticas
        </button>
        <div className="drawer-panel">
          <div className="drawer-top">
            <h2>Estatísticas</h2>
            <button className="drawer-close" onClick={() => setOpen(false)} aria-label="Fechar">×</button>
          </div>
          <div className="drawer-empty">
            <p><strong>Em breve.</strong> Os gráficos e as estatísticas do histórico aparecem aqui quando houver dados suficientes.</p>
            <p>
              {info && info.available
                ? `Já são ${info.coletas} coletas dos sensores nos últimos 7 dias. A coleta é automática, a cada 15 minutos.`
                : "A coleta dos sensores é automática, a cada 15 minutos."}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
