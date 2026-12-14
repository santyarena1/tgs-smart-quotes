"use client";

/** Piezas de la pantalla «Crear o actualizar la PC en AcuStock» (AcustockPcPanel): filas de piezas, resumen, estado y errores. */
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { formatArs } from "../lib/money";
import {
  acuPesos,
  describeNotices,
  formatPct,
  webStateInfo,
  type AcuPc,
  type Candidate,
  type Notice,
  type PcLink,
  type PieceRow,
  type Problem,
  type ProblemBody,
} from "../lib/acustock-pc";
import { Pill } from "./shared";

export function Thumb({ src, alt, size = 48 }: { src: string | null | undefined; alt: string; size?: number }) {
  return src ? (
    <img className="acu-thumb" src={src} alt={alt} width={size} height={size} loading="lazy" style={{ width: size, height: size }} />
  ) : (
    <span className="acu-thumb acu-thumb-empty" style={{ width: size, height: size }} aria-hidden="true">sin foto</span>
  );
}

export function StockPill({ stock, quantity = 1 }: { stock: number; quantity?: number }) {
  if (stock <= 0) return <Pill tone="bad">Sin stock</Pill>;
  if (stock < quantity) return <Pill tone="warn">Stock {stock} (lleva {quantity})</Pill>;
  return <Pill tone="ok">Stock {stock}</Pill>;
}

/* ————— paso 1: piezas ————— */

type CatalogHit = { acustockId: number | null; mpn: string; title: string; stockQuantity: number; priceCents: string; costCents?: string | null; webPublished?: boolean | null; imageUrl?: string | null };

