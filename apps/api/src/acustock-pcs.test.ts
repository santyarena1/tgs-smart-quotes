import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@tgs/database";
import { buildAcustockPcBody, centsToPesos, pcSummary, saveAcustockCatalogConnection } from "@tgs/providers";
import { actorFrom, hasTestDatabase, resetDatabase, seedBaseline } from "@tgs/testing";
import { QuotesController } from "./quotes.js";
import { AcustockPcController, AcustockPcListController, isNotAPiece, matchScore, publishesThroughAcustock } from "./acustock-pcs.js";

/** Casos reales: nombre en el presupuesto → nombre en el catálogo de AcuStock. */
describe("producto de AcuStock para cada ítem", () => {
  const ok = (item: string, acu: string) => expect(matchScore(item, acu), `${item} → ${acu}`).toBeGreaterThanOrEqual(0.4);
  const no = (item: string, acu: string) => expect(matchScore(item, acu), `${item} ≠ ${acu}`).toBe(0);

  it("reconoce el mismo producto aunque esté escrito distinto", () => {
    ok("PLACA DE VIDEO GIGABYTE RTX 5050 GAMING OC 8GB", "Placa de Video GIGABYTE NVIDIA GeForce RTX 5050 GAMING OC 8G");
    ok("PROCESADOR AMD RYZEN 9 5900XT 3.3GHZ AM4 S/COOLER", "PROCESADOR AMD (AM4) RYZEN 9 5900XT");
    ok("PROCESADOR AMD RYZEN 5 3400G RADEON VEGA 11", "PROCESADOR AMD RYZEN 5 3400G (AM4) OEM + CPU COOLER");
    ok("MEMORIA PATRIOT DDR5 VIPER ELITE 5 ULTRA DDR5 32GB (2X16GB) CL36 6400MTS BLACK KIT PE001170", "MEMORIA PATRIOT DDR5 VIPER ELITE 5 ULTRA DDR5 32GB CL36 6400MTS BLACK HS KIT PE001170");
    ok("MOTHER GIGABYTE (AM4) A520M K V2", "MOTHER GIGABYTE (AM4) A520M K V2 OEM - OUTLET (con chapita)");
  });

  it("no confunde modelo, capacidad, variante ni memoria de notebook", () => {
    no("MOTHER GIGABYTE (AM4) A520M K V2", "Motherboard GIGABYTE A520M DS3H V2 AM4 DDR4");
    no("PLACA DE VIDEO RTX 4060 8GB", "PLACA DE VIDEO RTX 4060 TI 8GB");
    no("PROCESADOR AMD RYZEN 5 5600", "PROCESADOR AMD RYZEN 5 5600X");
    no("MEMORIA RAM 16GB DDR4", "MEMORIA RAM 8GB DDR4");
    no("PROCESADOR AMD RYZEN 5 3400G", "PROCESADOR AMD RYZEN 5 3400GB");
    no("MEMORIA RAM 32GB 3200 2X16GB DUAL CHANNEL DDR4", "Memoria SODIMM DDR4 Corsair 32Gb (2x16Gb) 3200 MHz Vengeance");
  });

  it("el armado y la garantía no son piezas (AcuStock pone su propio armado)", () => {
    expect(isNotAPiece("ARMADO, CONFIGURACIÓN Y PRUEBAS DE RENDIMIENTO")).toBe(true);
    expect(isNotAPiece("PC ARMADA THE GAMER SHOP — SERVICIO DE ARMADO, INSTALACION, CONFIGURACION")).toBe(true);
    expect(isNotAPiece("GARANTÍA EXTENDIDA TGS")).toBe(true);
    expect(isNotAPiece("LICENCIA ORIGINAL WINDOWS 11 PRO")).toBe(false);
    expect(isNotAPiece("PROCESADOR AMD RYZEN 5 3400G")).toBe(false);
  });
});

