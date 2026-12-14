/**
 * PCs armadas de AcuStock (api/v1/smartquotes-pcs.php) con la clave de ESCRITURA (Configuración › AcuStock).
 *
 * Smart Quotes manda la PC de un presupuesto con las mismas opciones del creador de PCs armadas de AcuStock:
 *  - referencia_externa = id del presupuesto: un reenvío actualiza esa PC, nunca crea otra;
 *  - precio: fijo (por defecto el efectivo del presupuesto) o suma de piezas + armado (monto o %);
 *  - las piezas son productos de AcuStock (producto_id), elegidos en Smart Quotes para cada ítem del presupuesto;
 *  - categoría, descripción (automática o escrita a mano) y «stock libre» por pieza, como en el editor.
 * Publicar y despublicar hacen lo mismo que los botones del creador. Nada se manda solo: todo sale de un botón.
 * Los cortes de red se reintentan acá (un reenvío con la misma referencia no duplica); un 429 no, porque el límite es por minuto.
 */
import { decryptSecret } from "@tgs/config";
import { db } from "@tgs/database";
import { AcustockError, acustockRequest, normalizeAcustockBase, type AcustockFetch } from "./acustock-catalog.js";

export type AcustockPcPiece = { productId: number; quantity: number; freeStock?: boolean };

export type AcustockAssembly = { type: "monto"; cents: bigint } | { type: "pct"; pct: number };
export type AcustockDescription = { mode: "auto" } | { mode: "auto_forzar" } | { mode: "manual"; text: string; short?: string | null };

export type AcustockPcInput = {
  externalRef: string;
  name: string | null;
  suggestName: boolean;
  pieces: AcustockPcPiece[];
  /** «fijo» (por defecto) usa fixedPriceCents; «suma» = suma de las piezas + armado, se actualiza sola en AcuStock. */
  priceMode?: "fijo" | "suma";
  /** Precio fijo en centavos (por defecto el efectivo del presupuesto). Obligatorio con priceMode «fijo». */
  fixedPriceCents: bigint | null;
  /** Armado con precio «suma». null/undefined = lo que AcuStock tenga (o su tipo de armado). */
  assembly?: AcustockAssembly | null;
  publish: boolean;
  publishAnyway: boolean | null;
  categoryId?: number | null;
  imageUrls?: string[];
  description?: AcustockDescription;
};

