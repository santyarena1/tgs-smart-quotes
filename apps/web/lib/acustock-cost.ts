/**
 * Precio de un renglón que sale del catálogo AcuStock o de la tienda web.
 *
 * Antes: del catálogo AcuStock el costo era el precio del feed (que es la VENTA web) + 25 %, y de la web costo = venta
 * con margen 0 %. Ahora el costo es el costo real de AcuStock (con IVA, como todos los costos del presupuesto) y:
 *  - la venta sugerida es la venta web de AcuStock; el % se calcula (costo → venta) y el precio queda fijo;
 *  - sin venta web, costo + el margen por defecto (25 %);
 *  - sin costo conocido, el costo queda VACÍO: el presupuesto no se guarda hasta cargarlo (nunca costo = venta).
 */
import { centsToInput, pctFromCostAndSale, saleFromCostAndPct } from "./money";
import { ivaPctFromBps } from "./iva";

/** Margen por defecto de un producto nuevo (el mismo del alta manual). */
export const DEFAULT_MARKUP_PCT = "25";

export type PricedDraft = {
  costArs: string;
  markupPct: string;
  saleArs: string;
  priceMode: "markup" | "sale";
  ivaPct?: string;
  ivaAuto?: boolean;
  /** true = falta el costo: hay que cargarlo a mano. */
  missingCost: boolean;
};

const positive = (cents: string | null | undefined): string | null => {
  if (!cents) return null;
  try {
    return BigInt(cents) > 0n ? cents : null;
  } catch {
    return null;
  }
};

function priced(costCents: string | null, saleCents: string | null, ivaBps: number | null | undefined): PricedDraft {
  const iva = ivaBps != null ? { ivaPct: ivaPctFromBps(ivaBps), ivaAuto: false } : {};
  if (!costCents) {
    // Sin costo: la venta se deja (si hay) y el costo vacío para que se cargue.
    return { costArs: "", markupPct: "", saleArs: saleCents ? centsToInput(saleCents) : "", priceMode: saleCents ? "sale" : "markup", missingCost: true, ...iva };
  }
  const costArs = centsToInput(costCents);
  if (saleCents) {
    const saleArs = centsToInput(saleCents);
    return { costArs, saleArs, markupPct: pctFromCostAndSale(costArs, saleArs), priceMode: "sale", missingCost: false, ...iva };
  }
  return { costArs, markupPct: DEFAULT_MARKUP_PCT, saleArs: saleFromCostAndPct(costArs, DEFAULT_MARKUP_PCT), priceMode: "markup", missingCost: false, ...iva };
}

/** Producto del catálogo AcuStock: priceCents es la venta web; costCents el costo real con IVA. */
export function pricingFromCatalog(p: { priceCents: string; costCents?: string | null; ivaBps?: number | null }): PricedDraft {
  return priced(positive(p.costCents ?? null), positive(p.priceCents), p.ivaBps);
}

/** Producto de la tienda web: la venta es la publicada; el costo, el de AcuStock por SKU (si se conoce). */
export function pricingFromWeb(r: { priceCents: string; acustockCostCents?: string | null; acustockIvaBps?: number | null }): PricedDraft {
  return priced(positive(r.acustockCostCents ?? null), positive(r.priceCents), r.acustockIvaBps);
}