describe("pedido a AcuStock", () => {
  const base = {
    externalRef: "fam-1",
    name: "PC GAMER | RYZEN 5 5600X - RAM 16GB",
    suggestName: false,
    pieces: [{ productId: 10, quantity: 1 }, { productId: 20, quantity: 1 }, { productId: 10, quantity: 1 }],
    fixedPriceCents: 65_125_000n,
    publish: false,
    publishAnyway: null,
  };

  it("precio fijo del presupuesto, referencia del presupuesto y piezas repetidas sumadas", () => {
    const body = buildAcustockPcBody(base, false);
    expect(body).toMatchObject({
      referencia_externa: "fam-1",
      nombre: "PC GAMER | RYZEN 5 5600X - RAM 16GB",
      precio_modo: "fijo",
      precio_fijo: "651250.00",
      publicar: false,
      descripcion_modo: "auto",
      piezas: [{ producto_id: 10, cantidad: 2 }, { producto_id: 20, cantidad: 1 }],
    });
    expect(body).not.toHaveProperty("calcular");
    expect(body).not.toHaveProperty("publicar_igual");
  });

  it("vista previa con calcular y nombre sugerido por AcuStock", () => {
    const body = buildAcustockPcBody({ ...base, suggestName: true, name: null, publishAnyway: true }, true);
    expect(body).toMatchObject({ calcular: true, sugerir_nombre: true, publicar_igual: true });
    expect(body).not.toHaveProperty("nombre");
  });

  it("no arma un pedido sin piezas, sin precio o sin nombre", () => {
    expect(() => buildAcustockPcBody({ ...base, pieces: [] }, true)).toThrow(/pieza/);
    expect(() => buildAcustockPcBody({ ...base, fixedPriceCents: 0n }, true)).toThrow(/precio/);
    expect(() => buildAcustockPcBody({ ...base, name: " " }, true)).toThrow(/nombre/);
  });

  it("centavos a pesos con dos decimales, sin flotantes", () => {
    expect(centsToPesos(65_125_000n)).toBe("651250.00");
    expect(centsToPesos(105n)).toBe("1.05");
    expect(centsToPesos(0n)).toBe("0.00");
  });

  it("lee de la respuesta el id, el SKU, el estado en la web y el link", () => {
    expect(pcSummary({ id: 31032, sku: "PC-F5BB45", nombre: "PC | RYZEN 5 3400G", web: { estado: "publicada_faltan", estado_texto: "Publicada (piezas sin stock)", link: "https://tienda/?p=1" } })).toEqual({
      acustockId: 31032,
      sku: "PC-F5BB45",
      name: "PC | RYZEN 5 3400G",
      webState: "publicada_faltan",
      webStateText: "Publicada (piezas sin stock)",
      link: "https://tienda/?p=1",
    });
  });
});

/* ————— recorrido completo contra la base de prueba, con un AcuStock simulado ————— */


const integration = hasTestDatabase() ? describe : describe.skip;

