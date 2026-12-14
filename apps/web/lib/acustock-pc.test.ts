import { describe, expect, it } from "vitest";
import { expectedStateOf, acuPesosToCents, buildPcRequest, describeNotices, describeSend, initialForm, parsePct, problemBody, webStateInfo, type AcuPc, type PcForm, type PieceRow } from "./acustock-pc";

const quote = { number: "P-0042", name: "PC Ryzen 7", version: 2, priceCents: "125000000", imageUrl: "https://img/pc.webp" };

const rows: PieceRow[] = [
  { itemName: "PROCESADOR RYZEN 7 5700", quantity: 1, notAPiece: false, candidates: [], productId: 101, productName: "CPU", skip: false, freeStock: false },
  { itemName: "PLACA RTX 3070", quantity: 1, notAPiece: false, candidates: [], productId: 102, productName: "VGA", skip: false, freeStock: true },
  { itemName: "ARMADO", quantity: 1, notAPiece: true, candidates: [], productId: null, productName: null, skip: true, freeStock: false },
];

const form = (change: Partial<PcForm> = {}): PcForm => ({ ...initialForm(quote, null, null, 5), ...change });

describe("formulario de la PC en AcuStock", () => {
  it("una PC nueva arranca con el precio y el nombre del presupuesto, sin publicar y con la foto", () => {
    expect(initialForm(quote, null, null, 5)).toMatchObject({ name: "PC Ryzen 7", priceMode: "presupuesto", publish: false, categoryId: 5, descMode: "auto", useImage: true });
  });

  it("una PC que ya existe arranca como está en AcuStock", () => {
    const pc: AcuPc = {
      nombre: "PC GAMER | RYZEN 7",
      precio: { modo: "suma", armado_tipo: "pct", armado_valor: 7.5 },
      web: { publicar: true, publicar_igual: true, categoria_id: 9, descripcion_modo: "manual", descripcion: "<p>x</p>", descripcion_corta: "corta" },
    };
    expect(initialForm(quote, pc, null, 5)).toMatchObject({
      name: "PC GAMER | RYZEN 7", priceMode: "suma", assemblyType: "pct", assemblyValue: "7,5", publish: true, publishAnyway: true, categoryId: 9,
      descMode: "manual", descText: "<p>x</p>", descShort: "corta", useImage: false,
    });
    expect(initialForm(quote, { precio: { modo: "fijo", precio_fijo: "1300000.00" } }, null, null)).toMatchObject({ priceMode: "otro", otherPrice: "1.300.000" });
    expect(initialForm(quote, { precio: { modo: "fijo", precio_fijo: "1250000.00" } }, null, null).priceMode).toBe("presupuesto");
  });

  it("arma el pedido: precio del presupuesto, piezas con stock libre y las que no van", () => {
    const r = buildPcRequest(rows, form());
    expect(r).toMatchObject({ name: "PC Ryzen 7", priceMode: "fijo", fixedPriceCents: null, categoryId: 5, publishAnyway: null, description: { mode: "auto" } });
    expect(r.pieces).toEqual([
      { itemName: "PROCESADOR RYZEN 7 5700", quantity: 1, productId: 101, skip: false, freeStock: false },
      { itemName: "PLACA RTX 3070", quantity: 1, productId: 102, skip: false, freeStock: true },
      { itemName: "ARMADO", quantity: 1, productId: null, skip: true, freeStock: false },
    ]);
  });

  it("otro precio fijo y suma con armado, en centavos y sin flotantes", () => {
    expect(buildPcRequest(rows, form({ priceMode: "otro", otherPrice: "1.300.000" }))).toMatchObject({ priceMode: "fijo", fixedPriceCents: "130000000" });
    expect(buildPcRequest(rows, form({ priceMode: "suma", assemblyType: "monto", assemblyValue: "45.000" }))).toMatchObject({ priceMode: "suma", assembly: { type: "monto", cents: "4500000" } });
    expect(buildPcRequest(rows, form({ priceMode: "suma", assemblyType: "pct", assemblyValue: "7,5" }))).toMatchObject({ assembly: { type: "pct", pct: 7.5 } });
    // Vacío: no pisa el armado que tenga la PC en AcuStock.
    expect(buildPcRequest(rows, form({ priceMode: "suma", assemblyValue: "" })).assembly).toBeNull();
    expect(() => buildPcRequest(rows, form({ priceMode: "otro", otherPrice: "" }))).toThrow(/precio/);
    expect(() => buildPcRequest(rows, form({ priceMode: "suma", assemblyType: "pct", assemblyValue: "150" }))).toThrow(/entre 0 y 100/);
  });

  it("nombre obligatorio salvo al sugerirlo; publicar igual solo si se publica", () => {
    expect(() => buildPcRequest(rows, form({ name: " " }))).toThrow(/Sugerir nombre/);
    expect(buildPcRequest(rows, form({ name: "" }), { suggestName: true })).toMatchObject({ name: null, suggestName: true });
    expect(buildPcRequest(rows, form({ publish: false, publishAnyway: true })).publishAnyway).toBeNull();
    expect(buildPcRequest(rows, form({ publish: true, publishAnyway: true })).publishAnyway).toBe(true);
  });

  it("volver a la descripción automática cuando en AcuStock estaba escrita a mano", () => {
    expect(buildPcRequest(rows, form(), { wasManualDescription: true }).description).toEqual({ mode: "auto_forzar" });
    expect(() => buildPcRequest(rows, form({ descMode: "manual", descText: "" }))).toThrow(/descripción/);
  });

  it("montos de AcuStock y porcentajes", () => {
    expect(acuPesosToCents("651250.00")).toBe("65125000");
    expect(acuPesosToCents("1.5")).toBe("150");
    expect(acuPesosToCents("abc")).toBeNull();
    expect(parsePct("7,5")).toBe(7.5);
    expect(parsePct("x")).toBeNull();
  });
});

