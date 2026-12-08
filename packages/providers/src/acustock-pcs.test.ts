import { describe, expect, it, vi } from "vitest";
import { AcustockError } from "./acustock-catalog.js";
import { acustockEditorUrl, buildAcustockPcBody, mergeAcustockPieces, withAcustockRetry, type AcustockPcInput } from "./acustock-pcs.js";

const base: AcustockPcInput = {
  externalRef: "fam-1",
  name: "PC GAMER | RYZEN 5 5600X",
  suggestName: false,
  pieces: [{ productId: 10, quantity: 1 }, { productId: 20, quantity: 1, freeStock: true }],
  fixedPriceCents: 65_125_000n,
  publish: true,
  publishAnyway: null,
};

describe("pedido de PC a AcuStock: opciones editables", () => {
  it("precio fijo distinto del presupuesto y stock libre por pieza", () => {
    const body = buildAcustockPcBody({ ...base, fixedPriceCents: 70_000_000n }, false);
    expect(body).toMatchObject({ precio_modo: "fijo", precio_fijo: "700000.00", publicar: true });
    expect(body.piezas).toEqual([{ producto_id: 10, cantidad: 1, stock_libre: false }, { producto_id: 20, cantidad: 1, stock_libre: true }]);
    expect(body).not.toHaveProperty("armado_tipo");
  });

  it("suma de piezas + armado en pesos o en %, sin precio fijo", () => {
    const monto = buildAcustockPcBody({ ...base, priceMode: "suma", fixedPriceCents: null, assembly: { type: "monto", cents: 4_500_000n } }, true);
    expect(monto).toMatchObject({ precio_modo: "suma", armado_tipo: "monto", armado_valor: "45000.00", calcular: true });
    expect(monto).not.toHaveProperty("precio_fijo");
    const pct = buildAcustockPcBody({ ...base, priceMode: "suma", fixedPriceCents: null, assembly: { type: "pct", pct: 7.5 } }, true);
    expect(pct).toMatchObject({ armado_tipo: "pct", armado_valor: 7.5 });
    // Sin armado: AcuStock decide (tipo de armado o lo que ya tenía la PC).
    expect(buildAcustockPcBody({ ...base, priceMode: "suma", fixedPriceCents: null }, true)).not.toHaveProperty("armado_valor");
  });

  it("categoría y descripción automática, a mano o volver a la automática", () => {
    expect(buildAcustockPcBody({ ...base, categoryId: 77 }, false)).toMatchObject({ categoria_id: 77, descripcion_modo: "auto" });
    expect(buildAcustockPcBody({ ...base, description: { mode: "manual", text: " <p>Hola</p> ", short: "Corta" } }, false)).toMatchObject({
      descripcion_modo: "manual",
      descripcion: "<p>Hola</p>",
      descripcion_corta: "Corta",
    });
    expect(buildAcustockPcBody({ ...base, description: { mode: "auto_forzar" } }, false)).toMatchObject({ descripcion_modo: "auto_forzar" });
    expect(() => buildAcustockPcBody({ ...base, description: { mode: "manual", text: "  " } }, false)).toThrow(/descripción/);
  });

  it("precio fijo obligatorio y mayor a cero", () => {
    expect(() => buildAcustockPcBody({ ...base, fixedPriceCents: null }, true)).toThrow(/precio/);
    expect(() => buildAcustockPcBody({ ...base, fixedPriceCents: 0n }, true)).toThrow(/precio/);
  });

  it("una pieza repetida va una vez, y si una de las dos es «stock libre», queda libre", () => {
    expect(mergeAcustockPieces([{ productId: 1, quantity: 1 }, { productId: 1, quantity: 2, freeStock: true }])).toEqual([{ productId: 1, quantity: 3, freeStock: true }]);
  });

  it("link al editor de AcuStock a partir de la dirección de la API", () => {
    expect(acustockEditorUrl("https://acustock.tienda.com.ar/api/v1", 31032)).toBe("https://acustock.tienda.com.ar/pages/catalogo/pc_armada_editar?id=31032");
    expect(acustockEditorUrl(null, 1)).toBeNull();
  });
});

describe("reintentos ante cortes", () => {
  const sleep = vi.fn(async () => undefined);

  it("reintenta dos veces un corte de red y devuelve la respuesta", async () => {
    let calls = 0;
    const fn = async () => {
      calls++;
      if (calls < 3) throw new AcustockError("No se pudo conectar con AcuStock", 0);
      return "ok";
    };
    await expect(withAcustockRetry(fn, sleep)).resolves.toBe("ok");
    expect(calls).toBe(3);
  });

  it("después de tres intentos se rinde", async () => {
    const fn = vi.fn(async () => { throw new AcustockError("No se pudo conectar con AcuStock", 0); });
    await expect(withAcustockRetry(fn, sleep)).rejects.toThrow(/conectar/);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("no repite un 422, un 429 ni un rechazo de la tienda", async () => {
    for (const status of [422, 429, 502]) {
      const fn = vi.fn(async () => { throw new AcustockError("x", status); });
      await expect(withAcustockRetry(fn, sleep)).rejects.toThrow();
      expect(fn).toHaveBeenCalledTimes(1);
    }
  });
});
