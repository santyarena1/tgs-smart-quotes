"use client";

import { Fragment, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, downloadAuthenticated } from "../lib/api";
import {
  bpsToPct,
  centsToInput,
  displayArs,
  formatArs,
  formatBps,
  lineTotalCents,
  parseArsToCents,
  pctToBps,
  roundCentsToPesosStep,
  saleFromCostAndPct,
} from "../lib/money";
import {applyDraftCost, applyDraftMarkup, applyDraftSale, itemPricePayload, retargetSaleLines, sellsBelowCost} from "../lib/quote-item-pricing";
import {LiteFinancing} from "../lite/LiteFinancing";
import {pricingFromCatalog, pricingFromWeb} from "../lib/acustock-cost";
import {DEFAULT_IVA_PCT, fetchIvaSuggestion, isValidIvaPct, ivaBpsFromPct, ivaPctFromBps, IVA_PRESETS, teachIva} from "../lib/iva";
import {KINDS, KIND_LABEL, madeKinds, quoteKind, type PdfKind as QuoteKind} from "../lib/quote-kinds";
import {LiteReferenceBubble, LiteReferenceModal, type ReferenceImage} from "../lite/LiteReferenceImage";
import {newTradeIn, TradeInModal, tradeInCents, type TradeIn} from "../lite/TradeInModal";
import swapIcon from "../lite/icons/swap.png";
import wspIcon from "../lite/icons/wsp.webp";
import {suggestReferenceStyle, useReferenceImageJob, type ReferenceStyle} from "../lite/useReferenceImageJob";
import type {
  Collection,
  Combo,
  CompanySettings,
  Customer,
  FinancingPlan,
  PcLine,
  Product,
  Quote,
  QuoteFromRequestSeed,
  QuotePdfRow,
  QuoteRequest,
  QuoteState,
  QuoteVersion,
  TimelineEvent,
} from "../lib/types";
import { useSuite } from "./SuiteContext";
import { hasWifi, isExtraLine, wifiOverrides } from "../lib/web-quote";
import { WebQuoteModal, type WebPick, type WebQuoteApply } from "./WebQuoteModal";
import { WebQuoteAlerts, WebQuoteWarning } from "./WebQuoteWarning";
import { providerColor, useNodoProviders, useNodoSearch, useSourceSelection, useWebSearch, WEB_COLOR, type NodoResult, type WebResult } from "../lib/nodo";
import { SourceBar } from "./SourceBar";
import { ProductBrowserModal, type BrowserItem } from "./ProductBrowserModal";
import { OriginTag, type ItemSource } from "./OriginTag";
import { ReplaceProductModal, type ReplacePick } from "./ReplaceProductModal";
import { LiteNewProduct } from "../lite/LiteNewProduct";
import { copyInsteadNotice } from "../lib/collection-protection";
import { currentProtectedCollections } from "../lib/collection-protection-api";
import { AcustockPcPanel } from "./AcustockPcPanel";
import { CustomerEditorModal } from "./CustomerEditorModal";
import { providerLogo, WEB_LOGO } from "../lib/nodo-logos";
import { getActiveVersion, getQuoteItems } from "../lib/types";
import {
  Alert,
  Checkbox,
  Drawer,
  EmptyState,
  Field,
  Loading,
  Modal,
  MoneyInput,
  PageHeader,
  Pill,
  SearchInput,
  Stat,
  StatStrip,
  Tone,
  errorMessage,
  useKeyboardNav,
} from "./shared";

type ItemDraft = {
  key: string;
  productId: string;
  name: string;
  lineId: string;
  quantity: string;
  costArs: string;
  markupPct: string;
  saleArs: string;
  observation: string;
  priceMode: "markup" | "sale";
  /** De dónde salió (distribuidor o web). Solo se muestra al armar: no se guarda ni va al PDF. */
  source?: ItemSource;
  /** IVA incluido en el precio, en %. Lo informa NODO o lo sugiere la memoria por categoría; se puede cambiar. */
  ivaPct: string;
  /** true = sugerido automáticamente (la memoria todavía puede corregirlo); false = lo eligió el usuario o lo informó NODO. */
  ivaAuto: boolean;
  /** Foto del producto: sirve para la imagen de referencia de la PC. */
  imageUrl?: string | null;
  /** Producto de la tienda elegido en el buscador: el Presupuesto Web lo usa directo y lo revalida a los 2 días. */
  web?: WebPick | null;
  /** Escrito a mano en esta sesión. El Presupuesto Web no lo busca en la tienda y deja su precio. */
  manual?: boolean;
};

/** Borradores guardados antes del IVA por ítem no traen el campo. */
const ivaOf = (item: Pick<ItemDraft, "ivaPct">): string => item.ivaPct ?? DEFAULT_IVA_PCT;

type CatalogPickerItem = {
  mpn: string;
  title: string;
  /** Venta web de AcuStock (no es costo). */
  priceCents: string;
  /** Costo real con IVA de AcuStock; null/ausente = no se conoce (hay que cargarlo). */
  costCents?: string | null;
  ivaBps?: number | null;
  salePriceCents: string | null;
  stockQuantity: number;
  availability: string;
  brand: string | null;
  productType: string | null;
  imageUrl: string | null;
};

type BrowserPick =
  | { kind: "own"; p: Product }
  | { kind: "catalog"; c: CatalogPickerItem }
  | { kind: "web"; w: WebResult }
  | { kind: "nodo"; r: NodoResult };

type CatalogPickerResponse = {
  items: CatalogPickerItem[];
  total: number;
};

type QuoteLocalDraft = {
  items: ItemDraft[];
  internalName: string;
  customerId: string;
  requestId: string;
  isBuiltPc: boolean;
  observation: string;
};

/** Porcentajes de ganancia habituales: aparecen en el desplegable de cada línea y del margen general (igual se puede escribir otro). */
const MARKUP_PRESETS = ["10", "15", "20", "25", "30", "35", "40", "45", "50", "60"];

const quoteDraftKey = (id: string | null) => `tgs-quote-draft-${id ?? "new"}`;

function readQuoteDraft(key: string): QuoteLocalDraft | null {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (!parsed || typeof parsed !== "object") return null;
    const draft = parsed as Partial<QuoteLocalDraft>;
    if (
      typeof draft.internalName !== "string" ||
      typeof draft.customerId !== "string" ||
      typeof draft.requestId !== "string" ||
      typeof draft.isBuiltPc !== "boolean" ||
      typeof draft.observation !== "string" ||
      !Array.isArray(draft.items)
    ) return null;
    const validItems = draft.items.every((item: unknown) => {
      if (!item || typeof item !== "object") return false;
      const row = item as Partial<ItemDraft>;
      return (
        typeof row.key === "string" &&
        typeof row.productId === "string" &&
        typeof row.name === "string" &&
        typeof row.lineId === "string" &&
        typeof row.quantity === "string" &&
        typeof row.costArs === "string" &&
        typeof row.markupPct === "string" &&
        typeof row.saleArs === "string" &&
        typeof row.observation === "string" &&
        (row.priceMode === "markup" || row.priceMode === "sale")
      );
    });
    return validItems ? (draft as QuoteLocalDraft) : null;
  } catch {
    return null;
  }
}

function removeQuoteDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // El guardado remoto no debe fallar si el navegador bloquea localStorage.
  }
}

type QuoteSort = "created-desc" | "created-asc" | "price-asc" | "price-desc";

const QUOTE_FILTERS_KEY = "tgs.quotes.filters.v1";
const QUOTE_SORTS: { value: QuoteSort; label: string }[] = [
  { value: "created-desc", label: "Más nuevos" },
  { value: "created-asc", label: "Más viejos" },
  { value: "price-asc", label: "Precio: menor a mayor" },
  { value: "price-desc", label: "Precio: mayor a menor" },
];

const blankItem = (): ItemDraft => ({
  key: crypto.randomUUID(),
  productId: "",
  name: "",
  lineId: "",
  quantity: "1",
  costArs: "",
  markupPct: "25",
  saleArs: "",
  observation: "",
  priceMode: "markup",
  ivaPct: DEFAULT_IVA_PCT,
  ivaAuto: true,
});

function isSlotEmpty(item: ItemDraft): boolean {
  return !item.productId && !item.name.trim() && !item.costArs.trim();
}

function emptyLineSlot(lineId: string): ItemDraft {
  return { ...blankItem(), lineId };
}

function itemFromProduct(p: Product, quantity = "1", lineId = ""): ItemDraft {
  return {
    key: crypto.randomUUID(),
    productId: p.id,
    name: p.name,
    lineId: lineId || p.defaultLineId || "",
    quantity,
    costArs: centsToInput(p.costCents),
    markupPct: bpsToPct(p.markupBps),
    saleArs: centsToInput(p.salePriceCents),
    observation: "",
    priceMode: "markup",
    ivaPct: p.ivaBps != null ? ivaPctFromBps(p.ivaBps) : DEFAULT_IVA_PCT,
    ivaAuto: p.ivaBps == null,
  };
}

/** Catálogo AcuStock: costo real de AcuStock y venta web como venta sugerida (ver lib/acustock-cost). Sin costo, queda vacío. */
function itemFromCatalog(p: CatalogPickerItem, lineId = ""): ItemDraft {
  const { missingCost: _missing, ...price } = pricingFromCatalog(p);
  return {
    key: crypto.randomUUID(),
    productId: "",
    name: p.title,
    lineId,
    quantity: "1",
    observation: "",
    ivaPct: DEFAULT_IVA_PCT,
    ivaAuto: true,
    ...price,
    imageUrl: p.imageUrl ?? null,
  };
}

/**
 * Una fila por cada línea PC (vacía o con producto) + extras.
 * Las vacías se ven en el editor; no se envían al guardar/PDF.
 */
function buildPcSlots(
  lines: PcLine[],
  existing: ItemDraft[],
  productById: Map<string, Product>,
): ItemDraft[] {
  if (!lines.length) return existing.filter((i) => !isSlotEmpty(i));

  const used = new Set<string>();
  const result: ItemDraft[] = [];

  for (const line of lines) {
    const tagged = existing.filter(
      (i) => !used.has(i.key) && !isSlotEmpty(i) && i.lineId === line.id,
    );
    if (tagged.length) {
      for (const item of tagged) {
        used.add(item.key);
        result.push({ ...item, lineId: line.id });
      }
      continue;
    }

    const byDefault = existing.filter((i) => {
      if (used.has(i.key) || isSlotEmpty(i) || i.lineId) return false;
      const product = i.productId ? productById.get(i.productId) : undefined;
      return product?.defaultLineId === line.id;
    });
    if (byDefault.length) {
      for (const item of byDefault) {
        used.add(item.key);
        result.push({ ...item, lineId: line.id });
      }
      continue;
    }

    const keepEmpty = existing.find(
      (i) => !used.has(i.key) && isSlotEmpty(i) && i.lineId === line.id,
    );
    if (keepEmpty) {
      used.add(keepEmpty.key);
      result.push({ ...keepEmpty, lineId: line.id });
    } else {
      result.push(emptyLineSlot(line.id));
    }
  }

  for (const item of existing) {
    if (used.has(item.key) || isSlotEmpty(item)) continue;
    result.push(item);
  }

  return result;
}

const QUOTE_STATES: QuoteState[] = [
  "BORRADOR",
  "ENVIADO",
  "ACEPTADO",
  "RECHAZADO",
  "REEMPLAZADO",
  "NO_CONCRETADO",
];

const STATE_TONE: Record<QuoteState, Tone> = {
  BORRADOR: "warn",
  ENVIADO: "info",
  ACEPTADO: "ok",
  RECHAZADO: "bad",
  REEMPLAZADO: "neutral",
  NO_CONCRETADO: "neutral",
};

const STATE_LABEL: Record<QuoteState, string> = {
  BORRADOR: "Borrador",
  ENVIADO: "Enviado",
  ACEPTADO: "Aceptado",
  RECHAZADO: "Rechazado",
  REEMPLAZADO: "Reemplazado",
  NO_CONCRETADO: "No concretado",
};

/** Tipo de PDF según el botón de submit que disparó el formulario (por defecto, simple). */
function pdfKindFromSubmit(e: FormEvent): "SIMPLE" | "DETALLADO" | "FORMAL" {
  const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
  const kind = submitter?.dataset.pdfKind;
  return kind === "DETALLADO" || kind === "FORMAL" ? kind : "SIMPLE";
}

function filledItems(items: ItemDraft[]): ItemDraft[] {
  return items.filter((item) => !isSlotEmpty(item));
}

function itemsToPayload(items: ItemDraft[]) {
  return filledItems(items).map((item, position) => {
    const base = {
      productId: item.productId || null,
      name: item.name.trim(),
      lineId: item.lineId || null,
      quantity: Number(item.quantity),
      costCents: parseArsToCents(item.costArs),
      position,
      observation: item.observation.trim() || null,
      ivaBps: ivaBpsFromPct(ivaOf(item)),
    };
    return { ...base, ...itemPricePayload(item) };
  });
}

function validateItems(items: ItemDraft[]): string | null {
  const rows = filledItems(items);
  if (rows.length === 0) return "Agregá al menos un producto al presupuesto.";
  for (const [index, item] of rows.entries()) {
    if (!item.name.trim()) return `El ítem ${index + 1} necesita un nombre.`;
    if (!item.costArs.trim()) return `El ítem ${index + 1} necesita un costo.`;
    if (!Number(item.quantity) || Number(item.quantity) < 1) {
      return `El ítem ${index + 1} necesita una cantidad válida.`;
    }
    if (!isValidIvaPct(ivaOf(item))) return `Revisá el IVA del ítem ${index + 1}.`;
    try {
      parseArsToCents(item.costArs);
      if (item.priceMode === "sale") parseArsToCents(item.saleArs);
      else pctToBps(item.markupPct);
    } catch {
      return `Revisá los importes del ítem ${index + 1}.`;
    }
  }
  return null;
}

type CatalogData = [Customer[], Product[], QuoteRequest[], Collection[], Combo[], PcLine[], { items: { id: string; name: string }[] }, FinancingPlan[], CompanySettings | null];
/** Catálogos de la última visita a Presupuestos (vive mientras la pestaña esté abierta). */
let catalogCache: CatalogData | null = null;

