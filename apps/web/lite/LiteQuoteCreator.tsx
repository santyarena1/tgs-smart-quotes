"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import { bpsToPct, centsToInput, formatArs, lineTotalCents, parseArsToCents, roundCentsToPesosStep, saleFromCostAndPct } from "../lib/money";
import { isAcustockResult, providerColor, useAcustockSearch, useNodoProviders, useNodoSearch, useSourceSelection, useWebSearch, WEB_COLOR, type NodoProvider, type NodoResult, type SourceSelection, type WebResult } from "../lib/nodo";
import { SourceBar } from "../components/SourceBar";
import { ProductBrowserModal, type BrowserItem } from "../components/ProductBrowserModal";
import { OriginTag, type ItemSource } from "../components/OriginTag";
import { providerLogo, WEB_LOGO } from "../lib/nodo-logos";
import swapIcon from "./icons/swap.png";
import { newTradeIn, TradeInModal, tradeInCents, type TradeIn } from "./TradeInModal";
import pcImageIcon from "./icons/pcimage.png";
import wspIcon from "./icons/wsp.webp";
import { pricingFromCatalog, pricingFromWeb } from "../lib/acustock-cost";
import { DEFAULT_IVA_PCT, fetchIvaSuggestion, isValidIvaPct, ivaBpsFromPct, ivaPctFromBps, IVA_PRESETS, teachIva } from "../lib/iva";
import { applyDraftCost, applyDraftMarkup, applyDraftSale, itemPricePayload, retargetSaleLines, sellsBelowCost } from "../lib/quote-item-pricing";
import { getActiveVersion, getQuoteItems, type Collection, type CompanySettings, type Customer, type FinancingPlan, type PcLine, type Product, type Quote, type QuoteState, type QuoteVersion } from "../lib/types";
import { errorMessage, MoneyInput } from "../components/shared";
import { useLite } from "./LiteContext";
import { QuoteChatBubble } from "../components/QuoteChatBubble";
import { LiteFinancing } from "./LiteFinancing";
import { LiteNewCustomer } from "./LiteNewCustomer";
import { LiteNewProduct } from "./LiteNewProduct";
import type { ReplacePick } from "../components/ReplaceProductModal";
import { copyInsteadNotice, protectedCollectionsOf } from "../lib/collection-protection";
import { currentProtectedCollections } from "../lib/collection-protection-api";
import { LiteReferenceBubble, LiteReferenceModal, type ReferenceImage } from "./LiteReferenceImage";
import { suggestReferenceStyle, useReferenceImageJob, type ReferenceStyle } from "./useReferenceImageJob";
import { LiteQuoteList } from "./LiteQuoteList";
import { downloadQuotePdf, type PdfKind, type PdfQuickOptions } from "./lite-pdf";
import { PdfOptionsModal } from "./PdfOptionsModal";
import { hasWifi, isExtraLine, wifiOverrides } from "../lib/web-quote";
import { WebQuoteModal, type WebLinePrice, type WebQuoteApply } from "../components/WebQuoteModal";
import { WebQuoteAlerts } from "../components/WebQuoteWarning";

type Line = {
  key: string;
  productId: string;
  /** Componente de la PC armada ("" = extra / sin componente). */
  lineId: string;
  name: string;
  quantity: string;
  costArs: string;
  markupPct: string;
  saleArs: string;
  priceMode: "markup" | "sale";
  /** IVA incluido en el precio, en %. Lo sugiere NODO o la memoria por categoría; se puede cambiar. */
  ivaPct: string;
  /** true = sugerido automáticamente (la memoria todavía puede corregirlo); false = lo eligió el usuario. */
  ivaAuto: boolean;
  /** Foto del producto (la trae NODO): sirve para la imagen de referencia de la PC. */
  imageUrl?: string | null;
  /** De dónde salió (distribuidor o web). Solo se muestra al armar: no se guarda ni va al PDF. */
  source?: ItemSource;
};

const DEFAULT_MARKUP = "25";
const ROUND_STEPS = ["100", "500", "1000", "5000"];

const norm = (value: string) => value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function lineFromProduct(p: Product, lineId = ""): Line {
  return {
    key: crypto.randomUUID(),
    productId: p.id,
    lineId,
    name: p.name,
    quantity: "1",
    costArs: centsToInput(p.costCents),
    markupPct: bpsToPct(p.markupBps),
    saleArs: centsToInput(p.salePriceCents),
    priceMode: "markup",
    ivaPct: p.ivaBps != null ? ivaPctFromBps(p.ivaBps) : DEFAULT_IVA_PCT,
    ivaAuto: p.ivaBps == null,
  };
}

/** Un producto de un distribuidor (NODO) entra como ítem libre: nombre y costo + IVA en pesos. */
function lineFromNodo(r: NodoResult, lineId = "", color = "#64748b"): Line {
  // Catálogo AcuStock: costo real de AcuStock y la venta web como precio (sin costo, queda vacío para cargarlo).
  if (isAcustockResult(r)) {
    const { missingCost: _missing, ...price } = pricingFromCatalog({ priceCents: r.acustockSaleCents ?? "0", costCents: r.costIvaCents, ivaBps: r.ivaBps });
    return {
      key: crypto.randomUUID(),
      productId: "",
      lineId,
      name: r.name.toLocaleUpperCase("es-AR"),
      quantity: "1",
      ivaPct: DEFAULT_IVA_PCT,
      ivaAuto: true,
      ...price,
      imageUrl: r.imageUrl ?? null,
      source: { label: "AcuStock", color: "#0ea5e9" },
    };
  }
  const costArs = centsToInput(r.costIvaCents);
  return {
    key: crypto.randomUUID(),
    productId: "",
    lineId,
    name: r.name.toLocaleUpperCase("es-AR"),
    quantity: "1",
    costArs,
    markupPct: DEFAULT_MARKUP,
    saleArs: saleFromCostAndPct(costArs, DEFAULT_MARKUP),
    priceMode: "markup",
    // NODO informa la alícuota de cada producto: ese dato manda.
    ivaPct: r.ivaBps != null ? ivaPctFromBps(r.ivaBps) : DEFAULT_IVA_PCT,
    ivaAuto: r.ivaBps == null,
    imageUrl: r.imageUrl ?? null,
    source: { label: r.providerName, color },
  };
}

/**
 * Producto de la tienda web: entra con su venta publicada y el costo real de AcuStock por SKU. Si AcuStock no tiene el
 * costo, queda vacío y hay que cargarlo (no se guarda sin costo); antes entraba con costo $0.
 */
function lineFromWeb(r: WebResult, lineId = ""): Line {
  const { missingCost: _missing, ...price } = pricingFromWeb(r);
  return {
    key: crypto.randomUUID(),
    productId: "",
    lineId,
    name: r.name.toLocaleUpperCase("es-AR"),
    quantity: "1",
    ivaPct: DEFAULT_IVA_PCT,
    ivaAuto: true,
    ...price,
    source: { label: "Web", color: WEB_COLOR },
  };
}

function validate(lines: Line[]): string | null {
  if (!lines.length) return "Agregá al menos un producto.";
  for (const [i, line] of lines.entries()) {
    if (!line.name.trim()) return `El ítem ${i + 1} necesita un nombre.`;
    if (!line.costArs.trim()) return `El ítem ${i + 1} necesita un costo.`;
    if (!Number(line.quantity) || Number(line.quantity) < 1) return `El ítem ${i + 1} necesita una cantidad válida.`;
    if (!isValidIvaPct(line.ivaPct)) return `Revisá el IVA del ítem ${i + 1}.`;
    try {
      parseArsToCents(line.costArs);
      itemPricePayload(line);
    } catch {
      return `Revisá los importes del ítem ${i + 1}.`;
    }
  }
  return null;
}

/** Resultado de un distribuidor (NODO) con el color del distribuidor. */
function NodoRow({ r, providers, active, onHover, onPick }: {
  r: NodoResult;
  providers: NodoProvider[];
  active: boolean;
  onHover: () => void;
  onPick: () => void;
}) {
  return (
    <li
      role="option"
      aria-selected={active}
      className={`lt-nodo${active ? " active" : ""}`}
      style={{ "--nc": providerColor(providers, r.providerId) } as React.CSSProperties}
      onMouseEnter={onHover}
      onMouseDown={(e) => { e.preventDefault(); onPick(); }}
    >
      <span className="lt-res-left">
        {providerLogo(r.providerName) ? <img className="lt-logo" src={providerLogo(r.providerName)!} alt="" width={28} height={28} /> : null}
        <span className="lt-res-main">
          <span className="lt-res-name">{r.name}</span>
          <span className="lt-res-sub">
            <span className="lt-prov">{r.providerName}</span>
            {r.sku ? ` · ${r.sku}` : ""}{r.stock !== null ? ` · stock ${r.stock}` : ""}{r.stale ? " · precio desactualizado" : ""}
          </span>
        </span>
      </span>
      <span className="lt-res-price" title={r.originalCurrency === "USD" ? `US$ ${r.originalCostIva.toLocaleString("es-AR")} × ${r.fxRate}` : undefined}>
        {formatArs(r.costIvaCents)}
        <small>costo + IVA</small>
      </span>
    </li>
  );
}

/** Resultado de la tienda web (precio de venta publicado). */
function WebRow({ r, active, onHover, onPick }: { r: WebResult; active: boolean; onHover: () => void; onPick: () => void }) {
  return (
    <li
      role="option"
      aria-selected={active}
      className={`lt-nodo${active ? " active" : ""}`}
      style={{ "--nc": WEB_COLOR } as React.CSSProperties}
      onMouseEnter={onHover}
      onMouseDown={(e) => { e.preventDefault(); onPick(); }}
    >
      <span className="lt-res-left">
        <img className="lt-logo" src={WEB_LOGO} alt="" width={28} height={28} />
        <span className="lt-res-main">
          <span className="lt-res-name">{r.name}</span>
          <span className="lt-res-sub">
            <span className="lt-prov">Web</span>
            {r.sku ? ` · ${r.sku}` : ""}
          </span>
        </span>
      </span>
      <span className="lt-res-price">
        {formatArs(r.priceCents)}
        <small>precio de venta</small>
      </span>
    </li>
  );
}

/** Avisos de las búsquedas externas (cargando, error, sin resultados). */
function NodoNotes({ loading, error, query, hasOther }: { loading: boolean; error: string | null; query: string; hasOther: boolean }) {
  return (
    <>
      {loading ? <li className="lt-res-note">Buscando…</li> : null}
      {error ? <li className="lt-res-note err">{error}</li> : null}
      {!loading && !error && !hasOther && query.trim().length >= 2 ? <li className="lt-res-note">Sin resultados.</li> : null}
    </>
  );
}

type BPick = { kind: "own"; p: Product } | { kind: "web"; w: WebResult } | { kind: "nodo"; r: NodoResult };

