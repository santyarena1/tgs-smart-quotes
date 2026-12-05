/**
 * PCs armadas de AcuStock (api/v1/smartquotes-pcs.php) con la clave de ESCRITURA (Configuración › AcuStock).
 *
 * Smart Quotes manda la PC de un presupuesto con las mismas opciones del creador de PCs armadas de AcuStock:
 *  - referencia_externa = id del presupuesto: un reenvío actualiza esa PC, nunca crea otra;
 *  - precio fijo = el precio efectivo del presupuesto (lo que se le pasó al cliente);
 *  - las piezas son productos de AcuStock (producto_id), elegidos en Smart Quotes para cada ítem del presupuesto.
 * Publicar y despublicar hacen lo mismo que los botones del creador. Nada se manda solo: todo sale de un botón.
 */
import { decryptSecret } from "@tgs/config";
import { db } from "@tgs/database";
import { acustockRequest, normalizeAcustockBase, type AcustockFetch } from "./acustock-catalog.js";

export type AcustockPcPiece = { productId: number; quantity: number; freeStock?: boolean };

export type AcustockPcInput = {
  externalRef: string;
  name: string | null;
  suggestName: boolean;
  pieces: AcustockPcPiece[];
  /** Precio fijo en centavos (el efectivo del presupuesto). */
  fixedPriceCents: bigint;
  publish: boolean;
  publishAnyway: boolean | null;
  categoryId?: number | null;
  imageUrls?: string[];
};

/** Centavos → "12345.67" (como pide AcuStock), sin flotantes. */
export function centsToPesos(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  return `${negative ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
}

/** Cuerpo del POST con las opciones del creador. Puro, para poder probarlo. */
export function buildAcustockPcBody(input: AcustockPcInput, preview: boolean): Record<string, unknown> {
  if (!input.pieces.length) throw new Error("La PC necesita al menos una pieza de AcuStock");
  if (input.fixedPriceCents <= 0n) throw new Error("El presupuesto no tiene precio para la PC");
  if (!input.suggestName && !input.name?.trim()) throw new Error("Falta el nombre de la PC");
  // Una misma pieza en dos ítems va una sola vez, con las cantidades sumadas.
  const merged = new Map<number, AcustockPcPiece>();
  for (const p of input.pieces) {
    const prev = merged.get(p.productId);
    merged.set(p.productId, prev ? { ...prev, quantity: prev.quantity + p.quantity, freeStock: prev.freeStock || p.freeStock } : { ...p });
  }
  return {
    referencia_externa: input.externalRef,
    ...(input.suggestName ? { sugerir_nombre: true } : { nombre: input.name!.trim().slice(0, 250) }),
    piezas: [...merged.values()].map((p) => ({ producto_id: p.productId, cantidad: p.quantity, ...(p.freeStock ? { stock_libre: true } : {}) })),
    precio_modo: "fijo",
    precio_fijo: centsToPesos(input.fixedPriceCents),
    publicar: input.publish,
    ...(input.publishAnyway === null ? {} : { publicar_igual: input.publishAnyway }),
    ...(input.categoryId ? { categoria_id: input.categoryId } : {}),
    ...(input.imageUrls?.length ? { imagenes: input.imageUrls.slice(0, 10).map((url) => ({ url })) } : {}),
    descripcion_modo: "auto",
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

/** La PC que viene en la respuesta de AcuStock (algunas rutas la mandan dentro de "pc"). */
export function pcFromResponse(res: Record<string, unknown>): Record<string, unknown> {
  const inner = res.pc;
  return inner && typeof inner === "object" ? (inner as Record<string, unknown>) : res;
}

type Opts = { fetchImpl?: AcustockFetch };

export async function previewAcustockPc(input: AcustockPcInput, opts: Opts = {}) {
  const { base, token } = await acustockWriteConnection();
  return pcFromResponse(await acustockRequest(base, token, "smartquotes-pcs.php", { method: "POST", body: buildAcustockPcBody(input, true), fetchImpl: opts.fetchImpl }));
}

/** Crea la PC o actualiza la de esa referencia_externa (AcuStock decide; nunca duplica). */
export async function saveAcustockPc(input: AcustockPcInput, opts: Opts = {}) {
  const { base, token } = await acustockWriteConnection();
  return pcFromResponse(await acustockRequest(base, token, "smartquotes-pcs.php", { method: "POST", body: buildAcustockPcBody(input, false), fetchImpl: opts.fetchImpl }));
}

export async function getAcustockPc(id: number, opts: Opts = {}) {
  const { base, token } = await acustockWriteConnection();
  return pcFromResponse(await acustockRequest(base, token, "smartquotes-pcs.php", { params: { id: String(id) }, fetchImpl: opts.fetchImpl }));
}

export async function setAcustockPcPublished(id: number, publish: boolean, publishAnyway: boolean, opts: Opts = {}) {
  const { base, token } = await acustockWriteConnection();
  return pcFromResponse(
    await acustockRequest(base, token, "smartquotes-pcs.php", {
      method: "POST",
      params: { id: String(id), accion: publish ? "publicar" : "despublicar" },
      body: publish && publishAnyway ? { publicar_igual: true } : {},
      fetchImpl: opts.fetchImpl,
    }),
  );
}

/** Opciones del creador de PCs (tipos de armado, categorías, estados). Solo lectura. */
export async function getAcustockPcOptions(opts: Opts = {}) {
  const { base, token } = await acustockWriteConnection();
  return acustockRequest(base, token, "smartquotes-opciones.php", { fetchImpl: opts.fetchImpl });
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
