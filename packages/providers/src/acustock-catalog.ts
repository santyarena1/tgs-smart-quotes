/**
 * Catálogo AcuStock con costo real (reemplaza al feed viejo, que mandaba la VENTA web como <price>).
 *
 * Lee `api/v1/smartquotes-catalogo.php` de AcuStock con la clave que se genera allá (Configuración › Precios y stock ›
 * Conexión con Smart Quotes) y que acá se guarda cifrada (Configuración › AcuStock › Catálogo con costos).
 *
 * Liviano a propósito: la web y AcuStock comparten un hosting que corta la base con más de 20 conexiones nuevas por
 * segundo (cortes de noviembre). Por eso:
 *  - una lectura completa al configurar la conexión, una por día de madrugada y cuando cambia la cotización del dólar;
 *  - en horario de local, cada N horas (ACUSTOCK_CATALOG_SYNC_HOURS, 3 por defecto) solo lo que cambió (`?desde=`);
 *  - páginas de 200 productos, de a una, con una pausa entre páginas (cada página es UNA conexión en AcuStock).
 * El worker solo mira la base cada 15 minutos para decidir; no llama a AcuStock salvo que toque.
 */
import { decryptSecret, encryptSecret } from "@tgs/config";
import { db } from "@tgs/database";

const SETTINGS_ID = "singleton";
const PAGE_SIZE = 200;
const PAGE_PAUSE_MS = 2_000;
const REQUEST_TIMEOUT_MS = 60_000;
const LOCK_MS = 15 * 60_000;
/** Lectura completa diaria entre estas horas (Argentina). */
const FULL_FROM_HOUR = 5;
const FULL_TO_HOUR = 7;
/** Lecturas de cambios solo en horario de local (Argentina). */
const DELTA_FROM_HOUR = 8;
const DELTA_TO_HOUR = 22;
/** Margen al pedir cambios: lo modificado justo durante la lectura anterior se vuelve a pedir. */
const CURSOR_OVERLAP_MIN = 10;

export type AcustockCatalogProduct = {
  acustockId: number;
  mpn: string;
  title: string;
  brand: string | null;
  productType: string | null;
  costCents: bigint | null;
  costNetCents: bigint | null;
  costOrigin: string;
  ivaBps: number | null;
  webPriceCents: bigint | null;
  stockQuantity: number;
  ownStock: number;
  unlimited: boolean;
  inCatalog: boolean;
  imageUrl: string | null;
};

export type AcustockCatalogPage = {
  products: AcustockCatalogProduct[];
  next: number | null;
  generatedAt: string;
  rate: string;
};

/** "12345.67" → 1234567n. Sin flotantes; null si viene vacío o no es un monto. */
export function pesosToCents(value: unknown): bigint | null {
  if (value == null) return null;
  const text = String(value).trim();
  const m = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) return null;
  return BigInt(m[1]!) * 100n + BigInt((m[2] ?? "").padEnd(2, "0"));
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const int = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0);

export function parseAcustockCatalogPage(json: unknown): AcustockCatalogPage {
  const body = json as Record<string, unknown> | null;
  if (!body || body.ok !== true || !Array.isArray(body.productos)) {
    throw new Error(str(body?.error) ?? "AcuStock respondió algo que no es el catálogo");
  }
  const generatedAt = str(body.generado);
  if (!generatedAt || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(generatedAt)) throw new Error("AcuStock no mandó la hora de la lectura");
  const next = typeof body.siguiente === "number" && body.siguiente > 0 ? body.siguiente : null;
  const products: AcustockCatalogProduct[] = [];
  for (const raw of body.productos as Array<Record<string, unknown>>) {
    const mpn = str(raw.sku);
    const acustockId = typeof raw.id === "number" ? raw.id : 0;
    if (!mpn || acustockId <= 0) continue;
    const cost = pesosToCents(raw.costo_con_iva);
    const iva = typeof raw.iva_pct === "number" && raw.iva_pct >= 0 && raw.iva_pct <= 100 ? Math.round(raw.iva_pct * 100) : null;
    const image = str(raw.imagen);
    products.push({
      acustockId,
      mpn,
      title: str(raw.nombre) ?? mpn,
      brand: str(raw.marca),
      productType: str(raw.categoria),
      // Costo 0 = AcuStock no lo tiene cargado: se guarda como «sin costo», nunca como $0.
      costCents: cost && cost > 0n ? cost : null,
      costNetCents: (() => { const n = pesosToCents(raw.costo_sin_iva); return n && n > 0n ? n : null; })(),
      costOrigin: str(raw.costo_origen) ?? "sin_costo",
      ivaBps: iva,
      webPriceCents: (() => { const w = pesosToCents(raw.precio_venta_web); return w && w > 0n ? w : null; })(),
      stockQuantity: int(raw.stock_disponible),
      ownStock: int(raw.stock_propio),
      unlimited: raw.stock_infinito === true,
      inCatalog: raw.en_catalogo !== false,
      imageUrl: image && /^https:\/\//i.test(image) ? image : null,
    });
  }
  return { products, next, generatedAt, rate: String(body.cotizacion ?? "") };
}