describe("avisos y estados en castellano", () => {
  it("stock, compatibilidad y margen, de lo más grave a lo más leve y sin jerga", () => {
    const notices = describeNotices({
      piezas: [{ producto_id: 1, nombre: "RTX 3070", cantidad: 1, disponible: 0, sin_stock: true }],
      compatibilidad: [{ nivel: "ok", texto: "Socket AM4 en los dos." }, { nivel: "grave", texto: "El procesador es AM5 y el mother AM4." }],
      precio: { margen_bajo: true, margen_pct: 4.2, margen_minimo_pct: 10 },
      avisos: [
        { tipo: "sin_stock", texto: 'Respeta el stock: salvo «publicar_igual».' },
        { tipo: "imagen", texto: "No se cargó una imagen: no es una imagen." },
      ],
    });
    expect(notices.map((n) => n.tone)).toEqual(["bad", "warn", "warn", "warn", "ok"]);
    expect(notices[0]!.text).toBe("Compatibilidad: El procesador es AM5 y el mother AM4.");
    expect(notices.some((n) => /«RTX 3070» no tiene stock \(hay 0 y la PC lleva 1\)/.test(n.text))).toBe(true);
    expect(notices.some((n) => /4,2 %.*10 %/.test(n.text))).toBe(true);
    expect(notices.some((n) => n.text === "No se pudo cargar la foto: no es una imagen.")).toBe(true);
    expect(JSON.stringify(notices)).not.toMatch(/publicar_igual/);
  });

  it("estados de la web y del envío", () => {
    expect(webStateInfo("sin_piezas")).toMatchObject({ label: "No se publicó: faltan piezas con stock", tone: "bad" });
    expect(webStateInfo("publicada").label).toBe("Publicada en la web");
    expect(describeSend({ state: "enviado", message: null })).toBeNull();
    expect(describeSend({ state: "en_cola", message: "timeout" })?.text).toMatch(/Actualizar estado/);
    expect(describeSend({ state: "no_enviado", message: 'No se manda a la tienda: una pieza que respeta el stock está en 0 (RTX). Mandá "publicar_igual": true para publicarla igual.' })?.text).toMatch(/Publicar igual/);
  });

  it("lee el detalle del error que manda la API", () => {
    expect(problemBody({ message: "AcuStock no aceptó la PC.", kind: "invalid", problems: [{ field: "nombre", label: "Nombre", message: "x", productId: null }] })?.problems).toHaveLength(1);
    expect(problemBody({ message: "Bad Request", statusCode: 400 })).toBeNull();
  });
});

describe("23.76: estado previsto y mensajes", () => {
  const sinStock: AcuPc = { piezas: [{ producto_id: 1, nombre: "RTX", cantidad: 1, sin_stock: true }], stock_pc: 0 };
  it("usa el estado que manda AcuStock y, si no vino, lo deduce de la vista previa", () => {
    expect(expectedStateOf("se_publicaria", sinStock, { publish: true, publishAnyway: false })).toBe("se_publicaria");
    expect(expectedStateOf(null, sinStock, { publish: true, publishAnyway: false })).toBe("sin_piezas");
    expect(expectedStateOf(null, sinStock, { publish: true, publishAnyway: true })).toBe("se_publicaria");
    expect(expectedStateOf(undefined, sinStock, { publish: false, publishAnyway: false })).toBe("no_se_publica");
  });
  it("prefiere el «mensaje» para el vendedor en los avisos", () => {
    const n = describeNotices({ avisos: [{ tipo: "imagen", texto: 'No se cargó: "url" inválida', mensaje: "No se pudo cargar la foto: el link no es una imagen." }] });
    expect(n.map((x) => x.text)).toEqual(["No se pudo cargar la foto: el link no es una imagen."]);
  });
});
