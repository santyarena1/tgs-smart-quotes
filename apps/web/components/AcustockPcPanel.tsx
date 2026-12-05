"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { formatArs } from "../lib/money";
import { timeAgo } from "../lib/time-ago";
import { Alert, Checkbox, Field, Loading, Modal, Pill, errorMessage, type Tone } from "./shared";

type Candidate = { acustockId: number; sku: string; name: string; stock: number; webPriceCents: string; costCents: string | null; published: boolean | null; score: number };

type PieceRow = {
  itemName: string;
  quantity: number;
  notAPiece: boolean;
  candidates: Candidate[];
  productId: number | null;
  productName: string | null;
  skip: boolean;
};

type PcLink = {
  acustockId: number | null;
  sku: string | null;
  name: string | null;
  webState: string | null;
  webStateText: string | null;
  link: string | null;
  versionSent: number | null;
  lastPushedAt: string | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  lastResponse: AcustockPc | null;
};

/** Lo que devuelve AcuStock de una PC (vista previa o guardada). Solo lo que se muestra. */
type AcustockPc = {
  precio?: {
    precio_final?: string;
    precio_suma?: string;
    costo_sin_iva?: string;
    ganancia_sin_iva?: string;
    margen_pct?: number;
    margen_minimo_pct?: number;
    margen_bajo?: boolean;
    bajo_costo?: boolean;
    tipo_de_armado?: { nombre?: string; precio?: string } | null;
  };
  stock_pc?: number;
  compatibilidad?: Array<{ nivel?: string; texto?: string }>;
  avisos?: Array<{ tipo?: string; texto?: string; mensaje?: string } | string>;
  nombre?: string;
  web?: { estado_texto?: string; link?: string | null };
};

type PanelData = {
  writeConfigured: boolean;
  catalogSyncedAt: string | null;
  quote: { number: string; name: string; version: number; priceCents: string; imageUrl: string | null };
  pc: PcLink | null;
  items: PieceRow[];
};

type CatalogHit = { acustockId: number | null; mpn: string; title: string; stockQuantity: number; priceCents: string; costCents?: string | null; webPublished?: boolean | null };