function SlotPicker({ products, preferLineId, providers, sel, onPick, onPickNodo, onPickWeb, onCreate, replacing, onCancel }: {
  products: Product[];
  preferLineId: string;
  providers: NodoProvider[];
  sel: SourceSelection;
  onPick: (p: Product) => void;
  onPickNodo: (r: NodoResult) => void;
  onPickWeb: (r: WebResult) => void;
  onCreate: (name: string) => void;
  /** Nombre del producto que se está cambiando: el buscador toma el foco y Escape o × lo dejan como estaba. */
  replacing?: string;
  onCancel?: () => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ownHits = useMemo(() => {
    if (!sel.own) return [];
    const tokens = norm(q).split(/\s+/).filter(Boolean);
    const pool = products.filter((p) => tokens.every((t) => norm(p.name).includes(t)));
    // Sin texto, primero los productos habituales de este componente.
    if (!tokens.length) return pool.filter((p) => p.defaultLineId === preferLineId).slice(0, 6);
    return pool.sort((a, b) => Number(b.defaultLineId === preferLineId) - Number(a.defaultLineId === preferLineId)).slice(0, 6);
  }, [products, q, preferLineId, sel.own]);
  const nodoRaw = useNodoSearch(q, sel.activeIds, providers.length);
  const acu = useAcustockSearch(q, sel.acustock);
  // Los productos del catálogo AcuStock van primero, con los de los distribuidores.
  const nodo = useMemo(() => ({ items: [...acu.items, ...nodoRaw.items], loading: nodoRaw.loading || acu.loading, error: nodoRaw.error }), [acu, nodoRaw]);
  const web = useWebSearch(q, sel.web);
  const hits = ownHits;
  function pick(p: Product) {
    setOpen(false);
    setQ("");
    onPick(p);
  }
  function pickNodo(r: NodoResult) {
    setOpen(false);
    setQ("");
    onPickNodo(r);
  }
  function pickWeb(r: WebResult) {
    setOpen(false);
    setQ("");
    onPickWeb(r);
  }
  return (
    <div className={`lt-search lt-slot${replacing !== undefined ? " replacing" : ""}`}>
      <input
        className="lt-input"
        autoFocus={replacing !== undefined}
        value={q}
        autoComplete="off"
        placeholder={replacing !== undefined ? `Cambiar “${replacing || "el producto"}” por…  (Esc cancela)` : "Elegir producto…"}
        aria-label={replacing !== undefined ? "Buscar el producto de reemplazo" : "Elegir producto para el componente"}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") { setOpen(false); onCancel?.(); }
          if (e.key === "Enter") {
            e.preventDefault();
            if (hits[0]) pick(hits[0]);
            else if (web.items[0]) pickWeb(web.items[0]);
            else if (nodo.items[0]) pickNodo(nodo.items[0]);
            else if (q.trim()) { setOpen(false); onCreate(q.trim()); }
          }
        }}
      />
      {onCancel ? <button type="button" className="lt-x lt-slot-cancel" onClick={onCancel} aria-label="Cancelar el cambio" title="Dejar el producto como estaba">×</button> : null}
      {open && (hits.length || q.trim()) ? (
        <ul className="lt-results" role="listbox">
          {hits.map((p) => (
            <li key={p.id} role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); pick(p); }}>
              <span className="lt-res-name">{p.name}</span>
              <span className="lt-res-price">{formatArs(p.salePriceCents)}</span>
            </li>
          ))}
          {web.items.map((r) => (
            <WebRow key={`w${r.id}`} r={r} active={false} onHover={() => {}} onPick={() => pickWeb(r)} />
          ))}
          {nodo.items.map((r) => (
            <NodoRow key={r.offerId} r={r} providers={providers} active={false} onHover={() => {}} onPick={() => pickNodo(r)} />
          ))}
          <NodoNotes loading={nodo.loading || web.loading} error={nodo.error ?? web.error} query={q} hasOther={hits.length > 0 || nodo.items.length > 0 || web.items.length > 0} />
          {q.trim() ? (
            <li className="free" role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); setOpen(false); onCreate(q.trim()); }}>
              <span className="lt-res-name">+ Crear “{q.trim()}” como producto nuevo</span>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

const DRAFT_KEY = "tgs.lite.draft.v1";
/** Botón "Imagen de referencia": oculto por ahora. */
const SHOW_REFERENCE_IMAGE: boolean = false;

const LineRow = memo(function LineRow({ line: l, onPatch, onRemove, onDuplicate, onEditProduct, onReplace, onDone }: {
  line: Line;
  onPatch: (key: string, fn: (line: Line) => Line) => void;
  onRemove: (key: string) => void;
  onDuplicate: (key: string) => void;
  /** Abre la ficha del producto en la base (no es un ajuste solo para esta venta). */
  onEditProduct: (key: string) => void;
  /** Abre el buscador para cambiar este producto por otro sin salir del presupuesto. */
  onReplace: (key: string) => void;
  /** Enter en cualquier celda: vuelve al buscador para cargar el siguiente producto. */
  onDone: () => void;
}) {
  const below = sellsBelowCost(l);
  return (
    <div
      className="lt-line"
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && e.target instanceof HTMLInputElement) { e.preventDefault(); onDone(); }
      }}
    >
      <div className="lt-name-cell">
        <input className="lt-cell" value={l.name} onChange={(e) => onPatch(l.key, (x) => ({ ...x, name: e.target.value }))} aria-label="Nombre" />
        {l.source ? <OriginTag source={l.source} /> : null}
        <span className="lt-line-tools">
          <button
            type="button"
            className="lt-line-btn edit"
            disabled={!l.productId}
            onClick={() => onEditProduct(l.key)}
            title={l.productId ? "Editar el producto en la base de datos (nombre, costo, margen, IVA). Cambia el producto para todos los presupuestos futuros" : "Este ítem no es un producto de tu catálogo (viene de un distribuidor, la web o está escrito a mano), no hay nada que editar en la base"}
           aria-label="Editar producto">✎<span className="lt-line-btn-txt"> Editar</span></button>
          <button type="button" className="lt-line-btn swap" onClick={() => onReplace(l.key)} title="Cambiar este producto por otro sin volver a armar el presupuesto" aria-label="Cambiar producto">⇄<span className="lt-line-btn-txt"> Cambiar</span></button>
        </span>
      </div>
      <input className="lt-cell num" type="number" min={1} value={l.quantity} onChange={(e) => onPatch(l.key, (x) => ({ ...x, quantity: e.target.value }))} aria-label="Cantidad" />
      <span className="lt-money cost">
        <MoneyInput className="lt-cell num" value={l.costArs} onChange={(v) => onPatch(l.key, (x) => applyDraftCost(x, v))} aria-label="Costo" placeholder="0" />
      </span>
      <input className={`lt-cell num${below ? " neg" : ""}`} inputMode="decimal" value={l.markupPct} title={below ? "Vendés por debajo del costo" : undefined} onChange={(e) => onPatch(l.key, (x) => applyDraftMarkup(x, e.target.value))} aria-label="Margen" />
      <span className={`lt-money sale${below ? " neg" : ""}`}>
        <MoneyInput className={`lt-cell num${below ? " neg" : ""}`} value={l.saleArs} onChange={(v) => onPatch(l.key, (x) => applyDraftSale(x, v))} aria-label="Venta" placeholder="0" />
      </span>
      <select
        className={`lt-cell num lt-iva${l.ivaAuto ? " auto" : ""}`}
        value={l.ivaPct}
        title={l.ivaAuto ? "IVA sugerido según la categoría del producto (podés cambiarlo)" : "IVA elegido"}
        onChange={(e) => onPatch(l.key, (x) => ({ ...x, ivaPct: e.target.value, ivaAuto: false }))}
        aria-label="IVA"
      >
        {(IVA_PRESETS.includes(l.ivaPct) ? IVA_PRESETS : [...IVA_PRESETS, l.ivaPct]).map((v) => <option key={v} value={v}>{v.replace(".", ",")} %</option>)}
      </select>
      <strong className="lt-line-total r">{formatArs(lineTotalCents(l.saleArs, l.quantity))}</strong>
      <span className="lt-row-actions">
        <button type="button" className="lt-x" onClick={() => onDuplicate(l.key)} aria-label="Duplicar ítem" title="Duplicar">⧉</button>
        <button type="button" className="lt-x" onClick={() => onRemove(l.key)} aria-label="Quitar ítem" title="Quitar">×</button>
      </span>
    </div>
  );
});