integration("PC en AcuStock desde un presupuesto (base de prueba)", () => {
  const quotes = new QuotesController();
  const pcs = new AcustockPcController();
  const list = new AcustockPcListController();
  let actor: ReturnType<typeof actorFrom>;
  let familyId: string;
  const calls: Array<{ method: string; url: string; body: Record<string, unknown> | null }> = [];

  /** AcuStock simulado: guarda una PC por referencia_externa y la publica. */
  const pcsByRef = new Map<string, Record<string, unknown>>();
  const fakeFetch = vi.fn(async (url: string, init: { method: string; body?: string }) => {
    const u = new URL(url);
    const body = init.body ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ method: init.method, url, body });
    const json = (status: number, data: unknown) => ({ ok: status < 400, status, json: async () => data });
    if (u.pathname.endsWith("/smartquotes-pcs.php")) {
      const accion = u.searchParams.get("accion");
      if (accion) {
        const pc = [...pcsByRef.values()].find((p) => String(p.id) === u.searchParams.get("id"))!;
        pc.web = accion === "publicar" ? { estado: "publicada", estado_texto: "Publicada", link: "https://tienda.test/pc" } : { estado: "no", estado_texto: "No", link: null };
        return json(200, { ok: true, pc });
      }
      if (init.method === "GET") return json(200, { ok: true, pc: [...pcsByRef.values()][0] });
      const pc = {
        id: pcsByRef.get(String(body!.referencia_externa))?.id ?? 900 + pcsByRef.size,
        sku: "PC-TEST01",
        nombre: body!.nombre ?? "PC sugerida",
        precio: { precio_final: body!.precio_fijo, margen_pct: 18.5, margen_bajo: false },
        compatibilidad: [{ nivel: "ok", texto: "Procesador y mother: socket AM4." }],
        avisos: [],
        web: { estado: body!.publicar ? "pendiente" : "no", estado_texto: body!.publicar ? "Pendiente de subir" : "No", link: null },
      };
      if (!body!.calcular) pcsByRef.set(String(body!.referencia_externa), pc);
      return json(200, { ok: true, pc });
    }
    return json(404, { ok: false, error: "ruta desconocida" });
  });

  beforeAll(() => {
    expect(process.env.DATABASE_URL).toBe(process.env.TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await resetDatabase(db as never);
    await db.$executeRawUnsafe('TRUNCATE TABLE "AcustockProduct", "AcustockCatalogSettings"');
    actor = actorFrom(await seedBaseline(db as never));
    calls.length = 0;
    pcsByRef.clear();
    vi.stubGlobal("fetch", fakeFetch);
    const product = (acustockId: number, mpn: string, title: string, stock: number) =>
      db.acustockProduct.create({ data: { mpn, title, description: "", priceCents: 50_000_000n, stockQuantity: stock, availability: stock ? "in_stock" : "out_of_stock", tags: [], lastSyncedAt: new Date(), acustockId, costCents: 40_000_000n, webPublished: true } });
    await product(101, "CPU-5700", "PROCESADOR AMD (AM4) RYZEN 7 5700", 4);
    await product(102, "VGA-3070", "PLACA DE VIDEO RTX 3070 8GB MSI VENTUS 3X OEM - SIN CAJA", 0);
    await product(103, "VGA-3070TI", "PLACA DE VIDEO RTX 3070 TI 8GB", 3);
    await saveAcustockCatalogConnection({ baseUrl: "https://acu.test/api/v1", token: "clave-lectura-0123456789", writeToken: "clave-escritura-0123456789", userId: actor.id });
    const created: any = await quotes.create(
      {
        internalName: "PC gamer AcuStock",
        isBuiltPc: true,
        items: [
          { name: "PC ARMADA THE GAMER SHOP — SERVICIO DE ARMADO", quantity: 1, costCents: "0", markupBps: 0, position: 0, isPcMainLine: true },
          { name: "PROCESADOR AMD (AM4) RYZEN 7 5700", quantity: 1, costCents: "40000000", markupBps: 2000, position: 1 },
          { name: "PLACA DE VIDEO RTX 3070 8GB OEM", quantity: 1, costCents: "40000000", markupBps: 2000, position: 2 },
          { name: "GARANTÍA EXTENDIDA TGS", quantity: 1, costCents: "0", markupBps: 0, position: 3 },
        ],
        resolvedPdfConfig: {},
      } as never,
      actor,
    );
    familyId = created.id;
  });

  afterEach(() => vi.unstubAllGlobals());

  it("sugiere el producto de AcuStock de cada ítem y deja afuera el armado y la garantía", async () => {
    const r: any = await pcs.get(familyId);
    expect(r.writeConfigured).toBe(true);
    const byName = Object.fromEntries(r.items.map((i: any) => [i.itemName, i]));
    expect(byName["PROCESADOR AMD (AM4) RYZEN 7 5700"].productId).toBe(101);
    // La 3070 (no la 3070 Ti, aunque tenga stock).
    expect(byName["PLACA DE VIDEO RTX 3070 8GB OEM"].productId).toBe(102);
    expect(byName["GARANTÍA EXTENDIDA TGS"].skip).toBe(true);
    expect(byName["PC ARMADA THE GAMER SHOP — SERVICIO DE ARMADO"].skip).toBe(true);
    expect(r.pc).toBeNull();
  });

  const body = async () => {
    const r: any = await pcs.get(familyId);
    return { name: "PC GAMER | RYZEN 7 5700 - RTX 3070", suggestName: false, publish: false, publishAnyway: null, useImage: false, pieces: r.items.map((i: any) => ({ itemName: i.itemName, quantity: i.quantity, productId: i.productId, skip: i.skip })) };
  };

  it("vista previa: manda calcular y no guarda nada", async () => {
    const r: any = await pcs.preview(familyId, await body());
    expect(r.pc.precio.margen_pct).toBe(18.5);
    expect(calls[0]!.body).toMatchObject({ calcular: true, referencia_externa: familyId, precio_modo: "fijo" });
    expect(await db.acustockPc.count()).toBe(0);
  });

  it("crea la PC con el precio del presupuesto, la actualiza sin duplicar y la publica", async () => {
    const quote: any = await quotes.get(familyId as never, actor as never);
    const total = quote.versions?.[0]?.totalSaleCents ?? quote.version?.totalSaleCents;
    const saved: any = await pcs.save(familyId, await body(), actor);
    expect(saved.pc).toMatchObject({ acustockId: 900, sku: "PC-TEST01", versionSent: 1, webState: "no" });
    const sent = calls.at(-1)!.body!;
    expect(sent.precio_fijo).toBe(`${BigInt(total) / 100n}.${String(BigInt(total) % 100n).padStart(2, "0")}`);
    expect(sent.piezas).toEqual([{ producto_id: 101, cantidad: 1 }, { producto_id: 102, cantidad: 1 }]);

    // Reenviar actualiza la misma PC (misma referencia) y recuerda las piezas elegidas.
    await pcs.save(familyId, await body(), actor);
    expect(pcsByRef.size).toBe(1);
    expect(await db.acustockPc.count()).toBe(1);

    const published: any = await pcs.publish(familyId, { publishAnyway: true }, actor);
    expect(published.pc).toMatchObject({ webState: "publicada", link: "https://tienda.test/pc" });
    expect(calls.at(-1)!.url).toContain("accion=publicar");
    expect(calls.at(-1)!.body).toEqual({ publicar_igual: true });

    const all: any = await list.list();
    expect(all.items[familyId]).toMatchObject({ acustockId: 900, webState: "publicada" });

    await pcs.unpublish(familyId, actor);
    expect((await db.acustockPc.findUniqueOrThrow({ where: { familyId } })).webState).toBe("no");
    expect(await db.auditLog.count({ where: { entityType: "AcustockPc", entityId: familyId } })).toBe(4);
  });

  it("no deja crear la PC si falta elegir una pieza", async () => {
    const b = await body();
    b.pieces[1].productId = null;
    await expect(pcs.save(familyId, b, actor)).rejects.toThrow(/Falta elegir el producto de AcuStock/);
    expect(calls).toHaveLength(0);
  });

  it("con la clave de escritura cargada, las PCs se publican solo por AcuStock", async () => {
    expect(await publishesThroughAcustock()).toBe(true);
    await db.acustockCatalogSettings.update({ where: { id: "singleton" }, data: { writeTokenEnc: null } });
    expect(await publishesThroughAcustock()).toBe(false);
  });
});
