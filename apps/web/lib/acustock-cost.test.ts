import { describe, expect, it } from "vitest";
import { pricingFromCatalog, pricingFromWeb } from "./acustock-cost";
import { saleFromCostAndPct } from "./money";

describe("costo de un renglón del catálogo AcuStock", () => {
  it("costo = costo real de AcuStock y venta = venta web, con el % calculado", () => {
    const r = pricingFromCatalog({ priceCents: "12500000", costCents: "10000000", ivaBps: 1050 });
    expect(r.missingCost).toBe(false);
    expect(r.costArs).not.toBe(r.saleArs);
    expect(r.priceMode).toBe("sale");
    expect(r.markupPct).toBe("25");
    expect(r.ivaPct).toBe("10.5");
    expect(r.ivaAuto).toBe(false);
  });

  it("nunca usa la venta web como costo", () => {
    const r = pricingFromCatalog({ priceCents: "12500000", costCents: null });
    expect(r.costArs).toBe("");
    expect(r.missingCost).toBe(true);
    expect(r.saleArs).not.toBe("");
  });

  it("costo 0 cuenta como sin costo", () => {
    expect(pricingFromCatalog({ priceCents: "100", costCents: "0" }).missingCost).toBe(true);
  });

  it("sin venta web: costo + 25 %", () => {
    const r = pricingFromCatalog({ priceCents: "0", costCents: "8000000" });
    expect(r.priceMode).toBe("markup");
    expect(r.markupPct).toBe("25");
    expect(r.saleArs).toBe(saleFromCostAndPct(r.costArs, "25"));
  });
});

describe("costo de un renglón de la tienda web", () => {
  it("con SKU en AcuStock: costo real y la venta publicada", () => {
    const r = pricingFromWeb({ priceCents: "109300000", acustockCostCents: "90000000", acustockIvaBps: 2100 });
    expect(r.missingCost).toBe(false);
    expect(r.priceMode).toBe("sale");
    expect(r.ivaPct).toBe("21");
    expect(Number(r.markupPct.replace(",", "."))).toBeGreaterThan(21);
  });

  it("sin costo conocido: costo vacío para cargarlo, no costo = venta", () => {
    const r = pricingFromWeb({ priceCents: "109300000", acustockCostCents: null });
    expect(r.costArs).toBe("");
    expect(r.missingCost).toBe(true);
    expect(r.priceMode).toBe("sale");
  });
});
