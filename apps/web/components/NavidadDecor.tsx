"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

/** Decorado del tema Navidad: copos que caen y pinos al pie (detrás del contenido), un trineo que cruza cada tanto,
 *  luces colgando de la barra y la cuenta regresiva al 25/12. Nada tapa clics (salvo la propia cuenta regresiva). */

/** Posiciones fijas (sin azar) para que el servidor y el navegador dibujen lo mismo. */
const FLAKES = Array.from({ length: 46 }, (_, i) => ({
  x: (i * 29.7) % 100,
  s: 8 + ((i * 7) % 11),
  t: 14 + ((i * 11) % 17),
  dl: -((i * 13) % 31),
  drift: ((i * 17) % 90) - 45,
  star: i % 3 !== 0,
}));

const BULBS = Array.from({ length: 36 }, (_, i) => i);

type Left = { days: number; hours: number; minutes: number; seconds: number };

/** Cuánto falta para el 25/12. El mismo 25 devuelve ceros; del 26 al 31 ya no hay cuenta. */
function timeToChristmas(now: Date): Left | null {
  if (now.getMonth() === 11 && now.getDate() > 25) return null;
  const target = new Date(now.getFullYear(), 11, 25);
  const total = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

function Countdown({ floating }: { floating: boolean }) {
  const [left, setLeft] = useState<Left | null>(null);

  useEffect(() => {
    setLeft(timeToChristmas(new Date()));
    const timer = window.setInterval(() => setLeft(timeToChristmas(new Date())), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!left) return null;
  const arrived = left.days + left.hours + left.minutes + left.seconds === 0;

  return (
    <div className={`xm-count${floating ? " floating" : ""}`} role="timer" aria-label={arrived ? "Feliz Navidad" : `Faltan ${left.days} días para Navidad`}>
      <span className="xm-count-ico" aria-hidden="true">🎄</span>
      {arrived ? (
        <strong>¡Feliz Navidad!</strong>
      ) : (
        <>
          <strong>{left.days} {left.days === 1 ? "día" : "días"}</strong>
          <span className="xm-clock" aria-hidden="true">{pad(left.hours)}:{pad(left.minutes)}:{pad(left.seconds)}</span>
          <small>para Navidad</small>
        </>
      )}
    </div>
  );
}

function Reindeer({ x, nose = false }: { x: number; nose?: boolean }) {
  return (
    <g transform={`translate(${x} 22)`}>
      <path d="M8 20Q10 12 22 13H34Q40 12 41 4L45 3Q50 4 52 9L47 11Q45 12 44 18Q43 25 36 26H20Q12 27 8 20Z" fill="#8a5a33" />
      <path d="M13 24L6 36M20 26L18 38M34 26L40 37M38 23L49 31" stroke="#6e4526" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M42 4L39-6M40-1L34-4M45 3L47-7M46-2L52-5" stroke="#c99a55" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M8 17L3 13" stroke="#8a5a33" strokeWidth="3" strokeLinecap="round" />
      <circle cx="46" cy="7" r="1.2" fill="#1d1208" />
      <circle cx="52.5" cy="9" r={nose ? 3 : 1.8} fill={nose ? "#ff2a2a" : "#3a2415"} />
    </g>
  );
}

function Santa() {
  return (
    <div className="xm-santa">
      <svg viewBox="0 -4 310 76" width="310" height="76">
        <path d="M70 40Q130 52 168 36Q205 52 232 36Q262 50 284 33" stroke="#c9a227" strokeWidth="1.5" fill="none" />
        {/* trineo y Papá Noel */}
        <path d="M6 34Q4 54 24 55H62Q78 54 80 38L72 40Q68 46 58 44H30Q14 44 6 34Z" fill="#b8343f" />
        <path d="M14 62H70Q82 62 82 52" stroke="#c9a227" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M26 55L22 62M58 55L62 62" stroke="#c9a227" strokeWidth="2.5" />
        <circle cx="19" cy="32" r="12" fill="#7a5230" />
        <path d="M34 44Q34 24 48 24Q62 24 62 44Z" fill="#d23b45" />
        <circle cx="49" cy="19" r="8" fill="#f2c7a5" />
        <path d="M41 20Q43 34 52 33Q60 31 57 20Q50 26 41 20Z" fill="#fff" />
        <path d="M40 15Q44 0 57 8L63 17L56 15Z" fill="#d23b45" />
        <rect x="39" y="12" width="19" height="5" rx="2.5" fill="#fff" />
        <circle cx="63" cy="18" r="3" fill="#fff" />
        <Reindeer x={116} />
        <Reindeer x={180} />
        <Reindeer x={244} nose />
      </svg>
    </div>
  );
}

/** Esferas colgando en los márgenes: [posición, largo del hilo, color, demora]. */
const BAUBLES: Array<[CSSProperties, number, string, number]> = [
  [{ left: 8 }, 120, "#b8343f", 0],
  [{ left: 30 }, 200, "#c9a227", -1.7],
  [{ left: 14 }, 330, "#2c7a55", -3.1],
  [{ right: 6 }, 140, "#2c7a55", -0.8],
  [{ right: 26 }, 250, "#b8343f", -2.4],
  [{ right: 12 }, 390, "#c9a227", -4],
];

function Baubles() {
  return (
    <>
      {BAUBLES.map(([position, length, color, delay], i) => (
        <svg key={i} className="xm-hang" style={{ ...position, animationDelay: `${delay}s` }} width="24" height={length + 30} viewBox={`0 0 24 ${length + 30}`}>
          <path d={`M12 0V${length}`} stroke="#c9a227" strokeWidth="1" />
          <rect x="9" y={length} width="6" height="5" rx="1" fill="#c9a227" />
          <circle cx="12" cy={length + 15} r="11" fill={color} />
          <path d={`M1.5 ${length + 13}q10.5 6 21 0`} stroke="#f3d77a" strokeWidth="1.6" fill="none" />
          <circle cx="8" cy={length + 10} r="2.4" fill="#fff" opacity="0.45" />
        </svg>
      ))}
    </>
  );
}

function Snowman() {
  return (
    <svg className="xm-scene left" width="92" height="118" viewBox="0 0 92 118">
      <circle cx="46" cy="90" r="27" fill="#fff" stroke="#c4d6e0" />
      <circle cx="46" cy="54" r="19" fill="#fff" stroke="#c4d6e0" />
      <circle cx="46" cy="28" r="14" fill="#fff" stroke="#c4d6e0" />
      <path d="M29 17H63M35 17V3H57V17" stroke="#1d2b24" strokeWidth="3" fill="#1d2b24" />
      <path d="M35 13H57" stroke="#b8343f" strokeWidth="3" />
      <circle cx="41" cy="26" r="1.8" fill="#1d2b24" />
      <circle cx="51" cy="26" r="1.8" fill="#1d2b24" />
      <path d="M46 30L60 33L46 34Z" fill="#e8852b" />
      <path d="M30 40Q46 48 62 40M56 43L60 62" stroke="#b8343f" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M29 56L8 42M63 56L84 42" stroke="#7a5230" strokeWidth="3" strokeLinecap="round" />
      <circle cx="46" cy="58" r="2.2" fill="#1d2b24" />
      <circle cx="46" cy="80" r="2.2" fill="#1d2b24" />
      <circle cx="46" cy="92" r="2.2" fill="#1d2b24" />
    </svg>
  );
}

function Gifts() {
  return (
    <svg className="xm-scene right" width="96" height="70" viewBox="0 0 96 70">
      <rect x="4" y="30" width="38" height="36" rx="3" fill="#b8343f" />
      <path d="M23 30V66M4 46H42" stroke="#f3d77a" strokeWidth="5" />
      <path d="M23 30Q10 16 14 28ZM23 30Q36 16 32 28Z" fill="#f3d77a" />
      <rect x="46" y="18" width="46" height="48" rx="3" fill="#1f6b4d" />
      <path d="M69 18V66M46 38H92" stroke="#fff" strokeWidth="6" />
      <path d="M69 18Q52 0 57 16ZM69 18Q86 0 81 16Z" fill="#fff" />
    </svg>
  );
}

export function NavidadDecor() {
  const [on, setOn] = useState(false);
  const [bar, setBar] = useState<Element | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const read = () => setOn(root.dataset.skin === "navidad");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-skin"] });
    window.addEventListener("tgs-skin-change", read);
    return () => {
      observer.disconnect();
      window.removeEventListener("tgs-skin-change", read);
    };
  }, []);

  // En LITE las luces cuelgan de la barra y la cuenta regresiva va después de las pestañas; en la versión común, bajo la marca del menú.
  useEffect(() => {
    if (!on) return;
    const host = document.createElement("div");
    host.className = "xm-slot";
    const find = () => {
      const nextBar = document.querySelector(".lite .lt-bar");
      const anchor = nextBar?.querySelector(".lt-tabs") ?? document.querySelector(".side .brand");
      if (anchor && host.previousElementSibling !== anchor) anchor.after(host);
      setBar(nextBar);
      setSlot(anchor ? host : null);
    };
    find();
    const observer = new MutationObserver(find);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      host.remove();
      setBar(null);
      setSlot(null);
    };
  }, [on]);

  if (!on) return null;
  const lights = (
    <div className={`xm-lights${bar ? " in-bar" : ""}`} aria-hidden="true">
      {BULBS.map((i) => <i key={i} />)}
    </div>
  );
  return (
    <>
      <div className="xm-decor" aria-hidden="true">
        {FLAKES.map((f, i) => (
          <span key={i} className={`xm-flake${f.star ? " star" : ""}`} style={{ "--x": `${f.x}vw`, "--s": `${f.s}px`, "--t": `${f.t}s`, "--dl": `${f.dl}s`, "--drift": `${f.drift}px` } as CSSProperties}>
            {f.star ? "❄" : ""}
          </span>
        ))}
        <svg className="xm-hills" viewBox="0 0 1440 160" preserveAspectRatio="xMidYMax slice">
          <path className="xm-snow-back" d="M0 110Q240 60 520 108T1040 96T1440 84V160H0Z" />
          <g className="xm-pines">
            {[60, 108, 150, 1262, 1310, 1372].map((x, i) => (
              <path key={x} transform={`translate(${x} ${i % 2 ? 62 : 46}) scale(${i % 2 ? 0.8 : 1})`} d="M0 0L18 28H9L26 54H13L32 84H-32L-13 54H-26L-9 28H-18Z" />
            ))}
          </g>
          <path className="xm-snow-front" d="M0 134Q320 104 700 138T1440 122V160H0Z" />
        </svg>
        <Baubles />
        <Snowman />
        <Gifts />
      </div>
      <div aria-hidden="true"><Santa /></div>
      {bar ? createPortal(lights, bar) : lights}
      {slot ? createPortal(<Countdown floating={false} />, slot) : <Countdown floating />}
    </>
  );
}
