import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@tgs/database";
import {
  cursorWithOverlap,
  decideCatalogSync,
  isAcustockToken,
  normalizeAcustockBase,
  normalizeCatalogUrl,
  parseAcustockCatalogPage,
  pesosToCents,
  runAcustockCatalogSync,
  saveAcustockCatalogConnection,
  type CatalogFetch,
} from "@tgs/providers";
import { hasTestDatabase } from "@tgs/testing";
import { deltaEveryHours } from "./catalog-sync.js";

const URL_ACU = "https://acustock.test/api/v1/smartquotes-catalogo.php";
const TOKEN = "acu_sq_clave_de_prueba_local_0123456789abcdef";

type Row = Record<string, unknown>;
const producto = (id: number, sku: string, extra: Row = {}): Row => ({
  id, sku, nombre: `Producto ${sku}`, categoria: "Mouse", marca: "Logitech",
  costo_sin_iva: "10000.00", costo_con_iva: "11050.00", costo_origen: "propio", iva_pct: 10.5, imp_int_pct: 0,
  precio_venta_web: "15000.00", stock_propio: 2, stock_disponible: 5, stock_infinito: false, en_catalogo: true, imagen: null,
  ...extra,
});

/** AcuStock de mentira: pagina de a 2 y registra cada pedido. */
function fakeAcustock(pages: Row[][], opts: { status?: number; rate?: number; generado?: string } = {}) {
  const calls: string[] = [];
  const fetchImpl: CatalogFetch = async (url, init) => {
    calls.push(url);
    expect(init.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    if (opts.status) return { ok: false, status: opts.status, json: async () => ({ ok: false, error: "Clave inválida" }) };
    const despues = Number(new URL(url).searchParams.get("despues") ?? 0);
    const idx = despues === 0 ? 0 : pages.findIndex((p, i) => i > 0 && (pages[i - 1]!.at(-1)!.id as number) === despues);
    const page = pages[idx] ?? [];
    const last = idx < pages.length - 1 ? (page.at(-1)!.id as number) : null;
    return { ok: true, status: 200, json: async () => ({ ok: true, productos: page, siguiente: last, generado: opts.generado ?? "2026-11-26 10:00:00", cotizacion: opts.rate ?? 1625 }) };
  };
  return { calls, fetchImpl };
}

describe("catálogo AcuStock: lectura y reglas (sin base)", () => {
  it("convierte pesos a centavos sin flotantes", () => {
    expect(pesosToCents("12345.67")).toBe(1234567n);
    expect(pesosToCents("100")).toBe(10000n);
    expect(pesosToCents("1.5")).toBe(150n);
    expect(pesosToCents("-3")).toBeNull();
    expect(pesosToCents("1e5")).toBeNull();
  });

  it("costo 0 de AcuStock queda como sin costo, nunca $0", () => {
    const page = parseAcustockCatalogPage({ ok: true, generado: "2026-11-26 10:00:00", siguiente: null, cotizacion: 1625, productos: [producto(1, "A", { costo_con_iva: "0.00", costo_sin_iva: "0.00", costo_origen: "sin_costo", precio_venta_web: null })] });
    expect(page.products[0]!.costCents).toBeNull();
    expect(page.products[0]!.webPriceCents).toBeNull();
  });

  it("solo acepta la dirección https del endpoint de costos", () => {
    expect(normalizeCatalogUrl(URL_ACU)).toBe(URL_ACU);
    expect(normalizeCatalogUrl("http://acustock.test/api/v1/smartquotes-catalogo.php")).toBeNull();
    expect(normalizeCatalogUrl("https://acustock.test/pages/feed.php")).toBeNull();
    expect(normalizeCatalogUrl("https://acustock.test/api/v1/smartquotes-catalogo.php?token=x")).toBeNull();
    expect(normalizeCatalogUrl("http://localhost:8144/api/v1/smartquotes-catalogo.php")).not.toBeNull();
  });

  it("dirección base: acepta …/api/v1 o la dirección de una ruta y siempre guarda la base", () => {
    expect(normalizeAcustockBase("https://acu.test/api/v1")).toBe("https://acu.test/api/v1");
    expect(normalizeAcustockBase("https://acu.test/api/v1/")).toBe("https://acu.test/api/v1");
    expect(normalizeAcustockBase("https://acu.test/api/v1/smartquotes-catalogo.php")).toBe("https://acu.test/api/v1");
    expect(normalizeAcustockBase("https://acu.test/api/v1/smartquotes-pcs.php")).toBe("https://acu.test/api/v1");
    expect(normalizeAcustockBase("https://acu.test/pages/catalogo/pcs_armadas")).toBeNull();
    expect(normalizeAcustockBase("http://acu.test/api/v1")).toBeNull();
    expect(normalizeCatalogUrl("https://acu.test/api/v1")).toBe("https://acu.test/api/v1/smartquotes-catalogo.php");
  });

  it("acepta claves de cualquier formato, completas y sin espacios", () => {
    expect(isAcustockToken("acu_sq_0123456789abcdef")).toBe(true);
    expect(isAcustockToken("otro-formato-0123456789")).toBe(true);
    expect(isAcustockToken("corta")).toBe(false);
    expect(isAcustockToken("con espacio 0123456789")).toBe(false);
  });

  it("lee si el producto está publicado en la web", () => {
    const page = parseAcustockCatalogPage({ ok: true, generado: "2026-12-05 10:00:00", siguiente: null, cotizacion: 1645, productos: [producto(1, "A", { publicado_web: false }), producto(2, "B", { publicado_web: true }), producto(3, "C")] });
    expect(page.products.map((p) => p.webPublished)).toEqual([false, true, null]);
  });

  it("decide cuándo leer: completa al empezar, de madrugada o si se pidió; cambios cada N horas en horario de local", () => {
    const base = { configured: true, pendingFull: false, lastFullSyncAt: new Date("2026-11-26T08:30:00Z"), lastSyncAt: new Date("2026-11-26T12:00:00Z"), cursor: "2026-11-26 09:00:00", lockedUntil: null };
    expect(decideCatalogSync(new Date("2026-11-26T18:00:00Z"), { ...base, configured: false })).toBeNull();
    expect(decideCatalogSync(new Date("2026-11-26T18:00:00Z"), { ...base, lastFullSyncAt: null })).toBe("full");
    expect(decideCatalogSync(new Date("2026-11-26T18:00:00Z"), { ...base, pendingFull: true })).toBe("full");
    // 15 h AR, 3 h después de la última: cambios.
    expect(decideCatalogSync(new Date("2026-11-26T18:00:00Z"), base, 3)).toBe("delta");
    // 10 h AR, 1 h después: nada.
    expect(decideCatalogSync(new Date("2026-11-26T13:00:00Z"), base, 3)).toBeNull();
    // 23 h AR: fuera de horario, nada.
    expect(decideCatalogSync(new Date("2026-11-27T02:00:00Z"), base, 3)).toBeNull();
    // 5:30 AR del día siguiente: completa.
    expect(decideCatalogSync(new Date("2026-11-27T08:30:00Z"), { ...base, lastFullSyncAt: new Date("2026-11-26T08:30:00Z") })).toBe("full");
    // Con candado tomado por otro worker: nada.
    expect(decideCatalogSync(new Date("2026-11-26T18:00:00Z"), { ...base, pendingFull: true, lockedUntil: new Date("2026-11-26T18:10:00Z") })).toBeNull();
  });

  it("pide los cambios con 10 minutos de margen", () => {
    expect(cursorWithOverlap("2026-11-26 10:05:00")).toBe("2026-11-26 09:55:00");
  });

  it("horas entre lecturas de cambios: 3 por defecto, entre 1 y 24", () => {
    expect(deltaEveryHours(undefined)).toBe(3);
    expect(deltaEveryHours("6")).toBe(6);
    expect(deltaEveryHours("0")).toBe(3);
  });
});

const integration = hasTestDatabase() ? describe : describe.skip;

integration("catálogo AcuStock: sincronización contra la base", () => {
  beforeAll(() => {
    expect(process.env.DATABASE_URL).toBe(process.env.TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE TABLE "AcustockProduct", "AcustockCatalogSettings"');
    await saveAcustockCatalogConnection({ baseUrl: URL_ACU, token: TOKEN, userId: "test" });
    // Producto que vino del feed viejo: priceCents era la venta web y no tenía costo.
    await db.acustockProduct.create({ data: { mpn: "VIEJO-1", title: "Del feed", description: "desc", priceCents: 999900n, stockQuantity: 3, availability: "in_stock", tags: [], lastSyncedAt: new Date("2026-11-20") } });
  });

  it("lectura completa: guarda costo real y venta web por separado, pagina y da de baja lo que ya no está", async () => {
    const acu = fakeAcustock([[producto(1, "A"), producto(2, "B", { costo_con_iva: "0.00", costo_sin_iva: "0.00", costo_origen: "sin_costo" })], [producto(5, "C", { precio_venta_web: null, imagen: "https://img.test/c.jpg" })]]);
    const r = await runAcustockCatalogSync("full", { fetchImpl: acu.fetchImpl, pauseMs: 0 });
    expect(r).toMatchObject({ mode: "full", products: 3, pages: 2, discontinued: 1 });
    expect(acu.calls).toHaveLength(2);
    expect(acu.calls[1]).toContain("despues=2");

    const a = await db.acustockProduct.findUniqueOrThrow({ where: { mpn: "A" } });
    expect(a.costCents).toBe(1105000n);
    expect(a.costNetCents).toBe(1000000n);
    expect(a.priceCents).toBe(1500000n);
    expect(a.ivaBps).toBe(1050);
    expect(a.costCents).not.toBe(a.priceCents);
    expect((await db.acustockProduct.findUniqueOrThrow({ where: { mpn: "B" } })).costCents).toBeNull();
    const c = await db.acustockProduct.findUniqueOrThrow({ where: { mpn: "C" } });
    expect(c.priceCents).toBe(0n);
    expect(c.imageUrl).toBe("https://img.test/c.jpg");
    expect((await db.acustockProduct.findUniqueOrThrow({ where: { mpn: "VIEJO-1" } })).availability).toBe("discontinued");

    const s = await db.acustockCatalogSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(s).toMatchObject({ cursor: "2026-11-26 10:00:00", rate: "1625", pendingFull: false, lastCount: 3, lastError: null, lockedUntil: null });
    expect(s.lastFullSyncAt).not.toBeNull();
  });

  it("cambios: pide ?desde= con margen, actualiza y baja lo que salió del catálogo; si cambió el dólar pide una completa", async () => {
    await runAcustockCatalogSync("full", { fetchImpl: fakeAcustock([[producto(1, "A"), producto(2, "B")]]).fetchImpl, pauseMs: 0 });
    const acu = fakeAcustock([[producto(1, "A", { costo_con_iva: "12000.00" }), producto(2, "B", { en_catalogo: false })]], { rate: 1700, generado: "2026-11-26 13:00:00" });
    const r = await runAcustockCatalogSync("delta", { fetchImpl: acu.fetchImpl, pauseMs: 0 });
    expect(r).toMatchObject({ mode: "delta", products: 2, discontinued: 0 });
    expect(new URL(acu.calls[0]!).searchParams.get("desde")).toBe("2026-11-26 09:50:00");
    expect((await db.acustockProduct.findUniqueOrThrow({ where: { mpn: "A" } })).costCents).toBe(1200000n);
    expect((await db.acustockProduct.findUniqueOrThrow({ where: { mpn: "B" } })).availability).toBe("discontinued");
    const s = await db.acustockCatalogSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(s).toMatchObject({ cursor: "2026-11-26 13:00:00", rate: "1700", pendingFull: true });
  });

  it("clave rechazada: deja el error a la vista, no toca el catálogo ni el cursor y suelta el candado", async () => {
    await expect(runAcustockCatalogSync("full", { fetchImpl: fakeAcustock([], { status: 401 }).fetchImpl, pauseMs: 0 })).rejects.toThrow(/rechazó la clave/);
    const s = await db.acustockCatalogSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(s.lastError).toMatch(/rechazó la clave/);
    expect(s.cursor).toBeNull();
    expect(s.lockedUntil).toBeNull();
    expect((await db.acustockProduct.findUniqueOrThrow({ where: { mpn: "VIEJO-1" } })).availability).toBe("in_stock");
  });

  it("no corre dos lecturas a la vez", async () => {
    await db.acustockCatalogSettings.update({ where: { id: "singleton" }, data: { lockedUntil: new Date(Date.now() + 60_000) } });
    await expect(runAcustockCatalogSync("full", { fetchImpl: fakeAcustock([[producto(1, "A")]]).fetchImpl, pauseMs: 0 })).rejects.toThrow(/en curso/);
  });
});
