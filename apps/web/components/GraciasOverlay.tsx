"use client";

import { useEffect, useRef } from "react";

const GOLD = "#f6d77a";

/**
 * Mensaje de bienvenida al ingresar. Breve (≈2,6 s) y a prueba de fallas: el texto es visible por defecto
 * (la animación solo hace la entrada con `backwards`), con colores en línea para que ningún tema los pise.
 */
export function GraciasOverlay({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // Capa superior del navegador (popover): queda por encima de cualquier modal o <dialog>, sin importar el z-index.
  useEffect(() => {
    try { (ref.current as (HTMLDivElement & { showPopover?: () => void }) | null)?.showPopover?.(); } catch { /* sin popover queda por z-index */ }
  }, []);
  useEffect(() => {
    const t = window.setTimeout(onDone, 2850);
    return () => window.clearTimeout(t);
  }, [onDone]);

  return (
    <div
      ref={ref}
      {...({ popover: "manual" } as object)}
      className="ny-thanks"
      role="status"
      aria-live="polite"
      onClick={onDone}
      style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", margin: 0, border: 0, padding: 0, maxWidth: "none", maxHeight: "none", overflow: "hidden", zIndex: 2147483000, display: "grid", placeItems: "center", background: "#14050a", cursor: "pointer" }}
    >
      <div className="ny-thanks-card" style={{ textAlign: "center", padding: "2rem", maxWidth: "min(92vw, 760px)" }}>
        <div style={{ color: GOLD, fontSize: "2rem", marginBottom: "0.6rem", textShadow: "0 0 16px rgba(242,207,99,.8)" }} aria-hidden="true">✦</div>
        <p
          className="ny-thanks-text"
          style={{ margin: 0, color: GOLD, fontFamily: 'var(--font-cinzel), "Cinzel", Georgia, serif', fontWeight: 700, fontSize: "clamp(1.5rem, 4.2vw, 3rem)", lineHeight: 1.25, letterSpacing: "0.04em", textShadow: "0 0 14px rgba(242,207,99,.5), 0 2px 0 rgba(120,80,0,.6)" }}
        >
          Gracias por ser parte de nuestra historia
        </p>
        <p style={{ margin: "1rem 0 0", color: "#ff5a6e", fontFamily: 'var(--font-cinzel), "Cinzel", Georgia, serif', letterSpacing: "0.4em", fontSize: "1rem" }}>— TGS</p>
      </div>
    </div>
  );
}