/** Centavos → "12345.67" (como pide AcuStock), sin flotantes. */
export function centsToPesos(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  return `${negative ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
}

/** Una misma pieza en dos ítems va una sola vez, con las cantidades sumadas. El orden es el que llega a AcuStock. */
export function mergeAcustockPieces(pieces: AcustockPcPiece[]): AcustockPcPiece[] {
  const merged = new Map<number, AcustockPcPiece>();
  for (const p of pieces) {
    const prev = merged.get(p.productId);
    merged.set(p.productId, prev ? { ...prev, quantity: prev.quantity + p.quantity, freeStock: Boolean(prev.freeStock || p.freeStock) } : { ...p });
  }
  return [...merged.values()];
}

function assemblyFields(assembly: AcustockAssembly | null | undefined): Record<string, unknown> {
  if (!assembly) return {};
  if (assembly.type === "monto") {
    if (assembly.cents < 0n) throw new Error("El armado no puede ser negativo");
    return { armado_tipo: "monto", armado_valor: centsToPesos(assembly.cents) };
  }
  if (!Number.isFinite(assembly.pct) || assembly.pct < 0) throw new Error("El porcentaje de armado no es válido");
  return { armado_tipo: "pct", armado_valor: Math.round(assembly.pct * 100) / 100 };
}

function descriptionFields(d: AcustockDescription | undefined): Record<string, unknown> {
  if (!d || d.mode === "auto") return { descripcion_modo: "auto" };
  if (d.mode === "auto_forzar") return { descripcion_modo: "auto_forzar" };
  if (!d.text.trim()) throw new Error("Escribí la descripción de la PC o elegí la automática");
  return { descripcion_modo: "manual", descripcion: d.text.trim().slice(0, 20_000), ...(d.short?.trim() ? { descripcion_corta: d.short.trim().slice(0, 400) } : {}) };
}

/** Cuerpo del POST con las opciones del creador. Puro, para poder probarlo. */
export function buildAcustockPcBody(input: AcustockPcInput, preview: boolean): Record<string, unknown> {
  if (!input.pieces.length) throw new Error("La PC necesita al menos una pieza de AcuStock");
  const mode = input.priceMode ?? "fijo";
  if (mode === "fijo" && (input.fixedPriceCents == null || input.fixedPriceCents <= 0n)) throw new Error("Falta el precio de la PC");
  if (!input.suggestName && !input.name?.trim()) throw new Error("Falta el nombre de la PC");
  return {
    referencia_externa: input.externalRef,
    ...(input.suggestName ? { sugerir_nombre: true } : { nombre: input.name!.trim().slice(0, 250) }),
    piezas: mergeAcustockPieces(input.pieces).map((p) => ({ producto_id: p.productId, cantidad: p.quantity, stock_libre: Boolean(p.freeStock) })),
    precio_modo: mode,
    ...(mode === "fijo" ? { precio_fijo: centsToPesos(input.fixedPriceCents!) } : assemblyFields(input.assembly)),
    publicar: input.publish,
    ...(input.publishAnyway === null ? {} : { publicar_igual: input.publishAnyway }),
    ...(input.categoryId ? { categoria_id: input.categoryId } : {}),
    ...(input.imageUrls?.length ? { imagenes: input.imageUrls.slice(0, 10).map((url) => ({ url })) } : {}),
    ...descriptionFields(input.description),
    ...(preview ? { calcular: true } : {}),
  };
}

/** Dirección y clave de escritura descifrada. Tira un error claro si falta. */
export async function acustockWriteConnection(): Promise<{ base: string; token: string }> {
  const s = await db.acustockCatalogSettings.findUnique({ where: { id: "singleton" } });
  const base = normalizeAcustockBase(s?.baseUrl ?? "");
  if (!base || !s?.writeTokenEnc) throw new Error("Falta la clave de escritura de AcuStock: cargala en Configuración › AcuStock");
  return { base, token: decryptSecret(s.writeTokenEnc) };
}

/** Link al editor de la PC en AcuStock (la base es …/api/v1). */
export function acustockEditorUrl(base: string | null | undefined, id: number): string | null {
  const root = normalizeAcustockBase(base ?? "")?.replace(/\/api\/v1$/, "");
  return root ? `${root}/pages/catalogo/pc_armada_editar?id=${id}` : null;
}

/** La PC que viene en la respuesta de AcuStock (algunas rutas la mandan dentro de "pc"). */
export function pcFromResponse(res: Record<string, unknown>): Record<string, unknown> {
  const inner = res.pc;
  return inner && typeof inner === "object" ? (inner as Record<string, unknown>) : res;
}

/** Estados en los que vale la pena reintentar: no llegó la respuesta o AcuStock/la red tuvo un problema pasajero. */
const RETRYABLE = new Set([0, 500, 503, 504]);
const RETRY_DELAYS_MS = [800, 2000];

type Opts = { fetchImpl?: AcustockFetch; actor?: string | null; sleep?: (ms: number) => Promise<void> };

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Repite `fn` ante un corte o un error pasajero de AcuStock (dos reintentos). Un 422, 429 o 502 no se repite. */
export async function withAcustockRetry<T>(fn: () => Promise<T>, sleep: (ms: number) => Promise<void> = defaultSleep): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const delay = RETRY_DELAYS_MS[attempt];
      if (!(error instanceof AcustockError) || !RETRYABLE.has(error.status) || delay === undefined) throw error;
      await sleep(delay);
    }
  }
}

/** Un pedido con reintentos ante cortes (todas las acciones de PCs se pueden repetir sin duplicar nada). */
export async function acustockPcRequest(path: string, req: { method?: "GET" | "POST"; params?: Record<string, string>; body?: unknown }, opts: Opts = {}) {
  const { base, token } = await acustockWriteConnection();
  return withAcustockRetry(() => acustockRequest(base, token, path, { ...req, fetchImpl: opts.fetchImpl, actor: opts.actor }), opts.sleep);
}

export async function previewAcustockPc(input: AcustockPcInput, opts: Opts = {}) {
  return pcFromResponse(await acustockPcRequest("smartquotes-pcs.php", { method: "POST", body: buildAcustockPcBody(input, true) }, opts));
}

/** Crea la PC o actualiza la de esa referencia_externa (AcuStock decide; nunca duplica). */
export async function saveAcustockPc(input: AcustockPcInput, opts: Opts = {}) {
  const res = await acustockPcRequest("smartquotes-pcs.php", { method: "POST", body: buildAcustockPcBody(input, false) }, opts);
  return { pc: pcFromResponse(res), created: res.creada === true };
}

export async function getAcustockPc(id: number, opts: Opts = {}) {
  return pcFromResponse(await acustockPcRequest("smartquotes-pcs.php", { params: { id: String(id) } }, opts));
}

export type AcustockSendState = { state: "enviado" | "en_cola" | "no_enviado" | "rechazado" | null; message: string | null };

/** Publicar o despublicar. Devuelve la PC y qué pasó con el envío a la tienda. */
export async function setAcustockPcPublished(id: number, publish: boolean, publishAnyway: boolean, opts: Opts = {}) {
  const res = await acustockPcRequest(
    "smartquotes-pcs.php",
    { method: "POST", params: { id: String(id), accion: publish ? "publicar" : "despublicar" }, body: publish && publishAnyway ? { publicar_igual: true } : {} },
    opts,
  );
  const envio = (res.envio && typeof res.envio === "object" ? res.envio : {}) as Record<string, unknown>;
  const state = typeof envio.estado === "string" ? (envio.estado as AcustockSendState["state"]) : null;
  return { pc: pcFromResponse(res), send: { state, message: typeof envio.mensaje === "string" && envio.mensaje.trim() ? envio.mensaje.trim() : null } };
}

/** Opciones del creador de PCs (tipos de armado, categorías, estados). Solo lectura. */
export async function getAcustockPcOptions(opts: Opts = {}) {
  return acustockPcRequest("smartquotes-opciones.php", {}, opts);
}

/** Lo que Smart Quotes guarda de la PC: id, SKU, nombre, estado en la web y link. */
export function pcSummary(pc: Record<string, unknown>) {
  const web = (pc.web && typeof pc.web === "object" ? pc.web : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return {
    acustockId: typeof pc.id === "number" ? pc.id : null,
    sku: str(pc.sku),
    name: str(pc.nombre),
    webState: str(web.estado),
    webStateText: str(web.estado_texto),
    link: str(web.link),
  };
}