/** Valida la dirección: https (http solo contra localhost, para probar en la PC). Devuelve null si no sirve. */
export function normalizeCatalogUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  if (!/\/smartquotes-catalogo(\.php)?$/.test(url.pathname)) return null;
  return url.toString();
}

export type CatalogFetch = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export async function fetchAcustockCatalogPage(
  baseUrl: string,
  token: string,
  params: Record<string, string>,
  fetchImpl: CatalogFetch = fetch,
): Promise<AcustockCatalogPage> {
  const url = new URL(baseUrl);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  let res: Awaited<ReturnType<CatalogFetch>>;
  try {
    res = await fetchImpl(url.toString(), {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": "TGS-SmartQuotes/1 (catalogo AcuStock)" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new Error("No se pudo conectar con AcuStock");
  }
  if (res.status === 401) throw new Error("AcuStock rechazó la clave: generá una nueva allá y pegala acá");
  if (res.status === 503) throw new Error("La clave fue revocada en AcuStock o todavía no se generó");
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(str((body as Record<string, unknown> | null)?.error) ?? `AcuStock respondió HTTP ${res.status}`);
  return parseAcustockCatalogPage(body);
}

/** Hora en Argentina (0-23). */
export function argentinaHour(now: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "America/Argentina/Buenos_Aires" }).format(now)) % 24;
}

export type CatalogSyncState = {
  configured: boolean;
  pendingFull: boolean;
  lastFullSyncAt: Date | null;
  lastSyncAt: Date | null;
  cursor: string | null;
  lockedUntil: Date | null;
};

/** Qué lectura toca ahora: «full», «delta» o null (nada). Pura, para poder probarla. */
export function decideCatalogSync(now: Date, s: CatalogSyncState, deltaEveryHours = 3): "full" | "delta" | null {
  if (!s.configured) return null;
  if (s.lockedUntil && s.lockedUntil > now) return null;
  if (s.pendingFull || !s.lastFullSyncAt || !s.cursor) return "full";
  const hour = argentinaHour(now);
  const sinceFull = now.getTime() - s.lastFullSyncAt.getTime();
  if (hour >= FULL_FROM_HOUR && hour < FULL_TO_HOUR && sinceFull > 20 * 3_600_000) return "full";
  const sinceAny = now.getTime() - (s.lastSyncAt ?? s.lastFullSyncAt).getTime();
  if (hour >= DELTA_FROM_HOUR && hour < DELTA_TO_HOUR && sinceAny >= deltaEveryHours * 3_600_000) return "delta";
  return null;
}

/** «2026-11-26 16:57:45» menos unos minutos, en el mismo formato (es la hora del servidor de AcuStock, sin zona). */
export function cursorWithOverlap(cursor: string, minutes = CURSOR_OVERLAP_MIN): string {
  const t = new Date(`${cursor.replace(" ", "T")}Z`);
  if (Number.isNaN(t.getTime())) return cursor;
  return new Date(t.getTime() - minutes * 60_000).toISOString().slice(0, 19).replace("T", " ");
}

