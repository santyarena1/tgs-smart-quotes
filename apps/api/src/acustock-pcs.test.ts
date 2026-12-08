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

  /**
   * AcuStock simulado con las mismas formas que la API real (includes/smartquotes_api_pcs.php): la vista previa viene
   * suelta (con el id de la PC si la referencia ya existe), crear/actualizar trae «creada» y la PC, publicar trae «envio».
   */
  const pcsByRef = new Map<string, Record<string, unknown>>();
  let nextError: { status: number; body: unknown } | null = null;
  const fakeFetch = vi.fn(async (url: string, init: { method: string; body?: string }) => {
    const u = new URL(url);
    const body = init.body ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ method: init.method, url, body });
    const json = (status: number, data: unknown) => ({ ok: status < 400, status, json: async () => data });
    if (nextError) {
      const e = nextError;
      nextError = null;
      return json(e.status, e.body);
    }
    if (u.pathname.endsWith("/smartquotes-pcs.php")) {
      const accion = u.searchParams.get("accion");
      if (accion) {
        const pc = [...pcsByRef.values()].find((p) => String(p.id) === u.searchParams.get("id"))!;
        pc.web = accion === "publicar"
          ? body?.publicar_igual ? { estado: "publicada_faltan", estado_texto: "Publicada (piezas sin stock)", link: "https://tienda.test/pc" } : { estado: "sin_piezas", estado_texto: "No está en la web: piezas sin stock", link: null }
          : { estado: "no", estado_texto: "No", link: null };
        const envio = accion === "publicar" && !body?.publicar_igual ? { estado: "no_enviado", mensaje: "No se manda a la tienda: una pieza que respeta el stock está en 0." } : { estado: "enviado", mensaje: "" };
        return json(200, { ok: true, accion, estado: (pc.web as { estado: string }).estado, envio, pc });
      }
      if (init.method === "GET") return json(200, { ok: true, pc: [...pcsByRef.values()][0] });
      const existing = pcsByRef.get(String(body!.referencia_externa));
      const piezas = (body!.piezas as Array<{ producto_id: number; cantidad: number; stock_libre: boolean }>).map((p) => ({
        producto_id: p.producto_id, nombre: `Pieza ${p.producto_id}`, cantidad: p.cantidad, stock_libre: p.stock_libre, disponible: p.producto_id === 102 ? 0 : 4, sin_stock: p.producto_id === 102 && !p.stock_libre,
      }));
      const pc = {
        id: existing?.id ?? 900 + pcsByRef.size,
        sku: "PC-TEST01",
        nombre: body!.nombre ?? "PC | RYZEN 7 5700 - RTX 3070",
        piezas,
        precio: { modo: body!.precio_modo, precio_final: body!.precio_fijo ?? "999999.00", margen_pct: 18.5, margen_bajo: false },
        compatibilidad: [{ nivel: "ok", texto: "Procesador y mother: socket AM4." }],
        avisos: [],
        web: { estado: body!.publicar ? "pendiente" : "no", estado_texto: body!.publicar ? "Pendiente de subir" : "No", link: null },
      };
      if (body!.calcular) {
        const { web: _web, sku: _sku, ...preview } = pc;
        return json(200, { ok: true, calculo: true, guardado: false, ...preview, id: existing?.id ?? null });
      }
      pcsByRef.set(String(body!.referencia_externa), pc);
      return json(existing ? 200 : 201, { ok: true, creada: !existing, actualizada_por_referencia: Boolean(existing), pc });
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
    nextError = null;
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
    return { name: "PC GAMER | RYZEN 7 5700 - RTX 3070", suggestName: false, publish: false, publishAnyway: null, useImage: false, pieces: r.items.map((i: any) => ({ itemName: i.itemName, quantity: i.quantity, productId: i.productId, skip: i.skip })) } as any;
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
    expect(saved).toMatchObject({ created: true, pc: { acustockId: 900, sku: "PC-TEST01", versionSent: 1, webState: "no", editorUrl: "https://acu.test/pages/catalogo/pc_armada_editar?id=900" } });
    const sent = calls.at(-1)!.body!;
    expect(sent.precio_fijo).toBe(`${BigInt(total) / 100n}.${String(BigInt(total) % 100n).padStart(2, "0")}`);
    expect(sent.piezas).toEqual([{ producto_id: 101, cantidad: 1, stock_libre: false }, { producto_id: 102, cantidad: 1, stock_libre: false }]);

    // Reenviar actualiza la misma PC (misma referencia) y recuerda las piezas elegidas.
    const again: any = await pcs.save(familyId, await body(), actor);
    expect(again.created).toBe(false);
    expect(pcsByRef.size).toBe(1);
    expect(await db.acustockPc.count()).toBe(1);

    // Sin «publicar igual», con una pieza sin stock no se publica y se cuenta por qué.
    const blocked: any = await pcs.publish(familyId, { publishAnyway: false }, actor);
    expect(blocked.pc.webState).toBe("sin_piezas");
    expect(blocked.send).toMatchObject({ state: "no_enviado" });

    const published: any = await pcs.publish(familyId, { publishAnyway: true }, actor);
    expect(published.pc).toMatchObject({ webState: "publicada_faltan", link: "https://tienda.test/pc" });
    expect(published.send).toEqual({ state: "enviado", message: null });
    expect(calls.at(-1)!.url).toContain("accion=publicar");
    expect(calls.at(-1)!.body).toEqual({ publicar_igual: true });

    const all: any = await list.list();
    expect(all.items[familyId]).toMatchObject({ acustockId: 900, webState: "publicada_faltan" });

    await pcs.unpublish(familyId, actor);
    expect((await db.acustockPc.findUniqueOrThrow({ where: { familyId } })).webState).toBe("no");
    expect(await db.auditLog.count({ where: { entityType: "AcustockPc", entityId: familyId } })).toBe(5);
  });

  it("vista previa con foto y «publicada en la web» de cada pieza, y avisa si la PC ya existe en AcuStock", async () => {
    await db.acustockProduct.update({ where: { mpn: "VGA-3070" }, data: { webPublished: false, imageUrl: "https://img.test/3070.webp" } });
    const first: any = await pcs.preview(familyId, await body());
    expect(first.existingId).toBeNull();
    expect(first.pc.piezas.find((p: any) => p.producto_id === 102)).toMatchObject({ imagen_sq: "https://img.test/3070.webp", publicado_web_sq: false, sin_stock: true });
    await pcs.save(familyId, await body(), actor);
    expect((await pcs.preview(familyId, await body())).existingId).toBe(900);
  });

  it("manda lo editado: suma + armado en %, categoría, descripción a mano y stock libre", async () => {
    const b: any = await body();
    b.pieces[2].freeStock = true;
    await pcs.save(familyId, { ...b, priceMode: "suma", assembly: { type: "pct", pct: 8 }, categoryId: 44, description: { mode: "manual", text: "<p>PC lista</p>", short: null } }, actor);
    const sent = calls.at(-1)!.body!;
    expect(sent).toMatchObject({ precio_modo: "suma", armado_tipo: "pct", armado_valor: 8, categoria_id: 44, descripcion_modo: "manual", descripcion: "<p>PC lista</p>" });
    expect(sent).not.toHaveProperty("precio_fijo");
    expect(sent.piezas).toEqual([{ producto_id: 101, cantidad: 1, stock_libre: false }, { producto_id: 102, cantidad: 1, stock_libre: true }]);
    // La próxima vez la pieza viene con «vender sin stock» marcado.
    const r: any = await pcs.get(familyId);
    expect(r.items.find((i: any) => i.productId === 102).freeStock).toBe(true);
  });

  it("otro precio fijo", async () => {
    await pcs.preview(familyId, { ...(await body()), fixedPriceCents: "130000000" });
    expect(calls.at(-1)!.body).toMatchObject({ precio_modo: "fijo", precio_fijo: "1300000.00" });
  });

  it("un 422 de AcuStock dice qué pieza falla, con su nombre", async () => {
    nextError = { status: 422, body: { ok: false, error: "Datos inválidos: revisá los campos marcados.", campos: { "piezas[1].producto_id": "«PLACA» está dado de baja en AcuStock (el creador de PCs no lo ofrece)." } } };
    const err: any = await pcs.save(familyId, await body(), actor).catch((e) => e);
    expect(err.getStatus()).toBe(422);
    expect(err.getResponse()).toMatchObject({ kind: "invalid", problems: [{ label: "PLACA DE VIDEO RTX 3070 8GB MSI VENTUS 3X OEM - SIN CAJA", productId: 102 }] });
    expect((await db.acustockPc.findUniqueOrThrow({ where: { familyId } })).lastError).toMatch(/dado de baja/);
  });

  it("si la tienda rechaza la publicación, guarda el estado nuevo que quedó en AcuStock", async () => {
    await pcs.save(familyId, await body(), actor);
    const pc = { ...[...pcsByRef.values()][0]!, web: { estado: "pendiente", estado_texto: "Pendiente de subir", link: null } };
    nextError = { status: 502, body: { ok: false, error: "La tienda rechazó el cambio: timeout. En AcuStock quedó marcada para publicar y se reintenta en la próxima sincronización.", pc, envio: { estado: "rechazado" } } };
    const err: any = await pcs.publish(familyId, { publishAnyway: true }, actor).catch((e) => e);
    expect(err.getStatus()).toBe(502);
    expect(err.getResponse()).toMatchObject({ kind: "store", pc: { webState: "pendiente" } });
    expect(await db.acustockPc.findUniqueOrThrow({ where: { familyId } })).toMatchObject({ webState: "pendiente", lastError: expect.stringMatching(/rechazó/) });
  });

  it("23.76: PC bloqueada en AcuStock: 409 con el texto pedido y queda marcada como bloqueada", async () => {
    await pcs.save(familyId, await body(), actor);
    const pc = { ...[...pcsByRef.values()][0]!, editar_url: "https://acu.test/pages/catalogo/pc_armada_editar?id=900", smartquotes: { bloqueada: true } };
    nextError = { status: 409, body: { ok: false, error: "La PC está bloqueada en AcuStock…", codigo: "pc_bloqueada", id: 900, pc } };
    const err: any = await pcs.save(familyId, await body(), actor).catch((e) => e);
    expect(err.getStatus()).toBe(409);
    expect(err.getResponse()).toMatchObject({ kind: "locked", pc: { locked: true, editorUrl: "https://acu.test/pages/catalogo/pc_armada_editar?id=900" } });
    expect(err.getResponse().message).toMatch(/^Esta PC está bloqueada en AcuStock para cambios desde Smart Quotes/);
  });

  it("23.76: la vista previa pasa el estado previsto, el link al editor y la foto que manda AcuStock", async () => {
    await pcs.save(familyId, await body(), actor);
    fakeFetch.mockImplementationOnce(async (url: string, init: { method: string; body?: string }) => {
      calls.push({ method: init.method, url, body: init.body ? JSON.parse(init.body) : null });
      return { ok: true, status: 200, json: async () => ({ ok: true, calculo: true, id: 900, estado_previsto: "sin_piezas", editar_url: "https://acu.test/pages/catalogo/pc_armada_editar?id=900", piezas: [{ producto_id: 101, nombre: "CPU", cantidad: 1, imagen: "https://acu.test/img/cpu.webp", publicado_web: true, solo_armado: true }], precio: {} }) };
    });
    const r: any = await pcs.preview(familyId, await body());
    expect(r).toMatchObject({ expectedState: "sin_piezas", editorUrl: "https://acu.test/pages/catalogo/pc_armada_editar?id=900", existingId: 900 });
    expect(r.pc.piezas[0]).toMatchObject({ imagen_sq: "https://acu.test/img/cpu.webp", publicado_web_sq: true, solo_armado_sq: true });
  });

  it("un 429 no se reintenta solo: avisa que hay que esperar", async () => {
    nextError = { status: 429, body: { ok: false, error: "Demasiados pedidos: el límite es 60 por minuto con esta clave. Esperá un minuto." } };
    const err: any = await pcs.preview(familyId, await body()).catch((e) => e);
    expect(err.getStatus()).toBe(429);
    expect(err.getResponse()).toMatchObject({ kind: "busy", retryAfterSeconds: 60 });
    expect(calls).toHaveLength(1);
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