export function LiteQuoteCreator() {
  const { writesElsewhere, hideFinancing, setHideFinancing, branches } = useLite();
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [editing, setEditing] = useState<{ id: string; visibleNumber: string; observation: string | null; version: QuoteVersion | null } | null>(null);
  /** El presupuesto tal como se creó (versión 1): a eso vuelve «Restaurar al original». */
  const [originalQuote, setOriginalQuote] = useState<Quote | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [pcLines, setPcLines] = useState<PcLine[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  /** Colecciones agrupadas por local ("Naon:", "Lisandro:"); las que no tienen local van sin rótulo. */
  const collectionGroups = useMemo(() => {
    const short = (name: string) => {
      const n = name.toLowerCase();
      if (n.includes("naon")) return "Naon";
      if (n.includes("lisandro") || n.includes("torre")) return "Lisandro";
      return name;
    };
    const groups: { key: string; label: string; items: Collection[] }[] = [];
    for (const b of branches) {
      const items = collections.filter((c) => c.branchId === b.id);
      if (items.length) groups.push({ key: b.id, label: short(b.name), items });
    }
    const loose = collections.filter((c) => !c.branchId || !branches.some((b) => b.id === c.branchId));
    if (loose.length) groups.push({ key: "sin-local", label: "", items: loose });
    return groups;
  }, [collections, branches]);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [isBuiltPc, setIsBuiltPc] = useState(true);
  const [roundStep, setRoundStep] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [bulkMarkup, setBulkMarkup] = useState("");
  const [busy, setBusy] = useState<PdfKind | "row" | null>(null);
  const [webOpen, setWebOpen] = useState(false);
  const [webBusy, setWebBusy] = useState(false);
  const [webChecking, setWebChecking] = useState(false);
  /** Igual que en la versión común: el buscador trae solo la tienda y el botón crea el presupuesto web. */
  const [webMode, setWebMode] = useState(false);
  /** Nota de placa WiFi: el PDF ofrece la placa en un bloque naranja (no suma al total), salvo que la PC ya traiga WiFi. */
  const [wifiNote, setWifiNote] = useState(true);
  /** true cuando la persona tocó el tilde a mano: deja de seguirse sola la regla automática (PC armada sin WiFi). */
  const wifiTouched = useRef(false);
  /** Pregunta "¿se considera PC armada?" pendiente: guarda lo que se iba a crear hasta que se responda. */
  const [pcAsk, setPcAsk] = useState<{ kind: PdfKind; customer?: Customer; options?: PdfQuickOptions | null } | null>(null);
  /** Presupuesto de la lista desde el que se arma un Presupuesto Web. Vacío: usa el creador. */
  const [webSource, setWebSource] = useState<{ lines: Line[]; name: string; customerId: string; observation: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [waCopy, setWaCopy] = useState<"idle" | "copied" | "error">("idle");
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  /** Modal para crear la empresa cliente cuando se pide un presupuesto formal sin una empresa elegida. */
  const [formalCompanyOpen, setFormalCompanyOpen] = useState(false);
  /** Modal de ajustes rápidos del PDF detallado / formal. */
  const [pdfOptionsFor, setPdfOptionsFor] = useState<"DETALLADO" | "FORMAL" | null>(null);
  /** Ajustes ya elegidos de un formal que espera a que se cree la empresa cliente. */
  const pendingFormalOptions = useRef<PdfQuickOptions | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  /** Fuentes de búsqueda: productos propios y los distribuidores que estén prendidos. */
  const { providers, error: providersError, setEnabled: setProvidersEnabled } = useNodoProviders();
  const selBase = useSourceSelection(providers, setProvidersEnabled);
  // Presupuesto Web: busca en el catálogo de AcuStock (costo real y venta web) y en la tienda web.
  const sel = webMode ? { ...selBase, own: false, acustock: true, web: true, activeIds: [] as typeof selBase.activeIds } : selBase;
  const nodoRaw = useNodoSearch(query, webMode || isBuiltPc ? [] : sel.activeIds, providers.length);
  const acu = useAcustockSearch(query, webMode || (sel.acustock && !isBuiltPc));
  // Los productos del catálogo AcuStock van primero, con los de los distribuidores.
  const nodo = useMemo(() => ({ items: [...acu.items, ...nodoRaw.items], loading: nodoRaw.loading || acu.loading, error: nodoRaw.error }), [acu, nodoRaw]);
  const web = useWebSearch(query, webMode || (sel.web && !isBuiltPc));
  const [finPlans, setFinPlans] = useState<FinancingPlan[]>([]);
  const [listInterestBps, setListInterestBps] = useState(0);
  const [finLoaded, setFinLoaded] = useState(false);
  const [newProd, setNewProd] = useState<{ name: string; lineId: string } | null>(null);
  /** Producto del catálogo que se está editando en la base (desde el botón Editar de un ítem). */
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  /** Ítem que se está cambiando por otro (desde el botón Cambiar). */
  const [replaceKey, setReplaceKey] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [tradeOpen, setTradeOpen] = useState(false);
  // Imagen de referencia: opcional. `refImage` es la que queda incluida; `refSavedKey` la que ya tiene el presupuesto que se edita.
  const [refImage, setRefImage] = useState<ReferenceImage | null>(null);
  const [refSavedKey, setRefSavedKey] = useState<string | null>(null);
  const [refOpen, setRefOpen] = useState(false);
  const refJob = useReferenceImageJob();
  useEffect(() => {
    const base = document.title.replace(/^(⏳|✅) /, "");
    if (refJob.job.status === "generating") document.title = `⏳ ${base}`;
    else if (refJob.job.status === "ready") document.title = `✅ ${base}`;
    return () => { document.title = base; };
  }, [refJob.job.status]);
  const [tradeShowValues, setTradeShowValues] = useState(true);
  const [totalEditOpen, setTotalEditOpen] = useState(false);
  const [totalEditValue, setTotalEditValue] = useState("");
  const [tradeIns, setTradeIns] = useState<TradeIn[]>([]);
  const [removed, setRemoved] = useState<{ line: Line; index: number } | null>(null);
  /** Lo último que se borró con LIMPIAR / NUEVO PRESUPUESTO, para poder deshacerlo unos segundos. */
  const [wiped, setWiped] = useState<{ label: string; undo: () => void } | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const linesRef = useRef<Line[]>([]);
  /**
   * Nota de placa WiFi automática: arranca tildada solo en PC armada y se apaga sola en cuanto algún ítem
   * (WIFI, WF, WFE, AX…) indica que la PC ya trae WiFi, para no ofrecerla dos veces. Si la persona la tocó a mano se respeta,
   * salvo que haya WiFi en los ítems: ahí nunca se ofrece.
   */
  const itemsHaveWifi = hasWifi(lines.filter((l) => l.name.trim()));
  useEffect(() => {
    if (itemsHaveWifi) { setWifiNote(false); return; }
    if (!wifiTouched.current) setWifiNote(isBuiltPc);
  }, [itemsHaveWifi, isBuiltPc]);
  const submitRef = useRef<(kind: PdfKind) => Promise<void>>(async () => {});

  useEffect(() => {
    void Promise.all([
      api<Product[]>("/products").catch(() => [] as Product[]),
      api<Customer[]>("/customers").catch(() => [] as Customer[]),
      api<PcLine[]>("/pc-lines").catch(() => [] as PcLine[]),
      api<Collection[]>("/collections").catch(() => [] as Collection[]),
    ]).then(([prods, custs, pcs, cols]) => {
      setProducts(prods.filter((p) => p.active));
      setCustomers(custs);
      setPcLines(pcs.filter((l) => l.active).sort((a, b) => a.sortOrder - b.sortOrder));
      // Sin componentes configurados no se puede armar por componentes: queda como productos sueltos.
      if (!pcs.some((l) => l.active)) setIsBuiltPc(false);
      setCollections(cols.filter((c) => !c.archived));
    });
  }, []);

  useEffect(() => {
    void Promise.all([
      api<FinancingPlan[]>("/financing").catch(() => [] as FinancingPlan[]),
      api<CompanySettings>("/settings/company").catch(() => null),
    ]).then(([plans, company]) => {
      setFinPlans(plans.filter((p) => p.active).sort((a, b) => a.sortOrder - b.sortOrder));
      setListInterestBps(company?.listInterestBps ?? 0);
      setFinLoaded(true);
    });
  }, []);

  // Borrador: si se recarga la página o se cierra la pestaña, el presupuesto en curso no se pierde.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as { lines?: Line[]; name?: string; customerId?: string; isBuiltPc?: boolean; collectionIds?: string[]; tradeIns?: TradeIn[]; tradeShowValues?: boolean };
        if (d.lines?.length) {
          // Los borradores de versiones anteriores no traían el IVA: se completa para que la fila no falle.
          setLines(d.lines.map((l) => ({ ...l, ivaPct: l.ivaPct ?? DEFAULT_IVA_PCT, ivaAuto: l.ivaAuto ?? l.ivaPct == null })));
          setName(d.name ?? "");
          setCustomerId(d.customerId ?? "");
          setIsBuiltPc(d.isBuiltPc ?? true);
          setCollectionIds(d.collectionIds ?? []);
          setTradeIns(d.tradeIns ?? []);
          setTradeShowValues(d.tradeShowValues ?? true);
          setNotice("Recuperé el presupuesto que dejaste sin guardar.");
        }
      }
    } catch { /* sin storage o borrador roto */ }
    setDraftReady(true);
    searchRef.current?.focus();
  }, []);

  // /lite?edit=<id> (desde Colecciones) abre ese presupuesto para modificarlo.
  useEffect(() => {
    if (!draftReady) return;
    const id = new URLSearchParams(window.location.search).get("edit");
    if (!id) return;
    window.history.replaceState(null, "", window.location.pathname);
    void startEdit({ id } as Quote);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftReady]);

  useEffect(() => {
    if (!draftReady || editing) return;
    const timer = window.setTimeout(() => {
      try {
        if (lines.length) window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ lines, name, customerId, isBuiltPc, collectionIds, tradeIns, tradeShowValues }));
        else window.localStorage.removeItem(DRAFT_KEY);
      } catch { /* sin storage */ }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draftReady, editing, lines, name, customerId, isBuiltPc, collectionIds, tradeIns, tradeShowValues]);

  useEffect(() => {
    if (!wiped) return;
    const timer = window.setTimeout(() => setWiped(null), 10000);
    return () => window.clearTimeout(timer);
  }, [wiped]);

  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(null), 8000);
    return () => window.clearTimeout(timer);
  }, [removed]);

  // Atajos: "/" va al buscador, Ctrl+Enter crea y descarga el PDF desde cualquier lado.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
      if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey) { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submitRef.current("SIMPLE"); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const allResults = useMemo(() => {
    const tokens = norm(query).split(/\s+/).filter(Boolean);
    return tokens.length
      ? products.filter((p) => { const n = norm(p.name); return tokens.every((t) => n.includes(t)); })
      : [...products].sort((a, b) => (b.lastUsedAt ?? "").localeCompare(a.lastUsedAt ?? ""));
  }, [products, query]);
  const results = useMemo(() => allResults.slice(0, 7), [allResults]);
  const [browserOpen, setBrowserOpen] = useState(false);
  /** Todo lo que devolvieron las fuentes prendidas, en el formato del modal VER TODOS. */
  const browserItems = useMemo<BrowserItem<BPick>[]>(() => [
    ...(sel.own ? allResults.map((p): BrowserItem<BPick> => ({
      key: `own-${p.id}`, source: "Propios", color: "#64748b", name: p.name, priceCents: p.salePriceCents, priceLabel: "precio de venta", raw: { kind: "own", p },
    })) : []),
    ...web.items.map((w): BrowserItem<BPick> => ({
      key: `web-${w.id}`, source: "Web", color: WEB_COLOR, logo: WEB_LOGO, name: w.name, sku: w.sku, imageUrl: w.imageUrl, inStock: w.inStock, priceCents: w.priceCents, priceLabel: "precio de venta", raw: { kind: "web", w },
    })),
    ...nodo.items.map((r): BrowserItem<BPick> => ({
      key: `nodo-${r.offerId}`, source: r.providerName, color: providerColor(providers, r.providerId), logo: providerLogo(r.providerName), name: r.name, brand: r.brand, imageUrl: r.imageUrl, url: r.nodoUrl, stock: r.stock, inStock: r.inStock, stale: r.stale, priceCents: r.costIvaCents, priceLabel: "costo + IVA", raw: { kind: "nodo", r },
    })),
  ], [sel.own, allResults, web.items, nodo.items, providers]);
  useEffect(() => setActive(0), [query]);
  const ownHits = useMemo(() => (sel.own ? results : []), [sel.own, results]);
  const entries = useMemo(
    () => [
      ...ownHits.map((p) => ({ kind: "own" as const, p })),
      ...web.items.map((w) => ({ kind: "web" as const, w })),
      ...nodo.items.map((r) => ({ kind: "nodo" as const, r })),
    ],
    [ownHits, web.items, nodo.items],
  );
  const recent = useMemo(
    () => [...products].filter((p) => p.lastUsedAt).sort((a, b) => (b.lastUsedAt ?? "").localeCompare(a.lastUsedAt ?? "")).slice(0, 6),
    [products],
  );

  const total = useMemo(
    () => lines.reduce((sum, l) => sum + BigInt(lineTotalCents(l.saleArs, l.quantity)), 0n),
    [lines],
  );
  const cost = useMemo(() => {
    let sum = 0n;
    for (const l of lines) {
      try {
        sum += BigInt(parseArsToCents(l.costArs)) * BigInt(Math.max(0, Math.trunc(Number(l.quantity) || 0)));
      } catch { /* ítem incompleto */ }
    }
    return sum;
  }, [lines]);

  const tradeInTotal = useMemo(
    () => tradeIns.reduce((sum, t) => sum + tradeInCents(t), 0n),
    [tradeIns],
  );
  const net = total > tradeInTotal ? total - tradeInTotal : 0n;

  /** Lo único que ve el chat con IA: los ítems, cantidades y precios de venta de este presupuesto (sin costos ni clientes). */
  const chatContext = useMemo(() => {
    const rows = lines.filter((l) => l.name.trim()).map((l) => {
      const qty = Math.max(1, Math.trunc(Number(l.quantity) || 1));
      const slot = pcLines.find((p) => p.id === l.lineId)?.name;
      return `- ${slot ? `[${slot}] ` : ""}${qty > 1 ? `${qty} x ` : ""}${l.name.trim()} — ${formatArs(BigInt(lineTotalCents(l.saleArs, l.quantity)))}`;
    });
    if (!rows.length) return "";
    const given = tradeIns.filter((t) => t.name.trim()).map((t) => `- ${t.name.trim()}`);
    return [
      name.trim() ? `Título: ${name.trim()}` : "",
      isBuiltPc ? "Tipo: PC armada" : "Tipo: productos sueltos",
      "Ítems:", ...rows,
      given.length ? `Productos entregados por el cliente como parte de pago:\n${given.join("\n")}` : "",
      `Total de venta: ${formatArs(total)}${tradeInTotal > 0n ? ` (neto a pagar ${formatArs(net)})` : ""}`,
    ].filter(Boolean).join("\n");
  }, [lines, pcLines, tradeIns, name, isBuiltPc, total, tradeInTotal, net]);

  /** Resumen del presupuesto en texto, listo para pegar en WhatsApp (negritas con *). */
  async function copyWhatsappSummary() {
    const rows = lines.filter((l) => l.name.trim()).map((l) => {
      const qty = Math.max(1, Math.trunc(Number(l.quantity) || 1));
      return `• ${qty > 1 ? `${qty} x ` : ""}${l.name.trim()} — ${formatArs(BigInt(lineTotalCents(l.saleArs, l.quantity)))}`;
    });
    const customerName = customers.find((c) => c.id === customerId)?.name;
    const closing = tradeInTotal > 0n
      ? [`Subtotal: ${formatArs(total)}`, `Productos del cliente: − ${formatArs(tradeInTotal)}`, `*A pagar: ${formatArs(net)}*`]
      : [`*Total: ${formatArs(total)}*`];
    const text = [customerName ? `Presupuesto para ${customerName}` : "Presupuesto", "", ...rows, "", ...closing, "", "The Gamer Shop"].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setWaCopy("copied");
    } catch {
      setWaCopy("error");
    }
    window.setTimeout(() => setWaCopy("idle"), 2600);
  }

  function openTotalEdit() {
    if (!lines.length) { setError("Cargá productos antes de editar el total."); return; }
    setError(null);
    setTotalEditValue(centsToInput(total.toString()));
    setTotalEditOpen(true);
  }
  function applyTotalEdit() {
    let target: bigint;
    try { target = BigInt(parseArsToCents(totalEditValue)); } catch { setError("El total que escribiste no es válido."); return; }
    if (target <= 0n) { setError("El total tiene que ser mayor a cero."); return; }
    const result = retargetSaleLines(lines, target);
    if (!result) { setError("Los ítems no tienen precio para ajustar."); return; }
    setLines(result.lines);
    setTotalEditOpen(false);
    setError(null);
    setNotice(result.reached === target
      ? `Total de la venta ajustado a ${formatArs(target)}.`
      : `Total ajustado a ${formatArs(result.reached)} (el más cercano posible con las cantidades cargadas).`);
  }

  function openTradeIn() {
    if (!tradeIns.length) setTradeIns([newTradeIn()]);
    setTradeOpen(true);
  }
  /** Al cerrar se descartan las filas vacías para no dejar basura en el borrador. */
  function closeTradeIn() {
    setTradeIns((current) => current.filter((t) => t.name.trim() || t.valueArs.trim()));
    setTradeOpen(false);
    searchRef.current?.focus();
  }

  const patch = useCallback((key: string, fn: (line: Line) => Line) => {
    setLines((current) => current.map((l) => (l.key === key ? fn(l) : l)));
  }, []);
  linesRef.current = lines;
  const focusSearch = useCallback(() => searchRef.current?.focus(), []);
  const removeLine = useCallback((key: string) => {
    const index = linesRef.current.findIndex((l) => l.key === key);
    if (index < 0) return;
    setRemoved({ line: linesRef.current[index]!, index });
    setLines((current) => current.filter((l) => l.key !== key));
  }, []);
  const duplicateLine = useCallback((key: string) => {
    setLines((current) => {
      const index = current.findIndex((l) => l.key === key);
      if (index < 0) return current;
      const copy = { ...current[index]!, key: crypto.randomUUID() };
      return [...current.slice(0, index + 1), copy, ...current.slice(index + 1)];
    });
  }, []);
  const startEditProduct = useCallback((key: string) => {
    const line = linesRef.current.find((l) => l.key === key);
    const product = line ? products.find((p) => p.id === line.productId) : undefined;
    if (!product) { setError("No encuentro ese producto en el catálogo (puede estar desactivado)."); return; }
    setError(null);
    setEditProduct(product);
  }, [products]);
  const startReplace = useCallback((key: string) => { setError(null); setReplaceKey(key); }, []);

  /** Guardó el producto en la base: el catálogo y todos los ítems de este presupuesto que lo usan quedan con los datos nuevos. */
  function onProductEdited(product: Product) {
    setProducts((current) => current.map((p) => (p.id === product.id ? { ...p, ...product } : p)));
    setLines((current) => current.map((l) => (l.productId === product.id
      ? { ...lineFromProduct(product, l.lineId), key: l.key, quantity: l.quantity }
      : l)));
    setEditProduct(null);
    setNotice(`Producto “${product.name}” actualizado en la base de datos.`);
  }

  function replaceLine(pick: ReplacePick) {
    const key = replaceKey;
    const old = lines.find((l) => l.key === key);
    setReplaceKey(null);
    if (!key || !old) return;
    const fresh = pick.kind === "own" ? lineFromProduct(pick.p, old.lineId)
      : pick.kind === "web" ? lineFromWeb(pick.w, old.lineId)
      : lineFromNodo(pick.r, old.lineId, pick.color);
    setLines((current) => current.map((l) => (l.key === key ? { ...fresh, key, quantity: l.quantity } : l)));
    suggestIvaFor({ ...fresh, key });
    setNotice(`“${old.name}” cambiado por “${fresh.name}”.`);
  }

  function undoRemove() {
    if (!removed) return;
    setLines((current) => {
      const next = [...current];
      next.splice(Math.min(removed.index, next.length), 0, removed.line);
      return next;
    });
    setRemoved(null);
  }

  /** Si el IVA de la línea no es un dato firme (producto sin IVA cargado o web), le pone el que la memoria aprendió para su categoría. */
  function suggestIvaFor(line: Line) {
    if (!line.ivaAuto) return;
    void fetchIvaSuggestion(line.name).then((s) => {
      if (!s) return;
      setLines((current) => current.map((l) => (l.key === line.key && l.ivaAuto ? { ...l, ivaPct: ivaPctFromBps(s.ivaBps) } : l)));
    });
  }

  function addProduct(p: Product, lineId?: string) {
    // En PC armada el producto va a su componente (el elegido o el habitual); sin componente queda como extra.
    const target = lineId ?? (isBuiltPc && pcLines.some((l) => l.id === p.defaultLineId) ? p.defaultLineId ?? "" : "");
    const line = lineFromProduct(p, target);
    setLines((current) => [...current, line]);
    suggestIvaFor(line);
    setQuery("");
    setSearchOpen(false);
  }

  function addWeb(r: WebResult, lineId = "") {
    const line = lineFromWeb(r, lineId);
    setLines((current) => [...current, line]);
    suggestIvaFor(line);
    setQuery("");
    setSearchOpen(false);
    setNotice(line.costArs
      ? `“${r.name}” agregado desde la web: ${formatArs(r.priceCents)} de venta y el costo de AcuStock.`
      : `“${r.name}” agregado desde la web con su precio de venta ${formatArs(r.priceCents)}. No está el costo en AcuStock: cargalo antes de guardar.`);
  }

  function addNodo(r: NodoResult, lineId = "") {
    const line = lineFromNodo(r, lineId, providerColor(providers, r.providerId));
    setLines((current) => [...current, line]);
    suggestIvaFor(line);
    setQuery("");
    setSearchOpen(false);
    setNotice(`“${r.name}” agregado desde ${r.providerName}: costo + IVA ${formatArs(r.costIvaCents)}.`);
  }

  /** Confirmar en VER TODOS: carga al presupuesto todos los productos elegidos, de cualquier fuente. */
  function addPicked(picked: BrowserItem<BPick>[]) {
    const fresh: Line[] = picked.map(({ raw }) =>
      raw.kind === "own" ? lineFromProduct(raw.p, "")
        : raw.kind === "web" ? lineFromWeb(raw.w)
        : lineFromNodo(raw.r, "", providerColor(providers, raw.r.providerId)));
    setLines((current) => [...current, ...fresh]);
    fresh.forEach(suggestIvaFor);
    setQuery("");
    setSearchOpen(false);
    setBrowserOpen(false);
    setNotice(fresh.length === 1 ? `“${fresh[0]?.name}” agregado al presupuesto.` : `${fresh.length} productos agregados al presupuesto.`);
  }

  function startCreate(name: string, lineId = "") {
    setSearchOpen(false);
    setNewProd({ name, lineId });
  }

  function onProductCreated(product: Product) {
    setProducts((current) => [...current, product]);
    if (replaceKey && lines.some((l) => l.key === replaceKey)) {
      replaceLine({ kind: "own", p: product });
    } else {
      addProduct(product, newProd?.lineId || undefined);
      setNotice(`Producto “${product.name}” creado y agregado.`);
    }
    setNewProd(null);
  }

  function applyRounding() {
    const step = Number(roundStep);
    if (!step) return;
    setLines((current) => current.map((l) => {
      try {
        return applyDraftSale(l, centsToInput(roundCentsToPesosStep(parseArsToCents(l.saleArs), step)));
      } catch {
        return l;
      }
    }));
    setNotice(`Precios redondeados a múltiplos de $ ${step.toLocaleString("es-AR")}.`);
  }

  function toggleCollection(id: string, checked: boolean) {
    setCollectionIds((current) => (checked ? [...new Set([...current, id])] : current.filter((c) => c !== id)));
  }

  function toggleBuiltPc(next: boolean) {
    if (next && !pcLines.length) {
      setError("No hay componentes de PC configurados (Líneas PC en la suite completa).");
      return;
    }
    setError(null);
    setQuery("");
    setSearchOpen(false);
    setIsBuiltPc(next);
  }

  /** Antes de crear: con "PC armada" tildada se pregunta si de verdad lo es (puede ser solo RAM y VGA con el tilde olvidado). */
  async function submit(kind: PdfKind, customerOverride?: Customer, pdfOptions?: PdfQuickOptions | null) {
    if (busy) return;
    const invalid = validate(lines);
    if (invalid) { setError(invalid); return; }
    if (isBuiltPc) { setPcAsk({ kind, customer: customerOverride, options: pdfOptions }); return; }
    await createQuoteNow(kind, false, customerOverride, pdfOptions);
  }

  async function createQuoteNow(kind: PdfKind, builtPc: boolean, customerOverride?: Customer, pdfOptions?: PdfQuickOptions | null) {
    if (busy) return;
    const isBuiltPc = builtPc; // sombrea el estado: lo que vale es la respuesta de la pregunta
    // La nota de placa WiFi solo va en PC armada y nunca si algún ítem ya trae WiFi.
    const offerWifiNote = wifiNote && isBuiltPc && !hasWifi(lines.filter((l) => l.name.trim()));
    const invalid = validate(lines);
    if (invalid) { setError(invalid); return; }
    const given = tradeIns.filter((t) => t.name.trim() || t.valueArs.trim());
    for (const t of given) {
      if (!t.name.trim()) { setError("Poné el nombre de cada producto del cliente."); return; }
      if (tradeInCents(t) <= 0n) { setError(`Poné el valor de “${t.name.trim()}” (producto del cliente).`); return; }
    }
    if (given.length && tradeInTotal > total) { setError("Lo que entrega el cliente supera el total del presupuesto."); return; }
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      const effectiveCustomerId = customerOverride?.id ?? customerId;
      const customerName = customerOverride?.name ?? customers.find((c) => c.id === customerId)?.name;
      const internalName = name.trim() || customerName || lines[0]!.name;
      // Los componentes salen en el orden de la PC; los extras al final.
      const lineOrder = new Map(pcLines.map((l, i) => [l.id, i]));
      const ordered = isBuiltPc
        ? [...lines].sort((a, b) => (lineOrder.get(a.lineId) ?? 999) - (lineOrder.get(b.lineId) ?? 999))
        : lines;
      // Una colección protegida no se modifica: guardar los cambios crea otro presupuesto igual.
      const guarded = editing ? await currentProtectedCollections(editing.id, collections) : [];
      const asCopy = !editing || guarded.length > 0;
      const created = await api<Quote>(asCopy ? "/quotes" : `/quotes/${editing!.id}`, {
        method: asCopy ? "POST" : "PUT",
        body: {
          internalName,
          customerId: effectiveCustomerId || null,
          requestId: null,
          isBuiltPc,
          ...(asCopy ? { kind: "PC" } : { reason: null }),
          publicObservation: editing?.observation ?? null,
          // null limpia lo que hubiera guardado una versión anterior.
          tradeIns: given.length
            ? { showValues: tradeShowValues, items: given.map((t) => ({ name: t.name.trim(), valueCents: tradeInCents(t).toString() })) }
            : null,
          // La copia no entra a las colecciones protegidas (ahí queda el original).
          collectionIds: guarded.length ? collectionIds.filter((id) => !guarded.some((c) => c.id === id)) : collectionIds,
          pdfOverrides: wifiOverrides(editing?.version?.pdfOverrides, offerWifiNote),
          items: ordered.map((l, position) => ({
            productId: l.productId || null,
            name: l.name.trim(),
            lineId: isBuiltPc && l.lineId ? l.lineId : null,
            quantity: Number(l.quantity),
            costCents: parseArsToCents(l.costArs),
            position,
            observation: null,
            ivaBps: ivaBpsFromPct(l.ivaPct),
            ...itemPricePayload(l),
          })),
        },
      });
      // La imagen de referencia se deja en el presupuesto antes de armar el PDF, para que ya salga en él.
      let refNote = "";
      if (refImage || refSavedKey) {
        try {
          await api(`/quote-reference-image/${created.id}`, { method: "PUT", body: { image: refImage } });
        } catch (err) {
          refNote = ` La imagen de referencia no se pudo guardar: ${errorMessage(err)}`;
        }
      }
      // Lo que se eligió a mano también enseña a la memoria de IVA por categoría.
      teachIva(ordered.filter((l) => !l.ivaAuto).map((l) => ({ name: l.name.trim(), ivaBps: ivaBpsFromPct(l.ivaPct) })));
      const verb = editing && !asCopy ? "actualizado" : "creado";
      const copyNote = guarded.length ? ` ${copyInsteadNotice(editing!.visibleNumber, guarded.map((c) => c.name))}` : "";
      resetForm();
      try {
        await downloadQuotePdf(created.id, created.visibleNumber, kind, pdfOptions);
        setNotice(`${created.visibleNumber} ${verb} · ${kind === "FORMAL" ? "Presupuesto formal" : `PDF ${kind === "SIMPLE" ? "simple" : "detallado"}`} descargado.${refNote}${copyNote}`);
      } catch (err) {
        setNotice(`${created.visibleNumber} ${verb}, pero el PDF falló: ${errorMessage(err)}${copyNote}`);
      }
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  /** Presupuesto formal: pide una empresa como cliente. Si ya hay una elegida sigue directo; si no, abre el alta de la empresa. */
  function startFormal() {
    if (busy) return;
    const invalid = validate(lines);
    if (invalid) { setError(invalid); return; }
    setError(null);
    pendingFormalOptions.current = null;
    setPdfOptionsFor("FORMAL");
  }

  /** Ya elegidos los ajustes del formal: sigue directo si hay empresa elegida; si no, pide crearla. */
  function continueFormal(options: PdfQuickOptions) {
    if (customers.find((c) => c.id === customerId)?.kind === "EMPRESA") { void submit("FORMAL", undefined, options); return; }
    pendingFormalOptions.current = options;
    setFormalCompanyOpen(true);
  }

  /** Empresa ya cargada que se llama "Consumidor Final": sirve para un formal cuando no hay datos del cliente. */
  const consumidorFinal = customers.find((c) => c.kind === "EMPRESA" && /^\s*consumidor\s+final\s*$/i.test(c.name));

  /** PDF detallado: primero los ajustes rápidos, después se crea. */
  function startDetailed() {
    if (busy) return;
    const invalid = validate(lines);
    if (invalid) { setError(invalid); return; }
    setError(null);
    setPdfOptionsFor("DETALLADO");
  }

  submitRef.current = submit;

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    const size = entries.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, Math.max(size - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Escape") {
      setQuery("");
      setSearchOpen(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hit = entries[active];
      if (hit?.kind === "own") addProduct(hit.p);
      else if (hit?.kind === "web") addWeb(hit.w);
      else if (hit?.kind === "nodo") addNodo(hit.r);
      else if (query.trim()) startCreate(query.trim());
    }
  }

  /** Huella de lo que lleva el presupuesto: sirve para avisar si se cambió algo después de generar la imagen. */
  const refSig = lines.map((l) => `${l.name.trim()}×${l.quantity}`).join("|");
  const refItems = () => lines.map((l) => ({ name: l.name, quantity: Number(l.quantity) || 1, imageUrl: l.imageUrl ?? null, productId: l.productId || null }));
  const refStale = (refJob.job.status === "ready" || refJob.job.status === "generating") && refJob.job.sig !== refSig;

  /** Cambia la imagen incluida; la que se reemplaza y nunca se guardó en el presupuesto se borra del almacenamiento. */
  function applyRefImage(next: ReferenceImage | null) {
    if (refImage && refImage.key !== refSavedKey && refImage.key !== next?.key) {
      void api("/quote-reference-image", { method: "DELETE", body: { key: refImage.key } }).catch(() => undefined);
    }
    setRefImage(next);
  }

  function generateRef(style: ReferenceStyle) {
    if (lines.length === 0) return;
    void refJob.start(refItems(), refSig, style);
  }

  function includeRef() {
    const image = refJob.keep();
    if (image) applyRefImage({ url: image.url, key: image.key });
    setRefOpen(false);
    setNotice("Imagen de referencia incluida: va en el presupuesto y en el PDF.");
  }

  const hasContent = lines.length > 0 || tradeIns.some((t) => t.name.trim() || t.valueArs.trim()) || Boolean(refImage) || collectionIds.length > 0 || Boolean(name.trim());

  /** Foto del formulario para poder volver atrás después de limpiar. */
  function takeSnapshot() {
    const snap = { lines, name, customerId, bulkMarkup, collectionIds, isBuiltPc, roundStep, tradeIns, tradeShowValues, refImage, refSavedKey, editing, webMode, wifiNote };
    return () => {
      setLines(snap.lines);
      setName(snap.name);
      setWebMode(snap.webMode);
      wifiTouched.current = true;
      setWifiNote(snap.wifiNote);
      setCustomerId(snap.customerId);
      setBulkMarkup(snap.bulkMarkup);
      setCollectionIds(snap.collectionIds);
      setIsBuiltPc(snap.isBuiltPc);
      setRoundStep(snap.roundStep);
      setTradeIns(snap.tradeIns);
      setTradeShowValues(snap.tradeShowValues);
      setRefImage(snap.refImage);
      setRefSavedKey(snap.refSavedKey);
      setEditing(snap.editing);
      setWiped(null);
    };
  }

  /** LIMPIAR: vacía lo que se está armando (ítems, productos del cliente, imagen, colecciones) y deja el cliente elegido. */
  function clearQuote() {
    if (busy || !hasContent) return;
    const undo = takeSnapshot();
    setLines([]);
    setName("");
    setWebMode(false);
    setBulkMarkup("");
    setCollectionIds([]);
    setIsBuiltPc(true);
    setRoundStep("");
    setTradeOpen(false);
    setTradeIns([]);
    setTradeShowValues(true);
    wifiTouched.current = false;
    setWifiNote(true);
    refJob.discard();
    setRefImage(null);
    setRefOpen(false);
    setRemoved(null);
    setError(null);
    setNotice(null);
    setWiped({ label: "Presupuesto limpiado.", undo });
    searchRef.current?.focus();
  }

  /** NUEVO PRESUPUESTO: arranca de cero (también sin cliente y fuera del modo edición). */
  function newQuote() {
    if (busy) return;
    const undo = hasContent || editing || customerId ? takeSnapshot() : null;
    resetForm();
    setRemoved(null);
    setError(null);
    setNotice(null);
    setWiped(undo ? { label: editing ? `Dejaste de editar ${editing.visibleNumber}.` : "Presupuesto nuevo en blanco.", undo } : null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setLines([]);
    setName("");
    setWebMode(false);
    setCustomerId("");
    setBulkMarkup("");
    setCollectionIds([]);
    setIsBuiltPc(true);
    setRoundStep("");
    setTradeOpen(false);
    setTradeIns([]);
    setTradeShowValues(true);
    wifiTouched.current = false;
    setWifiNote(true);
    refJob.discard();
    setRefImage(null);
    setRefSavedKey(null);
    setRefOpen(false);
    setEditing(null);
    setOriginalQuote(null);
    try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* sin storage */ }
    searchRef.current?.focus();
  }

  /** Carga un presupuesto existente en el formulario para modificarlo (guardar crea una versión nueva). */
  async function startEdit(summary: Quote) {
    if (busy) return;
    setError(null);
    setNotice(null);
    try {
      const quote = await api<Quote>(`/quotes/${summary.id}`);
      applyQuote(quote);
      const first = quote.versions?.find((v) => v.version === 1);
      setOriginalQuote(first?.items?.length ? { ...quote, version: first, versions: [first] } : null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  /** Vuelve el formulario al contenido original del presupuesto (versión 1). Se aplica al guardar. */
  function restoreOriginal() {
    if (!originalQuote || busy) return;
    applyQuote(originalQuote);
    setNotice("Restaurado al original. Guardá para dejarlo así.");
  }

  function applyQuote(quote: Quote) {
    {
      setName(quote.internalName);
      setCustomerId(quote.customerId ?? "");
      setIsBuiltPc(quote.isBuiltPc);
      setCollectionIds((quote.collections ?? []).map((row) => row.collectionId ?? row.collection?.id ?? "").filter(Boolean));
      setLines(getQuoteItems(quote).map((item) => ({
        key: crypto.randomUUID(),
        productId: item.productId ?? "",
        lineId: item.lineId ?? "",
        name: item.name,
        quantity: String(item.quantity),
        costArs: centsToInput(item.costCents),
        markupPct: bpsToPct(item.markupBps),
        saleArs: centsToInput(item.salePriceCents ?? "0"),
        // El precio guardado manda: no recalcular la venta desde un % redondeado.
        priceMode: "sale" as const,
        ivaPct: item.ivaBps != null ? ivaPctFromBps(item.ivaBps) : DEFAULT_IVA_PCT,
        ivaAuto: item.ivaBps == null,
      })));
      const savedTrade = getActiveVersion(quote)?.tradeIns;
      setTradeIns(savedTrade?.items.map((i) => ({ key: crypto.randomUUID(), name: i.name, valueArs: centsToInput(i.valueCents) })) ?? []);
      setTradeShowValues(savedTrade?.showValues ?? true);
      wifiTouched.current = true;
      setWifiNote(getActiveVersion(quote)?.pdfOverrides?.offerWifi === "MOSTRAR");
      setRefImage(quote.referenceImageUrl && quote.referenceImageKey ? { url: quote.referenceImageUrl, key: quote.referenceImageKey } : null);
      setRefSavedKey(quote.referenceImageKey ?? null);
      setEditing({ id: quote.id, visibleNumber: quote.visibleNumber, observation: getActiveVersion(quote)?.publicObservation ?? null, version: getActiveVersion(quote) ?? null });
    }
  }

  const renderLine = (l: Line) => l.key === replaceKey ? (
    <SlotPicker
      key={l.key}
      products={products}
      preferLineId={l.lineId}
      providers={providers}
      sel={sel}
      replacing={l.name}
      onCancel={() => setReplaceKey(null)}
      onPick={(p) => replaceLine({ kind: "own", p })}
      onPickNodo={(r) => replaceLine({ kind: "nodo", r, color: providerColor(providers, r.providerId) })}
      onPickWeb={(w) => replaceLine({ kind: "web", w })}
      onCreate={(n) => startCreate(n, l.lineId)}
    />
  ) : (
    <LineRow key={l.key} line={l} onPatch={patch} onRemove={removeLine} onDuplicate={duplicateLine} onEditProduct={startEditProduct} onReplace={startReplace} onDone={focusSearch} />
  );

  const extras = lines.filter((l) => !l.lineId || !pcLines.some((pc) => pc.id === l.lineId));

  const ready = lines.length > 0 && !busy && !webBusy;

  function linesOf(quote: Quote): Line[] {
    return getQuoteItems(quote).map((item) => ({
      key: crypto.randomUUID(),
      productId: item.productId ?? "",
      lineId: item.lineId ?? "",
      name: item.name,
      quantity: String(item.quantity),
      costArs: centsToInput(item.costCents),
      markupPct: bpsToPct(item.markupBps),
      saleArs: centsToInput(item.salePriceCents ?? "0"),
      priceMode: "sale" as const,
      ivaPct: item.ivaBps != null ? ivaPctFromBps(item.ivaBps) : DEFAULT_IVA_PCT,
      ivaAuto: item.ivaBps == null,
    }));
  }

  async function checkWebQuote() {
    if (!editing || webChecking) return;
    setWebChecking(true);
    setError(null);
    try {
      const result = await api<{ checked: boolean; alerts: unknown[]; updatedPrices: boolean }>(`/quotes/${editing.id}/web-check`, { method: "POST" });
        if (!result.checked) {
        setError("No se pudo consultar la tienda web. Probá de nuevo en unos minutos.");
      } else {
        const fresh = await api<Quote>(`/quotes/${editing.id}`);
        if (result.updatedPrices) await startEdit(fresh);
        else setEditing((current) => current ? { ...current, version: getActiveVersion(fresh) ?? null } : current);
        setRefreshKey((key) => key + 1);
        setNotice(result.alerts.length ? `Revisión lista: ${result.alerts.length} aviso(s).${result.updatedPrices ? " Se actualizaron los precios." : ""}` : "Revisión lista: sin cambios.");
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWebChecking(false);
    }
  }

  function openWebQuote() {
    if (busy || webBusy) return;
    const components = lines.filter((line) => !isExtraLine(line.name));
    if (components.length === 0) {
      setError("Agregá al menos un componente al presupuesto.");
      return;
    }
    const invalid = validate(components);
    if (invalid) { setError(invalid); return; }
    setError(null);
    setWebSource(null);
    setWebOpen(true);
  }

  /** Desde el panel: con un presupuesto arma el web a partir de él; sin presupuesto usa el creador. */
  async function openWebFromPanel(quote: Quote | null) {
    if (busy || webBusy) return;
    if (!quote) {
      openWebQuote();
      return;
    }
    setError(null);
    const full = await api<Quote>(`/quotes/${quote.id}`);
    const sourceLines = linesOf(full);
    const components = sourceLines.filter((line) => !isExtraLine(line.name));
    if (components.length === 0) throw new Error("Ese presupuesto no tiene componentes para armar un Presupuesto Web.");
    const invalid = validate(components);
    if (invalid) throw new Error(invalid);
    setWebSource({
      lines: sourceLines,
      name: full.internalName,
      customerId: full.customerId ?? "",
      observation: getActiveVersion(full)?.publicObservation?.trim() ?? "",
    });
    setWebOpen(true);
  }

  function lineFromPrice(price: WebLinePrice, base?: Line): Line {
    return {
      ...(base ?? {
        key: crypto.randomUUID(),
        productId: "",
        lineId: "",
        name: "",
        quantity: "1",
        costArs: "",
        markupPct: "0",
        saleArs: "",
        priceMode: "sale" as const,
        ivaPct: DEFAULT_IVA_PCT,
        ivaAuto: true,
      }),
      productId: "",
      name: price.name,
      costArs: price.costArs,
      saleArs: price.saleArs,
      markupPct: price.markupPct,
      priceMode: "sale",
      imageUrl: price.imageUrl ?? base?.imageUrl ?? null,
      source: { label: "Web", color: WEB_COLOR },
      ...(price.ivaBps != null ? { ivaPct: ivaPctFromBps(price.ivaBps), ivaAuto: false } : {}),
    };
  }

  /** Presupuesto nuevo con precios de la tienda. El PDF de este presupuesto muestra el precio de cada componente. */
  async function applyWebQuote(result: WebQuoteApply): Promise<string | null> {
    const source = webSource;
    const baseLines = source?.lines ?? lines;
    const components = baseLines.filter((line) => !isExtraLine(line.name));
    const next = components.map((line, index) => {
      const price = result.components[index];
      return price ? lineFromPrice(price, line) : line;
    });
    const extras = result.extras.map((price) => lineFromPrice(price));
    const webLines = [...next, ...extras];
    const invalid = validate(webLines);
    if (invalid) return invalid;
    setWebBusy(true);
    setError(null);
    try {
      const chosenCustomer = source?.customerId ?? customerId;
      const customerName = customers.find((customer) => customer.id === chosenCustomer)?.name;
      const internalName = source ? `${source.name} (Web)` : name.trim() || customerName || webLines[0]!.name;
      const given = source ? [] : tradeIns.filter((row) => row.name.trim() || row.valueArs.trim());
      const observation = (source ? source.observation : editing?.observation?.trim() ?? "") || null;
      const lineOrder = new Map(pcLines.map((line, index) => [line.id, index]));
      const ordered = [...webLines].sort((a, b) => (lineOrder.get(a.lineId) ?? 999) - (lineOrder.get(b.lineId) ?? 999));
      const created = await api<Quote>("/quotes", {
        method: "POST",
        body: {
          internalName,
          customerId: chosenCustomer || null,
          requestId: null,
          isBuiltPc: true,
          kind: "PC",
          publicObservation: observation,
          tradeIns: given.length
            ? { showValues: tradeShowValues, items: given.map((row) => ({ name: row.name.trim(), valueCents: tradeInCents(row).toString() })) }
            : null,
          collectionIds: [],
          pdfOverrides: { showComponentPrices: "MOSTRAR" },
          webMeta: result.webMeta,
          items: ordered.map((line, position) => ({
            productId: line.productId || null,
            name: line.name.trim(),
            lineId: line.lineId || null,
            quantity: Number(line.quantity),
            costCents: parseArsToCents(line.costArs),
            position,
            observation: null,
            ivaBps: ivaBpsFromPct(line.ivaPct),
            ...itemPricePayload(line),
          })),
        },
      });
      teachIva(ordered.filter((line) => !line.ivaAuto).map((line) => ({ name: line.name.trim(), ivaBps: ivaBpsFromPct(line.ivaPct) })));
      let pdfNote = "";
      try {
        await downloadQuotePdf(created.id, created.visibleNumber, "SIMPLE");
      } catch (err) {
        pdfNote = ` El PDF no se pudo descargar: ${errorMessage(err)}.`;
      }
      setRefreshKey((key) => key + 1);
      // El presupuesto web se descarga aparte: el común que se está armando no se toca.
      setNotice(`Presupuesto web ${created.visibleNumber} creado. El presupuesto común sigue igual, sin armado, licencia ni garantía.${pdfNote}${result.noticeSuffix}`);
      return null;
    } catch (err) {
      return errorMessage(err);
    } finally {
      setWebBusy(false);
    }
  }

  return (
    <div className="lt-grid">
      {pdfOptionsFor ? (
        <PdfOptionsModal
          kind={pdfOptionsFor}
          plans={finPlans}
          onCancel={() => setPdfOptionsFor(null)}
          onConfirm={(options) => {
            const kind = pdfOptionsFor;
            setPdfOptionsFor(null);
            if (kind === "FORMAL") continueFormal(options);
            else void submit("DETALLADO", undefined, options);
          }}
        />
      ) : null}
      {pcAsk ? (
        <div className="lt-modal" role="dialog" aria-modal="true" aria-label="¿PC armada?" onMouseDown={(e) => { if (e.target === e.currentTarget) setPcAsk(null); }}>
          <div className="lt-card lt-modal-card" onKeyDown={(e) => { if (e.key === "Escape") setPcAsk(null); }}>
            <h3>¿El presupuesto creado se considera PC armada?</h3>
            <p className="lt-muted lt-modal-intro">Si es que no, se crea como productos sueltos: sin la leyenda automática de PRESUPUESTO THEGAMERSHOP como primer ítem y sin la nota de placa WiFi.</p>
            <div className="lt-modal-foot">
              <button type="button" className="lt-btn ghost" onClick={() => setPcAsk(null)}>Cancelar</button>
              <button type="button" className="lt-btn ghost" autoFocus onClick={() => { const a = pcAsk; setPcAsk(null); void createQuoteNow(a.kind, false, a.customer, a.options); }}>No</button>
              <button type="button" className="lt-btn" onClick={() => { const a = pcAsk; setPcAsk(null); void createQuoteNow(a.kind, true, a.customer, a.options); }}>Sí</button>
            </div>
          </div>
        </div>
      ) : null}
      {formalCompanyOpen ? (
        <LiteNewCustomer
          initialKind="EMPRESA"
          lockKind
          title="Empresa para el presupuesto formal"
          intro="El presupuesto formal va a nombre de una empresa. Cargá sus datos y se genera al instante; si ya la tenés cargada, cerrá esto y elegila en Cliente."
          extra={consumidorFinal ? (
            <button
              type="button"
              className="lt-btn ghost"
              onClick={() => {
                setFormalCompanyOpen(false);
                setCustomerId(consumidorFinal.id);
                void submit("FORMAL", consumidorFinal, pendingFormalOptions.current);
                pendingFormalOptions.current = null;
              }}
            >
              Usar “{consumidorFinal.name}” (sin cargar datos)
            </button>
          ) : undefined}
          submitLabel="Crear empresa y generar presupuesto"
          onCancel={() => setFormalCompanyOpen(false)}
          onCreated={(customer) => {
            setCustomers((current) => [...current, customer].sort((x, y) => x.name.localeCompare(y.name)));
            setCustomerId(customer.id);
            setFormalCompanyOpen(false);
            void submit("FORMAL", customer, pendingFormalOptions.current);
            pendingFormalOptions.current = null;
          }}
        />
      ) : null}
      {newCustomerOpen ? (
        <LiteNewCustomer
          onCancel={() => setNewCustomerOpen(false)}
          onCreated={(customer) => {
            setCustomers((current) => [...current, customer].sort((x, y) => x.name.localeCompare(y.name)));
            setCustomerId(customer.id);
            setNewCustomerOpen(false);
            setNotice(`Cliente “${customer.name}” creado y seleccionado.`);
          }}
        />
      ) : null}
      {tradeOpen ? (
        <TradeInModal
          items={tradeIns}
          setItems={setTradeIns}
          showValues={tradeShowValues}
          setShowValues={setTradeShowValues}
          total={total}
          onClose={closeTradeIn}
          onClear={() => { setTradeIns([]); setTradeOpen(false); }}
        />
      ) : null}
      {totalEditOpen ? (
        <div className="lt-modal" role="dialog" aria-modal="true" aria-label="Total de la venta" onMouseDown={(e) => { if (e.target === e.currentTarget) setTotalEditOpen(false); }}>
          <form className="lt-card lt-modal-card" onSubmit={(e) => { e.preventDefault(); applyTotalEdit(); }} onKeyDown={(e) => { if (e.key === "Escape") setTotalEditOpen(false); }}>
            <h2>Total de la venta</h2>
            <p className="lt-muted">Escribí el total que querés. Los precios de los ítems se ajustan en proporción para llegar a ese valor{tradeInTotal > 0n ? " (antes de restar lo que entrega el cliente)" : ""}.</p>
            <label className="lt-field">Total
              <MoneyInput className="lt-input num" autoFocus value={totalEditValue} onChange={setTotalEditValue} placeholder="0" aria-label="Total de la venta" />
            </label>
            <div className="lt-modal-foot">
              <button type="button" className="lt-btn ghost" onClick={() => setTotalEditOpen(false)}>Cancelar</button>
              <button type="submit" className="lt-btn">Aplicar total</button>
            </div>
          </form>
        </div>
      ) : null}
      {refOpen ? (
        <LiteReferenceModal
          job={refJob.job}
          current={refImage}
          stale={refStale}
          itemCount={lines.length}
          suggested={suggestReferenceStyle(refItems())}
          onGenerate={generateRef}
          onCancel={refJob.discard}
          onInclude={includeRef}
          onDiscard={refJob.discard}
          onRemove={() => { applyRefImage(null); setRefOpen(false); }}
          onClose={() => setRefOpen(false)}
        />
      ) : null}
      {!refOpen ? (
        <LiteReferenceBubble
          job={refJob.job}
          stale={refStale}
          onOpen={() => setRefOpen(true)}
          onInclude={includeRef}
          onDiscard={refJob.discard}
          onRetry={() => generateRef(refJob.job.status === "error" ? refJob.job.style : suggestReferenceStyle(refItems()))}
        />
      ) : null}
      {newProd ? <LiteNewProduct initialName={newProd.name} lineId={newProd.lineId} onCreated={onProductCreated} onCancel={() => setNewProd(null)} /> : null}
      {editProduct ? <LiteNewProduct product={editProduct} initialName={editProduct.name} lineId={editProduct.defaultLineId ?? ""} onCreated={onProductEdited} onCancel={() => setEditProduct(null)} /> : null}
      {hideFinancing ? (
        <aside className="lt-fin lt-fin-collapsed" aria-label="Financiación oculta">
          <button type="button" className="lt-gear lt-eye" onClick={() => setHideFinancing(false)} title="Mostrar la financiación" aria-label="Mostrar la financiación">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
              <line x1="1" y1="1" x2="23" y2="23" />
            </svg>
          </button>
          <h2 className="lt-fin-collapsed-title">Financiación</h2>
        </aside>
      ) : <LiteFinancing totalCents={net} plans={finPlans} listInterestBps={listInterestBps} loaded={finLoaded} onHide={() => setHideFinancing(true)} />}
      <section className="lt-col">
        <div className="lt-head">
          <div className="lt-head-main">
            <h1>{editing ? `Editando ${editing.visibleNumber}` : "Nuevo presupuesto"}</h1>
            <p><kbd>/</kbd> busca · <kbd>Enter</kbd> agrega · <kbd>Ctrl</kbd>+<kbd>Enter</kbd> crea y descarga el PDF</p>
          </div>
          <div className="lt-head-actions">
            <button type="button" className="lt-btn ghost sm" onClick={clearQuote} disabled={!hasContent || Boolean(busy)} title="Borra los ítems y todo lo cargado en este presupuesto (queda el cliente)">Limpiar</button>
            <button type="button" className="lt-btn sm" onClick={newQuote} disabled={Boolean(busy)} title="Empieza un presupuesto en blanco">Nuevo presupuesto</button>
          </div>
        </div>

        {editing ? (
          <div className="lt-note lt-editing">
            <span>
              {protectedCollectionsOf(collections, editing.id).length
                ? <>🔒 {editing.visibleNumber} está en una colección protegida ({protectedCollectionsOf(collections, editing.id).map((c) => c.name).join(", ")}): al guardar se crea un presupuesto nuevo y el original no se toca.</>
                : <>Modificás {editing.visibleNumber}: al guardar se registra como versión nueva (si ya fue enviado, el original queda intacto).</>}
            </span>
            {originalQuote ? <button type="button" className="lt-btn ghost sm" onClick={restoreOriginal} title="Vuelve los productos y precios a como se creó este presupuesto">Restaurar al original</button> : null}
            <button type="button" className="lt-btn ghost sm" onClick={resetForm}>Cancelar edición</button>
          </div>
        ) : null}
        {writesElsewhere ? <div className="lt-note">Estás viendo otro local: los presupuestos nuevos se guardan en el tuyo.</div> : null}
        {error ? <div className="lt-alert err" role="alert">{error}</div> : null}
        {notice ? <div className="lt-alert ok" role="status">{notice}</div> : null}
        {wiped ? (
          <div className="lt-alert undo" role="status">
            <span>{wiped.label}</span>
            <button type="button" className="lt-btn ghost sm" onClick={wiped.undo}>Deshacer</button>
          </div>
        ) : null}
        {removed ? (
          <div className="lt-alert undo" role="status">
            <span>Quitaste “{removed.line.name || "ítem"}”.</span>
            <button type="button" className="lt-btn ghost sm" onClick={undoRemove}>Deshacer</button>
          </div>
        ) : null}

        <div className="lt-card">
          <div className="lt-meta">
            <input className="lt-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre (opcional: usa el cliente o el primer ítem)" aria-label="Nombre interno" />
            <div className="lt-customer">
              <select className="lt-input" value={customerId} onChange={(e) => setCustomerId(e.target.value)} aria-label="Cliente">
              <option value="">Sin cliente</option>
              {customers.some((c) => c.kind === "EMPRESA") ? (
                <optgroup label="Empresas">
                  {customers.filter((c) => c.kind === "EMPRESA").map((c) => <option key={c.id} value={c.id}>{c.name}{c.cuit ? ` · ${c.cuit}` : ""}</option>)}
                </optgroup>
              ) : null}
              <optgroup label={customers.some((c) => c.kind === "EMPRESA") ? "Consumidores finales" : "Clientes"}>
                {customers.filter((c) => c.kind !== "EMPRESA").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </optgroup>
            </select>
              <button type="button" className="lt-btn ghost lt-add-client" onClick={() => setNewCustomerOpen(true)} title="Crear cliente nuevo">+ Cliente</button>
            </div>
          </div>

          <div className="lt-toggles">
            <button type="button" className={`lt-pc${isBuiltPc ? " on" : ""}`} role="switch" aria-checked={isBuiltPc} onClick={() => toggleBuiltPc(!isBuiltPc)}>
              <span className="lt-switch-track"><span className="lt-switch-knob" /></span>
              <span className="lt-pc-copy"><strong>PC armada</strong><small>{isBuiltPc ? "Un renglón por componente" : "Activalo para cargar por componentes"}</small></span>
            </button>
          <button type="button" className={`lt-pc trade${tradeInTotal > 0n ? " on" : ""}`} onClick={openTradeIn} aria-haspopup="dialog">
            <span className="lt-trade-ico has-img" aria-hidden="true"><img src={swapIcon.src} alt="" width={30} height={30} /></span>
            <span className="lt-pc-copy"><strong>Productos del cliente</strong><small>{tradeInTotal > 0n ? `− ${formatArs(tradeInTotal)} a cuenta` : "Entrega algo como parte de pago"}</small></span>
          </button>
          {SHOW_REFERENCE_IMAGE ? (
          <button type="button" className={`lt-pc ref motion-ok ${refJob.job.status}${refImage ? " on" : ""}`} onClick={() => setRefOpen(true)} aria-haspopup="dialog" title={lines.length === 0 ? "Primero cargá productos: la imagen se arma con ellos" : undefined}>
            <span className="lt-trade-ico has-img" aria-hidden="true">{refJob.job.status === "generating" ? <span className="lt-refx-spin sm"><span className="lt-refx-spin-core" /></span> : refJob.job.status === "ready" ? "✓" : <img src={pcImageIcon.src} alt="" width={30} height={30} />}</span>
            <span className="lt-pc-copy"><strong>Imagen de referencia</strong><small>{refJob.job.status === "generating" ? "Generando en segundo plano…" : refJob.job.status === "ready" ? "Lista para revisar" : refImage ? "Incluida en el presupuesto y el PDF" : "Opcional · cómo quedaría la PC"}</small></span>
          </button>
          ) : null}
          <button type="button" className={`lt-pc wa${waCopy === "copied" ? " copied" : ""}${waCopy === "error" ? " failed" : ""}`} disabled={lines.length === 0} onClick={() => void copyWhatsappSummary()} title="Copia un resumen del presupuesto listo para pegar en WhatsApp">
            <span className="lt-trade-ico has-img" aria-hidden="true">
              <img src={wspIcon.src} alt="" width={30} height={30} />
            </span>
            <span className="lt-pc-copy"><strong>{waCopy === "copied" ? "¡Presupuesto copiado!" : waCopy === "error" ? "No se pudo copiar" : "Copiar para WhatsApp"}</strong><small>{waCopy === "copied" ? "Ya está como texto: pegalo en WhatsApp" : waCopy === "error" ? "El navegador bloqueó el portapapeles" : "Resumen listo para pegar"}</small></span>
          </button>
          <div className="lt-options">
          <label className={`wifi-note${wifiNote ? " on" : ""}`} title="El PDF ofrece una placa WiFi PCIe en un bloque naranja, sin sumarla al total">
            <input type="checkbox" checked={wifiNote} onChange={(e) => { wifiTouched.current = true; setWifiNote(e.target.checked); }} disabled={Boolean(busy) || webBusy} />
            <span>Agregar Nota de Placa Wifi</span>
            {wifiNote && hasWifi(lines.filter((l) => l.name.trim())) ? (
              <span className="wifi-note-hint">La PC ya trae WiFi: la nota no va a salir en el PDF.</span>
            ) : null}
          </label>

          <label className={`web-switch${webMode ? " on" : ""}`} title="Habilita el botón CREAR PRESUPUESTO WEB: productos publicados en la web a su precio de venta, con el costo de INVID, ELIT y NEW BYTES. Crear y descargar PDF sigue sacando el presupuesto común, sin armado, licencia ni garantía.">
            <input type="checkbox" role="switch" checked={webMode} onChange={(e) => setWebMode(e.target.checked)} disabled={Boolean(busy) || webBusy} />
            <span className="web-switch-track" aria-hidden="true"><span className="web-switch-thumb" /></span>
            <span className="web-switch-label">CREAR PRESUPUESTO WEB</span>
            {webMode ? (
              <span className="web-switch-hint">
                Habilita el botón CREAR PRESUPUESTO WEB: productos publicados en la web a su precio de venta, con el costo de INVID, ELIT y NEW BYTES. Crear y descargar PDF sigue sacando el presupuesto común, sin armado, licencia ni garantía.
              </span>
            ) : null}
          </label>
          </div>
          </div>

          {collections.length ? (
            <div className="lt-colls-groups" role="group" aria-label="Colecciones">
              <span className="lt-colls-title">Colecciones</span>
              {collectionGroups.map((g) => (
                <div key={g.key} className="lt-colls lt-colls-flat">
                  {g.label ? <span className="lt-colls-title">{g.label}:</span> : null}
                  {g.items.map((c) => (
                    <label key={c.id} className={`lt-coll-opt${collectionIds.includes(c.id) ? " on" : ""}`}>
                      <input type="checkbox" hidden checked={collectionIds.includes(c.id)} onChange={(e) => toggleCollection(c.id, e.target.checked)} />
                      <span className="lt-coll-mark" aria-hidden="true">{collectionIds.includes(c.id) ? "✓" : "+"}</span>
                      {c.icon ? `${c.icon} ` : ""}{c.name}
                    </label>
                  ))}
                </div>
              ))}
            </div>
          ) : null}

          {editing?.version?.webMeta ? (
            <WebQuoteAlerts version={editing.version} onCheck={() => void checkWebQuote()} checking={webChecking} />
          ) : null}
          <SourceBar providers={providers} sel={sel} error={providersError} />
          {browserOpen ? (
            <ProductBrowserModal items={browserItems} loading={nodo.loading || web.loading} query={query} sourceBar={<SourceBar providers={providers} sel={sel} error={providersError} />} onConfirm={addPicked} onClose={() => setBrowserOpen(false)} />
          ) : null}
          <div className="lt-search">
            <input
              ref={searchRef}
              className="lt-input lt-search-input"
              value={query}
              autoComplete="off"
              onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setSearchOpen(false)}
              onKeyDown={onSearchKey}
              placeholder={webMode ? "Buscar en la tienda…  (↑↓ Enter)" : isBuiltPc ? "PC armada: elegí el producto en cada componente" : "Buscar producto…  (↑↓ Enter)"}
              disabled={isBuiltPc && !webMode}
              aria-label="Buscar producto"
            />
            {(!isBuiltPc || webMode) && searchOpen && (query.trim() || ownHits.length) ? (
              <ul className="lt-results" role="listbox">
                <li className="pb-all" role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); setBrowserOpen(true); }}>
                  <span className="pb-viewall">⊞ VER TODOS</span>
                </li>
                {entries.map((en, i) => en.kind === "own" ? (
                  <li
                    key={en.p.id}
                    role="option"
                    aria-selected={i === active}
                    className={i === active ? "active" : ""}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => { e.preventDefault(); addProduct(en.p); }}
                  >
                    <span className="lt-res-name">{en.p.name}</span>
                    <span className="lt-res-price">{formatArs(en.p.salePriceCents)}</span>
                  </li>
                ) : en.kind === "web" ? (
                  <WebRow key={`w${en.w.id}`} r={en.w} active={i === active} onHover={() => setActive(i)} onPick={() => addWeb(en.w)} />
                ) : (
                  <NodoRow key={en.r.offerId} r={en.r} providers={providers} active={i === active} onHover={() => setActive(i)} onPick={() => addNodo(en.r)} />
                ))}
                <NodoNotes loading={nodo.loading || web.loading} error={nodo.error ?? web.error} query={query} hasOther={entries.length > 0} />
                {query.trim() && !webMode ? (
                  <li className="free" role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); startCreate(query.trim()); }}>
                    <span className="lt-res-name">+ Crear “{query.trim()}” como producto nuevo</span>
                  </li>
                ) : null}
              </ul>
            ) : null}
          </div>

          {recent.length && !isBuiltPc ? (
            <div className="lt-recents" aria-label="Productos recientes">
              <span className="lt-muted">Recientes</span>
              {recent.map((p) => (
                <button key={p.id} type="button" className="lt-chip" onClick={() => { addProduct(p); searchRef.current?.focus(); }} title={formatArs(p.salePriceCents)}>
                  + {p.name.length > 28 ? `${p.name.slice(0, 27)}…` : p.name}
                </button>
              ))}
            </div>
          ) : null}

          {lines.length === 0 && !isBuiltPc ? (
            <div className="lt-empty">Todavía no hay ítems. Buscá arriba, tocá un reciente o apretá <kbd>/</kbd> para empezar.</div>
          ) : (
            <div className={`lt-lines${isBuiltPc ? " pc" : ""}`}>
              <div className="lt-line head">
                <span>Producto</span><span>Cant.</span><span>Costo</span><span>Margen %</span><span>Venta</span><span>IVA</span><span className="r">Total</span><span />
              </div>
              {isBuiltPc ? (
                <>
                  {pcLines.map((pc) => {
                    const rows = lines.filter((l) => l.lineId === pc.id);
                    return (
                      <div className="lt-comp" key={pc.id}>
                        <div className="lt-comp-name">{pc.name}</div>
                        {rows.map(renderLine)}
                        {rows.length === 0 ? (
                          <SlotPicker
                            products={products}
                            preferLineId={pc.id}
                            providers={providers}
                            sel={sel}
                            onPick={(p) => addProduct(p, pc.id)}
                            onPickNodo={(r) => addNodo(r, pc.id)}
                            onPickWeb={(r) => addWeb(r, pc.id)}
                            onCreate={(n) => startCreate(n, pc.id)}
                          />
                        ) : null}
                      </div>
                    );
                  })}
                  {extras.length ? <div className="lt-comp"><div className="lt-comp-name">Extras</div>{extras.map(renderLine)}</div> : null}
                </>
              ) : (
                <div className="lt-comp"><div className="lt-comp-name">Productos</div>{lines.map(renderLine)}</div>
              )}
            </div>
          )}
        </div>

        <div className="lt-foot">
          {lines.length ? (
            <div className="lt-tools">
              <div className="lt-tool">
                <span>Margen</span>
                <input className="lt-cell num" inputMode="decimal" value={bulkMarkup} onChange={(e) => setBulkMarkup(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && bulkMarkup.trim()) { e.preventDefault(); setLines((c) => c.map((l) => applyDraftMarkup(l, bulkMarkup.trim()))); } }}
                  placeholder="% margen" aria-label="Margen general" />
                <button type="button" className="lt-btn ghost sm" disabled={!bulkMarkup.trim()} onClick={() => setLines((c) => c.map((l) => applyDraftMarkup(l, bulkMarkup.trim())))}>Aplicar</button>
              </div>
              <div className="lt-tool">
                <span>Redondeo</span>
                {ROUND_STEPS.map((st) => (
                  <button key={st} type="button" className={`lt-chip${roundStep === st ? " on" : ""}`} onClick={() => setRoundStep(roundStep === st ? "" : st)}>$ {Number(st).toLocaleString("es-AR")}</button>
                ))}
                <button type="button" className="lt-btn ghost sm" disabled={!roundStep} onClick={applyRounding}>Aplicar</button>
              </div>
            </div>
          ) : null}
          <div className="lt-foot-main">
            <div className="lt-total">
              <span>{tradeInTotal > 0n ? "A pagar" : "Total"}</span>
              <strong>{formatArs(net)}</strong>
              <button type="button" className="lt-total-edit" onClick={openTotalEdit} title="Modificar a mano el total de la venta" aria-label="Modificar el total de la venta">✎</button>
              {tradeInTotal > 0n ? <small className="lt-total-sub">({formatArs(total)} − {formatArs(tradeInTotal)})</small> : null}
              {lines.length ? <small className="lt-total-meta"><span className="lt-cost">Costo {formatArs(cost)}</span> · <span className="lt-gain">Ganancia {formatArs(total - cost)}</span></small> : null}
            </div>
            <span className="lt-spacer" />
            <button type="button" className="lt-textlink tone-blue" disabled={!ready} onClick={startFormal} title="Presupuesto formal para empresas: a nombre de una empresa, con precio unitario y sin los textos de la tienda">
              {busy === "FORMAL" ? "Generando…" : "Presupuesto Formal"}
            </button>
            <button type="button" className="lt-textlink tone-amber" disabled={!ready} onClick={startDetailed}>
              {busy === "DETALLADO" ? "Generando…" : "PDF detallado"}
            </button>
            {webMode ? (
              <button type="button" className="btn-web" disabled={!ready || webBusy} onClick={openWebQuote} title="Crea un presupuesto nuevo con los precios de la tienda, el costo de INVID / ELIT / NEW BYTES, el armado y los extras a elección">
                {webBusy ? "Buscando precios web…" : "CREAR PRESUPUESTO WEB"}
              </button>
            ) : null}
            <button type="button" className="lt-btn" disabled={!ready} onClick={() => void submit("SIMPLE")}>
              {busy === "SIMPLE" ? "Generando…" : editing ? "Guardar y descargar PDF" : "Crear y descargar PDF"}
            </button>
          </div>
        </div>
      </section>

      {waCopy !== "idle" ? (
        <div className={`tgs-toast${waCopy === "error" ? " bad" : ""}`} role="status" aria-live="polite">
          <span className="tgs-toast-ico" aria-hidden="true">{waCopy === "copied" ? "✓" : "!"}</span>
          <span>{waCopy === "copied" ? "Presupuesto copiado como texto" : "No se pudo copiar el presupuesto"}</span>
        </div>
      ) : null}

      <QuoteChatBubble context={chatContext} hasItems={chatContext !== ""} />

      <WebQuoteModal
        open={webOpen}
        busy={webBusy}
        components={(webSource?.lines ?? lines).filter((line) => !isExtraLine(line.name)).map((line) => ({ name: line.name, quantity: line.quantity, saleArs: line.saleArs }))}
        onClose={() => { if (!webBusy) { setWebOpen(false); setWebSource(null); } }}
        onConfirm={applyWebQuote}
      />

      <LiteQuoteList
        refreshKey={refreshKey}
        editingId={editing?.id ?? null}
        onEdit={(q) => void startEdit(q)}
        onDeleted={(q) => { if (editing?.id === q.id) resetForm(); setNotice(`${q.visibleNumber} eliminado.`); }}
        onDuplicated={(copy) => { void startEdit(copy).then(() => setNotice(`Duplicado como ${copy.visibleNumber}: ahora estás editando la copia. «Restaurar al original» la deja como el presupuesto del que salió.`)); }}
        onWeb={openWebFromPanel}
      />
    </div>
  );
}