export function QuotesView({
  initialSelectedId = null,
  onInitialSelectedConsumed,
  onlyFamilyIds,
  embedded = false,
}: {
  initialSelectedId?: string | null;
  onInitialSelectedConsumed?: () => void;
  /** Si viene, la lista se limita a esos presupuestos (vista de una colección). */
  onlyFamilyIds?: readonly string[];
  /** Sin encabezado ni totales de la pantalla Presupuestos: va embebido en otra vista. */
  embedded?: boolean;
} = {}) {
  const { quoteSeed: seedFromRequest, consumeQuoteSeed: onSeedConsumed } = useSuite();
  const [list, setList] = useState<Quote[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [pcLines, setPcLines] = useState<PcLine[]>([]);
  const [requests, setRequests] = useState<QuoteRequest[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  /** Ítem que se está cambiando por otro (botón Cambiar) y producto del catálogo que se edita en la base (botón Editar producto). */
  const [replaceTarget, setReplaceTarget] = useState<string | null>(null);
  const [editProductTarget, setEditProductTarget] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [webOpen, setWebOpen] = useState(false);
  /** Ítems de otro presupuesto (vista previa de versión); null = los del editor. */
  const [webSource, setWebSource] = useState<{ items: ItemDraft[]; name: string; customerId: string } | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Quote | null>(null);
  /** «PC en AcuStock» (con la clave de escritura cargada): crear o actualizar la PC armada de este presupuesto. */
  const [acustockWrite, setAcustockWrite] = useState(false);
  const [acustockPcOpen, setAcustockPcOpen] = useState(false);
  useEffect(() => {
    void api<{ writeConfigured: boolean }>("/acustock/pcs").then((r) => setAcustockWrite(r.writeConfigured)).catch(() => setAcustockWrite(false));
  }, []);

  const [internalName, setInternalName] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [requestId, setRequestId] = useState("");
  const [isBuiltPc, setIsBuiltPc] = useState(false);
  /** Combo para la tienda (BLOCK-10): se guarda como kind=COMBO en la familia. */
  const [isCombo, setIsCombo] = useState(false);
  const [observation, setObservation] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [editorDraftKey, setEditorDraftKey] = useState<string | null>(null);
  const [draftRecovered, setDraftRecovered] = useState(false);
  const draftFallbackRef = useRef<QuoteLocalDraft | null>(null);
  const draftBaselineRef = useRef("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  /** Campo de la fila en edición que recibe el foco (el que se clickeó). */
  const [editField, setEditField] = useState<"name" | "quantity" | "cost" | "markup" | "sale" | null>(null);
  const [retargetArs, setRetargetArs] = useState("");
  const [totalEditOpen, setTotalEditOpen] = useState(false);
  const [totalEditValue, setTotalEditValue] = useState("");
  const [finPlans, setFinPlans] = useState<FinancingPlan[]>([]);
  const [listInterestBps, setListInterestBps] = useState(0);
  const [finLoaded, setFinLoaded] = useState(false);
  const [hideFinancing, setHideFinancing] = useState(() => {
    try {
      return window.localStorage.getItem("tgs.suite.hideFinancing") === "1";
    } catch {
      return false;
    }
  });
  /** Margen general: se aplica a todos los ítems con un click. Se elige del desplegable o se escribe. */
  const [globalMarkupPct, setGlobalMarkupPct] = useState("");
  const [roundStepPesos, setRoundStepPesos] = useState<"" | "100" | "500" | "1000" | "5000">("");
  const [filter, setFilter] = useState("");
  const [stateFilter, setStateFilter] = useState<QuoteState | "">("");
  const [branchFilter, setBranchFilter] = useState("");
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [sort, setSort] = useState<QuoteSort>("created-desc");
  const [filtersReady, setFiltersReady] = useState(Boolean(embedded || onlyFamilyIds));
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [, setPdfs] = useState<QuotePdfRow[]>([]);
  const [pdfBusy, setPdfBusy] = useState<"SIMPLE" | "DETALLADO" | "FORMAL" | null>(null);
  // Filtro por tipo de PDF generado (Normal / Detallado / Formal).
  const [kindFilter, setKindFilter] = useState<QuoteKind | "">("");
  // Imagen de referencia de la PC (opcional): la generación corre en segundo plano y un globo avisa el estado.
  const refJob = useReferenceImageJob();
  const [refImage, setRefImage] = useState<ReferenceImage | null>(null);
  const [tradeIns, setTradeIns] = useState<TradeIn[]>([]);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [tradeShowValues, setTradeShowValues] = useState(true);
  const [waCopy, setWaCopy] = useState<"idle" | "copied" | "error">("idle");
  const [refSavedKey, setRefSavedKey] = useState<string | null>(null);
  const [refOpen, setRefOpen] = useState(false);
  // Si el usuario tocó la imagen (la incluyó o la quitó) y todavía no se guardó, recargar el detalle no la pisa.
  const refDirtyRef = useRef(false);
  const refQuoteIdRef = useRef<string | null>(null);
  const lastDetailIdRef = useRef<string | null>(null);
  /** Alta de la empresa cliente cuando se pide un presupuesto formal sin una empresa elegida. */
  const [formalCompanyOpen, setFormalCompanyOpen] = useState(false);
  const [similar, setSimilar] = useState<
    { familyId: string; visibleNumber: string; internalName: string; score: number }[]
  >([]);
  const [habitual, setHabitual] = useState<
    {
      productId: string | null;
      name: string;
      lineId?: string | null;
      support: number;
      sampleSize: number;
    }[]
  >([]);
  const [sideLoading, setSideLoading] = useState(false);
  const [openedAsNewVersion, setOpenedAsNewVersion] = useState(false);
  const [versionEditQuote, setVersionEditQuote] = useState<Quote | null>(null);
  const [versionReason, setVersionReason] = useState("");
  const [saveReason, setSaveReason] = useState("");
  const [historyQuote, setHistoryQuote] = useState<Quote | null>(null);
  const [previewVersion, setPreviewVersion] = useState<QuoteVersion | null>(null);
  const [previewFamilyId, setPreviewFamilyId] = useState<string | null>(null);

  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [catalogPickerMatches, setCatalogPickerMatches] = useState<CatalogPickerItem[]>([]);
  const [catalogPickerLoading, setCatalogPickerLoading] = useState(false);
  /** Fuentes de búsqueda: productos propios (sistema y AcuStock) y los distribuidores de NODO que estén prendidos. */
  const { providers: nodoProviders, error: nodoProvidersError, setEnabled: setNodoProvidersEnabled } = useNodoProviders();
  /** Modo "CREAR PRESUPUESTO WEB": el buscador solo trae productos publicados en la web, con su precio de venta. */
  const [webMode, setWebMode] = useState(false);
  // El modo web vale para el presupuesto que se está mirando: al cerrar el cajón se apaga.
  useEffect(() => {
    if (!drawerOpen) setWebMode(false);
  }, [drawerOpen]);
  /** Nota de placa WiFi: el PDF ofrece la placa en un bloque naranja (no suma al total), salvo que la PC ya traiga WiFi. */
  const [wifiNote, setWifiNote] = useState(true);
  useEffect(() => {
    if (!drawerOpen) setWifiNote(false);
  }, [drawerOpen]);
  // La nota solo corresponde a una PC armada sin WiFi: arranca apagada si no es PC armada y se apaga sola si algún ítem ya trae WiFi.
  const itemsHaveWifi = hasWifi(filledItems(items));
  useEffect(() => {
    if (itemsHaveWifi) setWifiNote(false);
  }, [itemsHaveWifi]);
  const selBase = useSourceSelection(nodoProviders, setNodoProvidersEnabled);
  // Presupuesto Web: busca en el catálogo de AcuStock (costo real y venta web) y en la tienda web.
  const sel = webMode ? { ...selBase, own: false, acustock: true, web: true, activeIds: [] as typeof selBase.activeIds } : selBase;
  const nodo = useNodoSearch(pickerQuery, sel.activeIds, nodoProviders.length);
  const nodoWanted = sel.activeIds.length > 0 && pickerQuery.trim().length >= 2;
  const web = useWebSearch(pickerQuery, sel.web);
  const webWanted = sel.web && pickerQuery.trim().length >= 2;
  /** Línea PC a la que se está agregando/cambiando producto (opcional). */
  const [pickingLineId, setPickingLineId] = useState<string | null>(null);
  /** Si hay key, se reemplaza ese ítem; si no, se agrega uno nuevo en la línea. */
  const [replaceItemKey, setReplaceItemKey] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const pickerInputRef = useRef<HTMLInputElement | null>(null);
  const initialOpenRef = useRef<string | null>(null);

  const [newProdOpen, setNewProdOpen] = useState(false);
  const [newProd, setNewProd] = useState({ name: "", costArs: "", markupPct: "25" });
  const [creatingProd, setCreatingProd] = useState(false);

  const familyFilterKey = onlyFamilyIds?.join(",") ?? "";

  // Filtros del listado principal: se restauran al recargar la página (sessionStorage).
  useEffect(() => {
    if (embedded || onlyFamilyIds) return;
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(QUOTE_FILTERS_KEY) ?? "null") as {
        filter?: unknown;
        stateFilter?: unknown;
        branchFilter?: unknown;
        sort?: unknown;
      } | null;
      if (saved) {
        if (typeof saved.filter === "string") setFilter(saved.filter);
        if (typeof saved.stateFilter === "string" && (QUOTE_STATES as readonly string[]).includes(saved.stateFilter)) {
          setStateFilter(saved.stateFilter as QuoteState);
        }
        if (typeof saved.branchFilter === "string") setBranchFilter(saved.branchFilter);
        if (typeof saved.sort === "string" && QUOTE_SORTS.some((option) => option.value === saved.sort)) {
          setSort(saved.sort as QuoteSort);
        }
      }
    } catch {
      /* sin storage o JSON inválido: se usan los valores por defecto */
    }
    setFiltersReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!filtersReady || embedded || onlyFamilyIds) return;
    try {
      window.sessionStorage.setItem(
        QUOTE_FILTERS_KEY,
        JSON.stringify({ filter, stateFilter, branchFilter, sort }),
      );
    } catch {
      /* sin storage: no se persiste */
    }
  }, [filtersReady, embedded, onlyFamilyIds, filter, stateFilter, branchFilter, sort]);

  function clearFilters() {
    setFilter("");
    setStateFilter("");
    setBranchFilter("");
    setSort("created-desc");
  }

  const catalogsReadyRef = useRef(false);
  const sideSeqRef = useRef(0);

  const loadCatalogs = useCallback(async () => {
    // Lo último descargado se muestra al instante (al volver a Presupuestos no se espera de nuevo)
    // y se refresca en segundo plano con lo nuevo.
    if (catalogCache) applyCatalogs(catalogCache);
    const fresh: CatalogData = await Promise.all([
      api<Customer[]>("/customers").catch(() => [] as Customer[]),
      api<Product[]>("/products").catch(() => [] as Product[]),
      api<QuoteRequest[]>("/requests").catch(() => [] as QuoteRequest[]),
      api<Collection[]>("/collections").catch(() => [] as Collection[]),
      api<Combo[]>("/combos").catch(() => [] as Combo[]),
      api<PcLine[]>("/pc-lines").catch(() => [] as PcLine[]),
      api<{ items: { id: string; name: string }[] }>("/branches").catch(() => ({ items: [] })),
      api<FinancingPlan[]>("/financing").catch(() => [] as FinancingPlan[]),
      api<CompanySettings>("/settings/company").catch(() => null),
    ]);
    catalogCache = fresh;
    applyCatalogs(fresh);
    catalogsReadyRef.current = true;
  }, []);

  function applyCatalogs([custs, prods, reqs, cols, comboRows, lines, branchRows, plans, company]: CatalogData) {
    setCustomers(custs);
    setProducts(prods.filter((p) => p.active));
    setCombos(comboRows.filter((c) => c.active && c.items.length > 0));
    setPcLines([...lines].filter((l) => l.active).sort((a, b) => a.sortOrder - b.sortOrder));
    setRequests(reqs);
    setCollections(cols.filter((c) => !c.archived));
    setBranches(branchRows.items ?? []);
    setFinPlans(plans.filter((p) => p.active).sort((a, b) => a.sortOrder - b.sortOrder));
    setListInterestBps(company?.listInterestBps ?? 0);
    setFinLoaded(true);
  }

  const loadQuotes = useCallback(async () => {
    const familyIds = familyFilterKey ? familyFilterKey.split(",").filter(Boolean) : [];
    const quotesPayload = embedded || familyFilterKey
      ? familyIds.length
        ? await Promise.all(familyIds.map((id) => api<Quote>(`/quotes/${id}`).catch(() => null))).then(
            (rows) => rows.filter((row): row is Quote => Boolean(row)),
          )
        : ([] as Quote[])
      : await api<{ items: Quote[] } | Quote[]>("/quotes/search", {
          query: {
            q: filter.trim() || undefined,
            state: stateFilter || undefined,
            branchId: branchFilter || undefined,
            pdfKind: kindFilter || undefined,
            page: 1,
            pageSize: 100,
            sort: "lastActivityAt",
            order: "desc",
          },
        });
    const quotes = Array.isArray(quotesPayload) ? quotesPayload : (quotesPayload.items ?? []);
    setList(quotes);
  }, [embedded, familyFilterKey, familyFilterKey || embedded ? "" : filter, familyFilterKey || embedded ? "" : stateFilter, familyFilterKey || embedded ? "" : branchFilter, familyFilterKey || embedded ? "" : kindFilter]);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    // La lista sale apenas llegan los presupuestos; productos, clientes y demás catálogos (que pueden
    // ser miles) terminan de bajar en segundo plano y no frenan la pantalla.
    const catalogs = loadCatalogs().catch(() => undefined);
    try {
      await loadQuotes();
    } catch (err) {
      setError(errorMessage(err));
      setList([]);
    } finally {
      setLoading(false);
    }
    await catalogs;
  }, [loadCatalogs, loadQuotes]);

  const refreshQuotes = useCallback(async () => {
    setError(null);
    try {
      await loadQuotes();
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [loadQuotes]);

  useEffect(() => {
    if (!filtersReady) return;
    const handle = window.setTimeout(() => {
      if (!catalogsReadyRef.current) void loadList();
      else void refreshQuotes();
    }, 250);
    return () => window.clearTimeout(handle);
  }, [loadList, refreshQuotes, filtersReady]);

  useEffect(() => {
    if (!initialSelectedId || initialOpenRef.current === initialSelectedId) return;
    initialOpenRef.current = initialSelectedId;
    void openQuote(initialSelectedId).finally(() => onInitialSelectedConsumed?.());
  }, [initialSelectedId]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element).closest?.(".pb-overlay")) return;
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
        setPickingLineId(null);
        setReplaceItemKey(null);
      }
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [pickerOpen]);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const lineById = useMemo(
    () => new Map(pcLines.map((l) => [l.id, l])),
    [pcLines],
  );

  const applyDetail = useCallback(
    (quote: Quote, restoreLocalDraft = true) => {
      setDetail(quote);
      setSelectedId(quote.id);
      if (lastDetailIdRef.current !== quote.id) refJob.discard();
      lastDetailIdRef.current = quote.id;
      if (!(refDirtyRef.current && refQuoteIdRef.current === quote.id)) {
        refDirtyRef.current = false;
        setRefImage(quote.referenceImageUrl && quote.referenceImageKey ? { url: quote.referenceImageUrl, key: quote.referenceImageKey } : null);
        setRefSavedKey(quote.referenceImageKey ?? null);
      }
      const savedTrade = getActiveVersion(quote)?.tradeIns;
      setTradeIns(savedTrade?.items.map((i) => ({ key: crypto.randomUUID(), name: i.name, valueArs: centsToInput(i.valueCents) })) ?? []);
      setTradeShowValues(savedTrade?.showValues ?? true);
      setWifiNote(getActiveVersion(quote)?.pdfOverrides?.offerWifi === "MOSTRAR");
      setCollectionIds(
        (quote.collections ?? [])
          .map((row) => row.collectionId ?? row.collection?.id ?? "")
          .filter(Boolean),
      );
      const version = getActiveVersion(quote);
      const mapped = getQuoteItems(quote).map((item) => ({
        key: crypto.randomUUID(),
        productId: item.productId ?? "",
        name: item.name,
        lineId: item.lineId ?? "",
        quantity: String(item.quantity),
        costArs: centsToInput(item.costCents),
        markupPct: bpsToPct(item.markupBps),
        saleArs: centsToInput(item.salePriceCents ?? "0"),
        observation: item.observation ?? "",
        // El precio guardado manda al reabrir: en modo "markup" el editor
        // recalculaba la venta desde un % truncado y un precio redondeado o
        // ajustado al total volvía cambiado. Editar el costo sí recalcula la
        // venta y deja el margen (applyDraftCost).
        priceMode: "sale" as const,
        ivaPct: item.ivaBps != null ? ivaPctFromBps(item.ivaBps) : DEFAULT_IVA_PCT,
        ivaAuto: item.ivaBps == null,
      }));
      const fallback: QuoteLocalDraft = {
        internalName: quote.internalName,
        customerId: quote.customerId ?? "",
        requestId: quote.requestId ?? "",
        isBuiltPc: quote.isBuiltPc,
        observation: version?.publicObservation ?? "",
        items: quote.isBuiltPc && pcLines.length
          ? buildPcSlots(pcLines, mapped, productById)
          : mapped.filter((i) => !isSlotEmpty(i)),
      };
      const key = quoteDraftKey(quote.id);
      const baseline = JSON.stringify(fallback);
      const stored = restoreLocalDraft ? readQuoteDraft(key) : null;
      const recovered = stored && JSON.stringify(stored) !== baseline ? stored : null;
      if (stored && !recovered) removeQuoteDraft(key);
      const form = recovered ?? fallback;
      // El borrador local puede traer un cliente borrado desde entonces: la API
      // lo rechazaría ("error interno" por la clave foránea). Se cae al del servidor.
      if (recovered && recovered.customerId && !customers.some((customer) => customer.id === recovered.customerId)) {
        form.customerId = fallback.customerId;
      }
      draftFallbackRef.current = fallback;
      draftBaselineRef.current = baseline;
      setEditorDraftKey(key);
      setDraftRecovered(Boolean(recovered));
      setInternalName(form.internalName);
      setCustomerId(form.customerId);
      setRequestId(form.requestId);
      setIsBuiltPc(form.isBuiltPc);
      setIsCombo(quote.kind === "COMBO");
      setObservation(form.observation);
      setItems(form.items);
      setEditingKey(null);
      setPickingLineId(null);
      setReplaceItemKey(null);
      setSaveReason("");
    },
    [pcLines, productById, customers],
  );

  useEffect(() => {
    if (!drawerOpen || !editorDraftKey) return;
    const timer = window.setTimeout(() => {
      const draft: QuoteLocalDraft = {
        items,
        internalName,
        customerId,
        requestId,
        isBuiltPc,
        observation,
      };
      try {
        const serialized = JSON.stringify(draft);
        if (serialized === draftBaselineRef.current) removeQuoteDraft(editorDraftKey);
        else window.localStorage.setItem(editorDraftKey, serialized);
      } catch {
        // El presupuesto sigue siendo editable aunque el navegador bloquee localStorage.
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [drawerOpen, editorDraftKey, items, internalName, customerId, requestId, isBuiltPc, observation]);

  async function loadSideData(id: string) {
    const mine = ++sideSeqRef.current;
    setSideLoading(true);
    try {
      const [timelinePayload, pdfPayload, similarPayload, habitualPayload] = await Promise.all([
        api<{ events?: TimelineEvent[]; pdfs?: QuotePdfRow[] }>(`/quotes/${id}/timeline`).catch(
          () => ({ events: [] as TimelineEvent[], pdfs: [] as QuotePdfRow[] }),
        ),
        api<{ items?: QuotePdfRow[] }>(`/quotes/${id}/pdfs`).catch(() => ({ items: [] as QuotePdfRow[] })),
        api<{ items?: { familyId: string; visibleNumber: string; internalName: string; score: number }[] }>(
          `/quotes/${id}/similar`,
          { query: { limit: 5 } },
        ).catch(() => ({ items: [] })),
        api<{ items?: { productId: string | null; name: string; lineId?: string | null; support: number; sampleSize: number }[] }>(
          `/quotes/${id}/habitual-components`,
          { query: { limit: 8 } },
        ).catch(() => ({ items: [] })),
      ]);
      if (mine !== sideSeqRef.current) return;
      setTimeline(timelinePayload.events ?? []);
      const fromList = pdfPayload.items ?? [];
      const fromTimeline = timelinePayload.pdfs ?? [];
      setPdfs(fromList.length ? fromList : fromTimeline);
      setSimilar(similarPayload.items ?? []);
      setHabitual(habitualPayload.items ?? []);
    } finally {
      if (mine === sideSeqRef.current) setSideLoading(false);
    }
  }

  async function openQuote(id: string) {
    setError(null);
    setNotice(null);
    setBusy(true);
    setOpenedAsNewVersion(false);
    try {
      const quote = await api<Quote>(`/quotes/${id}`);
      applyDetail(quote);
      setSimilar([]);
      setHabitual([]);
      setTimeline([]);
      setDrawerOpen(true);
      void loadSideData(id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function editQuote(quote: Quote) {
    await openQuote(quote.id);
  }

  async function confirmVersionEdit() {
    if (!versionEditQuote) return;
    setBusy(true);
    setError(null);
    try {
      // En una colección protegida no se toca el original: se trabaja sobre una copia.
      const guarded = await currentProtectedCollections(versionEditQuote.id, collections);
      if (guarded.length) {
        const copy = await api<Quote>(`/quotes/${versionEditQuote.id}/duplicate`, { method: "POST" });
        const original = versionEditQuote;
        setVersionEditQuote(null);
        await refreshQuotes();
        await openQuote(copy.id);
        setNotice(copyInsteadNotice(original.visibleNumber, guarded.map((c) => c.name)));
        return;
      }
      await api(`/quotes/${versionEditQuote.id}/version`, {
        method: "POST",
        body: { reason: versionReason.trim() || null },
      });
      const id = versionEditQuote.id;
      setVersionEditQuote(null);
      setOpenedAsNewVersion(true);
      await openQuote(id);
      setOpenedAsNewVersion(true);
      setNotice("Nueva versión en borrador creada. La versión anterior permanece intacta.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function printQuote(quote: Quote) {
    const tab = window.open("about:blank", "_blank");
    try {
      await api(`/quotes/${quote.id}/pdf`, { method: "POST", body: { kind: "SIMPLE" } });
      if (tab) tab.location.href = `/api/quotes/${quote.id}/pdf/SIMPLE`;
      else window.open(`/api/quotes/${quote.id}/pdf/SIMPLE`, "_blank", "noopener");
    } catch (err) {
      tab?.close();
      setError(errorMessage(err));
    }
  }

  async function deleteQuote(quote: Quote) {
    if (!window.confirm(`¿Eliminar ${quote.visibleNumber} y todas sus versiones?`)) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${quote.id}`, { method: "DELETE" });
      setNotice(`${quote.visibleNumber} eliminado.`);
      await refreshQuotes();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function showHistory(quote: Quote) {
    setError(null);
    try {
      setHistoryQuote(await api<Quote>(`/quotes/${quote.id}`));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function restoreVersion(familyId: string, version: QuoteVersion) {
    if (!window.confirm(`¿Restaurar la versión ${version.version}? Pasará a ser la versión activa (no se crea ninguna versión nueva).`)) return;
    setBusy(true);
    setError(null);
    try {
      const restored = await api<Quote>(`/quotes/${familyId}/version/${version.version}/restore`, {
        method: "POST",
      });
      setPreviewVersion(null);
      setPreviewFamilyId(null);
      if (historyQuote?.id === familyId) setHistoryQuote(null);
      if (selectedId === familyId) {
        applyDetail(restored);
        await loadSideData(familyId);
        setDrawerOpen(true);
      }
      await refreshQuotes();
      setNotice(`Versión ${version.version} restaurada como activa.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function deleteVersion(familyId: string, version: QuoteVersion) {
    if (!window.confirm(`¿Eliminar la versión ${version.version}? No se puede deshacer.`)) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${familyId}/version/${version.version}`, { method: "DELETE" });
      const refreshed = await api<Quote>(`/quotes/${familyId}`);
      if (historyQuote?.id === familyId) setHistoryQuote(refreshed);
      if (selectedId === familyId) applyDetail(refreshed, false);
      if (previewVersion?.version === version.version) {
        setPreviewVersion(null);
        setPreviewFamilyId(null);
      }
      setNotice(`Versión ${version.version} eliminada.`);
      await refreshQuotes();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function reloadDetail(id: string, restoreLocalDraft = true) {
    // Si el servidor cambió el presupuesto (ajuste de total, sync de precios…),
    // el borrador local quedó viejo: se descarta para no pisar el cambio recién hecho.
    if (!restoreLocalDraft) removeQuoteDraft(quoteDraftKey(id));
    applyDetail(await api<Quote>(`/quotes/${id}`), restoreLocalDraft);
    await loadSideData(id);
  }

  async function generatePdf(kind: "SIMPLE" | "DETALLADO") {
    if (!selectedId || !detail) return;
    setPdfBusy(kind);
    setError(null);
    try {
      // Guardar borrador antes de generar solo si hay ediciones sin guardar (comparado contra
      // el snapshot cargado del servidor, `draftBaselineRef`): así imprimir nunca crea una
      // versión nueva por sí solo, únicamente cuando efectivamente había algo distinto a guardar.
      const draftNow = !detail || getActiveVersion(detail)?.state === "BORRADOR";
      const currentSnapshot = JSON.stringify({
        items, internalName, customerId, requestId, isBuiltPc, observation,
      });
      const hasUnsavedChanges = currentSnapshot !== draftBaselineRef.current;
      if (draftNow && hasUnsavedChanges && items.length) {
        const saved = await api<Quote>(`/quotes/${selectedId}`, {
          method: "PUT",
          body: {
            internalName: internalName.trim(),
            customerId: customerId || null,
            requestId: requestId || null,
            isBuiltPc,
            publicObservation: observation.trim() || null,
            items: itemsToPayload(items),
          },
        });
        applyDetail(saved, false);
        setList((current) => current.map((row) => (row.id === saved.id ? saved : row)));
      }
      await api(`/quotes/${selectedId}/pdf`, { method: "POST", body: { kind } });
      const version = getActiveVersion(detail)?.version ?? detail.activeVersion;
      await downloadAuthenticated(
        `/quotes/${selectedId}/pdf/${kind}`,
        `${detail.visibleNumber}-V${version}-${kind}.pdf`,
      );
      setNotice(`PDF ${kind === "SIMPLE" ? "simple" : "detallado"} listo.`);
      void loadSideData(selectedId);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPdfBusy(null);
    }
  }

  async function downloadVersionPdf(version: QuoteVersion, kind: "SIMPLE" | "DETALLADO" = "SIMPLE") {
    if (!selectedId || !detail) return;
    setPdfBusy(kind);
    setError(null);
    try {
      await api(`/quotes/${selectedId}/versions/${version.version}/pdf`, { method: "POST", body: { kind } });
      await downloadAuthenticated(
        `/quotes/${selectedId}/versions/${version.version}/pdf/${kind}`,
        `${detail.visibleNumber}-V${version.version}-${kind}.pdf`,
      );
      setNotice(`PDF ${kind === "SIMPLE" ? "simple" : "detallado"} de la versión ${version.version} listo.`);
      void loadSideData(selectedId);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPdfBusy(null);
    }
  }

  /** Marca/desmarca el presupuesto como combo de la tienda. En un presupuesto guardado se persiste al toque. */
  async function toggleCombo(next: boolean) {
    setIsCombo(next);
    if (next && isBuiltPc) void toggleBuiltPc(false);
    const draftNow = !detail || getActiveVersion(detail)?.state === "BORRADOR";
    if (!selectedId || !draftNow) {
      setNotice(next ? "Combo para la tienda: se publica como un producto único con precio tachado desde Publicación web." : "Ya no es combo.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${selectedId}`, { method: "PUT", body: { kind: next ? "COMBO" : "PC" } });
      setDetail((prev) => (prev ? { ...prev, kind: next ? "COMBO" : "PC" } : prev));
      setNotice(next ? "Combo para la tienda activado. Cargá los productos y publicalo desde Publicación web." : "Ya no es combo.");
      await refreshQuotes();
    } catch (err) {
      setIsCombo(!next);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleBuiltPc(next: boolean) {
    if (next && !pcLines.length) {
      setError("Configurá al menos una línea en Catálogo → Líneas PC antes de armar una PC.");
      return;
    }

    setIsBuiltPc(next);
    setWifiNote(next);
    setPickingLineId(null);
    setReplaceItemKey(null);
    setPickerOpen(false);
    setPickerQuery("");

    if (next) {
      setItems((prev) => buildPcSlots(pcLines, prev, productById));
    } else {
      setItems((prev) => prev.filter((item) => !isSlotEmpty(item)));
    }

    const draftNow = !detail || getActiveVersion(detail)?.state === "BORRADOR";
    if (!selectedId || !draftNow) {
      setNotice(
        next
          ? "PC armada: las líneas aparecen en el presupuesto. Si quedan vacías, no salen en el PDF."
          : "PC armada desactivada.",
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${selectedId}`, {
        method: "PUT",
        body: { isBuiltPc: next },
      });
      setDetail((prev) => (prev ? { ...prev, isBuiltPc: next } : prev));
      setNotice(
        next
          ? "PC armada activada. Completá las líneas; las vacías no se incluyen en el PDF."
          : "PC armada desactivada.",
      );
      await refreshQuotes();
    } catch (err) {
      setIsBuiltPc(!next);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function syncPrices() {
    if (!selectedId) return;
    if (!window.confirm("¿Actualizar precios del borrador desde el catálogo?")) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${selectedId}/prices`, {
        method: "POST",
        body: { mode: "all", updateMaster: false },
      });
      setNotice("Precios sincronizados desde el catálogo.");
      await reloadDetail(selectedId, false);
      await refreshQuotes();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function openNew() {
    const key = quoteDraftKey(null);
    const fallback: QuoteLocalDraft = {
      internalName: "",
      customerId: "",
      requestId: "",
      isBuiltPc: pcLines.length > 0,
      observation: "",
      items: pcLines.length ? buildPcSlots(pcLines, [], productById) : [],
    };
    const baseline = JSON.stringify(fallback);
    const stored = readQuoteDraft(key);
    const recovered = stored && JSON.stringify(stored) !== baseline ? stored : null;
    if (stored && !recovered) removeQuoteDraft(key);
    const form = recovered ?? fallback;
    draftFallbackRef.current = fallback;
    draftBaselineRef.current = baseline;
    setEditorDraftKey(key);
    setDraftRecovered(Boolean(recovered));
    setSelectedId(null);
    setDetail(null);
    setWifiNote(form.isBuiltPc);
    setInternalName(form.internalName);
    setCustomerId(form.customerId);
    setRequestId(form.requestId);
    setIsBuiltPc(form.isBuiltPc);
    setCollectionIds([]);
    setObservation(form.observation);
    setItems(form.items);
    setEditingKey(null);
    setPickingLineId(null);
    setReplaceItemKey(null);
    setRetargetArs("");
    setPickerQuery("");
    setError(null);
    setNotice(null);
    setOpenedAsNewVersion(false);
    setTimeline([]);
    setPdfs([]);
    refJob.discard();
    setRefImage(null);
    setRefSavedKey(null);
    setTradeIns([]);
    setTradeShowValues(true);
    refDirtyRef.current = false;
    refQuoteIdRef.current = null;
    lastDetailIdRef.current = null;
    setDrawerOpen(true);
  }

  function openNewFromRequest(seed: QuoteFromRequestSeed) {
    const key = quoteDraftKey(null);
    const fallback: QuoteLocalDraft = {
      internalName: seed.internalName,
      customerId: seed.customerId ?? "",
      requestId: seed.requestId,
      isBuiltPc: pcLines.length > 0,
      observation: "",
      items: pcLines.length ? buildPcSlots(pcLines, [], productById) : [],
    };
    const baseline = JSON.stringify(fallback);
    const stored = readQuoteDraft(key);
    const recovered = stored && JSON.stringify(stored) !== baseline ? stored : null;
    if (stored && !recovered) removeQuoteDraft(key);
    const form = recovered ?? fallback;
    draftFallbackRef.current = fallback;
    draftBaselineRef.current = baseline;
    setEditorDraftKey(key);
    setDraftRecovered(Boolean(recovered));
    setSelectedId(null);
    setDetail(null);
    setWifiNote(form.isBuiltPc);
    setInternalName(form.internalName);
    setCustomerId(form.customerId);
    setRequestId(form.requestId);
    setIsBuiltPc(form.isBuiltPc);
    setCollectionIds([]);
    setObservation(form.observation);
    setItems(form.items);
    setEditingKey(null);
    setPickingLineId(null);
    setReplaceItemKey(null);
    setRetargetArs("");
    setPickerQuery("");
    setError(null);
    setOpenedAsNewVersion(false);
    setTimeline([]);
    setPdfs([]);
    setNotice(
      "Solicitud asociada (cliente de WhatsApp vinculado). Al guardar el presupuesto pasará a Lista.",
    );
    setDrawerOpen(true);
  }

  useEffect(() => {
    if (!seedFromRequest) return;
    openNewFromRequest(seedFromRequest);
    onSeedConsumed?.();
  }, [seedFromRequest, onSeedConsumed]);

  function discardRecoveredDraft() {
    if (!editorDraftKey) return;
    removeQuoteDraft(editorDraftKey);
    setDraftRecovered(false);
    const fallback = draftFallbackRef.current;
    if (!fallback) return;
    setInternalName(fallback.internalName);
    setCustomerId(fallback.customerId);
    setRequestId(fallback.requestId);
    setIsBuiltPc(fallback.isBuiltPc);
    setObservation(fallback.observation);
    setItems(fallback.items);
    setEditingKey(null);
    setPickingLineId(null);
    setReplaceItemKey(null);
  }

  /* ————— items ————— */

  async function rememberProductLine(product: Product, lineId: string) {
    if (!lineId || product.defaultLineId === lineId) return;
    try {
      const updated = await api<Product>(`/products/${product.id}`, {
        method: "PUT",
        body: {
          name: product.name,
          costCents: product.costCents,
          markupBps: product.markupBps,
          usesGeneralMarkup: product.usesGeneralMarkup,
          defaultLineId: lineId,
          active: product.active,
          reason: "Asignación de línea PC desde presupuesto",
        },
      });
      setProducts((prev) =>
        prev.map((p) =>
          p.id === updated.id
            ? { ...p, defaultLineId: updated.defaultLineId ?? lineId }
            : p,
        ),
      );
    } catch {
      // No bloqueamos el armado si falla el recuerdo de línea.
    }
  }

  function assignProductToLine(product: Product, lineId: string, replaceKey: string | null = null) {
    const drafted = itemFromProduct(product, "1", lineId);
    const emptySlot = !replaceKey ? items.find((i) => i.lineId === lineId && isSlotEmpty(i)) : null;
    const targetKey = replaceKey ?? emptySlot?.key ?? drafted.key;
    setItems((prev) => {
      let next: ItemDraft[];
      if (replaceKey) {
        next = prev.map((item) =>
          item.key === replaceKey
            ? { ...drafted, quantity: item.quantity || "1", key: item.key }
            : item,
        );
      } else {
        const emptyIdx = prev.findIndex((i) => i.lineId === lineId && isSlotEmpty(i));
        if (emptyIdx >= 0) {
          next = prev.map((item, i) =>
            i === emptyIdx ? { ...drafted, key: item.key } : item,
          );
        } else {
          next = [...prev, drafted];
        }
      }
      return buildPcSlots(pcLines, next, productById);
    });
    setPickingLineId(null);
    setReplaceItemKey(null);
    setPickerQuery("");
    setPickerOpen(false);
    setEditingKey(null);
    void rememberProductLine(product, lineId);
    suggestIvaFor({ ...drafted, key: targetKey });
    setNotice(
      `“${product.name}” en ${lineById.get(lineId)?.name ?? "línea"}. Quedó recordado para próximos armados.`,
    );
  }

  /** Producto de un distribuidor: entra como ítem libre con costo + IVA en pesos (margen general del alta manual). */
  function addNodoItem(r: NodoResult) {
    addCatalogItem({
      mpn: r.sku ?? r.offerId,
      title: r.name.toLocaleUpperCase("es-AR"),
      // NODO informa costo + IVA del distribuidor: es costo, no hay venta sugerida (costo + 25 %).
      priceCents: "0",
      costCents: r.costIvaCents,
      salePriceCents: null,
      stockQuantity: r.stock ?? 0,
      availability: r.inStock ? "in_stock" : "out_of_stock",
      brand: r.brand,
      productType: null,
      imageUrl: r.imageUrl ?? null,
    }, {
      source: { label: r.providerName, color: providerColor(nodoProviders, r.providerId) },
      // NODO informa la alícuota de cada producto: ese dato manda sobre la sugerencia.
      ...(r.ivaBps != null ? { ivaPct: ivaPctFromBps(r.ivaBps), ivaAuto: false } : {}),
    });
  }

  /**
   * Producto de la tienda web: entra con su venta publicada. El costo es el real de AcuStock por SKU; si no se conoce,
   * queda vacío y hay que cargarlo (el presupuesto no se guarda sin costo). Nunca costo = venta.
   */
  function addWebItem(r: WebResult) {
    const { missingCost, ...price } = pricingFromWeb(r);
    addCatalogItem(
      { mpn: r.sku ?? String(r.id), title: r.name.toLocaleUpperCase("es-AR"), priceCents: r.priceCents, salePriceCents: r.priceCents, stockQuantity: 0, availability: "in_stock", brand: null, productType: null, imageUrl: null },
      { ...price, source: { label: "Web", color: WEB_COLOR }, web: { id: r.id, name: r.name, sku: r.sku, priceCents: r.priceCents, imageUrl: r.imageUrl } },
    );
    setNotice(missingCost
      ? `“${r.name}” agregado desde la web con su venta. No está el costo en AcuStock: cargalo a mano antes de guardar.`
      : `“${r.name}” agregado desde la web: costo de AcuStock y la venta publicada.`);
  }

  function addCatalogItem(product: CatalogPickerItem, override?: Partial<ItemDraft>) {
    const lineId = pickingLineId ?? "";
    const drafted: ItemDraft = { ...itemFromCatalog(product, lineId), ...override };
    const emptySlot = !replaceItemKey && isBuiltPc && lineId
      ? items.find((item) => item.lineId === lineId && isSlotEmpty(item))
      : null;
    const targetKey = replaceItemKey ?? emptySlot?.key ?? drafted.key;
    setItems((prev) => {
      if (replaceItemKey) {
        const next = prev.map((item) =>
          item.key === replaceItemKey
            ? { ...drafted, quantity: item.quantity || "1", key: item.key }
            : item,
        );
        return isBuiltPc ? buildPcSlots(pcLines, next, productById) : next;
      }
      if (isBuiltPc && lineId) {
        const emptyIdx = prev.findIndex((item) => item.lineId === lineId && isSlotEmpty(item));
        const next =
          emptyIdx >= 0
            ? prev.map((item, index) =>
                index === emptyIdx ? { ...drafted, key: item.key } : item,
              )
            : [...prev, drafted];
        return buildPcSlots(pcLines, next, productById);
      }
      return [...prev, drafted];
    });
    setPickerQuery("");
    setPickerOpen(false);
    setPickingLineId(null);
    setReplaceItemKey(null);
    setEditingKey(null);
    suggestIvaFor({ ...drafted, key: targetKey });
  }

  function focusPickerInput() {
    window.requestAnimationFrame(() => pickerInputRef.current?.focus());
  }

  function openAddToLine(lineId: string) {
    const empty = items.find((i) => i.lineId === lineId && isSlotEmpty(i));
    setPickingLineId(lineId);
    setReplaceItemKey(empty?.key ?? null);
    setPickerQuery("");
    setPickerOpen(true);
    setEditingKey(null);
    focusPickerInput();
  }

  /** Cambiar: abre el buscador normal de productos (no VER TODOS) para reemplazar ese ítem. */
  function openReplace(itemKey: string) {
    const item = items.find((i) => i.key === itemKey);
    if (isBuiltPc && item?.lineId) {
      openReplaceOnLine(itemKey, item.lineId);
    } else {
      setPickingLineId(null);
      setReplaceItemKey(itemKey);
      setPickerQuery("");
      setPickerOpen(true);
      setEditingKey(null);
      focusPickerInput();
    }
    pickerRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function openReplaceOnLine(itemKey: string, lineId: string) {
    setPickingLineId(lineId);
    setReplaceItemKey(itemKey);
    setPickerQuery("");
    setPickerOpen(true);
    setEditingKey(null);
    focusPickerInput();
  }

  /** Editar producto: abre la ficha del catálogo (base de datos), no un ajuste solo de esta venta. */
  function startEditProduct(key: string) {
    const item = items.find((i) => i.key === key);
    const product = item?.productId ? productById.get(item.productId) : undefined;
    if (!product) { setError("No encuentro ese producto en el catálogo (puede estar desactivado)."); return; }
    setError(null);
    setEditProductTarget(product);
  }

  /** Guardó el producto en la base: el catálogo y los ítems de este presupuesto que lo usan quedan con los datos nuevos. */
  function onProductEdited(product: Product) {
    setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, ...product } : p)));
    setItems((prev) => prev.map((i) => (i.productId === product.id
      ? { ...itemFromProduct(product, i.quantity, i.lineId), key: i.key, lineId: i.lineId, observation: i.observation }
      : i)));
    setEditProductTarget(null);
    setNotice(`Producto “${product.name}” actualizado en la base de datos.`);
  }

  /** Cambiar: reemplaza el ítem por el producto elegido en el modal, con la misma cantidad y el mismo lugar. */
  function replaceItemWith(pick: ReplacePick) {
    const key = replaceTarget;
    const old = items.find((i) => i.key === key);
    setReplaceTarget(null);
    if (!key || !old) return;
    let drafted: ItemDraft;
    if (pick.kind === "own") {
      drafted = itemFromProduct(pick.p, old.quantity || "1", old.lineId);
    } else if (pick.kind === "web") {
      const { missingCost: _missing, ...price } = pricingFromWeb(pick.w);
      drafted = {
        ...itemFromCatalog({ mpn: pick.w.sku ?? String(pick.w.id), title: pick.w.name.toLocaleUpperCase("es-AR"), priceCents: pick.w.priceCents, salePriceCents: pick.w.priceCents, stockQuantity: 0, availability: "in_stock", brand: null, productType: null, imageUrl: null }, old.lineId),
        ...price, source: { label: "Web", color: WEB_COLOR },
      };
    } else {
      const r = pick.r;
      drafted = {
        ...itemFromCatalog({ mpn: r.sku ?? r.offerId, title: r.name.toLocaleUpperCase("es-AR"), priceCents: r.acustockSaleCents ?? "0", costCents: r.costIvaCents, salePriceCents: null, stockQuantity: r.stock ?? 0, availability: r.inStock ? "in_stock" : "out_of_stock", brand: r.brand, productType: null, imageUrl: r.imageUrl ?? null }, old.lineId),
        source: { label: r.providerName, color: pick.color },
        ...(r.ivaBps != null ? { ivaPct: ivaPctFromBps(r.ivaBps), ivaAuto: false } : {}),
      };
    }
    const next: ItemDraft = { ...drafted, key: old.key, quantity: old.quantity || "1", lineId: old.lineId, observation: old.observation };
    setItems((prev) => {
      const mapped = prev.map((i) => (i.key === old.key ? next : i));
      return isBuiltPc ? buildPcSlots(pcLines, mapped, productById) : mapped;
    });
    if (pick.kind === "own" && old.lineId) void rememberProductLine(pick.p, old.lineId);
    suggestIvaFor(next);
    setNotice(`“${old.name || "El producto"}” cambiado por “${next.name}”.`);
  }

  function addItem(item: ItemDraft, startEditing = false) {
    const lineId =
      item.lineId ||
      (item.productId ? productById.get(item.productId)?.defaultLineId ?? "" : "");
    const draft = lineId ? { ...item, lineId } : item;
    const emptySlot = isBuiltPc && draft.lineId ? items.find((i) => i.lineId === draft.lineId && isSlotEmpty(i)) : null;
    const replaceKey = !emptySlot && !(isBuiltPc && draft.lineId) ? replaceItemKey : null;
    suggestIvaFor({ ...draft, key: replaceKey ?? emptySlot?.key ?? draft.key });
    setItems((prev) => {
      if (replaceKey && prev.some((i) => i.key === replaceKey)) {
        return prev.map((row) =>
          row.key === replaceKey
            ? { ...draft, key: row.key, quantity: row.quantity || "1", observation: row.observation }
            : row,
        );
      }
      if (isBuiltPc && pcLines.length) {
        if (draft.lineId) {
          const emptyIdx = prev.findIndex((i) => i.lineId === draft.lineId && isSlotEmpty(i));
          if (emptyIdx >= 0) {
            const next = prev.map((row, i) =>
              i === emptyIdx ? { ...draft, key: row.key, lineId: draft.lineId } : row,
            );
            return buildPcSlots(pcLines, next, productById);
          }
        }
        return buildPcSlots(pcLines, [...prev, draft], productById);
      }
      return [...prev, draft];
    });
    if (draft.productId && draft.lineId) {
      const product = productById.get(draft.productId);
      if (product) void rememberProductLine(product, draft.lineId);
    }
    if (startEditing) {
      setEditField(null);
      setEditingKey(replaceKey ?? draft.key);
    }
    setPickerQuery("");
    setPickerOpen(false);
    setPickingLineId(null);
    setReplaceItemKey(null);
  }

  function addCombo(combo: Combo) {
    const byId = new Map(products.map((p) => [p.id, p]));
    const expanded: ItemDraft[] = [];
    const missing: string[] = [];
    for (const row of [...combo.items].sort((a, b) => a.position - b.position)) {
      const product =
        byId.get(row.productId) ??
        (row.product?.active
          ? ({
              id: row.product.id,
              name: row.product.name,
              costCents: row.product.costCents,
              salePriceCents: row.product.salePriceCents,
              markupBps: row.product.markupBps,
              usesGeneralMarkup: true,
              defaultLineId: row.product.defaultLineId ?? null,
              active: true,
            } satisfies Product)
          : null);
      if (!product) {
        missing.push(row.product?.name ?? row.productId);
        continue;
      }
      expanded.push(
        itemFromProduct(product, String(row.quantity || 1), product.defaultLineId ?? ""),
      );
    }
    if (!expanded.length) {
      setError(
        missing.length
          ? `El combo “${combo.name}” no tiene productos activos disponibles`
          : `El combo “${combo.name}” no tiene productos`,
      );
      return;
    }
    setItems((prev) => {
      const next = [...prev.filter((i) => !isSlotEmpty(i)), ...expanded];
      return isBuiltPc && pcLines.length ? buildPcSlots(pcLines, next, productById) : next;
    });
    for (const draft of expanded) {
      suggestIvaFor(draft);
      if (draft.productId && draft.lineId) {
        const product = byId.get(draft.productId);
        if (product) void rememberProductLine(product, draft.lineId);
      }
    }
    setPickerQuery("");
    setPickerOpen(false);
    setPickingLineId(null);
    setReplaceItemKey(null);
    if (missing.length) {
      setNotice(
        `Se agregaron ${expanded.length} ítems de “${combo.name}”. Omitidos (inactivos): ${missing.join(", ")}`,
      );
    } else {
      setNotice(`Se agregaron ${expanded.length} ítems del combo “${combo.name}”`);
    }
  }

  function removeItem(key: string) {
    setItems((prev) => {
      const target = prev.find((x) => x.key === key);
      if (isBuiltPc && target?.lineId && pcLines.some((l) => l.id === target.lineId)) {
        return prev.map((x) =>
          x.key === key ? { ...emptyLineSlot(target.lineId), key: x.key } : x,
        );
      }
      return prev.filter((x) => x.key !== key);
    });
    if (editingKey === key) setEditingKey(null);
    if (replaceItemKey === key) {
      setReplaceItemKey(null);
      setPickingLineId(null);
      setPickerOpen(false);
    }
  }

  function move(key: string, dir: -1 | 1) {
    setItems((prev) => {
      const index = prev.findIndex((x) => x.key === key);
      const target = index + dir;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const current = prev[index];
      const swap = prev[target];
      if (!current || !swap) return prev;
      const next = [...prev];
      next[index] = swap;
      next[target] = current;
      return next;
    });
  }

  function setName(key: string, value: string) {
    setItems((prev) => prev.map((x) => (x.key === key ? { ...x, name: value } : x)));
  }

  function setQuantity(key: string, value: string) {
    setItems((prev) => prev.map((x) => (x.key === key ? { ...x, quantity: value } : x)));
  }

  function setCost(key: string, value: string) {
    setItems((prev) => prev.map((x) => (x.key === key ? applyDraftCost(x, value) : x)));
  }

  function setMarkupPct(key: string, value: string) {
    setItems((prev) => prev.map((x) => (x.key === key ? applyDraftMarkup(x, value) : x)));
  }

  function setSale(key: string, value: string) {
    setItems((prev) => prev.map((x) => (x.key === key ? applyDraftSale(x, value) : x)));
  }

  function setIva(key: string, value: string) {
    setItems((prev) => prev.map((x) => (x.key === key ? { ...x, ivaPct: value, ivaAuto: false } : x)));
  }

  /** Si el IVA del ítem no es un dato firme, le pone el que la memoria aprendió para su categoría (siempre se puede cambiar). */
  function suggestIvaFor(item: ItemDraft) {
    if (item.ivaAuto === false || !item.name.trim()) return;
    void fetchIvaSuggestion(item.name).then((s) => {
      if (!s) return;
      setItems((prev) => prev.map((x) => (x.key === item.key && x.ivaAuto !== false ? { ...x, ivaPct: ivaPctFromBps(s.ivaBps) } : x)));
    });
  }

  function duplicateItem(key: string) {
    setItems((prev) => {
      const index = prev.findIndex((x) => x.key === key);
      if (index < 0) return prev;
      const src = prev[index]!;
      if (isSlotEmpty(src)) return prev;
      const copy: ItemDraft = { ...src, key: crypto.randomUUID(), lineId: isBuiltPc ? "" : src.lineId };
      const next = [...prev.slice(0, index + 1), copy, ...prev.slice(index + 1)];
      return isBuiltPc ? buildPcSlots(pcLines, next, productById) : next;
    });
  }

  function persistHideFinancing(hidden: boolean) {
    setHideFinancing(hidden);
    try {
      window.localStorage.setItem("tgs.suite.hideFinancing", hidden ? "1" : "0");
    } catch {
      /* sin storage */
    }
  }

  function applySaleTotal(value: string) {
    let target: bigint;
    try {
      target = BigInt(parseArsToCents(value));
    } catch {
      setError("El total que escribiste no es válido.");
      return;
    }
    if (target <= 0n) {
      setError("El total tiene que ser mayor a cero.");
      return;
    }
    const result = retargetSaleLines(filledItems(items), target);
    if (!result) {
      setError("Los ítems no tienen precio para ajustar.");
      return;
    }
    const byKey = new Map(result.lines.map((row) => [row.key, row]));
    setItems((prev) => prev.map((item) => byKey.get(item.key) ?? item));
    setError(null);
    setNotice(
      result.reached === target
        ? `Total de la venta ajustado a ${formatArs(target)}.`
        : `Total ajustado a ${formatArs(result.reached)} (el más cercano posible con las cantidades cargadas).`,
    );
  }

  function openTotalEdit() {
    if (!filledItems(items).length) {
      setError("Cargá productos antes de editar el total.");
      return;
    }
    setError(null);
    setTotalEditValue(centsToInput(draftTotal));
    setTotalEditOpen(true);
  }

  /* ————— product picker ————— */

  const activeLineId = pickingLineId ?? "";

  const pickerMatches = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (pickingLineId) {
      const preferred = products.filter((p) => p.defaultLineId === pickingLineId);
      const others = products.filter((p) => p.defaultLineId !== pickingLineId);
      const rank = (list: Product[]) =>
        [...list].sort((a, b) => {
          const ta = a.lastUsedAt ? Date.parse(a.lastUsedAt) : 0;
          const tb = b.lastUsedAt ? Date.parse(b.lastUsedAt) : 0;
          return tb - ta || a.name.localeCompare(b.name);
        });
      const filterQ = (list: Product[]) =>
        q ? list.filter((p) => p.name.toLowerCase().includes(q)) : list;
      if (!q) return rank(preferred).slice(0, 10);
      return [...rank(filterQ(preferred)), ...rank(filterQ(others))].slice(0, 12);
    }
    if (!q) return [];
    return products.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8);
  }, [pickerQuery, products, pickingLineId]);

  const [browserOpen, setBrowserOpen] = useState(false);
  /** Todo lo que devolvieron las fuentes prendidas, en el formato del modal VER TODOS. */
  const browserItems = useMemo<BrowserItem<BrowserPick>[]>(() => {
    const q = pickerQuery.trim().toLowerCase();
    const own = sel.own ? (q ? products.filter((p) => p.name.toLowerCase().includes(q)) : pickerMatches) : [];
    return [
      ...own.map((p): BrowserItem<BrowserPick> => ({
        key: `own-${p.id}`, source: "Propios", color: "#64748b", name: p.name, priceCents: p.salePriceCents, priceLabel: "precio de venta", raw: { kind: "own", p },
      })),
      ...(sel.acustock ? catalogPickerMatches : []).map((c): BrowserItem<BrowserPick> => ({
        key: `cat-${c.mpn}`, source: "AcuStock", color: "#0ea5e9", name: c.title, sku: c.mpn, brand: c.brand, imageUrl: c.imageUrl, stock: c.stockQuantity, priceCents: c.costCents ?? c.priceCents, priceLabel: c.costCents ? "costo AcuStock" : "venta web (sin costo)", raw: { kind: "catalog", c },
      })),
      ...(webWanted ? web.items : []).map((w): BrowserItem<BrowserPick> => ({
        key: `web-${w.id}`, source: "Web", color: WEB_COLOR, logo: WEB_LOGO, name: w.name, sku: w.sku, imageUrl: w.imageUrl, inStock: w.inStock, priceCents: w.priceCents, priceLabel: "precio de venta", raw: { kind: "web", w },
      })),
      ...(nodoWanted ? nodo.items : []).map((r): BrowserItem<BrowserPick> => ({
        key: `nodo-${r.offerId}`, source: r.providerName, color: providerColor(nodoProviders, r.providerId), logo: providerLogo(r.providerName), name: r.name, brand: r.brand, imageUrl: r.imageUrl, url: r.nodoUrl, stock: r.stock, inStock: r.inStock, stale: r.stale, priceCents: r.costIvaCents, priceLabel: "costo + IVA", raw: { kind: "nodo", r },
      })),
    ];
  }, [pickerQuery, products, pickerMatches, sel.own, sel.acustock, catalogPickerMatches, webWanted, web.items, nodoWanted, nodo.items, nodoProviders]);

  function addBrowserPicks(picked: BrowserItem<BrowserPick>[]) {
    setBrowserOpen(false);
    for (const { raw } of picked) {
      if (raw.kind === "own") {
        if (pickingLineId) assignProductToLine(raw.p, pickingLineId, replaceItemKey);
        else addItem(itemFromProduct(raw.p));
      } else if (raw.kind === "catalog") addCatalogItem(raw.c);
      else if (raw.kind === "web") addWebItem(raw.w);
      else addNodoItem(raw.r);
    }
    setPickerQuery("");
    setPickerOpen(false);
    setNotice(picked.length === 1 ? `“${picked[0]?.name}” agregado al presupuesto.` : `${picked.length} productos agregados al presupuesto.`);
  }

  const pickerComboMatches = useMemo(() => {
    if (pickingLineId) return [];
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return [];
    return combos.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 5);
  }, [pickerQuery, combos, pickingLineId]);

  useEffect(() => {
    const query = pickerQuery.trim();
    setCatalogPickerMatches([]);
    if (!query) {
      setCatalogPickerLoading(false);
      return;
    }

    const controller = new AbortController();
    setCatalogPickerLoading(true);
    const timer = window.setTimeout(() => {
      void api<CatalogPickerResponse>("/catalog", {
        query: { q: query, pageSize: 40, sort: "price_asc" },
        signal: controller.signal,
      })
        .then((payload) => setCatalogPickerMatches(payload.items))
        .catch(() => {
          if (!controller.signal.aborted) setCatalogPickerMatches([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setCatalogPickerLoading(false);
        });
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pickerQuery]);

  const lineSuggestions = useMemo(() => {
    if (!pickingLineId) return [] as Product[];
    const present = new Set(filledItems(items).map((i) => i.productId).filter(Boolean));
    const fromHabitual = habitual
      .filter((h) => h.lineId === pickingLineId && h.productId && !present.has(h.productId))
      .map((h) => productById.get(h.productId!))
      .filter((p): p is Product => Boolean(p));
    const fromMemory = products.filter(
      (p) => p.defaultLineId === pickingLineId && !present.has(p.id),
    );
    const seen = new Set<string>();
    const out: Product[] = [];
    for (const p of [...fromHabitual, ...fromMemory]) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      out.push(p);
      if (out.length >= 6) break;
    }
    return out;
  }, [pickingLineId, habitual, items, productById, products]);

  type PickerOption =
    | { kind: "combo"; combo: Combo }
    | { kind: "product"; product: Product }
    | { kind: "catalog"; product: CatalogPickerItem }
    | { kind: "create" }
    | { kind: "free" };

  const pickerOptions = useMemo((): PickerOption[] => {
    const opts: PickerOption[] = [];
    if (!sel.own && !sel.acustock) return opts;
    // Cada fuente con su botón: «Mis productos» trae los propios y «AcuStock» el catálogo de AcuStock.
    const ownMatches = sel.own ? pickerMatches : [];
    const ownSuggestions = sel.own ? lineSuggestions : [];
    const catalogMatches = sel.acustock ? catalogPickerMatches : [];
    const hasQuery = Boolean(pickerQuery.trim());
    const priceOf = (cents: string | null | undefined) => {
      try {
        return cents ? BigInt(cents) : 0n;
      } catch {
        return 0n;
      }
    };
    // Mientras no se escribió nada, se muestran sugerencias por uso/recencia (no hay orden por
    // precio que aplicar). En cuanto hay texto, es una búsqueda real: se ordena por precio asc.
    type Merged =
      | { kind: "product"; product: Product; price: bigint }
      | { kind: "catalog"; product: CatalogPickerItem; price: bigint };
    if (pickingLineId) {
      if (!hasQuery) {
        const seen = new Set<string>();
        for (const product of [...ownSuggestions, ...ownMatches]) {
          if (seen.has(product.id)) continue;
          seen.add(product.id);
          opts.push({ kind: "product", product });
        }
        for (const product of catalogMatches) opts.push({ kind: "catalog", product });
        return opts;
      }
      const seen = new Set<string>();
      const merged: Merged[] = [];
      for (const product of ownMatches) {
        if (seen.has(product.id)) continue;
        seen.add(product.id);
        merged.push({ kind: "product", product, price: priceOf(product.salePriceCents) });
      }
      for (const product of catalogMatches) {
        merged.push({ kind: "catalog", product, price: priceOf(product.salePriceCents ?? product.priceCents) });
      }
      merged.sort((a, b) => (a.price < b.price ? -1 : a.price > b.price ? 1 : 0));
      for (const m of merged) opts.push(m.kind === "product" ? { kind: "product", product: m.product } : { kind: "catalog", product: m.product });
      opts.push({ kind: "create" });
      return opts;
    }
    if (!hasQuery) return [];
    for (const combo of pickerComboMatches) opts.push({ kind: "combo", combo });
    const seen = new Set<string>();
    const merged: Merged[] = [];
    for (const product of ownMatches) {
      if (seen.has(product.id)) continue;
      seen.add(product.id);
      merged.push({ kind: "product", product, price: priceOf(product.salePriceCents) });
    }
    for (const product of catalogMatches) {
      merged.push({ kind: "catalog", product, price: priceOf(product.salePriceCents ?? product.priceCents) });
    }
    merged.sort((a, b) => (a.price < b.price ? -1 : a.price > b.price ? 1 : 0));
    for (const m of merged) opts.push(m.kind === "product" ? { kind: "product", product: m.product } : { kind: "catalog", product: m.product });
    opts.push({ kind: "create" }, { kind: "free" });
    return opts;
  }, [
    sel.own,
    sel.acustock,
    pickingLineId,
    pickerQuery,
    pickerComboMatches,
    pickerMatches,
    catalogPickerMatches,
    lineSuggestions,
  ]);

  const selectPickerOption = useCallback(
    (index: number) => {
      const opt = pickerOptions[index];
      if (!opt) return;
      if (opt.kind === "combo") addCombo(opt.combo);
      else if (opt.kind === "product") {
        if (pickingLineId) {
          assignProductToLine(opt.product, pickingLineId, replaceItemKey);
        } else {
          addItem(itemFromProduct(opt.product));
        }
      } else if (opt.kind === "catalog") {
        addCatalogItem(opt.product);
      } else if (opt.kind === "create") openCreateProduct();
      else addItem({ ...blankItem(), name: pickerQuery.trim(), manual: true }, true);
    },
    [pickerOptions, pickerQuery, pickingLineId, replaceItemKey],
  );

  const {
    activeIndex: pickerActive,
    setActiveIndex: setPickerActive,
    onKeyDown: onPickerKeyDown,
  } = useKeyboardNav({
    itemCount: pickerOptions.length,
    enabled: pickerOpen && pickerOptions.length > 0,
    resetKey: `${pickerQuery}|${pickingLineId ?? ""}|${replaceItemKey ?? ""}`,
    onSelect: selectPickerOption,
    onEscape: () => {
      setPickerOpen(false);
      setPickerQuery("");
      setPickingLineId(null);
      setReplaceItemKey(null);
    },
  });

  useEffect(() => {
    if (pickerActive < 0) return;
    const el = document.getElementById(`picker-opt-${pickerActive}`);
    el?.scrollIntoView({ block: "nearest" });
  }, [pickerActive]);

  function openCreateProduct() {
    setNewProd({ name: pickerQuery.trim(), costArs: "", markupPct: "25" });
    setPickerOpen(false);
    setNewProdOpen(true);
  }

  async function createProductAndAdd(e: FormEvent) {
    e.preventDefault();
    setCreatingProd(true);
    setError(null);
    const lineIdForCreate = pickingLineId;
    const replaceKey = replaceItemKey;
    try {
      const created = await api<Product>("/products", {
        method: "POST",
        body: {
          name: newProd.name.trim(),
          costCents: parseArsToCents(newProd.costArs),
          markupBps: pctToBps(newProd.markupPct),
          usesGeneralMarkup: false,
          defaultLineId: lineIdForCreate,
          active: true,
        },
      });
      setProducts((prev) => [...prev, created]);
      if (lineIdForCreate) {
        assignProductToLine(created, lineIdForCreate, replaceKey);
      } else {
        addItem(itemFromProduct(created));
      }
      setNewProdOpen(false);
      setNotice(`Producto "${created.name}" creado y agregado al presupuesto.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCreatingProd(false);
    }
  }

  function applyHabitualSuggestion(row: {
    productId: string | null;
    name: string;
    lineId?: string | null;
  }) {
    if (!row.productId) return;
    const product = productById.get(row.productId);
    if (!product) {
      setError(`No encontré “${row.name}” activo en el catálogo.`);
      return;
    }
    const lineId =
      row.lineId && pcLines.some((l) => l.id === row.lineId)
        ? row.lineId
        : product.defaultLineId && pcLines.some((l) => l.id === product.defaultLineId)
          ? product.defaultLineId
          : "";
    if (isBuiltPc && lineId) {
      assignProductToLine(product, lineId, null);
      return;
    }
    addItem(itemFromProduct(product, "1", lineId));
  }

  /* ————— quote actions ————— */

  /** Presupuesto formal: pide una empresa como cliente. Con una empresa ya elegida sigue directo; si no, abre el alta. */
  function startFormal() {
    if (busy) return;
    const invalid = validateItems(items);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    const chosen = customers.find((c) => c.id === customerId);
    if (chosen?.kind === "EMPRESA") {
      if (detail) void saveDraft(null, { kind: "FORMAL", customerId, customerName: chosen.name });
      else void createQuote(null, { kind: "FORMAL", customerId, customerName: chosen.name });
      return;
    }
    setFormalCompanyOpen(true);
  }

  /** Empresa ya cargada que se llama "Consumidor Final": sirve para un formal cuando no hay datos del cliente. */
  const consumidorFinal = customers.find((c) => c.kind === "EMPRESA" && /^\s*consumidor\s+final\s*$/i.test(c.name));

  function useConsumidorFinal(company: Customer) {
    setFormalCompanyOpen(false);
    setCustomerId(company.id);
    if (detail) void saveDraft(null, { kind: "FORMAL", customerId: company.id, customerName: company.name });
    else void createQuote(null, { kind: "FORMAL", customerId: company.id, customerName: company.name });
  }

  function onFormalCompanySaved(company: Customer) {
    setFormalCompanyOpen(false);
    setCustomers((cur) => [...cur, company].sort((a, b) => a.name.localeCompare(b.name)));
    setCustomerId(company.id);
    if (detail) void saveDraft(null, { kind: "FORMAL", customerId: company.id, customerName: company.name });
    else void createQuote(null, { kind: "FORMAL", customerId: company.id, customerName: company.name });
  }

  /** Huella de lo que lleva el presupuesto: sirve para avisar si se cambió algo después de generar la imagen. */
  const refSig = filledItems(items).map((i) => `${i.name.trim()}×${i.quantity}`).join("|");
  const refItems = () => filledItems(items).map((i) => ({ name: i.name, quantity: Number(i.quantity) || 1, imageUrl: i.imageUrl ?? null, productId: i.productId || null }));
  const refStale = (refJob.job.status === "ready" || refJob.job.status === "generating") && refJob.job.sig !== refSig;

  /** Cambia la imagen incluida; la que se reemplaza y nunca se guardó en el presupuesto se borra del almacenamiento. */
  function applyRefImage(next: ReferenceImage | null) {
    if (refImage && refImage.key !== refSavedKey && refImage.key !== next?.key) {
      void api("/quote-reference-image", { method: "DELETE", body: { key: refImage.key } }).catch(() => undefined);
    }
    refDirtyRef.current = true;
    refQuoteIdRef.current = selectedId;
    setRefImage(next);
  }

  function generateRef(style: ReferenceStyle) {
    if (filledItems(items).length === 0) return;
    void refJob.start(refItems(), refSig, style);
  }

  function includeRef() {
    const image = refJob.keep();
    if (image) applyRefImage({ url: image.url, key: image.key });
    setRefOpen(false);
    setNotice("Imagen de referencia incluida: va en el presupuesto y en el PDF cuando lo guardes.");
  }

  /** Deja la imagen elegida en el presupuesto (o la quita) antes de armar el PDF, para que ya salga en él. */
  async function persistReferenceImage(familyId: string): Promise<string> {
    if (!refImage && !refSavedKey) return "";
    try {
      await api(`/quote-reference-image/${familyId}`, { method: "PUT", body: { image: refImage } });
      refDirtyRef.current = false;
      setRefSavedKey(refImage?.key ?? null);
      return "";
    } catch (err) {
      return ` La imagen de referencia no se pudo guardar: ${errorMessage(err)}`;
    }
  }

  const [webChecking, setWebChecking] = useState(false);

  /** Revisa ahora precios y stock contra la tienda (si no, lo hace solo a los 2 días). */
  async function checkWebQuote() {
    if (!detail || webChecking) return;
    setWebChecking(true);
    setError(null);
    try {
      const result = await api<{ checked: boolean; alerts: unknown[]; updatedPrices: boolean }>(`/quotes/${detail.id}/web-check`, { method: "POST" });
      if (!result.checked) {
        setError("No se pudo consultar la tienda web. Probá de nuevo en unos minutos.");
      } else {
        const fresh = await api<Quote>(`/quotes/${detail.id}`);
        applyDetail(fresh, false);
        setList((current) => current.map((row) => (row.id === fresh.id ? fresh : row)));
        setNotice(result.alerts.length ? `Revisión lista: ${result.alerts.length} aviso(s).${result.updatedPrices ? " Se actualizaron los precios." : ""}` : "Revisión lista: sin cambios.");
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWebChecking(false);
    }
  }

  /** Abre el modal del Presupuesto Web: elegir qué líneas FIJAS lleva y sumar ítems libres. `source` = ítems de otro presupuesto (vista previa). */
  function openWebQuote(source?: { items: ItemDraft[]; name: string; customerId: string }) {
    if (busy) return;
    const base = source?.items ?? items;
    const invalid = validateItems(base);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    setWebSource(source ?? null);
    setWebOpen(true);
  }

  /** Arma el presupuesto nuevo con los precios que confirmó el modal. No toca el original si la creación falla. */
  async function applyWebQuote(result: WebQuoteApply): Promise<string | null> {
    const source = webSource;
    const base = source?.items ?? items;
    const components = filledItems(base).filter((item) => !isExtraLine(item.name));
    const priced = components.map((item, index) => {
      const next = result.components[index];
      if (!next) return item;
      return {
        ...item,
        productId: "",
        name: next.name,
        source: { label: "Web", color: WEB_COLOR },
        imageUrl: next.imageUrl ?? item.imageUrl ?? null,
        costArs: next.costArs,
        saleArs: next.saleArs,
        markupPct: next.markupPct,
        priceMode: "sale" as const,
        ...(next.ivaBps != null ? { ivaPct: ivaPctFromBps(next.ivaBps), ivaAuto: false } : {}),
      };
    });
    const extraItems = result.extras.map((line) => ({
      ...blankItem(),
      name: line.name,
      costArs: line.costArs,
      saleArs: line.saleArs,
      markupPct: line.markupPct,
      priceMode: "sale" as const,
      quantity: "1",
    }));
    const webItems = [...priced, ...extraItems];
    const keepObservation = source ? "" : observation.trim();
    const webObservation = keepObservation;
    if (source) {
      return createQuote(null, {
        kind: "SIMPLE",
        items: webItems,
        isBuiltPc: true,
        componentPrices: true,
        keepEditor: true,
        webMeta: result.webMeta,
        noticeSuffix: result.noticeSuffix,
        observation: webObservation,
        customerId: source.customerId,
        customerName: source.name,
        requestId: "",
        collectionIds: [],
        detached: true,
      });
    }
    return createQuote(null, {
      kind: "SIMPLE",
      items: webItems,
      isBuiltPc: true,
      componentPrices: true,
      keepEditor: true,
      webMeta: result.webMeta,
      noticeSuffix: result.noticeSuffix,
      observation: webObservation,
      // La solicitud y las colecciones quedan para el presupuesto común.
      requestId: "",
      collectionIds: [],
    });
  }

  async function createQuote(e: FormEvent | null, opts?: { kind: "FORMAL" | "SIMPLE"; customerId?: string; customerName?: string; items?: ItemDraft[]; isBuiltPc?: boolean; componentPrices?: boolean; webMeta?: WebQuoteApply["webMeta"]; keepEditor?: boolean; noticeSuffix?: string; requestId?: string; collectionIds?: string[]; detached?: boolean; observation?: string }): Promise<string | null> {
    e?.preventDefault();
    const pdfKind = opts?.kind ?? pdfKindFromSubmit(e!);
    const effectiveCustomerId = opts?.customerId ?? customerId;
    // El presupuesto web trae sus propios ítems (precios de la tienda + armado, garantía y Windows) y es siempre PC armada.
    const quoteItems = opts?.items ?? items;
    const quoteIsBuiltPc = opts?.isBuiltPc ?? isBuiltPc;
    const quoteRequestId = opts?.requestId ?? requestId;
    const quoteCollectionIds = opts?.collectionIds ?? collectionIds;
    // El botón de presupuesto formal no pasa por la validación del formulario: sin nombre interno usa el de la empresa.
    const effectiveName = (opts?.detached ? "" : internalName.trim()) || opts?.customerName || quoteItems[0]?.name?.trim() || "Presupuesto";
    const invalid = validateItems(quoteItems) ?? (opts?.detached ? null : tradeInError());
    if (invalid) {
      setError(invalid);
      return invalid;
    }
    // El web trae su propia oferta (webMeta). El común, incluido el formal, guarda la nota si está tildada.
    const pdfOverrides = {
      ...(opts?.componentPrices ? { showComponentPrices: "MOSTRAR" as const } : {}),
      ...(wifiNote && !opts?.webMeta && !opts?.componentPrices ? { offerWifi: "MOSTRAR" as const } : {}),
    };
    setBusy(true);
    // Si viene de crear la empresa en el modal, el navegador ya no deja abrir pestañas: se descarga el archivo.
    const pdfTab = opts ? null : window.open("about:blank", "_blank");
    setError(null);
    setNotice(null);
    try {
      const created = await api<Quote>("/quotes", {
        method: "POST",
        body: {
          internalName: effectiveName,
          customerId: effectiveCustomerId || null,
          requestId: quoteRequestId || null,
          isBuiltPc: quoteIsBuiltPc,
          kind: opts?.detached ? "PC" : isCombo ? "COMBO" : "PC",
          publicObservation: (opts?.observation ?? (opts?.detached ? "" : observation.trim())) || null,
          tradeIns: opts?.detached ? null : tradeInsPayload(),
          collectionIds: quoteCollectionIds,
          items: itemsToPayload(quoteItems),
          ...(Object.keys(pdfOverrides).length ? { pdfOverrides } : {}),
          ...(opts?.webMeta ? { webMeta: opts.webMeta } : {}),
        },
      });
      const refNote = created.id && !opts?.detached && !opts?.keepEditor ? await persistReferenceImage(created.id) : "";
      teachIva(filledItems(quoteItems).filter((i) => i.ivaAuto === false).map((i) => ({ name: i.name.trim(), ivaBps: ivaBpsFromPct(ivaOf(i)) })));
      if (!opts?.keepEditor) {
        if (editorDraftKey) removeQuoteDraft(editorDraftKey);
        setDraftRecovered(false);
      }
      setNotice(
        (refNote ? `Presupuesto creado.${refNote}` : quoteRequestId
          ? "Presupuesto creado y solicitud marcada como Lista."
          : quoteCollectionIds.length
            ? `Presupuesto creado y agregado a ${quoteCollectionIds.length} colección(es).`
            : "Presupuesto creado.") + (opts?.noticeSuffix ?? ""),
      );
      if (created.id) {
        if (!opts?.keepEditor) {
          applyDetail(created, false);
          setSelectedId(created.id);
        }
        setList((current) => [created, ...current.filter((row) => row.id !== created.id)]);
        if (opts?.keepEditor) setNotice(`Presupuesto web ${created.visibleNumber} creado y descargado. El presupuesto común que estás armando sigue igual, sin armado, licencia ni garantía.${opts.noticeSuffix ?? ""}`);
        await api(`/quotes/${created.id}/pdf`, {
          method: "POST",
          body: { kind: pdfKind },
        });
        if (opts) await downloadAuthenticated(`/quotes/${created.id}/pdf/${pdfKind}`, `${created.visibleNumber}-${pdfKind}.pdf`);
        else if (pdfTab) pdfTab.location.href = `/api/quotes/${created.id}/pdf/${pdfKind}`;
        else window.open(`/api/quotes/${created.id}/pdf/${pdfKind}`, "_blank", "noopener");
        if (!opts?.keepEditor) void loadSideData(created.id);
      }
      return null;
    } catch (err) {
      pdfTab?.close();
      const message = errorMessage(err);
      setError(message);
      return message;
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft(e: FormEvent | null, opts?: { kind: "FORMAL"; customerId: string; customerName?: string }) {
    e?.preventDefault();
    const pdfKind = opts?.kind ?? pdfKindFromSubmit(e!);
    const effectiveCustomerId = opts?.customerId ?? customerId;
    const effectiveName = internalName.trim() || opts?.customerName || items[0]?.name?.trim() || "Presupuesto";
    if (!selectedId) return;
    const invalid = validateItems(items) ?? tradeInError();
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      // Una colección protegida no se modifica: guardar los cambios crea otro presupuesto igual.
      const guarded = await currentProtectedCollections(selectedId, collections);
      const asCopy = guarded.length > 0;
      const saved = await api<Quote>(asCopy ? "/quotes" : `/quotes/${selectedId}`, {
        method: asCopy ? "POST" : "PUT",
        body: {
          ...(asCopy ? { kind: isCombo ? "COMBO" : "PC" } : { reason: saveReason.trim() || null }),
          internalName: effectiveName,
          customerId: effectiveCustomerId || null,
          requestId: requestId || null,
          isBuiltPc,
          publicObservation: observation.trim() || null,
          tradeIns: tradeInsPayload(),
          // La copia no entra a las colecciones protegidas (ahí queda el original).
          collectionIds: asCopy ? collectionIds.filter((id) => !guarded.some((c) => c.id === id)) : collectionIds,
          items: itemsToPayload(items),
          pdfOverrides: wifiOverrides(activeVersion?.pdfOverrides, wifiNote),
        },
      });
      const targetId = asCopy ? saved.id : selectedId;
      const refNote = await persistReferenceImage(targetId);
      teachIva(filledItems(items).filter((i) => i.ivaAuto === false).map((i) => ({ name: i.name.trim(), ivaBps: ivaBpsFromPct(ivaOf(i)) })));
      setSaveReason("");
      const savedDraftKey = quoteDraftKey(selectedId);
      removeQuoteDraft(savedDraftKey);
      setDraftRecovered(false);
      applyDetail(saved, false);
      if (asCopy) {
        setSelectedId(saved.id);
        setList((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
      } else {
        setList((current) => current.map((row) => (row.id === saved.id ? saved : row)));
      }
      const copyNote = asCopy ? ` ${copyInsteadNotice(detail?.visibleNumber ?? "El presupuesto", guarded.map((c) => c.name))}` : "";
      // El PDF sale primero: recargar catálogo/timeline no tiene que frenar la descarga.
      try {
        await api(`/quotes/${targetId}/pdf`, { method: "POST", body: { kind: pdfKind } });
        await downloadAuthenticated(
          `/quotes/${targetId}/pdf/${pdfKind}`,
          `${saved.visibleNumber}-${pdfKind}.pdf`,
        );
        setNotice(refNote ? `Cambios guardados.${refNote}${copyNote}` : `${asCopy ? "Presupuesto nuevo guardado." : "Cambios guardados."} Descargando PDF…${copyNote}`);
      } catch {
        setNotice(
          asCopy ? `Presupuesto nuevo guardado.${copyNote}` : refNote ? `Cambios guardados.${refNote}` : isDraft
            ? (requestId ? "Cambios guardados. Solicitud en Lista si seguía en preparación." : "Cambios guardados.")
            : "Nueva versión guardada; la enviada quedó intacta.",
        );
      }
      void loadSideData(targetId);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function duplicateQuote(id: string | null = selectedId) {
    if (!id) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const duplicated = await api<Quote>(`/quotes/${id}/duplicate`, {
        method: "POST",
      });
      setSelectedId(duplicated.id);
      applyDetail(duplicated);
      await Promise.all([loadSideData(duplicated.id), refreshQuotes()]);
      setDrawerOpen(true);
      setNotice("Listo: presupuesto nuevo creado a partir de este, con sus productos y precios.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleCollection(id: string, checked: boolean) {
    const next = checked
      ? [...new Set([...collectionIds, id])]
      : collectionIds.filter((cid) => cid !== id);
    setCollectionIds(next);
    // Si el presupuesto ya existe, la membresía se puede actualizar aunque no sea borrador.
    if (!selectedId || !detail) return;
    const draftNow = getActiveVersion(detail)?.state === "BORRADOR";
    if (draftNow) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/quotes/${selectedId}/collections`, {
        method: "PUT",
        body: { collectionIds: next },
      });
      setNotice("Colecciones actualizadas.");
      await reloadDetail(selectedId);
      await refreshQuotes();
    } catch (err) {
      setCollectionIds(collectionIds);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function retarget() {
    applySaleTotal(retargetArs);
    setRetargetArs("");
  }

  const activeVersion = detail ? getActiveVersion(detail) : null;
  const isDraft = !detail || activeVersion?.state === "BORRADOR";
  const filtered = useMemo(() => {
    const compareBigInt = (left: string | undefined, right: string | undefined) => {
      let leftValue = 0n;
      let rightValue = 0n;
      try {
        leftValue = BigInt(left ?? 0);
      } catch {
        /* use zero */
      }
      try {
        rightValue = BigInt(right ?? 0);
      } catch {
        /* use zero */
      }
      return leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
    };

    let rows = [...list];
    if (familyFilterKey) {
      const q = filter.trim().toLowerCase();
      if (q) {
        rows = rows.filter((quote) => {
          const customerName = quote.customer?.name ?? "";
          return (
            quote.visibleNumber.toLowerCase().includes(q) ||
            quote.internalName.toLowerCase().includes(q) ||
            customerName.toLowerCase().includes(q)
          );
        });
      }
      if (stateFilter) {
        rows = rows.filter((quote) => getActiveVersion(quote)?.state === stateFilter);
      }
      if (branchFilter) {
        rows = rows.filter((quote) => quote.branch?.id === branchFilter);
      }
    }
    if (kindFilter) {
      rows = rows.filter((quote) => (getActiveVersion(quote)?.pdfs ?? []).some((pdf) => pdf.kind === kindFilter));
    }

    return rows.sort((left, right) => {
      const leftVersion = getActiveVersion(left);
      const rightVersion = getActiveVersion(right);
      if (sort === "price-asc") {
        return compareBigInt(leftVersion?.totalSaleCents, rightVersion?.totalSaleCents);
      }
      if (sort === "price-desc") {
        return compareBigInt(rightVersion?.totalSaleCents, leftVersion?.totalSaleCents);
      }
      if (familyFilterKey) {
        const order = new Map(familyFilterKey.split(",").map((id, index) => [id, index]));
        const leftOrder = order.get(left.id) ?? 0;
        const rightOrder = order.get(right.id) ?? 0;
        if (leftOrder !== rightOrder) return leftOrder - rightOrder;
      }
      const leftCreatedAt = leftVersion?.createdAt ? new Date(leftVersion.createdAt).getTime() : 0;
      const rightCreatedAt = rightVersion?.createdAt ? new Date(rightVersion.createdAt).getTime() : 0;
      return sort === "created-asc"
        ? leftCreatedAt - rightCreatedAt
        : rightCreatedAt - leftCreatedAt;
    });
  }, [list, sort, familyFilterKey, filter, stateFilter, branchFilter, kindFilter]);

  const stats = useMemo(() => {
    let sent = 0;
    let accepted = 0;
    let amount = 0n;
    for (const q of list) {
      const v = getActiveVersion(q);
      if (v?.state === "ENVIADO") sent += 1;
      if (v?.state === "ACEPTADO") {
        accepted += 1;
        try {
          amount += BigInt(v.totalSaleCents);
        } catch {
          /* ignore */
        }
      }
    }
    return { sent, accepted, amount: amount.toString() };
  }, [list]);

  const draftTotal = useMemo(() => {
    let total = 0n;
    for (const item of filledItems(items)) {
      try {
        total += BigInt(lineTotalCents(item.saleArs, item.quantity));
      } catch {
        /* ignore */
      }
    }
    return total.toString();
  }, [items]);

  const tradeInTotal = useMemo(() => tradeIns.reduce((sum, t) => sum + tradeInCents(t), 0n), [tradeIns]);
  const draftNet = (() => { const total = BigInt(draftTotal); return total > tradeInTotal ? total - tradeInTotal : 0n; })();

  const tradeGiven = () => tradeIns.filter((t) => t.name.trim() || t.valueArs.trim());
  function tradeInError(): string | null {
    const given = tradeGiven();
    for (const t of given) {
      if (!t.name.trim()) return "Poné el nombre del producto que entrega el cliente.";
      if (tradeInCents(t) <= 0n) return `Poné el valor de “${t.name.trim()}” (producto del cliente).`;
    }
    if (given.length && tradeInTotal > BigInt(draftTotal)) return "Lo que entrega el cliente supera el total del presupuesto.";
    return null;
  }
  /** null limpia lo que hubiera guardado una versión anterior. */
  function tradeInsPayload() {
    const given = tradeGiven();
    return given.length
      ? { showValues: tradeShowValues, items: given.map((t) => ({ name: t.name.trim(), valueCents: tradeInCents(t).toString() })) }
      : null;
  }
  function openTradeIn() {
    if (!tradeIns.length) setTradeIns([newTradeIn()]);
    setTradeOpen(true);
  }
  /** Al cerrar se descartan las filas vacías. */
  function closeTradeIn() {
    setTradeIns((current) => current.filter((t) => t.name.trim() || t.valueArs.trim()));
    setTradeOpen(false);
  }
  /** Resumen del presupuesto en texto, listo para pegar en WhatsApp (negritas con *). */
  async function copyWhatsappSummary() {
    const rows = filledItems(items).map((item) => {
      const qty = Math.max(1, Math.trunc(Number(item.quantity) || 1));
      return `• ${qty > 1 ? `${qty} x ` : ""}${item.name.trim()} — ${formatArs(lineTotalCents(item.saleArs, item.quantity))}`;
    });
    const customerName = customers.find((c) => c.id === customerId)?.name;
    const closing = tradeInTotal > 0n
      ? [`Subtotal: ${formatArs(draftTotal)}`, `Productos del cliente: − ${formatArs(tradeInTotal)}`, `*A pagar: ${formatArs(draftNet)}*`]
      : [`*Total: ${formatArs(draftTotal)}*`];
    const text = [customerName ? `Presupuesto para ${customerName}` : "Presupuesto", "", ...rows, "", ...closing, "", "The Gamer Shop"].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setWaCopy("copied");
    } catch {
      setWaCopy("error");
    }
    window.setTimeout(() => setWaCopy("idle"), 2600);
  }

  /** Costo, venta, ganancia y markup efectivo de lo que hay en pantalla (no de lo guardado). */
  const draftTotals = useMemo(() => {
    let cost = 0n;
    let sale = 0n;
    for (const item of filledItems(items)) {
      try {
        const qty = BigInt(Math.max(0, Math.trunc(Number(item.quantity) || 0)));
        cost += BigInt(parseArsToCents(item.costArs)) * qty;
        sale += BigInt(parseArsToCents(item.saleArs)) * qty;
      } catch {
        /* ignore */
      }
    }
    const profit = sale - cost;
    const markupBps = cost === 0n ? 0 : Number((profit * 10000n + (profit < 0n ? -cost / 2n : cost / 2n)) / cost);
    return { cost: cost.toString(), sale: sale.toString(), profit: profit.toString(), markupBps };
  }, [items]);

  /** Pone el mismo % de ganancia en todos los ítems (recalcula la venta desde el costo). */
  function applyGlobalMarkup() {
    const pct = globalMarkupPct.trim().replace(",", ".");
    if (!pct || Number.isNaN(Number(pct)) || Number(pct) < 0) {
      setError("Escribí o elegí un % de ganancia válido.");
      return;
    }
    let changed = 0;
    setItems((prev) =>
      prev.map((item) => {
        if (isSlotEmpty(item)) return item;
        changed += 1;
        return applyDraftMarkup(item, pct);
      }),
    );
    setError(null);
    setNotice(`Ganancia del ${pct} % aplicada a ${changed} ${changed === 1 ? "ítem" : "ítems"}.`);
  }

  function applyRounding() {
    const step = Number(roundStepPesos);
    if (!step) {
      setError("Elegí un redondeo antes de aplicarlo.");
      return;
    }
    let changed = 0;
    const next = items.map((item) => {
      if (isSlotEmpty(item)) return item;
      try {
        const saleCents = parseArsToCents(item.saleArs);
        const rounded = roundCentsToPesosStep(saleCents, step);
        if (rounded !== saleCents) changed += 1;
        return applyDraftSale(item, centsToInput(rounded));
      } catch {
        return item;
      }
    });
    setItems(next);
    setError(null);
    setNotice(
      changed
        ? `Precios redondeados a múltiplos de $ ${step.toLocaleString("es-AR")}.`
        : "Los precios ya estaban redondeados.",
    );
  }

  return (
    <div>
      {embedded ? null : (
        <>
      <PageHeader
        eyebrow="Operación"
        title="Presupuestos"
        subtitle="Creá, versioná y seguí el estado de cada presupuesto. El editor se abre a pantalla completa."
        actions={
          <>
            <button type="button" className="btn-ghost" onClick={() => void loadList()}>
              Recargar
            </button>
            <button type="button" onClick={openNew}>
              + Nuevo presupuesto
            </button>
          </>
        }
      />

      <StatStrip>
        <Stat label="Total presupuestos" value={list.length} accent="var(--ink)" />
        <Stat label="Enviados" value={stats.sent} accent="var(--info)" />
        <Stat label="Aceptados" value={stats.accepted} accent="var(--ok)" />
        <Stat
          label="Ventas aceptadas"
          value={<span className="money">{formatArs(stats.amount)}</span>}
          accent="var(--red)"
        />
      </StatStrip>
        </>
      )}

      {error && !drawerOpen ? <Alert>{error}</Alert> : null}
      {notice && !drawerOpen ? <Alert tone="ok">{notice}</Alert> : null}

      <div className="filter-bar">
        <div className="filter-search">
          <SearchInput
            value={filter}
            onChange={setFilter}
            placeholder="Buscar por número, nombre, cliente o producto"
          />
        </div>
        <label className={`filter-field${stateFilter ? " active" : ""}`}>
          <span>Estado</span>
          <select
            aria-label="Filtrar por estado"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value as QuoteState | "")}
          >
            <option value="">Todos</option>
            {QUOTE_STATES.map((s) => (
              <option key={s} value={s}>
                {STATE_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label className={`filter-field${branchFilter ? " active" : ""}`}>
          <span>Local</span>
          <select
            aria-label="Filtrar por local"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
          >
            <option value="">Todos</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className={`filter-field${sort !== "created-desc" ? " active" : ""}`}>
          <span>Ordenar por</span>
          <select
            aria-label="Ordenar presupuestos"
            value={sort}
            onChange={(e) => setSort(e.target.value as QuoteSort)}
          >
            {QUOTE_SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="qkind-filter" role="group" aria-label="Filtrar por tipo de presupuesto">
          <button type="button" className={`qkind all${kindFilter === "" ? " on" : ""}`} aria-pressed={kindFilter === ""} onClick={() => setKindFilter("")}>Todos</button>
          {KINDS.map(([k, label]) => (
            <button key={k} type="button" className={`qkind ${k.toLowerCase()}${kindFilter === k ? " on" : ""}`} aria-pressed={kindFilter === k} title={`Presupuestos con PDF ${label.toLowerCase()} generado`} onClick={() => setKindFilter(kindFilter === k ? "" : k)}>{label}</button>
          ))}
        </div>
        <button type="button" className="btn-web btn-sm" onClick={openNew} title="Abre un presupuesto nuevo: cargá los componentes y tocá Crear Presupuesto Web">
          Crear Presupuesto Web
        </button>
        {filter || stateFilter || branchFilter || kindFilter || sort !== "created-desc" ? (
          <button type="button" className="btn-ghost btn-sm filter-clear" onClick={() => { setKindFilter(""); clearFilters(); }}>
            Limpiar filtros
          </button>
        ) : null}
      </div>
      <p className="filter-count">
        {filtered.length} presupuesto{filtered.length === 1 ? "" : "s"}
        {filter || stateFilter || branchFilter || kindFilter ? " con los filtros actuales" : ""}
      </p>

      {loading && list.length === 0 ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <EmptyState icon="▤" title="Sin presupuestos">
          {filter || stateFilter || branchFilter || kindFilter
            ? "No hay coincidencias."
            : embedded
              ? "Esta colección no tiene presupuestos. Editá la colección para asociar uno."
              : "Creá tu primer presupuesto para empezar."}
        </EmptyState>
      ) : (
        <>
        <div className="table-wrap desktop-list">
          <table>
            <thead>
              <tr>
                <th>Número</th>
                <th>Nombre</th>
                <th>Cliente</th>
                <th>Estado</th>
                <th>Tipo</th>
                <th>Local</th>
                <th>Creado por</th>
                <th className="right">Total</th>
                <th>Acciones rápidas</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((quote) => {
                const version = getActiveVersion(quote);
                const cname =
                  quote.customer?.name ??
                  customers.find((c) => c.id === quote.customerId)?.name ??
                  "—";
                const productsLine = getQuoteItems(quote)
                  .filter((item) => (item.name ?? "").trim())
                  .map((item) =>
                    item.quantity > 1 ? `${item.name} ×${item.quantity}` : item.name,
                  )
                  .join("  ·  ");
                return (
                  <Fragment key={quote.id}>
                    <tr className={`clickable quote-row-main qk-${quoteKind(version?.pdfs)}`} onClick={() => void openQuote(quote.id)}>
                      <td>
                        <span className="cell-strong">{quote.visibleNumber}</span><WebQuoteWarning version={version} />
                        <span className="cell-sub">v{version?.version ?? quote.activeVersion}</span>
                      </td>
                      <td>{quote.internalName}</td>
                      <td>{cname}</td>
                      <td>
                        {version ? (
                          <Pill tone={STATE_TONE[version.state]}>{STATE_LABEL[version.state]}</Pill>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <div className="qkind-chips" aria-label="Tipos de PDF generados">
                          {madeKinds(version?.pdfs).length === 0 ? (
                            <span className="qkindchip simple last" title="Todavía no se generó ningún PDF: se ve como Normal">Normal</span>
                          ) : madeKinds(version?.pdfs).map(([k, label]) => (
                            <span key={k} className={`qkindchip ${k.toLowerCase()}${k === quoteKind(version?.pdfs) ? " last" : ""}`} title={`PDF ${label.toLowerCase()} generado${k === quoteKind(version?.pdfs) ? " (el último)" : ""}`}>{label}</span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <span
                          className="badge"
                          title="Local de creación — la impresión puede usar cualquier local según quién imprima"
                        >
                          {quote.branch?.name ?? "—"}
                        </span>
                      </td>
                      <td>{version?.creator?.displayName || version?.creator?.username || "—"}</td>
                      <td className="num">{formatArs(version?.totalSaleCents)}</td>
                      <td>
                        <div className="form-actions" onClick={(event) => event.stopPropagation()}>
                          <button type="button" onClick={() => void printQuote(quote)}>
                            Imprimir
                          </button>
                          <button type="button" onClick={() => void editQuote(quote)}>
                            Editar
                          </button>
                          <button type="button" onClick={() => void duplicateQuote(quote.id)}>
                            Crear uno similar
                          </button>
                          {(quote.versions?.length ?? 0) > 1 ? (
                            <button type="button" className="btn-ghost" onClick={() => void showHistory(quote)}>
                              Historial
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn-danger"
                            onClick={() => void deleteQuote(quote)}
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                    {productsLine ? (
                      <tr
                        className="clickable quote-row-products"
                        onClick={() => void openQuote(quote.id)}
                      >
                        <td colSpan={9} className="quote-products-cell">
                          {productsLine}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mobile-card-list" aria-label="Presupuestos">
          {filtered.map((quote) => {
            const version = getActiveVersion(quote);
            const cname = quote.customer?.name ?? customers.find((c) => c.id === quote.customerId)?.name ?? "—";
            const productsLine = getQuoteItems(quote).filter((item) => (item.name ?? "").trim()).map((item) => item.quantity > 1 ? `${item.name} ×${item.quantity}` : item.name).join(" · ");
            const kind = quoteKind(version?.pdfs);
            return <article className={`mobile-list-card qk-card qk-${kind}`} key={quote.id} onClick={() => void openQuote(quote.id)}>
              <span className="qk-ribbon" title={`Presupuesto ${KIND_LABEL[kind].toLowerCase()}`}>{KIND_LABEL[kind]}</span>
              <div className="mobile-card-head">
                <div><strong>{quote.visibleNumber}</strong><WebQuoteWarning version={version} /><span className="cell-sub">v{version?.version ?? quote.activeVersion} · {cname}</span></div>
                <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                  <span
                    className="badge"
                    title="Local de creación — la impresión puede usar cualquier local según quién imprima"
                  >
                    {quote.branch?.name ?? "—"}
                  </span>
                  {version ? <Pill tone={STATE_TONE[version.state]}>{STATE_LABEL[version.state]}</Pill> : null}
                </div>
              </div>
              <div className="mobile-card-title">{quote.internalName}</div>
              {productsLine ? <p className="mobile-card-detail">{productsLine}</p> : null}
              <div className="mobile-card-total"><span>Total</span><strong>{formatArs(version?.totalSaleCents)}</strong></div>
              <div className="mobile-card-actions" onClick={(event) => event.stopPropagation()}>
                <button type="button" onClick={() => void printQuote(quote)}>Imprimir</button>
                <button type="button" onClick={() => void editQuote(quote)}>Editar</button>
                <button type="button" onClick={() => void duplicateQuote(quote.id)}>Crear uno similar</button>
                {(quote.versions?.length ?? 0) > 1 ? <button type="button" className="btn-ghost" onClick={() => void showHistory(quote)}>Historial</button> : null}
                <button type="button" className="btn-danger" onClick={() => void deleteQuote(quote)}>Eliminar</button>
              </div>
            </article>;
          })}
        </div>
        </>
      )}

      <CustomerEditorModal
        open={formalCompanyOpen}
        initialKind="EMPRESA"
        lockKind
        title="Empresa para el presupuesto formal"
        intro="El presupuesto formal va a nombre de una empresa. Cargá sus datos y se genera al instante; si ya la tenés cargada, cerrá esto y elegila en Cliente."
        submitLabel="Crear empresa y generar presupuesto"
        extra={consumidorFinal ? (
          <button type="button" className="btn" onClick={() => useConsumidorFinal(consumidorFinal)}>
            Usar “{consumidorFinal.name}” (sin cargar datos)
          </button>
        ) : undefined}
        onClose={() => setFormalCompanyOpen(false)}
        onSaved={onFormalCompanySaved}
      />

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={detail ? detail.visibleNumber : "Nuevo presupuesto"}
        badge={
          activeVersion ? (
            <>
              <Pill tone={STATE_TONE[activeVersion.state]}>{STATE_LABEL[activeVersion.state]}</Pill>
              <span className="badge">v{activeVersion.version}</span>
            </>
          ) : (
            <span className="badge">Borrador nuevo</span>
          )
        }
        footer={
          <>
            {!detail ? (
              <>
                <button type="submit" form="quote-form" data-pdf-kind="SIMPLE" disabled={busy}>
                  {busy ? "Creando…" : "Crear presupuesto"}
                </button>
                <button type="button" className="btn-formal quote-foot-secondary" disabled={busy} onClick={startFormal} title="Presupuesto formal para empresas: a nombre de una empresa, con precio unitario y sin los textos de la tienda">
                  Presupuesto Formal
                </button>
                <button type="submit" form="quote-form" data-pdf-kind="DETALLADO" className="btn-detallado quote-foot-secondary" disabled={busy}>
                  Generar presupuesto detallado
                </button>
              </>
            ) : null}
            {detail && isDraft ? (
              <>
                <button type="submit" form="quote-form" data-pdf-kind="SIMPLE" disabled={busy}>
                  {busy ? "Guardando…" : "Guardar y descargar PDF"}
                </button>
                <button type="button" className="btn-formal quote-foot-secondary" disabled={busy} onClick={startFormal} title="Presupuesto formal para empresas: a nombre de una empresa, con precio unitario y sin los textos de la tienda">
                  Presupuesto Formal
                </button>
                <button type="submit" form="quote-form" data-pdf-kind="DETALLADO" className="btn-detallado quote-foot-secondary" disabled={busy}>
                  Generar presupuesto detallado
                </button>
              </>
            ) : null}
            {webMode ? (
              <button type="button" className="btn-web" disabled={busy} onClick={() => openWebQuote()} title="Crea un presupuesto nuevo con los precios de la tienda, el costo de INVID / ELIT / NEW BYTES, el armado y los extras a elección">
                CREAR PRESUPUESTO WEB
              </button>
            ) : null}
            <span className="quote-foot-total">
              <span className="quote-foot-total-label">{tradeInTotal > 0n ? "A pagar" : "Total del presupuesto"}</span>
              <strong>{formatArs(tradeInTotal > 0n ? draftNet : draftTotal)}</strong>
              {isDraft ? (
                <button type="button" className="btn-ghost btn-sm" disabled={busy || filledItems(items).length === 0} onClick={openTotalEdit} title="Ajustar el total de la venta (como en LITE)">
                  Editar total
                </button>
              ) : null}
            </span>
            <span className="spacer" />
            {detail && detail.isBuiltPc && acustockWrite ? (
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => setAcustockPcOpen(true)} title="Crear o actualizar esta PC armada en AcuStock y publicarla en la web">
                PC en AcuStock
              </button>
            ) : null}
            {detail ? (
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => void duplicateQuote()} title="Crea un presupuesto nuevo con los mismos productos y precios">
                Duplicar
              </button>
            ) : null}
            <button type="button" className="btn-ghost" onClick={() => setDrawerOpen(false)}>
              Cerrar
            </button>
          </>
        }
      >
        {error ? <Alert>{error}</Alert> : null}
        {notice ? <Alert tone="ok">{notice}</Alert> : null}
        {draftRecovered ? (
          <div className="alert alert-info" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <span>
              <strong>Estás viendo un borrador sin guardar</strong> de este presupuesto (quedó en este navegador). Puede tener un nombre, cliente o
              precios distintos de los guardados.
            </span>
            <button type="button" className="btn-ghost btn-sm" onClick={discardRecoveredDraft}>
              Descartar y ver lo guardado
            </button>
          </div>
        ) : null}

        {detail && activeVersion?.webMeta ? (
          <WebQuoteAlerts version={activeVersion} onCheck={() => void checkWebQuote()} checking={webChecking} />
        ) : null}

        <label className={`wifi-note${wifiNote ? " on" : ""}`} title="El PDF ofrece una placa WiFi PCIe en un bloque naranja, sin sumarla al total">
          <input type="checkbox" checked={wifiNote} onChange={(e) => setWifiNote(e.target.checked)} disabled={busy} />
          <span>Agregar Nota de Placa Wifi</span>
          {wifiNote && hasWifi(filledItems(items)) ? (
            <span className="wifi-note-hint">La PC ya trae WiFi: la nota no va a salir en el PDF.</span>
          ) : null}
        </label>

        <label className={`web-switch${webMode ? " on" : ""}`} title="Crea un presupuesto nuevo con los precios de la tienda web">
          <input type="checkbox" role="switch" checked={webMode} onChange={(e) => setWebMode(e.target.checked)} disabled={busy} />
          <span className="web-switch-track" aria-hidden="true"><span className="web-switch-thumb" /></span>
          <span className="web-switch-label">CREAR PRESUPUESTO WEB</span>
          {webMode ? (
            <span className="web-switch-hint">
              Habilita el botón CREAR PRESUPUESTO WEB: productos publicados en la web a su precio de venta, con el costo de INVID, ELIT y NEW BYTES. Crear presupuesto y los PDF siguen sacando el presupuesto común, sin armado, licencia ni garantía.
            </span>
          ) : null}
        </label>

        <form
          id="quote-form"
          className="form-grid card card-pad"
          onSubmit={detail ? saveDraft : createQuote}
        >
          <h3 className="panel-title">Datos generales</h3>
          <div className="quote-general-row">
            <Field label="Nombre interno" hint="Solo para vos: es como aparece el presupuesto en la lista. No sale en el PDF ni lo ve el cliente." htmlFor="q-name">
              <input
                id="q-name"
                value={internalName}
                onChange={(e) => setInternalName(e.target.value)}
                required
                autoFocus={!detail}
                placeholder="Ej: PC gamer Ryzen 5 — Juan"
                disabled={Boolean(detail) && !isDraft}
              />
            </Field>
            <Field label="Cliente">
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                disabled={Boolean(detail) && !isDraft}
              >
                <option value="">Sin cliente</option>
                {customers.some((c) => c.kind === "EMPRESA") ? (
                  <optgroup label="Empresas">
                    {customers.filter((c) => c.kind === "EMPRESA").map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.cuit ? ` · ${c.cuit}` : ""}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                <optgroup label={customers.some((c) => c.kind === "EMPRESA") ? "Consumidores finales" : "Clientes"}>
                  {customers.filter((c) => c.kind !== "EMPRESA").map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </Field>
          </div>
          <div className="quote-general-flags">
            <Checkbox
              label="Es PC armada"
              checked={isBuiltPc}
              onChange={(v) => void toggleBuiltPc(v)}
              disabled={(Boolean(detail) && !isDraft) || busy}
            />
            <span className="section-note">
              {isBuiltPc
                ? "Las líneas se listan en el presupuesto; sin producto asignado no aparecen en el PDF."
                : "Simple: solo totales. Detallado: cantidad, unitario y subtotal."}
            </span>
          </div>
          <div className="quote-ref-row">
            <button type="button" className={`quote-ref-btn motion-ok ${refJob.job.status}${refImage ? " on" : ""}`} onClick={() => setRefOpen(true)} aria-haspopup="dialog">
              <span className="quote-ref-ico" aria-hidden="true">{refJob.job.status === "generating" ? <span className="qref-spin" /> : refJob.job.status === "ready" ? "✓" : "▣"}</span>
              <span className="quote-ref-copy">
                <strong>Imagen de referencia</strong>
                <small>{refJob.job.status === "generating" ? "Generando en segundo plano…" : refJob.job.status === "ready" ? "Lista para revisar" : refImage ? "Incluida en el presupuesto y el PDF" : "Opcional · cómo quedaría la PC"}</small>
              </span>
            </button>
            {refImage ? <img className="quote-ref-thumb" src={refImage.url} alt="Imagen de referencia incluida" /> : null}
          </div>
          <div className="quote-ref-row quote-extra-row">
            <button type="button" className={`quote-ref-btn quote-trade-btn${tradeInTotal > 0n ? " on" : ""}`} onClick={openTradeIn} aria-haspopup="dialog" disabled={(Boolean(detail) && !isDraft) || busy}>
              <span className="quote-ref-ico has-img" aria-hidden="true"><img src={swapIcon.src} alt="" width={28} height={28} /></span>
              <span className="quote-ref-copy">
                <strong>Productos del cliente</strong>
                <small>{tradeInTotal > 0n ? `− ${formatArs(tradeInTotal)} a cuenta` : "Entrega algo como parte de pago"}</small>
              </span>
            </button>
            <button type="button" className={`quote-ref-btn quote-wa-btn${waCopy === "copied" ? " copied" : ""}${waCopy === "error" ? " failed" : ""}`} disabled={filledItems(items).length === 0} onClick={() => void copyWhatsappSummary()} title="Copia un resumen del presupuesto listo para pegar en WhatsApp">
              <span className="quote-ref-ico has-img" aria-hidden="true"><img src={wspIcon.src} alt="" width={28} height={28} /></span>
              <span className="quote-ref-copy">
                <strong>{waCopy === "copied" ? "¡Presupuesto copiado!" : waCopy === "error" ? "No se pudo copiar" : "Copiar para WhatsApp"}</strong>
                <small>{waCopy === "copied" ? "Ya está como texto: pegalo en WhatsApp" : waCopy === "error" ? "El navegador bloqueó el portapapeles" : "Resumen listo para pegar"}</small>
              </span>
            </button>
          </div>
          <details className="quote-more" open={Boolean(requestId || observation || isCombo || collectionIds.length)}>
            <summary>Más opciones <span className="section-note">solicitud, combo, observación y colecciones</span></summary>
          <div className="grid-2">
            <Field label="Solicitud vinculada">
              <select
                value={requestId}
                onChange={(e) => setRequestId(e.target.value)}
                disabled={Boolean(detail) && !isDraft}
              >
                <option value="">Sin solicitud</option>
                {requests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </Field>
            <div>
              <div style={{ marginTop: "0.6rem" }}>
                <Checkbox
                  label="Es combo para la tienda"
                  checked={isCombo}
                  onChange={(v) => void toggleCombo(v)}
                  disabled={(Boolean(detail) && !isDraft) || busy}
                />
                <p className="section-note" style={{ marginTop: "0.35rem" }}>
                  Pack de productos (teclado + mouse + auriculares, etc.) que se publica en la tienda como un producto único. El precio del presupuesto es el precio final; el descuento y el tachado se configuran en Publicación web.
                </p>
              </div>
            </div>
          </div>
          <Field label="Observación pública" htmlFor="q-obs">
            <textarea
              id="q-obs"
              rows={2}
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              disabled={Boolean(detail) && !isDraft}
            />
          </Field>
          {detail && !isDraft ? (
            <Field
              label="Nombre de esta nueva versión (opcional)"
              hint="Editar un presupuesto ya enviado crea una versión nueva; este nombre la identifica en el historial."
              htmlFor="q-save-reason"
            >
              <input
                id="q-save-reason"
                value={saveReason}
                onChange={(e) => setSaveReason(e.target.value)}
                placeholder="Ej: cambié la fuente por una más económica"
              />
            </Field>
          ) : null}
          <div>
            <h4 className="panel-title" style={{ marginBottom: "0.5rem", fontSize: "0.95rem" }}>
              Colecciones
            </h4>
            {collections.length === 0 ? (
              <p className="section-note">
                No hay colecciones activas. Creá una desde el menú Colecciones.
              </p>
            ) : (
              <div className="qcolls" role="group" aria-label="Colecciones">
                {collections.map((c) => (
                  <label key={c.id} className={`qcoll${collectionIds.includes(c.id) ? " on" : ""}${busy ? " disabled" : ""}`}>
                    <input type="checkbox" hidden checked={collectionIds.includes(c.id)} disabled={busy} onChange={(e) => void toggleCollection(c.id, e.target.checked)} />
                    <span className="qcoll-mark" aria-hidden="true">{collectionIds.includes(c.id) ? "✓" : "+"}</span>
                    {c.icon ? `${c.icon} ` : ""}{c.name}
                  </label>
                ))}
              </div>
            )}
            <p className="section-note" style={{ marginTop: "0.35rem" }}>
              {detail && !isDraft
                ? "Los cambios de colección se guardan al instante (no dependen del borrador)."
                : "Al guardar el presupuesto quedará en las colecciones marcadas."}
            </p>
          </div>
          </details>
        </form>

        <div className="card card-pad">
          <div className="items-head">
            <h3 className="panel-title" style={{ margin: 0 }}>
              Ítems ({filledItems(items).length}
              {isBuiltPc ? ` / ${items.length}` : ""})
              {isBuiltPc ? <span className="badge" style={{ marginLeft: "0.5rem" }}>PC armada</span> : null}
              {isCombo ? <span className="badge" style={{ marginLeft: "0.5rem" }}>Combo tienda</span> : null}
            </h3>
          </div>
          {isBuiltPc ? (
            <Alert tone="info">
              {pcLines.length > 0 ? (
                <>
                  Cada línea aparece abajo en el presupuesto. Completá las que necesites: las vacías
                  no se guardan ni salen en el PDF, pero sirven para ir aprendiendo el armado.
                </>
              ) : (
                <>Configurá líneas en Catálogo → Líneas PC para armar el esquema de la PC.</>
              )}
            </Alert>
          ) : null}

          {!isDraft ? (
            <Alert tone="info">
              La versión activa no es borrador: no se puede editar. Creá una nueva versión para
              modificar ítems.
            </Alert>
          ) : (
            <div className="picker" ref={pickerRef}>
              {browserOpen ? (
                <ProductBrowserModal
                  items={browserItems}
                  loading={nodo.loading || web.loading || catalogPickerLoading}
                  query={pickerQuery}
                  sourceBar={<SourceBar providers={nodoProviders} sel={sel} error={nodoProvidersError} />}
                  single={Boolean(pickingLineId || replaceItemKey)}
                  onConfirm={addBrowserPicks}
                  onClose={() => setBrowserOpen(false)}
                />
              ) : null}
              <SourceBar providers={nodoProviders} sel={sel} error={nodoProvidersError} />
              <div className="picker-input">
                <div className="search">
                  <span className="ico" aria-hidden="true">
                    ⌕
                  </span>
                  <input
                    ref={pickerInputRef}
                    value={pickerQuery}
                    onChange={(e) => {
                      setPickerQuery(e.target.value);
                      setPickerOpen(true);
                    }}
                    onFocus={() => setPickerOpen(true)}
                    onKeyDown={onPickerKeyDown}
                    placeholder={
                      pickingLineId
                        ? `Buscar para ${lineById.get(activeLineId)?.name ?? "línea"}… (↑↓ Enter)`
                        : isBuiltPc
                          ? "Buscar producto o combo, o tocá “Elegir” en una línea…"
                          : "Buscar producto o combo… (↑↓ Enter)"
                    }
                    aria-label="Buscar producto o combo"
                    aria-autocomplete="list"
                    aria-activedescendant={
                      pickerActive >= 0 ? `picker-opt-${pickerActive}` : undefined
                    }
                    autoComplete="off"
                  />
                </div>
                {pickingLineId || replaceItemKey ? (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      setPickingLineId(null);
                      setReplaceItemKey(null);
                      setPickerQuery("");
                      setPickerOpen(false);
                    }}
                  >
                    {pickingLineId ? "Cancelar línea" : "Cancelar cambio"}
                  </button>
                ) : !isBuiltPc || webMode ? (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => addItem({ ...blankItem(), manual: true }, true)}
                  >
                    + Ítem libre
                  </button>
                ) : null}
              </div>

              {pickerOpen && (((sel.own || sel.acustock) && (pickerQuery.trim() || pickingLineId)) || nodoWanted || webWanted) ? (
                <div className="picker-stack">
                  <button type="button" className="pb-viewall" onMouseDown={(e) => e.preventDefault()} onClick={() => setBrowserOpen(true)}>
                    ⊞ VER TODOS
                  </button>
                  {webWanted ? (
                    <div className="picker-results nodo-results" role="listbox">
                      <div className="picker-section">
                        <p className="picker-section-label">Productos web · precio de venta</p>
                        {web.loading ? <p className="picker-empty">Buscando en la web…</p> : null}
                        {web.error ? <p className="picker-empty" role="alert">{web.error}</p> : null}
                        {!web.loading && !web.error && web.items.length === 0 ? <p className="picker-empty">Sin resultados en la web.</p> : null}
                        {web.items.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            role="option"
                            aria-selected={false}
                            className="picker-option nodo"
                            style={{ "--nc": WEB_COLOR } as React.CSSProperties}
                            onClick={() => addWebItem(r)}
                          >
                            <span className="po-name">
                              <img className="po-logo" src={WEB_LOGO} alt="" width={22} height={22} />
                              <span className="po-tag nodo-tag">Web</span>
                              {r.name}
                              {r.sku ? <span className="cell-sub">SKU: {r.sku}</span> : null}
                            </span>
                            <span className="po-price">{formatArs(r.priceCents)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {nodoWanted ? (
                <div className="picker-results nodo-results" role="listbox">
                  <div className="picker-section">
                    <p className="picker-section-label">
                      Distribuidores · costo + IVA en pesos
                    </p>
                    {nodo.loading ? <p className="picker-empty">Buscando en distribuidores…</p> : null}
                    {nodo.error ? <p className="picker-empty" role="alert">{nodo.error}</p> : null}
                    {!nodo.loading && !nodo.error && pickerQuery.trim().length >= 2 && nodo.items.length === 0 ? (
                      <p className="picker-empty">Sin resultados con stock.</p>
                    ) : null}
                    {nodo.items.map((r) => (
                      <button
                        key={r.offerId}
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="picker-option nodo"
                        style={{ "--nc": providerColor(nodoProviders, r.providerId) } as React.CSSProperties}
                        onClick={() => { addNodoItem(r); setPickerQuery(""); setPickerOpen(false); }}
                      >
                        <span className="po-name">
                          {providerLogo(r.providerName) ? <img className="po-logo" src={providerLogo(r.providerName)!} alt="" width={22} height={22} /> : null}
                          <span className="po-tag nodo-tag">{r.providerName}</span>
                          {r.name}
                          <span className="cell-sub">
                            {[r.sku ? `SKU: ${r.sku}` : "", r.brand ?? "", r.stock !== null ? `stock ${r.stock}` : "", r.stale ? "precio desactualizado" : ""]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <span className="po-price" title={r.originalCurrency === "USD" ? `US$ ${r.originalCostIva.toLocaleString("es-AR")} × ${r.fxRate}` : undefined}>
                          {formatArs(r.costIvaCents)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {(sel.own || sel.acustock) && pickerOpen && (pickerQuery.trim() || pickingLineId) ? (
                <div className="picker-results" role="listbox">
                  {pickerComboMatches.length > 0 ? (
                    <div className="picker-section">
                      <p className="picker-section-label">Combos</p>
                      {pickerComboMatches.map((combo) => {
                        const idx = pickerOptions.findIndex(
                          (o) => o.kind === "combo" && o.combo.id === combo.id,
                        );
                        return (
                          <button
                            key={combo.id}
                            id={`picker-opt-${idx}`}
                            type="button"
                            role="option"
                            aria-selected={pickerActive === idx}
                            className={`picker-option combo${pickerActive === idx ? " is-active" : ""}`}
                            onMouseEnter={() => setPickerActive(idx)}
                            onClick={() => addCombo(combo)}
                          >
                            <span className="po-name">
                              <span className="po-tag">Combo</span>
                              {combo.name}
                            </span>
                            <span className="po-price">
                              {combo.items.length} producto{combo.items.length === 1 ? "" : "s"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                  {pickerOptions.some((o) => o.kind === "product") ? (
                    <div className="picker-section">
                      {pickingLineId && !pickerQuery.trim() ? (
                        <p className="picker-section-label">
                          {lineSuggestions.length
                            ? "Sugeridos / usados en esta línea"
                            : "Productos de esta línea"}
                        </p>
                      ) : (
                        <p className="picker-section-label">Productos de presupuestos</p>
                      )}
                      {pickerOptions
                        .map((opt, idx) => ({ opt, idx }))
                        .filter(
                          (
                            row,
                          ): row is { opt: { kind: "product"; product: Product }; idx: number } =>
                            row.opt.kind === "product",
                        )
                        .map(({ opt, idx }) => {
                          const p = opt.product;
                          return (
                            <button
                              key={p.id}
                              id={`picker-opt-${idx}`}
                              type="button"
                              role="option"
                              aria-selected={pickerActive === idx}
                              className={`picker-option${pickerActive === idx ? " is-active" : ""}`}
                              onMouseEnter={() => setPickerActive(idx)}
                              onClick={() =>
                                pickingLineId
                                  ? assignProductToLine(p, activeLineId, replaceItemKey)
                                  : addItem(itemFromProduct(p))
                              }
                            >
                              <span className="po-name">{p.name}</span>
                              <span className="po-price">
                                {formatArs(p.salePriceCents)} · {formatBps(p.markupBps)}
                                {activeLineId && p.defaultLineId === activeLineId
                                  ? " · esta línea"
                                  : ""}
                                {p.lastUsedAt
                                  ? ` · usado ${new Date(p.lastUsedAt).toLocaleDateString("es-AR")}`
                                  : ""}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  ) : null}
                  {catalogPickerMatches.length > 0 ? (
                    <div className="picker-section">
                      <p className="picker-section-label">Catálogo AcuStock</p>
                      {pickerOptions
                        .map((opt, idx) => ({ opt, idx }))
                        .filter(
                          (
                            row,
                          ): row is {
                            opt: { kind: "catalog"; product: CatalogPickerItem };
                            idx: number;
                          } => row.opt.kind === "catalog",
                        )
                        .map(({ opt, idx }) => {
                          const p = opt.product;
                          return (
                            <button
                              key={p.mpn}
                              id={`picker-opt-${idx}`}
                              type="button"
                              role="option"
                              aria-selected={pickerActive === idx}
                              className={`picker-option${pickerActive === idx ? " is-active" : ""}`}
                              onMouseEnter={() => setPickerActive(idx)}
                              onClick={() => addCatalogItem(p)}
                            >
                              <span className="po-name">
                                <span className="po-tag">AcuStock</span>
                                {p.title}
                                {p.mpn || p.brand ? (
                                  <span className="cell-sub">
                                    {[p.mpn ? `SKU: ${p.mpn}` : "", p.brand ?? ""]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </span>
                                ) : null}
                              </span>
                              <span className="po-price">
                                {p.costCents ? `Costo AcuStock ${formatArs(p.costCents)}` : "Sin costo"}
                                {BigInt(p.priceCents || "0") > 0n ? ` · Venta web ${formatArs(p.priceCents)}` : ""}
                                {` · stock ${p.stockQuantity}`}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  ) : null}
                  {catalogPickerLoading ? (
                    <p className="picker-empty">Buscando en catálogo…</p>
                  ) : null}
                  {!catalogPickerLoading &&
                  !nodoWanted &&
                  !webWanted &&
                  !pickerOptions.some(
                    (o) => o.kind === "product" || o.kind === "combo" || o.kind === "catalog",
                  ) ? (
                    <p className="picker-empty">
                      {pickingLineId && !pickerQuery.trim()
                        ? "Escribí para buscar un producto para esta línea."
                        : "No hay productos ni combos que coincidan."}
                    </p>
                  ) : null}
                  <div className="picker-create">
                    {(() => {
                      const createIdx = pickerOptions.findIndex((o) => o.kind === "create");
                      const freeIdx = pickerOptions.findIndex((o) => o.kind === "free");
                      return (
                        <>
                          {createIdx >= 0 ? (
                            <button
                              id={`picker-opt-${createIdx}`}
                              type="button"
                              role="option"
                              aria-selected={pickerActive === createIdx}
                              className={`picker-option${pickerActive === createIdx ? " is-active" : ""}`}
                              onMouseEnter={() => setPickerActive(createIdx)}
                              onClick={openCreateProduct}
                            >
                              <span className="po-name">
                                + Crear producto “{pickerQuery.trim()}”
                                {activeLineId
                                  ? ` en ${lineById.get(activeLineId)?.name ?? "línea"}`
                                  : ""}
                              </span>
                              <span className="po-price">y agregarlo</span>
                            </button>
                          ) : null}
                          {freeIdx >= 0 ? (
                            <button
                              id={`picker-opt-${freeIdx}`}
                              type="button"
                              role="option"
                              aria-selected={pickerActive === freeIdx}
                              className={`picker-option${pickerActive === freeIdx ? " is-active" : ""}`}
                              onMouseEnter={() => setPickerActive(freeIdx)}
                              onClick={() =>
                                addItem({ ...blankItem(), name: pickerQuery.trim(), manual: true }, true)
                              }
                            >
                              <span className="po-name">Agregar solo a este presupuesto</span>
                              <span className="po-price">sin crear producto</span>
                            </button>
                          ) : null}
                        </>
                      );
                    })()}
                  </div>
                </div>
              ) : null}
                </div>
              ) : null}
            </div>
          )}

          {items.length === 0 ? (
            <EmptyState icon="⌕" title="Sin ítems">
              {isBuiltPc
                ? "Configurá líneas en Catálogo → Líneas PC y activá PC armada de nuevo."
                : "Buscá un producto o combo arriba para agregarlo. Si no existe, podés crearlo en el momento."}
            </EmptyState>
          ) : (
            <>
            <div className="table-wrap mt quote-items-desktop">
              <table className="items-table">
                <thead>
                  <tr>
                    {isBuiltPc ? <th>Línea</th> : null}
                    <th>Nombre</th>
                    <th className="right">Cantidad</th>
                    <th className="right">Costo</th>
                    <th className="right">% Markup</th>
                    <th className="right">Precio de venta</th>
                    <th className="right" title="IVA incluido en el precio. Sugerido por la categoría: se puede cambiar">IVA</th>
                    <th className="right">Subtotal</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const editing = editingKey === item.key;
                    const empty = isSlotEmpty(item);
                    const lineName = item.lineId
                      ? lineById.get(item.lineId)?.name
                      : null;
                    const picking =
                      replaceItemKey === item.key ||
                      (Boolean(pickingLineId) &&
                        item.lineId === pickingLineId &&
                        empty);
                    const below = !empty && sellsBelowCost(item);
                    /** Click en un valor: la fila pasa a inputs y el clickeado toma el foco. */
                    const startEdit = (field: NonNullable<typeof editField>) => {
                      if (!isDraft || empty) return;
                      setEditField(field);
                      setEditingKey(item.key);
                    };
                    const clickable = isDraft && !empty;
                    const cellProps = (field: NonNullable<typeof editField>) =>
                      clickable
                        ? { className: "cell-click", title: "Click para editar", onClick: () => startEdit(field) }
                        : {};
                    return (
                      <tr
                        key={item.key}
                        onBlur={(e) => {
                          if (editing && !e.currentTarget.contains(e.relatedTarget as Node | null)) setEditingKey(null);
                        }}
                        className={[
                          editing ? "editing" : "",
                          empty ? "pc-slot-empty" : "",
                          picking ? "pc-slot-active" : "",
                          below ? "item-below-cost" : "",
                        ]
                          .filter(Boolean)
                          .join(" ") || undefined}
                      >
                        {isBuiltPc ? (
                          <td className="pc-line-cell">
                            <span className="pc-line-name">{lineName ?? "Extra"}</span>
                          </td>
                        ) : null}
                        <td className="item-name-cell">
                          {empty && isDraft ? (
                            <button
                              type="button"
                              className="btn-ghost pc-slot-pick"
                              onClick={() =>
                                item.lineId
                                  ? openReplaceOnLine(item.key, item.lineId)
                                  : undefined
                              }
                            >
                              {picking ? "Elegí un producto arriba…" : "Elegir producto…"}
                            </button>
                          ) : editing ? (
                            <input
                              className="name-input"
                              value={item.name}
                              onChange={(e) => setName(item.key, e.target.value)}
                              placeholder="Nombre del ítem"
                              autoFocus={editField === "name" || editField === null}
                            />
                          ) : (
                            <>
                              <span className="cell-strong" {...cellProps("name")}>{item.name || "(sin nombre)"}</span>
                              {item.source ? (
                                <OriginTag source={item.source} />
                              ) : item.productId ? null : (
                                <span className="cell-sub">ítem libre</span>
                              )}
                            </>
                          )}
                        </td>
                        <td className="right num">
                          {empty ? (
                            "—"
                          ) : editing ? (
                            <input
                              className="qty-input"
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) => setQuantity(item.key, e.target.value)}
                              autoFocus={editField === "quantity"}
                            />
                          ) : (
                            <span {...cellProps("quantity")}>{item.quantity}</span>
                          )}
                        </td>
                        <td className="right num">
                          {empty ? (
                            "—"
                          ) : editing ? (
                            <MoneyInput
                              className="money-input"
                              value={item.costArs}
                              onChange={(v) => setCost(item.key, v)}
                              placeholder="0"
                              autoFocus={editField === "cost"}
                            />
                          ) : (
                            <span {...cellProps("cost")}>{displayArs(item.costArs)}</span>
                          )}
                        </td>
                        <td className={`right num${below ? " neg" : ""}`}>
                          {empty ? (
                            "—"
                          ) : editing ? (
                            <input
                              className={`pct-input${below ? " neg" : ""}`}
                              list="tgs-markup-presets"
                              value={item.markupPct}
                              onChange={(e) => setMarkupPct(item.key, e.target.value)}
                              placeholder="30"
                              title="Elegí un % del desplegable o escribilo"
                              autoFocus={editField === "markup"}
                            />
                          ) : (
                            <span {...cellProps("markup")}>{`${item.markupPct || "0"} %`}</span>
                          )}
                        </td>
                        <td className={`right num${below ? " neg" : ""}`}>
                          {empty ? (
                            "—"
                          ) : editing ? (
                            <MoneyInput
                              className={`money-input${below ? " neg" : ""}`}
                              value={item.saleArs}
                              onChange={(v) => setSale(item.key, v)}
                              placeholder="0"
                              autoFocus={editField === "sale"}
                            />
                          ) : (
                            <span {...cellProps("sale")}>{displayArs(item.saleArs)}</span>
                          )}
                        </td>
                        <td className="right num">
                          {empty ? (
                            "—"
                          ) : isDraft ? (
                            <select
                              className={`iva-select${item.ivaAuto === false ? " iva-set" : " iva-auto"}`}
                              value={ivaOf(item)}
                              onChange={(e) => setIva(item.key, e.target.value)}
                              aria-label="IVA del ítem"
                              title={item.ivaAuto === false ? "IVA elegido" : "IVA sugerido según la categoría (podés cambiarlo)"}
                            >
                              {(IVA_PRESETS.includes(ivaOf(item)) ? IVA_PRESETS : [...IVA_PRESETS, ivaOf(item)]).map((v) => (
                                <option key={v} value={v}>{v.replace(".", ",")} %</option>
                              ))}
                            </select>
                          ) : (
                            <span className={item.ivaAuto === false ? "iva-set" : "iva-auto"} title={item.ivaAuto === false ? "IVA elegido" : "IVA sugerido según la categoría"}>
                              {ivaOf(item).replace(".", ",")} %
                            </span>
                          )}
                        </td>
                        <td className="right num">
                          {empty ? "—" : formatArs(lineTotalCents(item.saleArs, item.quantity))}
                        </td>
                        <td className="actions">
                          {isDraft ? (
                            <div className="item-actions">
                              {!empty ? (
                                <button
                                  type="button"
                                  className="btn-ghost btn-sm"
                                  title="Cambiar este producto por otro sin volver a armar el presupuesto"
                                  onClick={() => openReplace(item.key)}
                                >
                                  Cambiar
                                </button>
                              ) : isBuiltPc && item.lineId ? (
                                <button
                                  type="button"
                                  className="btn-ghost btn-sm"
                                  onClick={() => openReplaceOnLine(item.key, item.lineId)}
                                >
                                  Elegir
                                </button>
                              ) : null}
                              {!empty ? (
                                <button
                                  type="button"
                                  className="btn-danger btn-sm"
                                  onClick={() => removeItem(item.key)}
                                >
                                  {isBuiltPc && item.lineId ? "Vaciar" : "Eliminar"}
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="items-total-row">
                    <td colSpan={isBuiltPc ? 7 : 6} className="items-total-label">
                      Total de venta
                    </td>
                    <td className="right num items-total-value">{formatArs(draftTotal)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            {/* Totales en vivo: cambian con cada edición, no hace falta guardar para verlos. */}
            <div className="totals-bar">
              <div>
                <span>Costo total</span>
                <strong>{formatArs(draftTotals.cost)}</strong>
              </div>
              <div>
                <span>Venta total</span>
                <strong className="accent">{formatArs(draftTotals.sale)}</strong>
              </div>
              <div>
                <span>Ganancia</span>
                <strong className={BigInt(draftTotals.profit) < 0n ? "bad" : "good"}>{formatArs(draftTotals.profit)}</strong>
              </div>
              <div>
                <span>Markup efectivo</span>
                <strong>{formatBps(draftTotals.markupBps)}</strong>
              </div>
            </div>
            <div className="quote-items-mobile mt">
              {items.map((item, index) => {
                const editing = editingKey === item.key;
                const empty = isSlotEmpty(item);
                const lineName = item.lineId ? lineById.get(item.lineId)?.name : null;
                const picking = replaceItemKey === item.key || (Boolean(pickingLineId) && item.lineId === pickingLineId && empty);
                return <article className={`item-card${empty ? " pc-slot-empty" : ""}`} key={item.key} onBlur={(e) => { if (editing && !e.currentTarget.contains(e.relatedTarget as Node | null)) setEditingKey(null); }}>
                  <div className="item-card-top">
                    <span className="item-index">{index + 1}</span>
                    <div>{isBuiltPc ? <span className="cell-sub">{lineName ?? "Extra"}</span> : null}<strong>{empty ? "Componente sin elegir" : item.name || "(sin nombre)"}</strong>{!empty && item.source ? <OriginTag source={item.source} /> : null}</div>
                  </div>
                  {empty && isDraft ? <button type="button" className="btn-ghost" onClick={() => item.lineId ? openReplaceOnLine(item.key, item.lineId) : undefined}>{picking ? "Elegí un producto arriba…" : "Elegir producto…"}</button> : null}
                  {!empty && editing ? <>
                    <Field label="Nombre"><input value={item.name} onChange={(e) => setName(item.key, e.target.value)} /></Field>
                    <div className="item-fields">
                      <Field label="Cantidad"><input type="number" min={1} value={item.quantity} onChange={(e) => setQuantity(item.key, e.target.value)} /></Field>
                      <Field label="Costo"><MoneyInput value={item.costArs} onChange={(v) => setCost(item.key, v)} /></Field>
                      <Field label="Markup %"><input list="tgs-markup-presets" value={item.markupPct} onChange={(e) => setMarkupPct(item.key, e.target.value)} /></Field>
                      <Field label="Precio de venta"><MoneyInput value={item.saleArs} onChange={(v) => setSale(item.key, v)} /></Field>
                      <Field label="IVA">
                        <select
                          className={`iva-select${item.ivaAuto === false ? " iva-set" : " iva-auto"}`}
                          value={ivaOf(item)}
                          onChange={(e) => setIva(item.key, e.target.value)}
                          title={item.ivaAuto === false ? "IVA elegido" : "IVA sugerido según la categoría (podés cambiarlo)"}
                        >
                          {(IVA_PRESETS.includes(ivaOf(item)) ? IVA_PRESETS : [...IVA_PRESETS, ivaOf(item)]).map((v) => <option key={v} value={v}>{v.replace(".", ",")} %</option>)}
                        </select>
                      </Field>
                    </div>
                  </> : !empty ? <div className="item-fields mobile-item-values cell-click" title={isDraft ? "Tocá para editar" : undefined} onClick={() => { if (isDraft) { setEditField("name"); setEditingKey(item.key); } }}>
                    <div><span>Cantidad</span><strong>{item.quantity}</strong></div><div><span>Costo</span><strong>{displayArs(item.costArs)}</strong></div><div><span>Markup</span><strong className={sellsBelowCost(item) ? "neg" : undefined}>{item.markupPct || "0"} %</strong></div><div><span>Venta</span><strong className={sellsBelowCost(item) ? "neg" : undefined}>{displayArs(item.saleArs)}</strong></div>
                    <div>
                      <span>IVA</span>
                      {isDraft ? (
                        <select
                          className={`iva-select${item.ivaAuto === false ? " iva-set" : " iva-auto"}`}
                          value={ivaOf(item)}
                          onChange={(e) => setIva(item.key, e.target.value)}
                          title={item.ivaAuto === false ? "IVA elegido" : "IVA sugerido según la categoría (podés cambiarlo)"}
                        >
                          {(IVA_PRESETS.includes(ivaOf(item)) ? IVA_PRESETS : [...IVA_PRESETS, ivaOf(item)]).map((v) => <option key={v} value={v}>{v.replace(".", ",")} %</option>)}
                        </select>
                      ) : (
                        <strong>{ivaOf(item).replace(".", ",")} %</strong>
                      )}
                    </div>
                  </div> : null}
                  {!empty ? <div className="item-foot"><span>Subtotal</span><strong className="item-subtotal">{formatArs(lineTotalCents(item.saleArs, item.quantity))}</strong></div> : null}
                  {isDraft ? <div className="mobile-card-actions">
                    {!empty ? <button type="button" className="btn-ghost" onClick={() => openReplace(item.key)}>Cambiar</button> : isBuiltPc && item.lineId ? <button type="button" className="btn-ghost" onClick={() => openReplaceOnLine(item.key, item.lineId)}>Elegir</button> : null}
                    {!empty ? <button type="button" className="btn-danger" onClick={() => removeItem(item.key)}>{isBuiltPc && item.lineId ? "Vaciar" : "Eliminar"}</button> : null}
                  </div> : null}
                </article>;
              })}
              <div className="mobile-items-total"><span>Total de venta</span><strong>{formatArs(draftTotal)}</strong></div>
              <div className="mobile-items-total"><span>Costo · Ganancia</span><strong>{formatArs(draftTotals.cost)} · {formatArs(draftTotals.profit)} ({formatBps(draftTotals.markupBps)})</strong></div>
            </div>
            </>
          )}

          {filledItems(items).length > 0 && isDraft ? (
            <>
            <datalist id="tgs-markup-presets">
              {MARKUP_PRESETS.map((pct) => (
                <option key={pct} value={pct}>{pct} %</option>
              ))}
            </datalist>
            <div className="quote-round-bar">
              <div className="quote-round-copy">
                <strong>Ganancia general</strong>
                <span className="section-note" style={{ margin: 0 }}>
                  Aplica el mismo % de ganancia a todos los ítems. Después podés retocar cada línea.
                </span>
              </div>
              <div className="quote-round-actions">
                <input
                  className="pct-input"
                  list="tgs-markup-presets"
                  value={globalMarkupPct}
                  onChange={(e) => setGlobalMarkupPct(e.target.value)}
                  placeholder="% (ej: 30)"
                  aria-label="Ganancia general en %"
                  style={{ width: 110 }}
                />
                <button type="button" className="btn-ghost" disabled={!globalMarkupPct.trim() || busy} onClick={applyGlobalMarkup}>
                  Aplicar a todos
                </button>
              </div>
            </div>
            <div className="quote-round-bar">
              <div className="quote-round-copy">
                <strong>Redondeo de precios</strong>
                <span className="section-note" style={{ margin: 0 }}>
                  Ajusta el precio de venta de cada ítem al múltiplo elegido.
                </span>
              </div>
              <div className="quote-round-actions">
                <select
                  value={roundStepPesos}
                  onChange={(e) =>
                    setRoundStepPesos(e.target.value as typeof roundStepPesos)
                  }
                  aria-label="Paso de redondeo"
                >
                  <option value="">Sin redondeo</option>
                  <option value="100">A $ 100</option>
                  <option value="500">A $ 500</option>
                  <option value="1000">A $ 1.000</option>
                  <option value="5000">A $ 5.000</option>
                </select>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={!roundStepPesos || busy}
                  onClick={applyRounding}
                >
                  Aplicar redondeo
                </button>
              </div>
            </div>
            </>
          ) : null}
        </div>

        {hideFinancing ? (
          <button type="button" className="btn-ghost quote-fin-show" onClick={() => persistHideFinancing(false)}>
            Mostrar financiación
          </button>
        ) : (
          <div className="lite lt-embed quote-fin">
            <LiteFinancing
              totalCents={draftNet}
              plans={finPlans}
              listInterestBps={listInterestBps}
              loaded={finLoaded}
              onHide={() => persistHideFinancing(true)}
              settingsHref="/configuracion?tab=financiacion"
            />
          </div>
        )}

        {detail ? (
          <details className="quote-more">
            <summary>Estado, PDF, historial y sugerencias <span className="section-note">no hace falta para guardar</span></summary>
            <div className="card card-pad quote-ops">
              <div className="quote-ops-head">
                <div>
                  <h3 className="panel-title">Estado, PDF e historial</h3>
                  <p className="section-note">
                    {openedAsNewVersion
                      ? "Abriste una versión enviada/cerrada: se creó un borrador nuevo automáticamente."
                      : isDraft
                        ? "Estás en un borrador editable. Generá PDF o marcá el resultado comercial."
                        : "Esta versión ya no se edita; al reabrir se crea un borrador nuevo."}
                  </p>
                </div>
                {activeVersion ? (
                  <div className="form-actions">
                    <button type="button" disabled={busy} onClick={() => void duplicateQuote()} title="Crea un presupuesto nuevo con los mismos productos y precios, para arrancar desde acá">
                      {busy ? "Procesando…" : "Crear uno similar"}
                    </button>
                    <Pill tone={STATE_TONE[activeVersion.state]}>
                      v{activeVersion.version} · {STATE_LABEL[activeVersion.state]}
                    </Pill>
                  </div>
                ) : null}
              </div>

              <div className="quote-ops-grid">
                {detail ? <section>
                  <h4 className="ops-subtitle">Estado comercial</h4>
                  {activeVersion ? <Pill tone={STATE_TONE[activeVersion.state]}>{STATE_LABEL[activeVersion.state]}</Pill> : null}
                  <p className="section-note">El estado se actualiza desde la conversación de WhatsApp.</p>
                </section> : null}

                <section>
                  <h4 className="ops-subtitle">Generar PDF (versión actual)</h4>
                  <p className="section-note">
                    Sin vencimiento. Simple = PC agrupada; Detallado = precios por ítem.
                  </p>
                  <div className="form-actions">
                    <button
                      type="button"
                      disabled={!!pdfBusy || !selectedId || !isDraft}
                      onClick={() => void generatePdf("SIMPLE")}
                    >
                      {pdfBusy === "SIMPLE" ? "Generando…" : "Generar simple"}
                    </button>
                    <button
                      type="button"
                      className="btn-dark"
                      disabled={!!pdfBusy || !selectedId || !isDraft}
                      onClick={() => void generatePdf("DETALLADO")}
                    >
                      {pdfBusy === "DETALLADO" ? "Generando…" : "Generar detallado"}
                    </button>
                  </div>
                  {!isDraft ? (
                    <p className="muted" style={{ marginTop: "0.5rem" }}>
                      Para regenerar, reabrí el presupuesto (crea borrador nuevo).
                    </p>
                  ) : null}
                </section>

                <section>
                  <h4 className="ops-subtitle">Ajustes del borrador</h4>
                  <p className="section-note">Ajusta los precios de venta en proporción, igual que en LITE. No hace falta haber guardado.</p>
                  <Field label="Total de venta objetivo (ARS)" htmlFor="retarget">
                    <MoneyInput
                      id="retarget"
                      value={retargetArs}
                      onChange={(v) => setRetargetArs(v)}
                      disabled={!isDraft}
                      placeholder="Ej: 1200000"
                    />
                  </Field>
                  <div className="form-actions">
                    <button
                      type="button"
                      disabled={busy || !isDraft || !retargetArs.trim()}
                      onClick={() => void retarget()}
                    >
                      Ajustar total
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={busy || !isDraft}
                      onClick={() => void syncPrices()}
                    >
                      Sync precios catálogo
                    </button>
                  </div>
                </section>
              </div>

              <div className="quote-history">
                <div>
                  <h4 className="ops-subtitle">{(detail.versions?.length ?? 0) > 1 ? "Historial de versiones enviadas y PDF" : "PDF"}</h4>
                  <p className="muted">
                    {(detail.versions?.length ?? 0) > 1
                      ? "Cada versión es lo que se le mandó al cliente en su momento. Podés ver sus componentes, descargar el PDF o restaurarla."
                      : "Guardar no crea versiones: para arrancar otro presupuesto a partir de este, usá \"Crear uno similar\"."}
                  </p>
                  {!detail.versions?.length ? (
                    <p className="muted">Todavía no hay versiones.</p>
                  ) : (
                    <ul className="pdf-history">
                      {detail.versions.map((version) => (
                        <li key={version.id}>
                          <div>
                            <strong>v{version.version} · {STATE_LABEL[version.state]}{version.version === detail.activeVersion ? " · Actual" : ""}</strong>
                            <br />
                            <span className="cell-sub">{version.reason || "Sin nombre de cambio"}</span>
                            <br />
                            <span className="cell-sub">
                              {version.items.map((item) => item.frozenName ?? item.name).join(", ")}
                              {" · "}
                              {formatArs(version.totalSaleCents)}
                            </span>
                          </div>
                          <div className="form-actions">
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              onClick={() => {
                                setPreviewFamilyId(detail.id);
                                setPreviewVersion(version);
                              }}
                            >
                              Ver componentes
                            </button>
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              disabled={!!pdfBusy}
                              onClick={() => void downloadVersionPdf(version, "SIMPLE")}
                            >
                              PDF simple
                            </button>
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              disabled={!!pdfBusy}
                              onClick={() => void downloadVersionPdf(version, "DETALLADO")}
                            >
                              PDF detallado
                            </button>
                            {version.version !== detail.activeVersion ? (
                              <button
                                type="button"
                                className="btn-ghost btn-sm"
                                disabled={busy}
                                onClick={() => void restoreVersion(detail.id, version)}
                              >
                                Restaurar
                              </button>
                            ) : null}
                            {version.state === "BORRADOR" && version.version !== detail.activeVersion ? (
                              <button
                                type="button"
                                className="btn-danger btn-sm"
                                disabled={busy}
                                onClick={() => void deleteVersion(detail.id, version)}
                              >
                                Eliminar
                              </button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            <div className="two-col">
              <div className="card card-pad">
                <h3 className="panel-title">Presupuestos similares</h3>
                {sideLoading && !similar.length ? (
                  <p className="muted">Buscando…</p>
                ) : !similar.length ? (
                  <p className="muted">Sin coincidencias relevantes.</p>
                ) : (
                  <ul className="similar-list">
                    {similar.map((row) => (
                      <li key={row.familyId}>
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => void openQuote(row.familyId)}
                        >
                          {row.visibleNumber} · {row.internalName}
                        </button>
                        <strong>{row.score}%</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="card card-pad">
                <h3 className="panel-title">Componentes habituales</h3>
                {sideLoading && !habitual.length ? (
                  <p className="muted">Buscando…</p>
                ) : !habitual.length ? (
                  <p className="muted">Sin historial suficiente.</p>
                ) : (
                  <ul className="habitual-list">
                    {habitual.map((row) => (
                      <li key={`${row.productId ?? row.name}`}>
                        <span>
                          {row.name}
                          <span className="cell-sub">
                            {" "}
                            soporte {row.support}/{row.sampleSize}
                            {row.lineId && lineById.get(row.lineId)
                              ? ` · ${lineById.get(row.lineId)!.name}`
                              : ""}
                          </span>
                        </span>
                        {isDraft && row.productId ? (
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            onClick={() => applyHabitualSuggestion(row)}
                          >
                            Agregar
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </details>
        ) : null}
      </Drawer>

      <Modal
        open={!!versionEditQuote}
        title="Crear nueva versión"
        onClose={() => setVersionEditQuote(null)}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setVersionEditQuote(null)}>
              Cancelar
            </button>
            <button type="button" disabled={busy} onClick={() => void confirmVersionEdit()}>
              {busy ? "Creando…" : "Crear versión y editar"}
            </button>
          </>
        }
      >
        <p>
          La versión actual queda congelada. Se creará una copia editable en borrador.
        </p>
        <Field label="Nombre de este cambio (opcional)" htmlFor="version-reason">
          <input
            id="version-reason"
            value={versionReason}
            onChange={(event) => setVersionReason(event.target.value)}
            placeholder="Ej: Agregué SSD más grande"
            autoFocus
          />
        </Field>
      </Modal>

      <Modal
        open={!!historyQuote}
        title={`Versiones de ${historyQuote?.visibleNumber ?? ""}`}
        onClose={() => {
          setHistoryQuote(null);
          setPreviewVersion(null);
        }}
        wide
      >
        <div className="pdf-history">
          {(historyQuote?.versions ?? []).map((version) => (
            <div className="card card-pad" key={version.id}>
              <div className="form-actions">
                <Pill tone={STATE_TONE[version.state]}>
                  v{version.version} · {STATE_LABEL[version.state]}
                </Pill>
                {version.version === historyQuote?.activeVersion ? <span className="badge">Última</span> : null}
              </div>
              <strong>{version.reason || "Sin nombre de cambio"}</strong>
              <span className="cell-sub">
                {version.createdAt ? new Date(version.createdAt).toLocaleString("es-AR") : "Sin fecha"}
                {" · "}
                {version.creator?.displayName || version.creator?.username || "Sin creador"}
              </span>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    if (!historyQuote) return;
                    setPreviewFamilyId(historyQuote.id);
                    setPreviewVersion(version);
                  }}
                >
                  Ver contenido
                </button>
                {version.version !== historyQuote?.activeVersion ? (
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => historyQuote && void restoreVersion(historyQuote.id, version)}
                  >
                    Restaurar
                  </button>
                ) : null}
                {version.state === "BORRADOR" && version.version !== historyQuote?.activeVersion ? (
                  <button
                    type="button"
                    className="btn-danger btn-sm"
                    disabled={busy}
                    onClick={() => historyQuote && void deleteVersion(historyQuote.id, version)}
                  >
                    Eliminar
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        open={totalEditOpen}
        title="Total de la venta"
        onClose={() => setTotalEditOpen(false)}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setTotalEditOpen(false)}>
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                applySaleTotal(totalEditValue);
                setTotalEditOpen(false);
              }}
            >
              Aplicar total
            </button>
          </>
        }
      >
        <p className="section-note">
          Escribí el total que querés. Los precios de los ítems se ajustan en proporción para llegar a ese valor
          {tradeInTotal > 0n ? " (antes de restar lo que entrega el cliente)" : ""}.
        </p>
        <Field label="Total" htmlFor="quote-total-edit">
          <MoneyInput id="quote-total-edit" value={totalEditValue} onChange={setTotalEditValue} placeholder="0" />
        </Field>
      </Modal>

      {replaceTarget ? <ReplaceProductModal currentName={items.find((i) => i.key === replaceTarget)?.name ?? ""} products={products} onPick={replaceItemWith} onClose={() => setReplaceTarget(null)} /> : null}

      <div className="lite lt-embed">
        {editProductTarget ? <LiteNewProduct product={editProductTarget} initialName={editProductTarget.name} lineId={editProductTarget.defaultLineId ?? ""} onCreated={onProductEdited} onCancel={() => setEditProductTarget(null)} /> : null}
        {tradeOpen ? (
          <TradeInModal
            items={tradeIns}
            setItems={setTradeIns}
            showValues={tradeShowValues}
            setShowValues={setTradeShowValues}
            total={BigInt(draftTotal)}
            onClose={closeTradeIn}
            onClear={() => { setTradeIns([]); setTradeOpen(false); }}
          />
        ) : null}
        {waCopy !== "idle" ? (
          <div className={`tgs-toast${waCopy === "error" ? " bad" : ""}`} role="status" aria-live="polite">
            <span className="tgs-toast-ico" aria-hidden="true">{waCopy === "copied" ? "✓" : "!"}</span>
            <span>{waCopy === "copied" ? "Presupuesto copiado como texto" : "No se pudo copiar el presupuesto"}</span>
          </div>
        ) : null}
        {refOpen ? (
          <LiteReferenceModal
            job={refJob.job}
            current={refImage}
            stale={refStale}
            itemCount={filledItems(items).length}
            suggested={suggestReferenceStyle(refItems())}
            onGenerate={generateRef}
            onCancel={refJob.discard}
            onInclude={includeRef}
            onDiscard={refJob.discard}
            onRemove={() => { applyRefImage(null); setRefOpen(false); }}
            onClose={() => setRefOpen(false)}
          />
        ) : (
          <LiteReferenceBubble job={refJob.job} stale={refStale} onOpen={() => setRefOpen(true)} onInclude={includeRef} onDiscard={refJob.discard} onRetry={() => generateRef(refJob.job.status === "error" ? refJob.job.style : suggestReferenceStyle(refItems()))} />
        )}
      </div>

      <Modal
        open={!!previewVersion}
        title={`Preview versión ${previewVersion?.version ?? ""}`}
        onClose={() => {
          setPreviewVersion(null);
          setPreviewFamilyId(null);
        }}
        wide
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setPreviewVersion(null)}>
              Cerrar
            </button>
            <button
              type="button"
              className="btn-web"
              disabled={busy || !previewVersion}
              title="Crea un presupuesto nuevo con los precios finales de la web, armado, garantía extendida TGS y Windows 11 Pro"
              onClick={() => {
                if (!previewVersion) return;
                const family = list.find((q) => q.id === previewFamilyId);
                const fromVersion: ItemDraft[] = previewVersion.items.map((item) => ({
                  ...blankItem(),
                  name: item.name ?? item.frozenName ?? "",
                  quantity: String(item.quantity),
                  costArs: centsToInput(item.costCents ?? item.frozenCostCents ?? "0"),
                  saleArs: centsToInput(item.salePriceCents ?? item.frozenSalePriceCents ?? "0"),
                  priceMode: "sale",
                  ivaPct: item.ivaBps != null ? ivaPctFromBps(item.ivaBps) : DEFAULT_IVA_PCT,
                  ivaAuto: item.ivaBps == null,
                }));
                openWebQuote({ items: fromVersion, name: family?.internalName ?? "Presupuesto", customerId: family?.customerId ?? "" });
              }}
            >
              Crear Presupuesto Web
            </button>
            <button
              type="button"
              disabled={busy || !previewVersion || !previewFamilyId}
              onClick={() => previewVersion && previewFamilyId && void restoreVersion(previewFamilyId, previewVersion)}
            >
              {busy ? "Restaurando…" : "Restaurar versión"}
            </button>
          </>
        }
      >
        <p>{previewVersion?.reason || "Sin nombre de cambio"}</p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Ítem</th><th>Cantidad</th><th className="right">Unitario</th><th className="right">Subtotal</th></tr>
            </thead>
            <tbody>
              {(previewVersion?.items ?? []).map((item) => (
                <tr key={item.id ?? `${item.position}-${item.name}`}>
                  <td>{item.name ?? item.frozenName}</td>
                  <td>{item.quantity}</td>
                  <td className="num">{formatArs(item.salePriceCents ?? item.frozenSalePriceCents)}</td>
                  <td className="num">{formatArs(item.subtotalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <strong>Total: {formatArs(previewVersion?.totalSaleCents)}</strong>
      </Modal>

      {acustockPcOpen && detail ? <AcustockPcPanel quoteId={detail.id} onClose={() => setAcustockPcOpen(false)} /> : null}

      <WebQuoteModal
        open={webOpen}
        busy={busy}
        components={filledItems(webSource?.items ?? items)
          .filter((item) => !isExtraLine(item.name))
          .map((item) => ({ name: item.name, quantity: item.quantity, saleArs: item.saleArs, web: item.web ?? null, keep: item.manual === true }))}
        onClose={() => setWebOpen(false)}
        onConfirm={applyWebQuote}
      />


      <Modal
        open={newProdOpen}
        title="Crear producto"
        onClose={() => setNewProdOpen(false)}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setNewProdOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="quick-product" disabled={creatingProd}>
              {creatingProd ? "Creando…" : "Crear y agregar"}
            </button>
          </>
        }
      >
        <form id="quick-product" className="form-grid" onSubmit={createProductAndAdd}>
          <p className="section-note">
            Se guarda en el catálogo y se agrega como ítem de este presupuesto.
          </p>
          <Field label="Nombre" htmlFor="np-name">
            <input
              id="np-name"
              value={newProd.name}
              onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
              required
              autoFocus
            />
          </Field>
          <div className="grid-2">
            <Field label="Costo (ARS)" htmlFor="np-cost" hint="Ej: 150000,50">
              <MoneyInput
                id="np-cost"
                value={newProd.costArs}
                onChange={(v) => setNewProd({ ...newProd, costArs: v })}
                required
              />
            </Field>
            <Field
              label="% Markup"
              htmlFor="np-markup"
              hint={
                newProd.costArs && newProd.markupPct
                  ? `Venta: ${displayArs(saleFromCostAndPct(newProd.costArs, newProd.markupPct))}`
                  : undefined
              }
            >
              <input
                id="np-markup"
                value={newProd.markupPct}
                onChange={(e) => setNewProd({ ...newProd, markupPct: e.target.value })}
                required
              />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