/** "651250.00" (pesos de AcuStock) → "$ 651.250". */
const pesos = (value: string | undefined | null) => {
  if (!value) return "—";
  const m = /^(-?\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  return m ? formatArs(`${m[1]}${(m[2] ?? "").padEnd(2, "0")}`) : value;
};

export function webStateTone(state: string | null | undefined): Tone {
  if (state === "publicada") return "ok";
  if (state === "pendiente") return "info";
  if (state === "publicada_faltan") return "warn";
  if (state === "oculta_sin_piezas" || state === "sin_piezas") return "bad";
  return "neutral";
}

/**
 * La PC del presupuesto en AcuStock: qué producto de AcuStock es cada ítem (sugerido por nombre, se puede cambiar),
 * vista previa con el precio, el margen y la compatibilidad que calcula AcuStock, crear o actualizar (sin duplicar),
 * y publicar o despublicar en la tienda. El precio es fijo: el efectivo del presupuesto.
 */
export function AcustockPcPanel({ quoteId, onClose, onChanged }: { quoteId: string; onClose: () => void; onChanged?: () => void }) {
  const [data, setData] = useState<PanelData | null>(null);
  const [rows, setRows] = useState<PieceRow[]>([]);
  const [name, setName] = useState("");
  const [suggestName, setSuggestName] = useState(false);
  const [useImage, setUseImage] = useState(true);
  const [publishOnSave, setPublishOnSave] = useState(false);
  const [publishAnyway, setPublishAnyway] = useState(false);
  const [preview, setPreview] = useState<AcustockPc | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchFor, setSearchFor] = useState<number | null>(null);
  const [searchText, setSearchText] = useState("");
  const [searchHits, setSearchHits] = useState<CatalogHit[]>([]);

  const load = useCallback(async () => {
    try {
      const d = await api<PanelData>(`/quotes/${quoteId}/acustock-pc`);
      setData(d);
      setRows(d.items);
      setName(d.pc?.name ?? d.quote.name);
      setUseImage(Boolean(d.quote.imageUrl));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [quoteId]);
  useEffect(() => { void load(); }, [load]);

  // Buscar otro producto en el catálogo de AcuStock (el guardado en Smart Quotes).
  useEffect(() => {
    const q = searchText.trim();
    if (searchFor === null || q.length < 2) { setSearchHits([]); return; }
    const handle = window.setTimeout(() => {
      void api<{ items: CatalogHit[] }>("/catalog", { query: { q, pageSize: 15, sort: "stock_desc" } })
        .then((r) => setSearchHits(r.items.filter((i) => i.acustockId)))
        .catch(() => setSearchHits([]));
    }, 300);
    return () => window.clearTimeout(handle);
  }, [searchFor, searchText]);

  const patch = (index: number, change: Partial<PieceRow>) => {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...change } : r)));
    setPreview(null);
  };

  const missing = useMemo(() => rows.filter((r) => !r.skip && !r.productId), [rows]);
  const pieces = rows.filter((r) => !r.skip && r.productId).length;

  const body = () => ({
    name: suggestName ? null : name.trim() || null,
    suggestName,
    publish: publishOnSave,
    publishAnyway: publishAnyway ? true : null,
    useImage,
    pieces: rows.map((r) => ({ itemName: r.itemName, quantity: r.quantity, productId: r.skip ? null : r.productId, skip: r.skip })),
  });

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const doPreview = () => run("preview", async () => {
    const r = await api<{ pc: AcustockPc }>(`/quotes/${quoteId}/acustock-pc/preview`, { method: "POST", body: body() });
    setPreview(r.pc);
  });

  const doSave = () => run("save", async () => {
    const r = await api<{ pc: PcLink }>(`/quotes/${quoteId}/acustock-pc`, { method: "POST", body: body() });
    setData((d) => (d ? { ...d, pc: r.pc } : d));
    setPreview(null);
    setNotice(data?.pc?.acustockId ? "PC actualizada en AcuStock." : "PC creada en AcuStock.");
    onChanged?.();
  });

  const doPublish = (publish: boolean) => run(publish ? "publish" : "unpublish", async () => {
    const r = await api<{ pc: PcLink }>(`/quotes/${quoteId}/acustock-pc/${publish ? "publish" : "unpublish"}`, {
      method: "POST",
      ...(publish ? { body: { publishAnyway } } : {}),
    });
    setData((d) => (d ? { ...d, pc: r.pc } : d));
    setNotice(publish ? "Pedido de publicación enviado a AcuStock." : "La PC se sacó de la web.");
    onChanged?.();
  });

  const doRefresh = () => run("refresh", async () => {
    const r = await api<{ pc: PcLink }>(`/quotes/${quoteId}/acustock-pc/refresh`, { method: "POST" });
    setData((d) => (d ? { ...d, pc: r.pc } : d));
  });

  const title = data ? `PC en AcuStock · ${data.quote.number}` : "PC en AcuStock";
  const pc = data?.pc;
  const shown = preview ?? pc?.lastResponse ?? null;
  const stale = pc?.versionSent != null && data && pc.versionSent !== data.quote.version;

  return (
    <Modal open title={title} onClose={onClose} wide
      footer={data?.writeConfigured ? (
        <>
          <button type="button" className="btn-ghost" disabled={Boolean(busy)} onClick={onClose}>Cerrar</button>
          <button type="button" className="btn-ghost" disabled={Boolean(busy) || missing.length > 0 || !pieces} onClick={() => void doPreview()}>
            {busy === "preview" ? "Calculando…" : "Vista previa"}
          </button>
          <button type="button" disabled={Boolean(busy) || missing.length > 0 || !pieces || (!suggestName && !name.trim())} onClick={() => void doSave()}>
            {busy === "save" ? "Guardando…" : pc?.acustockId ? "Actualizar en AcuStock" : "Crear en AcuStock"}
          </button>
        </>
      ) : <button type="button" onClick={onClose}>Cerrar</button>}
    >
      {!data ? (error ? <Alert>{error}</Alert> : <Loading />) : !data.writeConfigured ? (
        <Alert tone="info">Falta la clave de escritura de AcuStock. Cargala en Configuración › AcuStock para crear y publicar PCs.</Alert>
      ) : (
        <div style={{ display: "grid", gap: "1rem" }}>
          {error ? <Alert>{error}</Alert> : null}
          {notice ? <Alert tone="ok">{notice}</Alert> : null}

          {pc?.acustockId ? (
            <div className="card card-pad" style={{ display: "grid", gap: 6 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                <strong>{pc.name ?? "PC en AcuStock"}</strong>
                <span className="muted">SKU {pc.sku ?? "—"}</span>
                <Pill tone={webStateTone(pc.webState)}>{pc.webStateText ?? "Sin publicar"}</Pill>
                {pc.link ? <a href={pc.link} target="_blank" rel="noreferrer">Ver en la tienda</a> : null}
              </div>
              <span className="muted">
                Enviada {timeAgo(pc.lastPushedAt)} (versión {pc.versionSent ?? "—"}) · estado leído {timeAgo(pc.lastCheckedAt)}
              </span>
              {stale ? <Alert tone="info">El presupuesto ya va por la versión {data.quote.version}: tocá «Actualizar en AcuStock» para mandar la nueva.</Alert> : null}
              {pc.lastError ? <Alert>Último error de AcuStock: {pc.lastError}</Alert> : null}
              <div className="form-actions" style={{ flexWrap: "wrap" }}>
                <button type="button" disabled={Boolean(busy)} onClick={() => void doPublish(true)}>
                  {busy === "publish" ? "Publicando…" : "Publicar en la web"}
                </button>
                <button type="button" className="btn-ghost" disabled={Boolean(busy)} onClick={() => void doPublish(false)}>
                  {busy === "unpublish" ? "Despublicando…" : "Despublicar"}
                </button>
                <button type="button" className="btn-ghost" disabled={Boolean(busy)} onClick={() => void doRefresh()}>
                  {busy === "refresh" ? "Leyendo…" : "Actualizar estado"}
                </button>
              </div>
            </div>
          ) : (
            <Alert tone="info">Este presupuesto todavía no tiene su PC en AcuStock. Revisá las piezas y tocá «Crear en AcuStock».</Alert>
          )}

          <div className="form-grid">
            <Field label="Nombre de la PC en la web" htmlFor="acu-pc-name">
              <input id="acu-pc-name" value={name} disabled={suggestName} maxLength={250} onChange={(e) => { setName(e.target.value); setPreview(null); }} />
            </Field>
            <Field label="Precio (fijo, el efectivo del presupuesto)">
              <strong>{formatArs(data.quote.priceCents)}</strong>
            </Field>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem 1.25rem" }}>
            <Checkbox label="Que AcuStock arme el nombre con las piezas" checked={suggestName} onChange={(v) => { setSuggestName(v); setPreview(null); }} />
            {data.quote.imageUrl ? <Checkbox label="Usar la foto del presupuesto" checked={useImage} onChange={setUseImage} /> : null}
            <Checkbox label="Publicar al guardar" checked={publishOnSave} onChange={setPublishOnSave} />
            <Checkbox label="Publicar aunque falten piezas sin stock" checked={publishAnyway} onChange={(v) => { setPublishAnyway(v); setPreview(null); }} />
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Ítem del presupuesto</th><th>Producto de AcuStock</th><th className="num">Stock</th><th className="num">Venta web</th><th>No va</th></tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const chosen = r.candidates.find((c) => c.acustockId === r.productId);
                  return (
                    <tr key={`${r.itemName}-${i}`}>
                      <td>
                        {r.itemName}{r.quantity > 1 ? ` ×${r.quantity}` : ""}
                        {r.notAPiece ? <span className="cell-sub">Armado / garantía: AcuStock pone su propio armado</span> : null}
                      </td>
                      <td style={{ minWidth: 260 }}>
                        {r.skip ? <span className="muted">No va en la PC</span> : (
                          <div style={{ display: "grid", gap: 4 }}>
                            <select
                              aria-label={`Producto de AcuStock para ${r.itemName}`}
                              value={r.productId ?? ""}
                              onChange={(e) => {
                                const id = e.target.value ? Number(e.target.value) : null;
                                patch(i, { productId: id, productName: r.candidates.find((c) => c.acustockId === id)?.name ?? null });
                              }}
                            >
                              <option value="">{r.candidates.length ? "Elegí un producto…" : "Sin sugerencias: buscá abajo"}</option>
                              {r.productId && !chosen ? <option value={r.productId}>{r.productName ?? `Producto ${r.productId}`}</option> : null}
                              {r.candidates.map((c) => (
                                <option key={c.acustockId} value={c.acustockId}>
                                  {c.name} · stock {c.stock}{c.published === false ? " · no publicado" : ""}
                                </option>
                              ))}
                            </select>
                            {searchFor === i ? (
                              <div style={{ display: "grid", gap: 4 }}>
                                <input autoFocus placeholder="Buscar en el catálogo de AcuStock" value={searchText} onChange={(e) => setSearchText(e.target.value)} />
                                {searchHits.map((h) => (
                                  <button key={h.mpn} type="button" className="btn-ghost btn-sm" style={{ textAlign: "left" }}
                                    onClick={() => {
                                      const cand: Candidate = { acustockId: h.acustockId!, sku: h.mpn, name: h.title, stock: h.stockQuantity, webPriceCents: h.priceCents, costCents: h.costCents ?? null, published: h.webPublished ?? null, score: 0 };
                                      setRows((prev) => prev.map((row, j) => (j === i ? { ...row, candidates: [cand, ...row.candidates.filter((c) => c.acustockId !== cand.acustockId)], productId: cand.acustockId, productName: cand.name } : row)));
                                      setPreview(null);
                                      setSearchFor(null);
                                      setSearchText("");
                                    }}>
                                    {h.title} · stock {h.stockQuantity}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <button type="button" className="btn-ghost btn-sm" style={{ justifySelf: "start" }} onClick={() => { setSearchFor(i); setSearchText(""); }}>
                                Buscar otro
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="num">{r.skip || !chosen ? "—" : chosen.stock}</td>
                      <td className="num">{r.skip || !chosen ? "—" : formatArs(chosen.webPriceCents)}</td>
                      <td>
                        <input type="checkbox" aria-label={`${r.itemName} no va en la PC`} checked={r.skip} onChange={(e) => patch(i, { skip: e.target.checked })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {missing.length ? <Alert tone="info">Falta elegir el producto de AcuStock de {missing.length} ítem{missing.length > 1 ? "s" : ""}, o marcarlo «No va».</Alert> : null}
          {data.catalogSyncedAt ? <span className="muted">Catálogo de AcuStock leído {timeAgo(data.catalogSyncedAt)}.</span> : null}

          {shown?.precio ? (
            <div className="card card-pad" style={{ display: "grid", gap: 6 }}>
              <strong>{preview ? "Vista previa de AcuStock (no se guardó nada)" : "Según AcuStock"}</strong>
              <span>
                Precio {pesos(shown.precio.precio_final)} · suma de piezas + armado {pesos(shown.precio.precio_suma)}
                {shown.precio.tipo_de_armado?.nombre ? ` · armado: ${shown.precio.tipo_de_armado.nombre}` : ""}
              </span>
              <span>
                Costo sin IVA {pesos(shown.precio.costo_sin_iva)} · ganancia sin IVA {pesos(shown.precio.ganancia_sin_iva)}
                {typeof shown.precio.margen_pct === "number" ? ` · margen ${shown.precio.margen_pct.toLocaleString("es-AR")} %` : ""}
                {typeof shown.stock_pc === "number" ? ` · stock para armar ${shown.stock_pc}` : ""}
              </span>
              {shown.precio.bajo_costo ? <Alert>El precio no cubre el costo.</Alert> : shown.precio.margen_bajo ? <Alert tone="info">El margen queda por debajo del mínimo de AcuStock ({shown.precio.margen_minimo_pct ?? 10} %).</Alert> : null}
              {(shown.compatibilidad ?? []).map((c, i) => (
                <span key={`c${i}`} className={c.nivel === "ok" ? "muted" : undefined}>{c.nivel === "ok" ? "✓" : "⚠"} {c.texto}</span>
              ))}
              {(shown.avisos ?? []).map((a, i) => (
                <span key={`a${i}`}>⚠ {typeof a === "string" ? a : a.texto ?? a.mensaje ?? a.tipo}</span>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