export function PieceEditor({
  row,
  problems,
  onChange,
}: {
  row: PieceRow;
  problems: Problem[];
  onChange: (change: Partial<PieceRow>) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<Candidate[]>([]);
  const [searching, setSearching] = useState(false);
  const chosen = row.candidates.find((c) => c.acustockId === row.productId) ?? null;

  useEffect(() => {
    const q = search.trim();
    if (!picking || q.length < 2) { setHits([]); return; }
    setSearching(true);
    const handle = window.setTimeout(() => {
      void api<{ items: CatalogHit[] }>("/catalog", { query: { q, pageSize: 12, sort: "stock_desc" } })
        .then((r) => setHits(r.items.filter((i) => i.acustockId).map((h) => ({
          acustockId: h.acustockId!, sku: h.mpn, name: h.title, stock: h.stockQuantity, webPriceCents: h.priceCents, costCents: h.costCents ?? null,
          published: h.webPublished ?? null, imageUrl: h.imageUrl ?? null, score: 0,
        }))))
        .catch(() => setHits([]))
        .finally(() => setSearching(false));
    }, 300);
    return () => window.clearTimeout(handle);
  }, [picking, search]);

  const choose = (c: Candidate) => {
    onChange({ productId: c.acustockId, productName: c.name, skip: false, candidates: [c, ...row.candidates.filter((x) => x.acustockId !== c.acustockId)] });
    setPicking(false);
    setSearch("");
  };

  const mine = problems.filter((p) => p.productId != null && p.productId === row.productId);

  return (
    <div className={`acu-piece${row.skip ? " is-skip" : ""}${mine.length ? " is-error" : ""}`}>
      <Thumb src={row.skip ? null : chosen?.imageUrl} alt="" />
      <div className="acu-piece-main">
        <span className="acu-piece-from">En el presupuesto: {row.itemName}{row.quantity > 1 ? ` ×${row.quantity}` : ""}</span>
        {row.skip ? (
          <strong className="muted">No va en la PC{row.notAPiece ? ": AcuStock suma su propio armado" : ""}</strong>
        ) : chosen ? (
          <strong>{chosen.name}</strong>
        ) : row.productId ? (
          <strong>{row.productName ?? "Producto de AcuStock"}</strong>
        ) : (
          <strong className="acu-text-bad">Falta elegir qué producto de AcuStock es</strong>
        )}
        {!row.skip && chosen ? (
          <div className="acu-piece-meta">
            <StockPill stock={chosen.stock} quantity={row.quantity} />
            <span className="muted">Venta web {formatArs(chosen.webPriceCents)}</span>
            {chosen.published === false ? <span className="acu-note">No está publicada en la web: se va a publicar solo para armado</span> : null}
          </div>
        ) : null}
        {!row.skip && row.productId ? (
          <label className="check acu-free" title="La PC se puede publicar y vender aunque esta pieza esté en 0. Si se vende, la pieza va a «Por comprar» en AcuStock.">
            <input type="checkbox" checked={row.freeStock} onChange={(e) => onChange({ freeStock: e.target.checked })} />
            <span>Vender sin stock <span className="muted">(no frena la publicación; si se vende, va a Por comprar)</span></span>
          </label>
        ) : null}
        {mine.map((p) => <span key={p.field} className="acu-text-bad">{p.message}</span>)}
        {picking ? (
          <div className="acu-picker">
            {row.candidates.length ? <span className="muted">Sugeridos por el nombre:</span> : null}
            {row.candidates.map((c) => <CandidateButton key={c.acustockId} c={c} active={c.acustockId === row.productId} onPick={() => choose(c)} />)}
            <input autoFocus placeholder="Buscar en el catálogo de AcuStock (nombre o SKU)" value={search} onChange={(e) => setSearch(e.target.value)} />
            {searching ? <span className="muted">Buscando…</span> : null}
            {hits.map((c) => <CandidateButton key={`h${c.acustockId}`} c={c} active={c.acustockId === row.productId} onPick={() => choose(c)} />)}
            {!searching && search.trim().length >= 2 && !hits.length ? <span className="muted">No hay productos de AcuStock con ese nombre.</span> : null}
          </div>
        ) : null}
      </div>
      <div className="acu-piece-actions">
        {!row.skip ? (
          <button type="button" className="btn-ghost btn-sm" onClick={() => setPicking((v) => !v)}>
            {picking ? "Listo" : row.productId ? "Cambiar" : "Elegir"}
          </button>
        ) : null}
        <button type="button" className="btn-ghost btn-sm" onClick={() => onChange({ skip: !row.skip })}>
          {row.skip ? "Sí va" : "No va"}
        </button>
      </div>
    </div>
  );
}

function CandidateButton({ c, active, onPick }: { c: Candidate; active: boolean; onPick: () => void }) {
  return (
    <button type="button" className={`acu-cand${active ? " is-active" : ""}`} onClick={onPick}>
      <Thumb src={c.imageUrl} alt="" size={32} />
      <span className="acu-cand-name">{c.name}</span>
      <StockPill stock={c.stock} />
      {c.published === false ? <span className="acu-note">no publicada</span> : null}
    </button>
  );
}

/* ————— paso 3: revisar ————— */

export function NoticeList({ notices }: { notices: Notice[] }) {
  if (!notices.length) return null;
  return (
    <ul className="acu-notices">
      {notices.map((n, i) => (
        <li key={i} className={`acu-notice is-${n.tone}`}>
          <span aria-hidden="true">{n.tone === "ok" ? "✓" : "!"}</span>
          <span>{n.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function PriceSummary({ pc }: { pc: AcuPc }) {
  const p = pc.precio;
  if (!p) return null;
  const armado = p.tipo_de_armado?.nombre ? `${acuPesos(p.armado_monto)} (tipo «${p.tipo_de_armado.nombre}»)` : acuPesos(p.armado_monto);
  return (
    <div className="acu-price">
      <div className="acu-price-main">
        <span className="muted">Precio final en la web</span>
        <strong>{acuPesos(p.precio_final)}</strong>
        <span className="muted">{p.modo === "suma" ? "Suma de las piezas + armado: se actualiza sola" : "Precio fijo: no cambia solo"}</span>
      </div>
      <dl className="acu-price-grid">
        <dt>Piezas</dt><dd>{acuPesos(p.piezas_total)}</dd>
        <dt>Armado</dt><dd>{armado}</dd>
        {p.modo === "fijo" ? (<><dt>Piezas + armado</dt><dd>{acuPesos(p.precio_suma)}</dd></>) : null}
        <dt>Costo sin IVA</dt><dd>{acuPesos(p.costo_sin_iva)}</dd>
        <dt>Ganancia sin IVA</dt>
        <dd className={p.bajo_costo ? "acu-text-bad" : p.margen_bajo ? "acu-text-warn" : undefined}>{acuPesos(p.ganancia_sin_iva)} ({formatPct(p.margen_pct)})</dd>
        {typeof pc.stock_pc === "number" ? (<><dt>Se pueden armar</dt><dd>{pc.stock_pc} {pc.stock_pc === 1 ? "PC" : "PCs"} con el stock de hoy</dd></>) : null}
      </dl>
    </div>
  );
}

export function PreviewPieces({ pc }: { pc: AcuPc }) {
  return (
    <ul className="acu-plist">
      {(pc.piezas ?? []).map((p) => (
        <li key={p.producto_id}>
          <Thumb src={p.imagen_sq} alt="" size={40} />
          <div>
            <strong>{p.cantidad > 1 ? `${p.cantidad} × ` : ""}{p.nombre}</strong>
            <div className="acu-piece-meta">
              {p.sin_control_de_stock ? <Pill tone="neutral">No lleva stock</Pill> : <StockPill stock={p.disponible ?? 0} quantity={p.cantidad} />}
              {p.stock_libre ? <span className="acu-note">Se vende sin stock</span> : null}
              {p.publicado_web_sq === false ? <span className="acu-note">No está publicada en la web: se va a publicar solo para armado</span>
                : p.solo_armado_sq ? <span className="acu-note">En la web solo para armado</span> : null}
              {p.precio_unitario ? <span className="muted">{acuPesos(p.precio_unitario)} c/u</span> : null}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PreviewView({ pc }: { pc: AcuPc }) {
  return (
    <div className="acu-review">
      <PriceSummary pc={pc} />
      <NoticeList notices={describeNotices(pc)} />
      <PreviewPieces pc={pc} />
    </div>
  );
}

/* ————— estado y errores ————— */

export function StatusLine({ pc, children }: { pc: PcLink; children?: ReactNode }) {
  const info = webStateInfo(pc.webState);
  return (
    <div className="acu-status">
      <div className="acu-status-head">
        <strong>{pc.name ?? "PC en AcuStock"}</strong>
        {pc.sku ? <span className="muted">SKU {pc.sku}</span> : null}
        <Pill tone={info.tone}>{info.label}</Pill>
      </div>
      {info.help ? <span className="muted">{info.help}</span> : null}
      <div className="acu-links">
        {pc.link ? <a href={pc.link} target="_blank" rel="noreferrer">Ver en la web ↗</a> : null}
        {pc.editorUrl ? <a href={pc.editorUrl} target="_blank" rel="noreferrer">Abrir en AcuStock ↗</a> : null}
      </div>
      {children}
    </div>
  );
}

export function ProblemBox({ body, onRetry, onFix, busy, editorUrl = null }: { body: ProblemBody; onRetry: (() => void) | null; onFix: (() => void) | null; busy: boolean; editorUrl?: string | null }) {
  const wait = body.kind === "busy" ? body.retryAfterSeconds ?? 60 : 0;
  const [left, setLeft] = useState(wait);
  useEffect(() => {
    setLeft(wait);
    if (!wait) return;
    const t = window.setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [body, wait]);
  const canRetry = (body.kind === "network" || body.kind === "busy" || body.kind === "store") && onRetry;
  return (
    <div className="alert alert-error acu-problem" role="alert">
      <strong>{body.message}</strong>
      {body.problems.length ? (
        <ul>
          {body.problems.map((p) => <li key={p.field}><strong>{p.label}:</strong> {p.message}</li>)}
        </ul>
      ) : null}
      {editorUrl ? <a href={editorUrl} target="_blank" rel="noreferrer">Abrir en AcuStock ↗</a> : null}
      {canRetry || (onFix && body.problems.length) ? (
        <div className="acu-links">
          {canRetry ? (
            <button type="button" className="btn-sm" disabled={busy || left > 0} onClick={onRetry!}>
              {left > 0 ? `Reintentar en ${left} s` : "Reintentar"}
            </button>
          ) : null}
          {onFix && body.problems.length ? <button type="button" className="btn-ghost btn-sm" onClick={onFix}>Ir a corregirlo</button> : null}
        </div>
      ) : null}
    </div>
  );
}

export function StepBar<T extends string>({ steps, active, onGo }: { steps: Array<{ id: T; label: string; enabled: boolean }>; active: T; onGo: (id: T) => void }) {
  const index = steps.findIndex((s) => s.id === active);
  return (
    <ol className="acu-steps">
      {steps.map((s, i) => (
        <li key={s.id} className={i === index ? "is-active" : i < index ? "is-done" : undefined}>
          <button type="button" disabled={!s.enabled || i === index} onClick={() => onGo(s.id)}>
            <span className="acu-step-n">{i < index ? "✓" : i + 1}</span> {s.label}
          </button>
        </li>
      ))}
    </ol>
  );
}
