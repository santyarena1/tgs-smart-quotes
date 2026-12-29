"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Decorado del tema Año Nuevo: fuegos artificiales rojos, blancos y dorados en el fondo (detrás del contenido,
 * sin tapar clics). Se dibuja en un canvas transparente: la estela se borra de a poco, así que el fondo lo pone el CSS
 * del tema. Se apaga con los efectos desactivados y con "reducir movimiento".
 */

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type Confetti = { x: number; y: number; vy: number; sway: number; ph: number; w: number; h: number; rot: number; vr: number; color: string };
type Rocket = { x: number; y: number; vy: number; targetY: number; color: string };

/** Rojos metalizados, blancos y dorados: [oscuro, claro] para que se lean sobre cualquiera de los dos modos. */
const PALETTE: Array<[string, string]> = [
  ["#ff4d5e", "#c8102e"],
  ["#ff8a93", "#a30d20"],
  ["#ffffff", "#7a6a55"],
  ["#f4f0ea", "#9a8a72"],
  ["#ffd86b", "#b8860b"],
  ["#f6c445", "#9a6f12"],
];

const GRAVITY = 0.035;

function randomBetween(a: number, b: number) {
  return a + Math.random() * (b - a);
}

/** Cuánto pasó del año 2026 (1/1/2026 → 1/1/2027), de 0 a 100. */
function yearProgress(now: Date): number {
  const start = new Date(2026, 0, 1).getTime();
  const end = new Date(2027, 0, 1).getTime();
  return Math.min(100, Math.max(0, ((now.getTime() - start) / (end - start)) * 100));
}

