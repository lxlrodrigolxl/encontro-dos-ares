"use client";
import { useEffect, useState } from "react";
import HistAr from "./HistAr";
import HistCalor from "./HistCalor";

// Gaveta lateral: a aba fica na borda direita, no meio da janela, e o painel
// desliza da direita para a esquerda por cima do site. O conteúdo acompanha
// a aba aberta: histórico do ar ou histórico do calor.
export default function Drawer({ tab, zone, zones, onPick }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false); // só busca dados depois da primeira abertura

  useEffect(() => {
    if (open) setUsed(true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const label = tab === "ar" ? "Histórico AQI" : "Histórico do calor";

  return (
    <>
      <div className={`drawer-scrim${open ? " open" : ""}`} onClick={() => setOpen(false)} />
      <aside className={`drawer${open ? " open" : ""}`} aria-label={label}>
        <button className="drawer-handle" onClick={() => setOpen(!open)} aria-expanded={open}>
          {label}
        </button>
        <div className="drawer-panel">
          <button className="drawer-close" onClick={() => setOpen(false)} aria-label="Fechar">×</button>
          {used && (tab === "ar"
            ? <HistAr zone={zone} zones={zones} onPick={onPick} />
            : <HistCalor zone={zone} zones={zones} onPick={onPick} />)}
        </div>
      </aside>
    </>
  );
}