function rowData(p: AcustockCatalogProduct, syncedAt: Date) {
  return {
    title: p.title,
    // La venta web va en priceCents (como siempre); si AcuStock no tiene una venta válida queda en 0.
    priceCents: p.webPriceCents ?? 0n,
    salePriceCents: null,
    stockQuantity: p.unlimited ? Math.max(p.stockQuantity, 1) : p.stockQuantity,
    availability: p.unlimited || p.stockQuantity > 0 ? "in_stock" : "out_of_stock",
    brand: p.brand,
    productType: p.productType,
    // La foto de AcuStock solo si viene una URL pública; si no, se deja la que ya estaba.
    ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
    costCents: p.costCents,
    costNetCents: p.costNetCents,
    costOrigin: p.costOrigin,
    ivaBps: p.ivaBps,
    ownStock: p.ownStock,
    acustockId: p.acustockId,
    costSyncedAt: syncedAt,
    lastSyncedAt: syncedAt,
  };
}

async function savePage(products: AcustockCatalogProduct[], syncedAt: Date) {
  const inCatalog = products.filter((p) => p.inCatalog);
  const gone = products.filter((p) => !p.inCatalog).map((p) => p.mpn);
  if (inCatalog.length) {
    await db.$transaction(
      inCatalog.map((p) => {
        const data = rowData(p, syncedAt);
        return db.acustockProduct.upsert({
          where: { mpn: p.mpn },
          create: { mpn: p.mpn, description: "", tags: [], ...data },
          update: data,
        });
      }),
    );
  }
  if (gone.length) {
    await db.acustockProduct.updateMany({ where: { mpn: { in: gone } }, data: { stockQuantity: 0, availability: "discontinued", lastSyncedAt: syncedAt } });
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type CatalogSyncResult = { mode: "full" | "delta"; products: number; pages: number; discontinued: number };

/**
 * Lee el catálogo (completo o los cambios) y lo guarda. Toma el candado en la base para que dos workers no lean a la vez.
 * Un error deja el error a la vista en Configuración y no toca el cursor (la próxima vez se repite).
 */
export async function runAcustockCatalogSync(
  mode: "full" | "delta",
  opts: { fetchImpl?: CatalogFetch; pauseMs?: number; now?: () => Date } = {},
): Promise<CatalogSyncResult> {
  const now = opts.now ?? (() => new Date());
  const pause = opts.pauseMs ?? PAGE_PAUSE_MS;
  const start = now();
  const locked = await db.acustockCatalogSettings.updateMany({
    where: { id: SETTINGS_ID, OR: [{ lockedUntil: null }, { lockedUntil: { lt: start } }] },
    data: { lockedUntil: new Date(start.getTime() + LOCK_MS) },
  });
  if (!locked.count) throw new Error("Ya hay una lectura del catálogo en curso");
  try {
    const s = await db.acustockCatalogSettings.findUniqueOrThrow({ where: { id: SETTINGS_ID } });
    if (!s.baseUrl || !s.tokenEnc) throw new Error("Falta configurar la conexión con AcuStock");
    const token = decryptSecret(s.tokenEnc);
    const base: Record<string, string> = { por_pagina: String(PAGE_SIZE) };
    if (mode === "delta") {
      if (!s.cursor) throw new Error("Falta una lectura completa antes de pedir cambios");
      base.desde = cursorWithOverlap(s.cursor);
    }
    let after = 0;
    let pages = 0;
    let count = 0;
    let generatedAt: string | null = null;
    let rate = "";
    for (;;) {
      if (pages > 0 && pause > 0) await sleep(pause);
      const page = await fetchAcustockCatalogPage(s.baseUrl, token, { ...base, despues: String(after) }, opts.fetchImpl);
      pages += 1;
      generatedAt ??= page.generatedAt;
      rate = page.rate;
      await savePage(page.products, start);
      count += page.products.length;
      if (page.next === null) break;
      if (page.next <= after) throw new Error("AcuStock devolvió una página repetida");
      after = page.next;
    }
    let discontinued = 0;
    if (mode === "full") {
      // Lo que no vino en una lectura completa ya no está en el catálogo de AcuStock (también lo del feed viejo).
      const r = await db.acustockProduct.updateMany({
        where: { lastSyncedAt: { lt: start }, availability: { not: "discontinued" } },
        data: { stockQuantity: 0, availability: "discontinued" },
      });
      discontinued = r.count;
    }
    const rateChanged = mode === "delta" && s.rate !== null && rate !== "" && rate !== s.rate;
    await db.acustockCatalogSettings.update({
      where: { id: SETTINGS_ID },
      data: {
        cursor: generatedAt,
        rate: rate || s.rate,
        // Cambió el dólar: los costos en dólares cambian sin tocar la ficha, así que toca una lectura completa.
        pendingFull: rateChanged,
        lastSyncAt: now(),
        ...(mode === "full" ? { lastFullSyncAt: now() } : {}),
        lastCount: count,
        lastError: null,
        lastErrorAt: null,
        lockedUntil: null,
      },
    });
    return { mode, products: count, pages, discontinued };
  } catch (error) {
    await db.acustockCatalogSettings
      .update({ where: { id: SETTINGS_ID }, data: { lastError: String(error instanceof Error ? error.message : error).slice(0, 500), lastErrorAt: now(), lockedUntil: null } })
      .catch(() => undefined);
    throw error;
  }
}

export async function catalogSyncState(): Promise<CatalogSyncState> {
  const s = await db.acustockCatalogSettings.findUnique({ where: { id: SETTINGS_ID } });
  return {
    configured: Boolean(s?.baseUrl && s.tokenEnc),
    pendingFull: s?.pendingFull ?? true,
    lastFullSyncAt: s?.lastFullSyncAt ?? null,
    lastSyncAt: s?.lastSyncAt ?? null,
    cursor: s?.cursor ?? null,
    lockedUntil: s?.lockedUntil ?? null,
  };
}

/** Guarda dirección y clave (la clave cifrada; vacía = no cambiarla). Deja pedida una lectura completa. */
export async function saveAcustockCatalogConnection(input: { baseUrl: string; token?: string | null; userId: string }) {
  const baseUrl = normalizeCatalogUrl(input.baseUrl);
  if (!baseUrl) throw new Error("La dirección tiene que ser https y terminar en /api/v1/smartquotes-catalogo.php");
  const token = input.token?.trim() ?? "";
  if (token && !/^acu_sq_[\w-]{20,200}$/.test(token)) throw new Error("La clave de AcuStock empieza con acu_sq_");
  const data = {
    baseUrl,
    updatedById: input.userId,
    pendingFull: true,
    lastError: null,
    lastErrorAt: null,
    ...(token ? { tokenEnc: encryptSecret(token), tokenHint: token.slice(-4) } : {}),
  };
  return db.acustockCatalogSettings.upsert({ where: { id: SETTINGS_ID }, create: { id: SETTINGS_ID, ...data }, update: data });
}

export async function clearAcustockCatalogConnection(userId: string) {
  const data = { baseUrl: null, tokenEnc: null, tokenHint: null, updatedById: userId, cursor: null, pendingFull: true, lastError: null, lastErrorAt: null };
  return db.acustockCatalogSettings.upsert({ where: { id: SETTINGS_ID }, create: { id: SETTINGS_ID, ...data }, update: data });
}

/** Prueba la conexión pidiendo UN producto. No guarda nada del catálogo. */
export async function testAcustockCatalogConnection(fetchImpl?: CatalogFetch): Promise<{ ok: true; sample: string | null } | { ok: false; error: string }> {
  const s = await db.acustockCatalogSettings.findUnique({ where: { id: SETTINGS_ID } });
  if (!s?.baseUrl || !s.tokenEnc) return { ok: false, error: "Falta la dirección o la clave" };
  try {
    const page = await fetchAcustockCatalogPage(s.baseUrl, decryptSecret(s.tokenEnc), { por_pagina: "1" }, fetchImpl);
    return { ok: true, sample: page.products[0]?.title ?? null };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