function YearBar({ floating }: { floating: boolean }) {
  const [pct, setPct] = useState<number | null>(null);
  useEffect(() => {
    setPct(yearProgress(new Date()));
    const timer = window.setInterval(() => setPct(yearProgress(new Date())), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  if (pct === null) return null;
  const done = pct >= 100;
  const label = pct.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <div className={`ny-year${floating ? " floating" : ""}`} role="progressbar" aria-label="Avance del año 2026" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <span>{done ? "¡Feliz 2027!" : "2026"}</span>
      <span className="ny-year-track"><span className="ny-year-fill" style={{ width: `${pct}%` }} /></span>
      <b>{label} %</b>
    </div>
  );
}

/** Burbujas de champagne que suben despacio (posiciones fijas para que servidor y navegador dibujen lo mismo). */
const BUBBLES = Array.from({ length: 18 }, (_, i) => ({ x: (i * 37.7) % 100, s: 4 + ((i * 5) % 8), t: 14 + ((i * 7) % 12), d: -((i * 3.1) % 20) }));

const FLUTE = '<svg viewBox="0 0 24 42" width="24" height="42" aria-hidden="true"><defs><linearGradient id="nyf" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff6d2"/><stop offset=".5" stop-color="#f2cf63"/><stop offset="1" stop-color="#b8860b"/></linearGradient></defs><path d="M6 2H18L17 17Q12 23 7 17Z" fill="rgba(255,255,255,.14)" stroke="#fff3c4" stroke-width="1.2" stroke-linejoin="round"/><path d="M6.8 8H17.2L16.7 16.4Q12 21 7.3 16.4Z" fill="url(#nyf)"/><path d="M12 21V35M7.5 38.5Q12 34.5 16.5 38.5Z" stroke="#fff3c4" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="M8.2 4.2L8.9 15" stroke="#fff" stroke-opacity=".8" stroke-width="1" stroke-linecap="round"/></svg>';
const SPARKS = [[-26, -30], [0, -38], [26, -30], [-34, -8], [34, -8], [-14, -42], [14, -42]];

/** Dos copas que brindan donde se hizo clic, con chispas. Dura un segundo y no tapa nada. */
function clink(x: number, y: number) {
  const el = document.createElement("div");
  el.className = "ny-clink";
  el.setAttribute("aria-hidden", "true");
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.innerHTML =
    `<span class="ny-glass l">${FLUTE}</span><span class="ny-glass r">${FLUTE}</span><span class="ny-flash"></span>` +
    SPARKS.map(([dx, dy], i) => `<i class="ny-dot c${i % 3}" style="--dx:${dx}px;--dy:${dy}px"></i>`).join("");
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 1100);
}

export function AnoNuevoDecor() {
  const [skinOn, setSkinOn] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [on, setOn] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const read = () => {
      setSkinOn(root.dataset.skin === "anonuevo");
      setOn(root.dataset.skin === "anonuevo" && root.dataset.fx !== "off" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-skin", "data-fx"] });
    window.addEventListener("tgs-skin-change", read);
    return () => {
      observer.disconnect();
      window.removeEventListener("tgs-skin-change", read);
    };
  }, []);

  // Clic: brindis de copas (se apaga con los efectos desactivados o con "reducir movimiento").
  useEffect(() => {
    if (!skinOn) return;
    const onClick = (e: MouseEvent) => {
      if (document.documentElement.dataset.fx === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      if (document.querySelectorAll(".ny-clink").length > 5) return;
      clink(e.clientX, e.clientY);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [skinOn]);

  // La barra del año va después de las pestañas en LITE y bajo la marca del menú en la versión común.
  useEffect(() => {
    if (!skinOn) return;
    const host = document.createElement("div");
    host.className = "ny-slot";
    const find = () => {
      const anchor = document.querySelector(".lite .lt-bar .lt-tabs") ?? document.querySelector(".side .brand");
      if (anchor && host.previousElementSibling !== anchor) anchor.after(host);
      setSlot(anchor ? host : null);
    };
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => { observer.disconnect(); host.remove(); setSlot(null); };
  }, [skinOn]);

  useEffect(() => {
    if (!on) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const rockets: Rocket[] = [];
    const sparks: Spark[] = [];
    const confetti: Confetti[] = [];
    const spawnConfetti = (y: number): Confetti => ({ x: Math.random() * width, y, vy: randomBetween(0.35, 0.9), sway: randomBetween(0.3, 0.9), ph: Math.random() * 6.28, w: randomBetween(3, 6), h: randomBetween(5, 9), rot: Math.random() * 6.28, vr: randomBetween(-0.04, 0.04), color: pick() });
    let nextLaunch = 0;
    let raf = 0;
    let last = performance.now();
    let hidden = document.hidden;
    const onVisibility = () => { hidden = document.hidden; last = performance.now(); };
    document.addEventListener("visibilitychange", onVisibility);

    const isLight = () => document.documentElement.dataset.theme === "light";
    const pick = () => PALETTE[Math.floor(Math.random() * PALETTE.length)]![isLight() ? 1 : 0];

    const confettiCount = () => Math.max(10, Math.round(width / 70));
    function launch() {
      rockets.push({
        x: randomBetween(width * 0.08, width * 0.92),
        y: height + 10,
        vy: -randomBetween(7, 10.5),
        targetY: randomBetween(height * 0.12, height * 0.5),
        color: pick(),
      });
    }

    function burst(x: number, y: number) {
      const kind = Math.random();
      const main = pick();
      const accent = pick();
      const count = Math.round(randomBetween(70, 115));
      const power = randomBetween(2.8, 4.8);
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + (kind < 0.25 ? Math.random() * 0.2 : 0);
        // Algunos estallidos son un anillo, otros una esfera llena, otros doble color.
        const speed = kind < 0.3 ? power : power * Math.sqrt(Math.random());
        sparks.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          max: randomBetween(70, 115),
          color: kind > 0.65 && i % 2 ? accent : main,
          size: randomBetween(1.3, 2.4),
        });
      }
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      if (hidden) return;
      const step = Math.min((now - last) / 16.67, 3);
      last = now;

      // Estela: borra un poco lo ya dibujado en lugar de pintar un fondo.
      ctx!.globalCompositeOperation = "destination-out";
      ctx!.fillStyle = `rgba(0, 0, 0, ${Math.min(0.22 * step, 0.5)})`;
      ctx!.fillRect(0, 0, width, height);
      ctx!.globalCompositeOperation = isLight() ? "source-over" : "lighter";

      if (now > nextLaunch && rockets.length < 4) {
        launch();
        nextLaunch = now + randomBetween(800, 2200);
      }

      while (confetti.length < confettiCount()) confetti.push(spawnConfetti(confetti.length ? -12 : Math.random() * height));
      ctx!.globalAlpha = 0.5;
      for (let i = confetti.length - 1; i >= 0; i--) {
        const p = confetti[i]!;
        p.y += p.vy * step; p.ph += 0.02 * step; p.x += Math.sin(p.ph) * p.sway * step; p.rot += p.vr * step;
        if (p.y > height + 14) { confetti.splice(i, 1); continue; }
        ctx!.save();
        ctx!.translate(p.x, p.y);
        ctx!.rotate(p.rot);
        ctx!.scale(1, Math.abs(Math.cos(p.ph * 1.7)) * 0.8 + 0.2);
        ctx!.fillStyle = p.color;
        ctx!.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx!.restore();
      }
      ctx!.globalAlpha = 1;

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]!;
        r.y += r.vy * step;
        r.vy += 0.045 * step;
        ctx!.beginPath();
        ctx!.fillStyle = r.color;
        ctx!.arc(r.x, r.y, 1.8, 0, Math.PI * 2);
        ctx!.fill();
        if (r.y <= r.targetY || r.vy >= -1) {
          burst(r.x, r.y);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]!;
        s.life += step;
        if (s.life >= s.max) { sparks.splice(i, 1); continue; }
        s.vx *= 0.985;
        s.vy = s.vy * 0.985 + GRAVITY * step;
        s.x += s.vx * step;
        s.y += s.vy * step;
        const fade = 1 - s.life / s.max;
        ctx!.globalAlpha = Math.max(0, fade * (s.life > s.max * 0.75 && Math.random() < 0.3 ? 0.35 : 1));
        ctx!.shadowBlur = 7;
        ctx!.shadowColor = s.color;
        ctx!.beginPath();
        ctx!.fillStyle = s.color;
        ctx!.arc(s.x, s.y, s.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;
      ctx!.shadowBlur = 0;
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [on]);

  return (
    <>
    <div className="ny-decor" aria-hidden="true" data-on={on ? "1" : "0"}>
      <div className="ny-lattice" />
      <div className="ny-rays tl" />
      <div className="ny-rays br" />
      {BUBBLES.map((b, i) => <span key={i} className="ny-bubble" style={{ left: `${b.x}%`, width: b.s, height: b.s, animationDuration: `${b.t}s`, animationDelay: `${b.d}s` }} />)}
      {on ? <canvas ref={canvasRef} className="ny-canvas" /> : null}
    </div>
    {skinOn ? (slot ? createPortal(<YearBar floating={false} />, slot) : <YearBar floating />) : null}
    </>
  );
}
